# RepoCrumbs 🍞

RepoCrumbs is a local tool for exploring what happened in a software repository. It collects Git history and GitHub pull-request discussions into a reusable SQLite dataset, then runs analyses against those facts. Analyses produce JSON; supported results can also be rendered as standalone HTML.

## What it does

The tool separates collection from analysis: collect source data once, then ask different questions locally without repeatedly fetching GitHub data or walking the repository history.

Today it can:

- summarize when lines and TypeScript/JavaScript functions are first changed, how often functions are revised, and how long tracked identities survive;
- summarize daily pull-request and discussion activity;
- summarize PR creation-to-closure duration and open-PR age separately from production lead time;
- measure time to first human review and first human approval;
- identify frequently changed files and directories by change count and line churn;
- run reports across multiple repositories, with optional combined PR insights;
- save analysis results as JSON for people, scripts, and AI agents to inspect and build on;
- render composed, navigable HTML reports for selected insights.

It is still being developed. The data model, analysis definitions, and command-line interface may change. Treat the metrics as exploratory, especially code lifecycle: line and function identity tracking has known limitations, and a recorded change does not say why the code changed.

## When to use it

Use RepoCrumbs when you want to:

- explore code churn, change timing, or stability across parts of a repository;
- compare lifecycle summaries across introduction months or directories;
- keep collected facts locally and rerun analyses without another GitHub API fetch;
- give scripts or agents structured repository-analysis data to query, compare, summarize, or use in follow-up work;
- create portable JSON results or a report you can open offline.

The JSON output is a useful handoff to an agent: it can inspect measured repository history and produce follow-up summaries without collecting the same source data again. The output schema is still evolving, so agent integrations should not assume it is stable yet.

It is not a bug tracker or a source of definitive “time to fix” metrics. PR flow is not DORA production lead time; review timing and code hotspots are team-level investigation signals, not individual-performance scores. RepoCrumbs does not measure the full DORA, DevEx, or SPACE frameworks. It does not infer whether a change fixed a bug, and GitHub data cannot reconstruct deleted discussions or historical states that the API no longer exposes. See [Project Background](docs/PROJECT_BACKGROUND.md) and [Architecture](docs/ARCHITECTURE.md) for assumptions and limitations.

## Development status

This is an early-stage project under active development, not a stable analytics product. Expect rough edges and possible breaking changes. Current code-lifecycle results are best used to explore repository patterns and validate hypotheses, not as standalone performance or quality measures.

## Start here

- [Documentation site](https://jumace.github.io/repocrumbs/) — browsable project guides.
- [Get Started](docs/GET_STARTED.md) — install, collect, analyze, and render.
- [Project Background](docs/PROJECT_BACKGROUND.md) — the idea and goals.
- [Architecture](docs/ARCHITECTURE.md) — data flow, modules, and design decisions.
- [Glossary](docs/GLOSSARY.md) — project terms and metric definitions.
- [Future Metrics](docs/FUTURE-METRICS.md) — quick overview and detailed proposals for workflow and AI-impact measurement.
- [Testing](docs/TESTING.md) — run and extend tests.
- [Contributing](docs/CONTRIBUTE.md) — development workflow.
- [Deployment](docs/DEPLOYMENT.md) — packaging and runtime requirements.
- [Code of Conduct](docs/CODE_OF_CONDUCT.md).

Node.js 22.18+ or 23.6+ and pnpm 12.23.0 are required. The pnpm version is pinned in `package.json`; Node.js provides the built-in `node:sqlite` module and TypeScript type stripping for config modules.

To preview the documentation site locally, run `pnpm install` and `pnpm dev` from `docs-site/`.

Generated analysis JSON and HTML reports belong in `reports/`; Git ignores that directory. Local collection data belongs in `.repocrumbs/`, which is also ignored.

## Quick workflow

To create a reusable report plan and check local prerequisites:

```sh
pnpm run repocrumbs init --repo owner/repo
pnpm run repocrumbs doctor
pnpm run repocrumbs run
```

`init` can infer the repository from the current checkout's `origin`. It includes GitHub PR reports by default; pass `--local-only` for a Git-only plan. See [Get Started](docs/GET_STARTED.md) for GitHub authentication and plan options.

In a terminal, `run` shows progress and a readable summary. When piping output, it emits JSON; use `--json` or `--summary` to choose a format explicitly.

For a lower-level collect/analyze/render workflow:

```sh
pnpm run repocrumbs collect git \
  --repo /path/to/checkout \
  --dataset .repocrumbs/dataset.sqlite
pnpm run repocrumbs analyze code-lifecycle \
  --dataset .repocrumbs/dataset.sqlite \
  --output reports/code-lifecycle.json
pnpm run repocrumbs render code-lifecycle \
  --input reports/code-lifecycle.json \
  --output reports/code-lifecycle.html
```

See [Get Started](docs/GET_STARTED.md) for a checkout-free multi-repository GitHub PR report example and the full plan-driven workflow.

## Generate a PR activity report directly

Fetch GitHub data and write a standalone HTML report in one command:

```sh
pnpm run repocrumbs report github-pr-activity \
  --repo owner/repo \
  --start 2026-01-01 \
  --end 2026-08-21
```

For the reusable local dataset workflow, see [Get Started](docs/GET_STARTED.md).

## License

This project is available under the [MIT License](LICENSE).
