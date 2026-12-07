import { execFileSync } from "node:child_process"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, test } from "vitest"

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const cliPath = path.join(projectRoot, "src/repo-cli.ts")
const tsxPath = path.join(projectRoot, "node_modules/.bin/tsx")

describe("repocrumbs setup commands", () => {
  test("init creates a valid local starter plan and doctor validates it", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "repocrumbs-init-"))
    const configPath = path.join(directory, ".repocrumbs.jsonc")
    try {
      execFileSync("git", ["init", "-q"], { cwd: directory })
      execFileSync("git", ["remote", "add", "origin", "https://user:secret@github.com/owner/repo.git"], {
        cwd: directory
      })
      const output = execFileSync(tsxPath, [cliPath, "init", "--local-only"], {
        cwd: directory,
        encoding: "utf8"
      })
      const config = JSON.parse(await readFile(configPath, "utf8"))

      expect(config.repositories).toEqual(["github.com/owner/repo"])
      expect(await readFile(configPath, "utf8")).not.toContain("secret")
      expect(config.report.insights.map((insight: { type: string }) => insight.type))
        .toEqual(["code-lifecycle", "code-hotspots"])
      expect(output).toContain("Created")
      expect(output).toContain("repocrumbs run")
      expect(output).toContain("This plan uses local Git history only.")

      const diagnosis = execFileSync(tsxPath, [cliPath, "doctor", "--config", configPath], {
        cwd: directory,
        encoding: "utf8"
      })
      expect(diagnosis).toContain("[ok] Node.js:")
      expect(diagnosis).toContain("[ok] SQLite:")
      expect(diagnosis).toContain("[ok] Git:")
      expect(diagnosis).toContain("[ok] Config:")
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

  test("init includes GitHub insights by default and will not overwrite config", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "repocrumbs-init-github-"))
    const configPath = path.join(directory, ".repocrumbs.jsonc")
    try {
      execFileSync(tsxPath, [
        cliPath, "init", configPath, "--repo", "owner/repo",
        "--start", "2026-01-01", "--end", "2026-03-31"
      ], { cwd: directory, stdio: "pipe" })
      const config = JSON.parse(await readFile(configPath, "utf8"))
      expect(config.report.insights.map((insight: { type: string }) => insight.type))
        .toEqual(["code-lifecycle", "code-hotspots", "pr-flow", "review-feedback"])
      expect(config.report.insights[2]).toMatchObject({ start: "2026-01-01", end: "2026-03-31" })

      let errorOutput = ""
      try {
        execFileSync(tsxPath, [cliPath, "init", configPath, "--repo", "owner/other"], {
          cwd: directory,
          stdio: "pipe"
        })
      } catch (error) {
        errorOutput = (error as { stderr?: Buffer }).stderr?.toString() ?? ""
      }
      expect(errorOutput).toContain("Use --force to replace it.")
      expect(JSON.parse(await readFile(configPath, "utf8")).repositories).toEqual(["github.com/owner/repo"])
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })
})
