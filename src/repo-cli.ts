#!/usr/bin/env node
import { access, mkdir, readFile, writeFile } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import path from "node:path"

import { Command } from "commander"

import { analyzeCodeLifecycle } from "./analysis/code-lifecycle.js"
import type { CodeLifecycleReport } from "./analysis/code-lifecycle.js"
import { analyzePullRequestActivity } from "./analysis/pr-activity.js"
import { fetchPullRequestsGraphql, validateRepository } from "./github.js"
import { registerGithubPrActivityReportCommand } from "./github-report-command.js"
import { renderReport } from "./report.js"
import { renderCodeLifecycleReport } from "./render/code-lifecycle.js"
import type { ReportData } from "./model.js"
import { validateDate } from "./aggregate.js"
import { collectGitRepository } from "./collection/git.js"
import { SqliteDataset } from "./dataset/sqlite.js"
import { discoverConfigPath, loadConfig } from "./config.js"
import { runPlan } from "./run-plan.js"
import { renderReportBundle } from "./render/report-bundle.js"
import { renderRunSummary } from "./render/run-summary.js"
import { repositoryIdentity } from "./domain/repository.js"
import type { RunProgressEvent } from "./run-plan.js"

const packageMetadata = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8")
) as { version: string }

const program = new Command()
program.name("repocrumbs").description("Collect repository history and run local analyses")
program.version(packageMetadata.version)

registerGithubPrActivityReportCommand(program)

function collectValues(value: string, previous: string[]): string[] {
  return [...previous, value]
}

function writeRunProgress(event: RunProgressEvent): void {
  if (event.type === "repository") {
    process.stderr.write(`[${event.index}/${event.total}] ${event.repository}\n`)
  } else if (event.type === "collect") {
    const source = event.source === "git-history" ? "Git history" : "GitHub pull requests"
    process.stderr.write(`  Collecting ${source} for ${event.repository}…\n`)
  } else {
    const label = event.insight.replaceAll("-", " ")
    process.stderr.write(`  Analyzing ${label} for ${event.repository}…\n`)
  }
}

function dateString(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function defaultDateRange(now = new Date()): { start: string; end: string } {
  const start = new Date(now)
  start.setUTCDate(start.getUTCDate() - 90)
  return { start: dateString(start), end: dateString(now) }
}

function localGitOrigin(repositoryPath: string): string | undefined {
  try {
    return execFileSync("git", ["-C", repositoryPath, "remote", "get-url", "origin"], { encoding: "utf8" }).trim()
  } catch {
    return undefined
  }
}

program
  .command("init")
  .description("Create a starter TypeScript report plan in repocrumbs.config.mts")
  .argument("[path]", "Config file path", "repocrumbs.config.mts")
  .option("--repo <repository>", "Repository identity or URL (repeatable)", collectValues, [])
  .option("--local-only", "Create a Git-only plan without GitHub PR insights")
  .option("--start <date>", "Start date for GitHub insights (YYYY-MM-DD)")
  .option("--end <date>", "End date for GitHub insights (YYYY-MM-DD)")
  .option("--force", "Replace an existing config file")
  .action(async (configArgument: string, options: {
    repo: string[]
    localOnly?: boolean
    start?: string
    end?: string
    force?: boolean
  }) => {
    const configPath = path.resolve(configArgument)
    if (path.extname(configPath) !== ".mts") {
      throw new Error("repocrumbs init creates an ESM TypeScript config; use a .mts path.")
    }
    if (!options.force) {
      let configExists = false
      try {
        await access(configPath)
        configExists = true
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
      }
      if (configExists) throw new Error(`Config already exists at ${configPath}. Use --force to replace it.`)
    }

    if ((options.start || options.end) && options.localOnly) {
      throw new Error("--start and --end cannot be used with --local-only.")
    }
    const inferredRepository = options.repo.length ? undefined : localGitOrigin(process.cwd())
    const repositoryLocators = options.repo.length ? options.repo : inferredRepository ? [inferredRepository] : []
    if (!repositoryLocators.length) {
      throw new Error("Could not infer a repository from this directory. Pass --repo OWNER/REPO or a repository URL.")
    }
    // Store normalized identities rather than remote URLs that could contain embedded credentials.
    const identities = repositoryLocators.map((repository) => repositoryIdentity(repository))
    const repositories = identities.map((repository) => repository.identity)
    if (!options.localOnly && identities.some((repository) => repository.host !== "github.com")) {
      throw new Error("GitHub PR insights currently require GitHub.com repositories. Use --local-only for this repository.")
    }

    const defaults = defaultDateRange()
    const start = options.start ?? defaults.start
    const end = options.end ?? defaults.end
    if (!options.localOnly) {
      validateDate(start)
      validateDate(end)
      if (start > end) throw new Error("--start must not be after --end.")
    }

    const insights: Array<Record<string, unknown>> = [
      { type: "code-lifecycle", branches: "default" },
      { type: "code-hotspots", branches: "default", limit: 100 }
    ]
    if (!options.localOnly) {
      insights.push(
        { type: "pr-flow", start, end },
        { type: "review-feedback", start, end }
      )
    }
    const config = {
      repositories,
      dataset: ".repocrumbs/dataset.sqlite",
      report: {
        insights,
        outputs: {
          json: "reports/summary.json",
          html: "reports/summary.html"
        }
      }
    }

    await mkdir(path.dirname(configPath), { recursive: true })
    const source = [
      'import type { RepoCrumbsConfigFile } from "repocrumbs/config"',
      "",
      `const config: RepoCrumbsConfigFile = ${JSON.stringify(config, null, 2)}`,
      "",
      "export default config",
      ""
    ].join("\n")
    await writeFile(configPath, source, "utf8")
    console.log(`Created ${configPath}`)
    console.log("Review the plan, then run: repocrumbs run")
    if (!options.localOnly) console.log("GitHub insights require GitHub CLI authentication (gh auth login).")
    else console.log("This plan uses local Git history only.")
  })

program
  .command("doctor")
  .description("Check runtime requirements, GitHub authentication, and report config")
  .option("-c, --config <path>", "Config module to validate")
  .action(async ({ config: configArgument }: { config?: string }) => {
    let failures = 0
    const check = (status: "ok" | "warn" | "fail" | "info", label: string, detail: string) => {
      console.log(`[${status}] ${label}: ${detail}`)
      if (status === "fail") failures += 1
    }
    const [major = 0, minor = 0] = process.versions.node.split(".").map(Number)
    const nodeSupported = major === 22
      ? minor >= 18
      : major === 23
        ? minor >= 6
        : major > 23
    check(
      nodeSupported ? "ok" : "fail",
      "Node.js",
      `${process.versions.node}${nodeSupported ? "" : " (RepoCrumbs requires Node.js 22.18+ or 23.6+)"}`
    )

    try {
      await import("node:sqlite")
      check("ok", "SQLite", "built-in node:sqlite module is available")
    } catch (error) {
      check("fail", "SQLite", error instanceof Error ? error.message : String(error))
    }

    try {
      const version = execFileSync("git", ["--version"], { encoding: "utf8", stdio: "pipe" }).trim()
      check("ok", "Git", version)
    } catch {
      check("fail", "Git", "not found on PATH")
    }

    let configHasGithubInsights = false
    const configPath = configArgument
      ? path.resolve(configArgument)
      : await discoverConfigPath()
    const configExists = configPath !== undefined && await access(configPath).then(() => true, () => false)
    if (configExists) {
      try {
        const config = await loadConfig(configArgument)
        configHasGithubInsights = config.insights.some((insight) =>
          insight.type === "pr-activity" || insight.type === "pr-flow" || insight.type === "review-feedback"
        )
        check("ok", "Config", `${config.configPath} (${config.repositories.length} repositories, ${config.insights.length} insights)`)
      } catch (error) {
        check("fail", "Config", error instanceof Error ? error.message : String(error))
      }
    } else if (configArgument) {
      check("fail", "Config", `not found at ${configPath}`)
    } else {
      check("info", "Config", "not found; run repocrumbs init to create a starter plan")
    }

    try {
      execFileSync("gh", ["--version"], { encoding: "utf8", stdio: "pipe" })
      try {
        execFileSync("gh", ["auth", "status"], { encoding: "utf8", stdio: "pipe" })
        check("ok", "GitHub CLI", "installed and authenticated")
      } catch {
        check(
          configHasGithubInsights ? "fail" : "warn",
          "GitHub CLI",
          configHasGithubInsights ? "not authenticated; run gh auth login" : "not authenticated (needed only for GitHub insights)"
        )
      }
    } catch {
      check(
        configHasGithubInsights ? "fail" : "warn",
        "GitHub CLI",
        configHasGithubInsights ? "not found; install gh and run gh auth login" : "not found (needed only for GitHub insights)"
      )
    }

    if (failures) process.exitCode = 1
  })

program
  .command("run")
  .description("Execute the discovered RepoCrumbs report plan")
  .option("-c, --config <path>", "Config module (defaults to repocrumbs.config.mts in the current directory)")
  .option("--repo <owner/name>", "Override configured repository (repeatable)", collectValues, [])
  .option("--dataset <path>", "Override configured SQLite dataset path")
  .option("--start <date>", "Override the PR activity start date")
  .option("--end <date>", "Override the PR activity end date")
  .option("--json-output <path>", "Write the JSON bundle to a file")
  .option("--html-output <path>", "Write one standalone HTML report")
  .option("--refresh", "Refresh collected GitHub data")
  .option("--json", "Write JSON to stdout, even in an interactive terminal or with a JSON file configured")
  .option("--summary", "Print a human-readable summary instead of JSON")
  .action(async (options: {
    config?: string
    repo: string[]
    dataset?: string
    start?: string
    end?: string
    jsonOutput?: string
    htmlOutput?: string
    refresh?: boolean
    json?: boolean
    summary?: boolean
  }) => {
    if (options.json && options.summary) {
      throw new Error("--json and --summary cannot be used together.")
    }
    const config = await loadConfig(options.config)
    const hasPullRequestInsight = config.insights.some((insight) =>
      insight.type === "pr-activity" || insight.type === "pr-flow" || insight.type === "review-feedback"
    )
    if ((options.start || options.end) && !hasPullRequestInsight) {
      throw new Error("--start and --end can only override a configured PR insight.")
    }
    const repositories = options.repo.length ? options.repo : undefined
    const bundle = await runPlan(config, {
      repositories,
      dataset: options.dataset ? path.resolve(options.dataset) : undefined,
      start: options.start,
      end: options.end,
      refresh: options.refresh,
      onProgress: process.stderr.isTTY ? writeRunProgress : undefined
    })
    const jsonOutput = options.jsonOutput
      ? path.resolve(options.jsonOutput)
      : config.jsonOutput
    const htmlOutput = options.htmlOutput
      ? path.resolve(options.htmlOutput)
      : config.htmlOutput
    const json = `${JSON.stringify(bundle, null, 2)}\n`
    if (jsonOutput) {
      await mkdir(path.dirname(jsonOutput), { recursive: true })
      await writeFile(jsonOutput, json, "utf8")
    }
    const summaryMode = options.summary || (!options.json && process.stdout.isTTY === true)
    if (options.json || (!summaryMode && !jsonOutput)) {
      process.stdout.write(json)
    }
    if (htmlOutput) {
      await mkdir(path.dirname(htmlOutput), { recursive: true })
      await writeFile(htmlOutput, renderReportBundle(bundle), "utf8")
    }
    if (summaryMode) {
      process.stdout.write(renderRunSummary(bundle, { json: jsonOutput, html: htmlOutput }))
    }
    if (bundle.failed) process.exitCode = 1
  })

function isCodeLifecycleReport(value: unknown): value is CodeLifecycleReport {
  if (!value || typeof value !== "object") return false
  const report = value as Partial<CodeLifecycleReport>
  const isSection = (section: unknown): boolean => {
    if (!section || typeof section !== "object") return false
    const candidate = section as CodeLifecycleReport["lines"]
    return Boolean(
      candidate.overall && typeof candidate.overall === "object" &&
      Array.isArray(candidate.byIntroductionMonth) && Array.isArray(candidate.byDirectory)
    )
  }
  return Array.isArray(report.windowsDays) && isSection(report.lines) && isSection(report.functions)
}

const collect = program.command("collect").description("Collect source data into a reusable local dataset")

collect
  .command("git")
  .description("Collect local Git history")
  .requiredOption("--repo <path>", "Path to a local Git repository")
  .requiredOption("--dataset <path>", "SQLite dataset path")
  .option("--identity <repository>", "Repository identity (OWNER/REPO or remote URL); defaults to the checkout's origin")
  .action(async ({ repo, dataset, identity }: { repo: string; dataset: string; identity?: string }) => {
    const repository = identity ?? localGitOrigin(repo)
    if (!repository) throw new Error(`Could not infer repository identity from ${repo}. Pass --identity OWNER/REPO or a repository URL.`)
    const database = await SqliteDataset.open(dataset, repositoryIdentity(repository))
    try {
      const result = await collectGitRepository(repo, database)
      console.log(JSON.stringify(result, null, 2))
    } finally {
      database.close()
    }
  })

collect
  .command("github")
  .description("Collect GitHub pull requests and discussion comments into the local dataset")
  .requiredOption("--repo <owner/name>", "GitHub repository in OWNER/REPO format")
  .requiredOption("--dataset <path>", "SQLite dataset path")
  .option("--refresh", "Replace previously collected GitHub data")
  .action(async ({ repo, dataset, refresh }: { repo: string; dataset: string; refresh?: boolean }) => {
    const repository = validateRepository(repo)
    const database = await SqliteDataset.open(dataset, repository)
    try {
      const existing = refresh ? [] : await database.pullRequests(repository)
      await database.savePullRequestProgress(repository, existing)
      const pullRequests = await fetchPullRequestsGraphql(
        repository,
        (progress) => database.savePullRequestProgress(repository, progress),
        existing
      )
      await database.addPullRequests(repository, pullRequests)
      console.log(JSON.stringify({ repository, pullRequests: pullRequests.length }, null, 2))
    } finally {
      database.close()
    }
  })

program
  .command("analyze")
  .description("Run a local analysis against a collected dataset")
  .argument("<analysis>", "Analysis name: code-lifecycle or pr-activity")
  .requiredOption("--dataset <path>", "SQLite dataset path")
  .option("--repo <owner/name>", "Repository to scope the analysis")
  .option("--start <date>", "Inclusive start date for pr-activity (YYYY-MM-DD)")
  .option("--end <date>", "Inclusive end date for pr-activity (YYYY-MM-DD)")
  .option("-o, --output <path>", "Write JSON to a file instead of stdout")
  .action(async (analysis: string, options: { dataset: string; repo?: string; start?: string; end?: string; output?: string }) => {
    const { dataset, output } = options
    if (analysis === "pr-activity" && (!options.repo || !options.start || !options.end)) {
      throw new Error("pr-activity requires --repo, --start, and --end.")
    }
    let database: SqliteDataset
    try {
      database = await SqliteDataset.open(dataset, options.repo)
    } catch (error) {
      const inferred = analysis === "code-lifecycle" ? localGitOrigin(process.cwd()) : undefined
      if (!inferred) throw error
      database = await SqliteDataset.open(dataset, inferred)
    }
    try {
      let result: unknown
      if (analysis === "code-lifecycle") {
        if (!options.repo) {
          const repositories = database.repositoryIdentities()
          if (repositories.length > 1) {
            throw new Error("code-lifecycle requires --repo when the dataset contains multiple repositories.")
          }
          if (repositories.length === 1) {
            database.close()
            database = await SqliteDataset.open(dataset, repositories[0])
          }
        }
        result = await analyzeCodeLifecycle(database)
      }
      else if (analysis === "pr-activity") {
        if (!options.repo || !options.start || !options.end) throw new Error("pr-activity requires --repo, --start, and --end.")
        validateDate(options.start)
        validateDate(options.end)
        result = await analyzePullRequestActivity(database, validateRepository(options.repo), options.start, options.end)
      } else throw new Error(`Unknown analysis "${analysis}".`)
      const serialized = `${JSON.stringify(result, null, 2)}\n`
      if (output) {
        await mkdir(path.dirname(path.resolve(output)), { recursive: true })
        await writeFile(output, serialized, "utf8")
      }
      else process.stdout.write(serialized)
    } finally {
      database.close()
    }
  })

program
  .command("render")
  .description("Render an analysis JSON file as standalone HTML")
  .argument("<analysis>", "Analysis type: pr-activity or code-lifecycle")
  .requiredOption("--input <path>", "Analysis JSON file")
  .option("-o, --output <path>", "HTML output path")
  .action(async (analysis: string, { input, output }: { input: string; output?: string }) => {
    const parsed = JSON.parse(await readFile(input, "utf8")) as unknown
    let html: string
    if (analysis === "pr-activity") {
      const data = parsed as ReportData
      if (!data.repository || !data.start || !data.end || !Array.isArray(data.points)) {
        throw new Error("Input JSON is not a PR activity analysis result.")
      }
      html = renderReport(data)
    } else if (analysis === "code-lifecycle") {
      if (!isCodeLifecycleReport(parsed)) throw new Error("Input JSON is not a code-lifecycle analysis result.")
      html = renderCodeLifecycleReport(parsed)
    } else {
      throw new Error(`HTML rendering is not yet supported for "${analysis}".`)
    }
    const destination = output ?? path.resolve(`${path.basename(input, path.extname(input))}.html`)
    await mkdir(path.dirname(destination), { recursive: true })
    await writeFile(destination, html, "utf8")
    console.log(`Report written to ${destination}`)
  })

try {
  await program.parseAsync()
} catch (error) {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
}
