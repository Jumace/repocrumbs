import { execFileSync } from "node:child_process"
import { chmod, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, test } from "vitest"

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const cliPath = path.join(projectRoot, "src/repo-cli.ts")
const tsxPath = path.join(projectRoot, "node_modules/.bin/tsx")

describe("repocrumbs run CLI", () => {
  test("executes a local code-lifecycle plan and writes one JSON bundle and HTML report", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "repocrumbs-run-"))
    const repository = path.join(directory, "repo")
    await mkdir(repository)
    try {
      const git = (args: string[]) => execFileSync("git", args, { cwd: repository, stdio: "ignore" })
      git(["init", "-q", "-b", "main"])
      git(["config", "user.name", "Test User"])
      git(["config", "user.email", "test@example.com"])
      await writeFile(path.join(repository, "example.ts"), "export const value = 1\n")
      git(["add", "example.ts"])
      git(["commit", "-m", "initial"])
      await writeFile(path.join(repository, "repocrumbs.config.mts"), `export default {
        "repositories": ["owner/repo"],
        "dataset": "data/dataset.sqlite",
        "report": {
          "insights": [{ "type": "code-lifecycle", "branches": ["main"] }],
          "outputs": { "json": "reports/result.json", "html": "reports/result.html" }
        }
      }`)

      const summary = execFileSync(tsxPath, [cliPath, "run", "--summary"], {
        cwd: repository,
        encoding: "utf8"
      })
      const result = JSON.parse(await readFile(path.join(repository, "reports/result.json"), "utf8"))
      expect(summary).toContain("RepoCrumbs report complete")
      expect(summary).toContain("Code lifecycle: 1 succeeded, 0 failed")
      expect(summary).toContain("HTML: ")
      expect(result.insights["code-lifecycle"].repositories[0].repository).toBe("github.com/owner/repo")
      expect(result.insights["code-lifecycle"].repositories[0].result.lines.overall.population).toBeGreaterThan(0)
      expect(await readFile(path.join(repository, "reports/result.html"), "utf8")).toContain("<iframe")

      await writeFile(path.join(repository, "repocrumbs.config.mts"), `export default {
        repositories: ["owner/repo"],
        dataset: "data/dataset.sqlite",
        report: { insights: [{ type: "code-lifecycle", branches: ["main"] }] }
      }`)
      const jsonStdout = execFileSync(tsxPath, [cliPath, "run"], {
        cwd: repository,
        encoding: "utf8"
      })
      expect(JSON.parse(jsonStdout).failed).toBe(false)
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  }, 30_000)

  test("runs checkout-free PR collection and combined analysis for a repository group", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "repocrumbs-group-run-"))
    const bin = path.join(directory, "bin")
    await mkdir(bin)
    try {
      const fakeGh = path.join(bin, "gh")
      await writeFile(fakeGh, `#!/usr/bin/env node
const args = process.argv.slice(2).join(" ")
require("node:fs").appendFileSync(process.env.GH_FAKE_LOG, args + "\\n")
if (args.includes("pullRequests(first:")) {
  process.stdout.write(JSON.stringify({ data: { repository: { pullRequests: {
     nodes: [{ number: 1, createdAt: "2026-01-02T10:00:00Z", updatedAt: process.env.GH_FAKE_UPDATED_AT || "2026-01-02T10:00:00Z", closedAt: null, mergedAt: null, author: { __typename: "User", login: "author" } }],
    pageInfo: { hasNextPage: false, endCursor: null }
  } } } }))
} else {
   process.stdout.write(JSON.stringify({ data: { repository: { pullRequest: {
     reviews: { nodes: [{ submittedAt: "2026-01-02T12:00:00Z", state: "APPROVED", author: { __typename: "User", login: "reviewer" } }], pageInfo: { hasNextPage: false } },
     comments: { nodes: [], pageInfo: { hasNextPage: false } },
    reviewThreads: { nodes: [], pageInfo: { hasNextPage: false } }
  } } } }))
}
`)
      await chmod(fakeGh, 0o755)
      await writeFile(path.join(directory, "repocrumbs.config.mts"), `export default ${JSON.stringify({
        repositories: ["owner/one", "owner/two"],
        dataset: "data/group.sqlite",
        report: {
          insights: [
            { type: "pr-activity", start: "2026-01-01", end: "2026-01-03", combine: true },
            { type: "review-feedback", start: "2026-01-01", end: "2026-01-03", combine: true }
          ],
          outputs: { json: "out/group.json", html: "out/group.html" }
        }
      })}`)

      const logPath = path.join(directory, "gh.log")
      const env = { ...process.env, PATH: `${bin}:${process.env.PATH ?? ""}`, GH_FAKE_LOG: logPath }
      execFileSync(tsxPath, [cliPath, "run"], { cwd: directory, env, stdio: "pipe" })
      const result = JSON.parse(await readFile(path.join(directory, "out/group.json"), "utf8"))
      const activity = result.insights["pr-activity"]
      expect(activity.repositories).toHaveLength(2)
      expect(activity.combined.repositories).toEqual(["github.com/owner/one", "github.com/owner/two"])
      expect(activity.combined.result.points.find((point: { date: string }) => point.date === "2026-01-02").created).toBe(2)
      const reviewFeedback = result.insights["review-feedback"].combined.result
      expect(reviewFeedback.firstHumanReview).toMatchObject({ count: 2, median: 0.08 })
      expect(reviewFeedback.firstHumanApproval).toMatchObject({ count: 2, median: 0.08 })
      expect(await readFile(logPath, "utf8")).toContain("reviews(first: 100)")
      expect(await readFile(path.join(directory, "out/group.html"), "utf8")).toContain("Combined result includes github.com/owner/one, github.com/owner/two")

      await writeFile(logPath, "")
      execFileSync(tsxPath, [cliPath, "run"], { cwd: directory, env, stdio: "pipe" })
      expect(await readFile(logPath, "utf8")).not.toContain("pullRequest(number:")

      await writeFile(logPath, "")
      execFileSync(tsxPath, [cliPath, "run"], {
        cwd: directory,
        env: { ...env, GH_FAKE_UPDATED_AT: "2026-01-03T10:00:00Z" },
        stdio: "pipe"
      })
      expect(await readFile(logPath, "utf8")).toContain("pullRequest(number:")
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  }, 30_000)
})
