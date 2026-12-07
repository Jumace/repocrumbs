import { describe, expect, test, vi } from "vitest"

import type { RepoCrumbsConfig } from "../src/config.js"
import { MemoryDataset } from "../src/dataset/memory.js"
import type { Dataset } from "../src/domain/history.js"
import { runPlan } from "../src/run-plan.js"

describe("runPlan", () => {
  test("collects only the requested sources and emits one report bundle", async () => {
    const dataset = Object.assign(new MemoryDataset(), { close: vi.fn() })
    const collectGitHistory = vi.fn(async () => ({ commits: 1 }))
    const fetchPullRequests = vi.fn(async () => [])
    const analyzeCode = vi.fn(async () => ({ population: 4 }))
    const analyzePullRequests = vi.fn(async () => ({ points: [] }))
    const analyzeCombinedPullRequests = vi.fn(async () => ({ points: [] }))
    const analyzePullRequestFlow = vi.fn(async () => ({ completed: { count: 1 } }))
    const analyzeCombinedPullRequestFlow = vi.fn(async () => ({ completed: { count: 1 } }))
    const analyzeReviewFeedback = vi.fn(async () => ({ cohortCount: 1 }))
    const analyzeCombinedReviewFeedback = vi.fn(async () => ({ cohortCount: 1 }))
    const analyzeCodeHotspots = vi.fn(async () => ({ fileCount: 3 }))
    const progress: string[] = []
    const config: RepoCrumbsConfig = {
      configPath: "/tmp/repocrumbs.config.mts",
      repositories: ["owner/repo"],
      dataset: "/tmp/dataset.sqlite",
      insights: [
        { type: "code-lifecycle" },
        { type: "pr-activity", start: "2026-01-01", end: "2026-01-31", combine: true }
      ]
    }

    const result = await runPlan(config, {
      onProgress: (event) => {
        if (event.type === "repository") progress.push(`repository:${event.repository}`)
        else if (event.type === "collect") progress.push(`collect:${event.source}`)
        else progress.push(`analyze:${event.insight}`)
      }
    }, {
      openDataset: vi.fn(async () => dataset as Dataset & { close(): void }),
      collectGitHistory,
      fetchPullRequests,
      analyzeCode,
      analyzePullRequests,
      analyzeCombinedPullRequests,
      analyzePullRequestFlow,
      analyzeCombinedPullRequestFlow,
      analyzeReviewFeedback,
      analyzeCombinedReviewFeedback,
      analyzeCodeHotspots
    })

    expect(collectGitHistory).toHaveBeenCalledOnce()
    expect(fetchPullRequests).toHaveBeenCalledWith("owner/repo", [], expect.any(Function))
    expect(analyzeCode).toHaveBeenCalledOnce()
    expect(analyzePullRequests).toHaveBeenCalledWith(dataset, "owner/repo", "2026-01-01", "2026-01-31")
    expect(result.insights["code-lifecycle"].repositories).toEqual([
      { repository: "github.com/owner/repo", result: { population: 4 } }
    ])
    expect(result.insights["pr-activity"].combined).toEqual({
      repositories: ["github.com/owner/repo"],
      excluded: [],
      result: { points: [] }
    })
    expect(progress).toEqual([
      "repository:owner/repo",
      "collect:git-history",
      "collect:github-pull-requests",
      "analyze:code-lifecycle",
      "analyze:pr-activity"
    ])
    expect(dataset.close).toHaveBeenCalledOnce()
  })

  test("collects and analyzes code history in a separately scoped dataset for each repository", async () => {
    const defaultDataset = Object.assign(new MemoryDataset(), { close: vi.fn() })
    const repoDatasets = new Map([
      ["owner/one", Object.assign(new MemoryDataset(), { close: vi.fn() })],
      ["owner/two", Object.assign(new MemoryDataset(), { close: vi.fn() })]
    ])
    const config: RepoCrumbsConfig = {
      configPath: "/tmp/repocrumbs.config.mts",
      repositories: ["owner/one", "owner/two"],
      dataset: "/tmp/dataset.sqlite",
      insights: [{ type: "code-lifecycle" }]
    }
    const collectGitHistory = vi.fn(async () => ({ commits: 1 }))
    const analyzeCode = vi.fn(async () => ({ population: 1 }))
    const result = await runPlan(config, {}, {
      openDataset: vi.fn(async (_path, repository) => repository
        ? repoDatasets.get(repository)! as Dataset & { close(): void }
        : defaultDataset as Dataset & { close(): void }),
      collectGitHistory,
      fetchPullRequests: vi.fn(),
      analyzeCode,
      analyzePullRequests: vi.fn(),
      analyzeCombinedPullRequests: vi.fn(),
      analyzePullRequestFlow: vi.fn(),
      analyzeCombinedPullRequestFlow: vi.fn(),
      analyzeReviewFeedback: vi.fn(),
      analyzeCombinedReviewFeedback: vi.fn(),
      analyzeCodeHotspots: vi.fn()
    })
    expect(collectGitHistory).toHaveBeenCalledTimes(2)
    expect(analyzeCode).toHaveBeenCalledTimes(2)
    expect(result.insights["code-lifecycle"].repositories.map((item) => item.repository))
      .toEqual(["github.com/owner/one", "github.com/owner/two"])
    for (const dataset of repoDatasets.values()) expect(dataset.close).toHaveBeenCalledOnce()
  })

  test("continues group PR collection after failures and combines successful repositories", async () => {
    const dataset = Object.assign(new MemoryDataset(), { close: vi.fn() })
    const fetchPullRequests = vi.fn(async (repository: string) => {
      if (repository === "owner/two") throw new Error("API unavailable")
      return []
    })
    const config: RepoCrumbsConfig = {
      configPath: "/tmp/repocrumbs.config.mts",
      repositories: ["owner/one", "owner/two"],
      dataset: "/tmp/dataset.sqlite",
      insights: [{ type: "pr-activity", start: "2026-01-01", end: "2026-01-31", combine: true }]
    }
    const result = await runPlan(config, {}, {
      openDataset: vi.fn(async () => dataset as Dataset & { close(): void }),
      collectGitHistory: vi.fn(),
      fetchPullRequests,
      analyzeCode: vi.fn(),
      analyzePullRequests: vi.fn(async (_dataset, repository) => ({ repository })),
      analyzeCombinedPullRequests: vi.fn(async (_dataset, repositories) => ({ repositories })),
      analyzePullRequestFlow: vi.fn(),
      analyzeCombinedPullRequestFlow: vi.fn(),
      analyzeReviewFeedback: vi.fn(),
      analyzeCombinedReviewFeedback: vi.fn(),
      analyzeCodeHotspots: vi.fn()
    })

    expect(fetchPullRequests).toHaveBeenCalledTimes(2)
    expect(result.failed).toBe(true)
    expect(result.insights["pr-activity"].repositories).toEqual([
      { repository: "github.com/owner/one", result: { repository: "owner/one" } },
      { repository: "github.com/owner/two", error: "API unavailable" }
    ])
    expect(result.insights["pr-activity"].combined).toEqual({
      repositories: ["github.com/owner/one"],
      excluded: ["github.com/owner/two"],
      result: { repositories: ["owner/one"] }
    })
  })

  test("collects identical GitHub facts once for multiple PR insights", async () => {
    const dataset = Object.assign(new MemoryDataset(), { close: vi.fn() })
    const fetchPullRequests = vi.fn(async () => [])
    const config: RepoCrumbsConfig = {
      configPath: "/tmp/repocrumbs.config.mts",
      repositories: ["owner/repo"],
      dataset: "/tmp/dataset.sqlite",
      insights: [
        { type: "pr-activity", start: "2026-01-01", end: "2026-01-31" },
        { type: "pr-flow", start: "2026-01-01", end: "2026-01-31" }
      ]
    }
    const result = await runPlan(config, {}, {
      openDataset: vi.fn(async () => dataset as Dataset & { close(): void }),
      collectGitHistory: vi.fn(),
      fetchPullRequests,
      analyzeCode: vi.fn(),
      analyzePullRequests: vi.fn(async () => ({ points: [] })),
      analyzeCombinedPullRequests: vi.fn(async () => ({ points: [] })),
      analyzePullRequestFlow: vi.fn(async () => ({ completed: { count: 0 } })),
      analyzeCombinedPullRequestFlow: vi.fn(async () => ({ completed: { count: 0 } })),
      analyzeReviewFeedback: vi.fn(async () => ({ cohortCount: 1 })),
      analyzeCombinedReviewFeedback: vi.fn(async () => ({ cohortCount: 1 })),
      analyzeCodeHotspots: vi.fn()
    })
    expect(fetchPullRequests).toHaveBeenCalledOnce()
    expect(result.insights["pr-activity"].repositories[0].result).toEqual({ points: [] })
    expect(result.insights["pr-flow"].repositories[0].result).toEqual({ completed: { count: 0 } })
  })
})
