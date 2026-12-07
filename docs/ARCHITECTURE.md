# Architecture

RepoCrumbs is organized around user-facing insights. Each insight declares its configuration, required source facts, analysis, and rendering; shared collectors and the local dataset remain infrastructure used by multiple insights.

## Content

- [Overall Structure](#overall-structure)
- [Data Flow](#data-flow)
- [Modules and Seams](#modules-and-seams)
- [Dataset and Data Model](#dataset-and-data-model)
- [Analyses](#analyses)
- [Technical Decisions](#technical-decisions)
- [Current Limitations](#current-limitations)
- [Extension Guide](#extension-guide)

## Overall Structure

```text
Plan-driven: CLI -> insight source requirements -> collectors -> SQLite -> analyses -> JSON -> optional HTML
Direct PR report: CLI -> GitHub GraphQL/cache -> aggregation -> standalone HTML
```

The diagram below follows both execution paths. Select a step to focus its nodes; use the step list and controls to explore it without relying on the diagram alone.

<!-- architecture-walkthrough -->

The responsibilities are deliberately distinct:

1. **Collectors** obtain and normalize facts from Git or GitHub.
2. **Dataset** persists and retrieves normalized facts locally.
3. **Analyses** compute answers from the dataset without doing source I/O.
4. **Renderers** consume saved analysis results and present them to people.
5. **CLI** composes these modules and handles user options and output paths.

## Data Flow

### Local Git

`collect git` walks commits reachable from refs in the supplied checkout. It persists commit metadata and per-file change records, including zero-context diff hunks and old/new file snapshots. Existing commits are skipped on later collection.

### GitHub

`collect github` fetches pull requests and available issue/review comments through the authenticated `gh` CLI and stores the resulting records in the dataset. `--refresh` replaces the stored snapshot for that GitHub repository.

### Analysis and rendering

`analyze` reads dataset records and emits JSON. It does not fetch from GitHub. The report-plan renderer composes the selected insight renderers into one standalone HTML file. This split means a renderer can be rerun or replaced without recollecting facts or recomputing the analysis.

## Modules and Seams

| Module | Responsibility |
| --- | --- |
| `src/collection/git.ts` | Read Git commit metadata, diffs, and file snapshots. |
| `src/collection/remote-git.ts` | Fetch selected remote refs into dataset-scoped bare mirrors. |
| `src/github.ts` | GitHub CLI/API retrieval and response normalization. |
| `src/dataset/sqlite.ts` | SQLite persistence behind the `Dataset` interface. |
| `src/dataset/memory.ts` | In-memory `Dataset` adapter for tests. |
| `src/domain/history.ts` | Shared domain records and the dataset interface. |
| `src/domain/repository.ts` | Normalize host-qualified repository identities independently of local paths. |
| `src/history/line-tracker.ts` | Internally track line identities and lifecycle facts from collected diffs. |
| `src/history/function-tracker.ts` | Internally track function identities and lifecycle facts from snapshots. |
| `src/insights/code-lifecycle/` | Configure, analyze, and render code-lifecycle results. |
| `src/insights/code-hotspots/` | Configure, analyze, and render changed-file and directory rankings. |
| `src/insights/pr-activity/` | Configure, analyze, and render PR activity results. |
| `src/insights/pr-flow/` | Configure, analyze, and render PR duration and open-age summaries. |
| `src/insights/review-feedback/` | Configure, analyze, and render first-human-review and first-approval latency. |
| `src/repo-cli.ts` | Unified collection, analysis, and render commands. |
| `src/config.ts` | Discover, load, and validate executable TypeScript/JavaScript config modules. |
| `src/run-plan.ts` | Select required collectors/analyses and assemble a multi-insight report bundle. |
| `src/insights/` | Insight definitions, config parsing, source requirements, analysis and HTML rendering. |
| `src/collection/source-registry.ts` | Shared source acquisition selected by insight requirements. |
| `src/github-report-command.ts` | Direct GitHub PR activity report subcommand. |

An interface is useful where behavior varies: Git versus GitHub sources, SQLite versus an in-memory dataset, and JSON versus HTML output. Keep internal helpers private until a second real adapter or caller justifies widening an interface.

## Dataset and Data Model

The SQLite file stores:

- repository identities, normalized host/namespace/name, and display names;
- commits, parent SHAs, author/committer timestamps, and messages, keyed by repository plus SHA;
- file changes, paths, statuses, counts, diff hunks, and content snapshots, keyed by repository and commit;
- GitHub pull request records and available comments, keyed by repository, plus source completeness.

One SQLite file supports both single- and multi-repository use; every Git fact is repository-scoped. Existing unversioned datasets migrate in place when opened with an explicit repository identity. Migration uses `PRAGMA user_version` and a transaction; ambiguous Git history is not assigned to a guessed repository. The dataset is local and reusable, but is not a historical mirror of every remote state. Git facts are limited to history available in the checkout; GitHub facts are limited to data currently available from the API.

Schema changes should be backward-compatible where practical and performed during dataset open. The SQLite adapter owns storage details; analysis code should use the `Dataset` interface rather than SQL.

## Analyses

### `code-lifecycle`

The user-facing code-history analysis. It summarizes lines and functions separately, so their different identity rules do not get mixed into one population. For both groups it reports population, time-to-first-change median/p75/p90, changed-within 1/7/30/90-day rates, survival at those ages, revision-count buckets, and average revisions.

It also groups results by introduction month and directory. Fixed-window metrics use only entities old enough to have been observed for the full window; the output includes the eligible count and rate for each window. This avoids treating recently introduced entities as if they had remained unchanged for 90 days. “Changed within” includes the first edit or removal. “Surviving” means the tracked identity has not been removed by that age.

The line and function trackers are implementation modules, not the primary CLI analyses. Line identities are derived from diff hunks; function identities use TypeScript/JavaScript path, declaration kind, and name. A deletion is counted as a change. The analysis does not classify changes as fixes or infer intent.

Lines are replaced as identities when a diff removes and adds a line, so their revision count is generally zero or one. Functions can persist through multiple body/signature revisions and therefore provide a more informative revision-frequency distribution.

### `pr-activity`

Aggregates daily PR creation, open PR count, comments on open PRs, and new comments, including bot breakdowns. The result follows the `ReportData` JSON shape used by the HTML renderer.

### `pr-flow`

Selects PRs by creation date using an inclusive date range. For each PR, closure is `closedAt` (falling back to `mergedAt`); completed duration is creation-to-closure. PRs still open at the end-of-range cutoff, including those closed after it, contribute to a separate open-age distribution. The cutoff is the end date at 23:59:59.999 UTC, capped at the current time. Each distribution reports count, median, p75, and p90 in days. Missing or invalid timestamps and negative durations are excluded and counted.

This is a PR lifecycle measure, not DORA change lead time: RepoCrumbs does not connect a commit to its successful production deployment.

### `review-feedback`

Uses submitted GitHub PR reviews for the same inclusive creation-date cohort. It reports creation-to-first-human-review and creation-to-first-human-approval latency, along with cohort PRs without a qualifying response by the cutoff. Reviews from the PR author and bots, plus pending and dismissed reviews, are ignored. Collection stores review timestamp, state, author login, and bot status with each PR. Existing PR snapshots without this review data are refreshed during collection even if their `updatedAt` timestamp is unchanged.

### `code-hotspots`

Ranks changed paths by file-change event count, then by churn (added plus deleted lines), and reports the top 20 files and directories. Directories aggregate all descendant paths, so directory totals overlap. Results use only Git history collected for the selected branches and commit limit; they show change concentration rather than defects, risk, or individual productivity.

`run` reads `repocrumbs.config.mts`, collects only the sources required by its requested insights, and emits one JSON report bundle with optional HTML. Group runs continue after per-repository failures and report errors; combined metrics include only successful repositories when requested. Code history is read from a matching local checkout when available, otherwise Git fetches selected branches into a dataset-scoped bare mirror. The standalone HTML bundle composes each insight's independent renderer in accessible insight and repository tabs.

## Technical Decisions

- **TypeScript and Node.js:** leverage the existing codebase and type checking.
- **SQLite (`node:sqlite`):** provide durable local, queryable storage without an external database server or runtime database dependency.
- **JSON analysis results:** keep results portable, inspectable, and usable by scripts.
- **Standalone HTML rendering:** keep the report easy to share and usable offline.
- **GitHub CLI (`gh`):** reuse its authentication and API access rather than introducing token handling.

## Current Limitations

- A checkout may be shallow or omit refs; collection cannot infer missing history.
- GitHub collection reflects available API data, not exact historic snapshots; deleted comments or reviews cannot be recovered.
- Normal GitHub collection reuses PR snapshots when `updatedAt` is unchanged and refreshes changed PRs. Completed PR snapshots are saved as progress; failed collections are marked incomplete and must be resumed before analysis.
- Remote Git history excludes tags. The default branch must be advertised by remote `HEAD` unless explicit branch names are configured. Omitted history limits fetch full branch ancestry.
- Line identity across large rewrites or refactors is uncertain, and line revision counts are limited by replacement semantics.
- Function identity is based on path, declaration kind, and name.
- “Changed” is not equivalent to “fixed.” The tool reports timing and frequency only; it does not infer intent.
- Insights reuse identical source requests within a repository during a run, so selecting multiple insights that need Git history or GitHub PR data does not trigger duplicate collection in that run.
- These repository signals do not provide full DORA, DevEx, or SPACE measurement. Deployment, incident, and developer-experience data are not collected.
- Generated report files should be written under `reports/`, which Git ignores.

## Extension Guide

### Add a collector

Normalize source data into records in `src/domain/history.ts`, expose persistence through `Dataset`, and keep source-specific transport details inside the collector. Add tests at the collector/dataset interfaces.

### Add an insight

Create `src/insights/<name>/` with config parsing, a definition, analysis, and rendering. The definition lists required sources and delegates acquisition to shared source adapters. Keep analysis functions pure with respect to source I/O and return serializable results; make rendering consume that saved result shape and escape untrusted HTML values. Register the definition in `src/insights/registry.ts`, then add tests for config, analysis, rendering, and run-plan source selection.
