import { access } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"

import { parseInsightConfig } from "./insights/registry.js"
import type { ReportInsight } from "./insights/types.js"

export type {
  CodeHotspotsInsight,
  CodeLifecycleInsight,
  PullRequestActivityInsight,
  PullRequestFlowInsight,
  ReviewFeedbackInsight,
  ReportInsight
} from "./insights/types.js"

export type RepoCrumbsConfigFile = {
  repositories: string[]
  dataset?: string
  report: {
    insights: ReportInsight[]
    outputs?: {
      json?: string
      html?: string
    }
  }
}

export type RepoCrumbsConfig = {
  configPath: string
  repositories: string[]
  dataset: string
  insights: ReportInsight[]
  jsonOutput?: string
  htmlOutput?: string
}

const DEFAULT_CONFIG_FILES = [
  "repocrumbs.config.mts",
  "repocrumbs.config.ts",
  "repocrumbs.config.js",
  "repocrumbs.config.mjs"
] as const

export async function discoverConfigPath(cwd = process.cwd()): Promise<string | undefined> {
  for (const filename of DEFAULT_CONFIG_FILES) {
    const configPath = path.join(cwd, filename)
    try {
      await access(configPath)
      return configPath
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
    }
  }
  return undefined
}

function parseInsights(value: unknown): ReportInsight[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("report.insights must be a non-empty array.")
  }
  const insights = value.map((item, index) => parseInsightConfig(item, `report.insights[${index}]`))
  const types = insights.map((insight) => insight.type)
  if (new Set(types).size !== types.length) {
    throw new Error("report.insights cannot contain duplicate insight types.")
  }
  return insights
}

function validateConfig(value: unknown, configPath: string): RepoCrumbsConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Config must export an object as its default export.")
  }
  const rootObject = value as Record<string, unknown>
  const unknownRootKeys = Object.keys(rootObject).filter((key) => !["repositories", "dataset", "report"].includes(key))
  if (unknownRootKeys.length) throw new Error(`Unknown config key${unknownRootKeys.length === 1 ? "" : "s"}: ${unknownRootKeys.join(", ")}.`)
  if (!Array.isArray(rootObject.repositories) || rootObject.repositories.length === 0) {
    throw new Error("repositories must be a non-empty array of repository strings.")
  }
  const repositories = rootObject.repositories.map((repo, index) => {
    if (typeof repo !== "string" || repo.trim() === "") throw new Error(`repositories[${index}] must be a non-empty string.`)
    return repo
  })

  const report = rootObject.report
  if (!report || typeof report !== "object" || Array.isArray(report)) throw new Error("report must be an object.")
  const reportObject = report as Record<string, unknown>
  const unknownReportKeys = Object.keys(reportObject).filter((key) => !["insights", "outputs"].includes(key))
  if (unknownReportKeys.length) throw new Error(`Unknown report key${unknownReportKeys.length === 1 ? "" : "s"}: ${unknownReportKeys.join(", ")}.`)
  const insights = parseInsights(reportObject.insights)
  const outputs = reportObject.outputs === undefined ? {} : reportObject.outputs
  if (!outputs || typeof outputs !== "object" || Array.isArray(outputs)) throw new Error("report.outputs must be an object.")
  const outputObject = outputs as Record<string, unknown>
  const unknownOutputKeys = Object.keys(outputObject).filter((key) => !["json", "html"].includes(key))
  if (unknownOutputKeys.length) throw new Error(`Unknown report.outputs key${unknownOutputKeys.length === 1 ? "" : "s"}: ${unknownOutputKeys.join(", ")}.`)

  const base = path.dirname(configPath)
  const resolveOptionalPath = (entry: unknown, label: string): string | undefined =>
    entry === undefined
      ? undefined
      : typeof entry === "string" && entry.trim() !== ""
        ? path.resolve(base, entry)
        : (() => { throw new Error(`${label} must be a non-empty string.`) })()

  return {
    configPath,
    repositories,
    dataset: path.resolve(
      base,
      typeof rootObject.dataset === "string" && rootObject.dataset.trim() !== ""
        ? rootObject.dataset
        : rootObject.dataset === undefined
          ? ".repocrumbs/dataset.sqlite"
          : (() => { throw new Error("dataset must be a non-empty string.") })()
    ),
    insights,
    jsonOutput: resolveOptionalPath(outputObject.json, "report.outputs.json"),
    htmlOutput: resolveOptionalPath(outputObject.html, "report.outputs.html")
  }
}

export async function loadConfig(configArgument?: string, cwd = process.cwd()): Promise<RepoCrumbsConfig> {
  const discovered = configArgument
    ? path.resolve(cwd, configArgument)
    : (await discoverConfigPath(cwd)) ?? path.join(cwd, DEFAULT_CONFIG_FILES[0])

  let module: { default?: unknown }
  try {
    module = await import(pathToFileURL(discovered).href) as { default?: unknown }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new Error(`Could not load RepoCrumbs config at ${discovered}: ${detail}`, { cause: error })
  }
  return validateConfig(module.default, discovered)
}
