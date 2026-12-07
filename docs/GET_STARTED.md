# Get Started

## Requirements

- Node.js 22.18+ or 23.6+ (`node:sqlite` and native TypeScript config loading are used).
- pnpm 12.23.0 (the project pins this version in `package.json`).
- Git installed and available on `PATH` for local collection.
- GitHub CLI (`gh`) authenticated with `gh auth login` for GitHub collection.

## Install

Install the published CLI globally with:

```sh
npm install --global repocrumbs
```

To develop from a source checkout, install pnpm using the [official instructions](https://pnpm.io/installation), selecting version 12.23.0, then install the locked dependencies:

```sh
pnpm install --frozen-lockfile
```

Create a starter plan from the current checkout's `origin` (or pass `--repo OWNER/REPO`), then validate the local setup:

```sh
pnpm run repocrumbs init
pnpm run repocrumbs doctor
```

The generated plan includes code-lifecycle, code-hotspot, PR-flow, and review-feedback reports. GitHub-backed reports use the last 90 days by default and require `gh auth login`. Pass `--start` and `--end` to choose a different range. Use `--local-only` to create a Git-only plan. `init` will not overwrite an existing config unless `--force` is passed.

## Run a saved report plan

Authenticate with GitHub CLI once:

```sh
gh auth login
```

Create `repocrumbs.config.mts` in the directory where you want to run RepoCrumbs. The `.mts` extension makes it an ESM module even in repositories configured for CommonJS. It exports a typed config module, so you can compute values as needed. RepoCrumbs collects the required source data and writes one JSON bundle; HTML is optional. For a multi-repository GitHub report:

```ts
import type { RepoCrumbsConfigFile } from "repocrumbs/config"

const config: RepoCrumbsConfigFile = {
  "repositories": [
    "owner/repo-one",
    "owner/repo-two"
  ],
  "dataset": ".repocrumbs/dataset.sqlite",
  "report": {
    "insights": [
      { "type": "pr-activity", "start": "2020-01-01", "end": "2026-12-05", "combine": true }
    ],
    "outputs": {
      "json": "reports/summary.json",
      "html": "reports/summary.html"
    }
  }
}

export default config
```

Run it from the repository checkout:

```sh
pnpm run repocrumbs run
```

The configured repositories can be public or private repositories your `gh` account can access. GitHub PR reports are checkout-free: list each repository as `OWNER/REPO`; you do not need to clone them. `combine: true` adds pooled activity across repositories that collected successfully, while preserving each repository's individual result.

The standalone HTML bundle has tabs for each selected insight and, within an insight, tabs for the combined result and individual repositories. The tabs support keyboard navigation. In PR activity reports, the daily data table is collapsed until requested so long date ranges do not dominate the page.

### Add PR flow and code hotspots

Insights can share a report plan. For example, this plan reports PR flow for the selected date range and code hotspots from the latest 100 commits on each repository's default branch:

```ts
import type { RepoCrumbsConfigFile } from "repocrumbs/config"

const config: RepoCrumbsConfigFile = {
  "repositories": ["owner/repo-one", "owner/repo-two"],
  "dataset": ".repocrumbs/dataset.sqlite",
  "report": {
    "insights": [
      { "type": "pr-flow", "start": "2022-01-01", "end": "2026-12-05", "combine": true },
      { "type": "review-feedback", "start": "2022-01-01", "end": "2026-12-05", "combine": true },
      { "type": "code-hotspots", "branches": "default", "limit": 100 }
    ],
    "outputs": {
      "json": "reports/engineering-signals.json",
      "html": "reports/engineering-signals.html"
    }
  }
}

export default config
```

`pr-flow` uses pull requests created within the inclusive date range. It reports completed creation-to-closure duration and the age of PRs still open at the period-end cutoff as separate distributions. The cutoff is the end date at 23:59:59.999 UTC, or the current time if the end date is in the future. `combine: true` adds a pooled distribution across repositories.

`review-feedback` uses the same PR creation-date cohort. It reports elapsed time to the first submitted review by a human other than the PR author, and to the first human approval. Pending or dismissed reviews, bots, and self-reviews do not count. Older collected PR records are refreshed to add review data when needed. PRs with no qualifying response by the cutoff are counted separately from PRs with a measured latency.

`code-hotspots` ranks files and directories by change count, then line churn. Its `branches` and `limit` options use the same rules as `code-lifecycle`: omitted branches select remote-advertised `HEAD`, and the limit caps ancestry per selected branch. A hotspot indicates where changes are concentrated; it does not indicate defects, risk, or individual performance.

`repocrumbs.config.mts` is discovered in the current directory; pass `--config path/to/file.mts` to select another module. `.ts`, `.js`, and `.mjs` modules can also be selected explicitly when their module syntax matches the project settings. Config paths are relative to the config file. Config modules execute code, so only load files you trust. Node's native type stripping does not type-check config files; use your editor or run `tsc` if you want explicit type checking. CLI options override the config, for example `--repo owner/other-repo`, `--dataset path/to/data.sqlite`, `--start YYYY-MM-DD`, `--end YYYY-MM-DD`, `--json-output path.json`, and `--html-output path.html`. Repeated `--repo` values replace the configured repository list. `run` continues after a repository-level collection error, includes that error in the JSON bundle, and exits with status 1 if any repository or insight failed; inspect the bundle for partial results. A repository with no matching PR activity is different from a collection error and produces zero activity for the selected date range.

For editor type checking, install RepoCrumbs in the project as well as installing the CLI globally:

```sh
npm install --save-dev repocrumbs
```

In an interactive terminal, `run` shows collection/analysis progress on stderr and prints a readable result summary. When stdout is piped or redirected, it emits the JSON bundle there unless a JSON output path is configured. Use `--json` to force JSON to stdout, or `--summary` to force the human-readable summary.

`run` also supports Git-history collection across repositories. For `code-lifecycle` and `code-hotspots`, `branches` may be `"default"`, `"all"`, or a list of branch names; omitted `branches` uses remote-advertised `HEAD`. An optional positive `limit` caps ancestry per selected branch; omitted means full history. When no matching local checkout is available, Git objects are fetched into a rebuildable cache beside the SQLite dataset. Git uses configured credential helpers or the SSH agent; do not put credentials in config. Lower-level `collect`, `analyze`, and `render` commands remain available.

### Verified multi-repository example

The following public repositories were tested together with `pr-activity`: `Jumace/workshop` and `Jumace/CheatSheetGenerator`. The latter has been inactive for several years; it still produced a successful zero-activity result for the selected range, while the active repository's result and combined report were generated normally. Substitute repositories your GitHub account can access:

```ts
import type { RepoCrumbsConfigFile } from "repocrumbs/config"

const config: RepoCrumbsConfigFile = {
  "repositories": ["Jumace/workshop", "Jumace/CheatSheetGenerator"],
  "dataset": ".repocrumbs/dataset.sqlite",
  "report": {
    "insights": [
      { "type": "pr-activity", "start": "2020-01-01", "end": "2026-12-05", "combine": true }
    ],
    "outputs": {
      "json": "reports/group-summary.json",
      "html": "reports/group-summary.html"
    }
  }
}

export default config
```

## Collect local Git history

```sh
pnpm run repocrumbs collect git \
  --repo /path/to/checkout \
  --dataset .repocrumbs/dataset.sqlite
```

This stores commits, file changes, diff hunks, and file snapshots in SQLite. Collection skips commits already stored in the dataset. Ensure the checkout has the branches and history you intend to analyze; shallow clones and missing refs result in incomplete collection.

## Collect pull requests and discussions

Authenticate once with GitHub CLI:

```sh
gh auth login
pnpm run repocrumbs collect github \
  --repo owner/repo \
  --dataset .repocrumbs/dataset.sqlite
```

Pass `--refresh` to replace previously collected GitHub data:

```sh
pnpm run repocrumbs collect github \
  --repo owner/repo \
  --dataset .repocrumbs/dataset.sqlite \
  --refresh
```

## Run analyses

Analysis results are JSON. By default, JSON is written to stdout; `--output` saves it to a file.

```sh
pnpm run repocrumbs analyze code-lifecycle \
  --dataset .repocrumbs/dataset.sqlite \
  --output reports/code-lifecycle.json

pnpm run repocrumbs analyze pr-activity \
  --dataset .repocrumbs/dataset.sqlite \
  --repo owner/repo \
  --start 2026-01-01 \
  --end 2026-08-21 \
  --output reports/pr-activity.json
```

`pr-activity` requires a repository and inclusive UTC date range. It reads previously collected GitHub data from the dataset and does not fetch GitHub itself.

`code-lifecycle` summarizes lines and TypeScript/JavaScript functions separately. It reports change latency percentiles, changed-within rates, survival, revision-count buckets, and breakdowns by introduction month and directory. The denominators for fixed-day windows include only entities old enough to have reached that observation window.

## Render analysis JSON as HTML

Rendering is a separate step and reads the analysis JSON file:

```sh
pnpm run repocrumbs render pr-activity \
  --input reports/pr-activity.json \
  --output reports/pr-activity.html

pnpm run repocrumbs render code-lifecycle \
  --input reports/code-lifecycle.json \
  --output reports/code-lifecycle.html
```

Open the generated self-contained HTML file in a browser. PR activity includes an interactive chart, date range controls, series toggles, summary values, and a daily table. Code lifecycle includes summary cards, change/survival bars, revision-frequency tables, and expandable cohort/directory breakdowns.

Generated analysis JSON and HTML examples use `reports/`, which is ignored by Git. The default dataset location, `.repocrumbs/`, is also ignored because it contains local collection data.

## Generate a PR activity report directly

This command fetches/caches GitHub data and directly writes HTML:

```sh
pnpm run repocrumbs report github-pr-activity \
  --repo owner/repo \
  --start 2026-01-01 \
  --end 2026-08-21
```

Use the collect/analyze/render workflow when you want a reusable dataset, JSON analysis output, or a separate render step.
