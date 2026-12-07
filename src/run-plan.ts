import { analyzeCodeLifecycle } from "./insights/code-lifecycle/analyze.js"
import { analyzeCodeHotspots } from "./insights/code-hotspots/analyze.js"
import { analyzeCombinedPullRequestActivity, analyzePullRequestActivity } from "./insights/pr-activity/analyze.js"
import { analyzeCombinedPullRequestFlow, analyzePullRequestFlow } from "./insights/pr-flow/analyze.js"
import { analyzeCombinedReviewFeedback, analyzeReviewFeedback } from "./insights/review-feedback/analyze.js"
import { collectSource } from "./collection/source-registry.js"
import type { SourceCollectionServices } from "./collection/source-registry.js"
import type { RepoCrumbsConfig } from "./config.js"
import { insightDefinition, applyInsightOverrides } from "./insights/registry.js"
import type { InsightAnalysisServices } from "./insights/types.js"
import type { InsightSourceRequest, ReportInsight } from "./insights/types.js"
import { SqliteDataset } from "./dataset/sqlite.js"
import type { Dataset } from "./domain/history.js"
import { fetchPullRequestsGraphql } from "./github.js"
import { collectRepositoryGitHistory } from "./collection/remote-git.js"
import { repositoryIdentity } from "./domain/repository.js"

export type InsightResult = {
  repositories: Array<{ repository: string; result?: unknown; error?: string }>
  combined?: { repositories: string[]; excluded: string[]; result?: unknown }
}

export type ReportBundle = {
  generatedAt: string
  insights: Record<string, InsightResult>
  failed: boolean
}

export type RunOptions = {
  repositories?: string[]
  dataset?: string
  start?: string
  end?: string
  refresh?: boolean
  onProgress?: (event: RunProgressEvent) => void
}

export type RunProgressEvent =
  | { type: "repository"; repository: string; index: number; total: number }
  | { type: "collect"; repository: string; source: InsightSourceRequest["source"] }
  | { type: "analyze"; repository: string; insight: ReportInsight["type"] }

export type RunDependencies = SourceCollectionServices & InsightAnalysisServices & {
  openDataset(path: string, repository?: string): Promise<Dataset & { close(): void }>
}

const defaultDependencies: RunDependencies = {
  openDataset: (file, repository) => SqliteDataset.open(file, repository),
  collectGitHistory: (repository, datasetPath, dataset, options, checkoutPath, allowUnconfiguredLocalCheckout) =>
    collectRepositoryGitHistory(datasetPath, repository, dataset, options, checkoutPath, allowUnconfiguredLocalCheckout),
  fetchPullRequests: (repository, existing, onProgress) => fetchPullRequestsGraphql(repository, onProgress, existing),
  analyzeCode: analyzeCodeLifecycle,
  analyzePullRequests: analyzePullRequestActivity,
  analyzeCombinedPullRequests: analyzeCombinedPullRequestActivity,
  analyzePullRequestFlow,
  analyzeCombinedPullRequestFlow,
  analyzeReviewFeedback,
  analyzeCombinedReviewFeedback,
  analyzeCodeHotspots
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function sourceKey(source: InsightSourceRequest): string {
  return JSON.stringify(source)
}

export async function runPlan(
  config: RepoCrumbsConfig,
  options: RunOptions = {},
  dependencies: RunDependencies = defaultDependencies
): Promise<ReportBundle> {
  const repositories = options.repositories ?? config.repositories
  const insights = config.insights.map((insight) => applyInsightOverrides(insight, options))
  const datasetPath = options.dataset ?? config.dataset
  const dataset = await dependencies.openDataset(datasetPath, repositories.length === 1 ? repositories[0] : undefined)
  const analysisServices: InsightAnalysisServices = dependencies
  try {
    const reportInsights: Record<string, InsightResult> = {}
    let failed = false
    const outcomesByInsight = new Map<ReportInsight, InsightResult["repositories"]>(
      insights.map((insight) => [insight, []])
    )
    for (const [repositoryIndex, repositoryLocator] of repositories.entries()) {
      let identity: ReturnType<typeof repositoryIdentity> | undefined
      let scopedDataset: Dataset & { close(): void } = dataset
      let closeScopedDataset = false
      const collectionErrors = new Map<string, string>()
      try {
        identity = repositoryIdentity(repositoryLocator)
        options.onProgress?.({
          type: "repository",
          repository: identity.displayName,
          index: repositoryIndex + 1,
          total: repositories.length
        })
        if (repositories.length > 1) {
          scopedDataset = await dependencies.openDataset(datasetPath, repositoryLocator)
          closeScopedDataset = true
        }

        const requestedSources = new Map<string, InsightSourceRequest>()
        for (const insight of insights) {
          for (const source of insightDefinition(insight).requiredSources(insight)) {
            requestedSources.set(sourceKey(source), source)
          }
        }
        for (const [key, source] of requestedSources) {
          try {
            options.onProgress?.({
              type: "collect",
              repository: identity.displayName,
              source: source.source
            })
            await collectSource(source, {
              repository: identity,
              repositoryLocator,
              datasetPath,
              dataset: scopedDataset,
              refresh: options.refresh ?? false,
              checkoutPath: process.cwd(),
              allowUnconfiguredLocalCheckout: repositories.length === 1
            }, dependencies)
          } catch (error) {
            collectionErrors.set(key, errorMessage(error))
          }
        }

        for (const insight of insights) {
          const outcomes = outcomesByInsight.get(insight)!
          const sources = insightDefinition(insight).requiredSources(insight)
          const sourceError = sources
            .map((source) => collectionErrors.get(sourceKey(source)))
            .find((message): message is string => message !== undefined)
          try {
            if (sourceError) throw new Error(sourceError)
            const definition = insightDefinition(insight)
            options.onProgress?.({
              type: "analyze",
              repository: identity.displayName,
              insight: insight.type
            })
            outcomes.push({
              repository: identity.identity,
              result: await definition.analyze({
                dataset: scopedDataset,
                repository: identity,
                repositoryLocator,
                datasetPath,
                refresh: options.refresh ?? false
              }, insight, analysisServices)
            })
          } catch (error) {
            failed = true
            outcomes.push({
              repository: identity.identity,
              error: errorMessage(error)
            })
          }
        }
      } catch (error) {
        failed = true
        for (const outcomes of outcomesByInsight.values()) {
          outcomes.push({
            repository: identity?.identity ?? repositoryLocator,
            error: errorMessage(error)
          })
        }
      } finally {
        if (closeScopedDataset) scopedDataset.close()
      }
    }

    for (const insight of insights) {
      const definition = insightDefinition(insight)
      const outcomes = outcomesByInsight.get(insight)!
      const insightResult: InsightResult = { repositories: outcomes }
      if (definition.combine && definition.shouldCombine?.(insight)) {
        const included = outcomes.filter((outcome) => outcome.result !== undefined).map((outcome) => outcome.repository)
        const excluded = outcomes.filter((outcome) => outcome.error !== undefined).map((outcome) => outcome.repository)
        insightResult.combined = {
          repositories: included,
          excluded,
          ...(included.length
            ? {
                result: await definition.combine(
                  { dataset, datasetPath, refresh: options.refresh ?? false },
                  insight,
                  included.map((repo) => repositoryIdentity(repo).displayName),
                  analysisServices
                )
              }
            : {})
        }
      }
      reportInsights[insight.type] = insightResult
    }
    return { generatedAt: new Date().toISOString(), insights: reportInsights, failed }
  } finally {
    dataset.close()
  }
}
