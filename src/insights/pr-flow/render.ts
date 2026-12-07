import type { PullRequestFlowReport } from "./analyze.js"
import { glossaryStyles, glossaryTerm } from "../../render/glossary.js"

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")
}

function formatDays(value: number | null): string {
  return value === null || !Number.isFinite(value) ? "—" : `${Number(value.toFixed(2))} days`
}

function distributionCards(
  title: string,
  values: PullRequestFlowReport["completed"]
): string {
  return `<section><h2>${title}</h2><div class="cards">
    <article><span>${glossaryTerm("sample size", "PRs measured")}</span><strong>${values.count}</strong></article>
    <article><span>${glossaryTerm("median", "Median")}</span><strong>${formatDays(values.median)}</strong></article>
    <article><span>${glossaryTerm("p75", "75th percentile")}</span><strong>${formatDays(values.p75)}</strong></article>
    <article><span>${glossaryTerm("p90", "90th percentile")}</span><strong>${formatDays(values.p90)}</strong></article>
  </div></section>`
}

export function renderPullRequestFlowReport(data: PullRequestFlowReport): string {
  const title = `RepoCrumbs: PR flow for ${data.repository}`
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <title>${escapeHtml(title)}</title>
  <style>
    :root { color-scheme: dark; font: 16px/1.55 Inter, ui-sans-serif, system-ui, sans-serif; background: #101318; color: #edf1f5; }
    * { box-sizing: border-box; } body { max-width: 1100px; margin: auto; padding: clamp(1rem, 3vw, 2rem); }
    h1 { font-size: clamp(1.8rem, 4vw, 2.8rem); letter-spacing: -.035em; }
    h2 { margin-bottom: .5rem; } .muted, small, article span { color: #aab5c2; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: .75rem; margin: 1rem 0 2rem; }
    article { padding: 1rem; border: 1px solid #384452; border-radius: .75rem; background: #1b222b; }
    article span, article strong { display: block; } article strong { font-size: 1.35rem; margin-top: .35rem; }
    .notice { padding: 1rem; border-left: 3px solid #91c8ff; background: #171d25; color: #c5d0dc; }
    .excluded { margin-top: 1.5rem; padding-top: 1rem; border-top: 1px solid #384452; }
    ${glossaryStyles}
  </style>
</head>
<body>
  <header>
    <h1>PR flow</h1>
    <p class="muted">${escapeHtml(data.repository)} · PRs created ${escapeHtml(data.start)} through ${escapeHtml(data.end)} · measured as of ${escapeHtml(data.asOf)}</p>
  </header>
  <p class="notice">Completed duration is creation-to-closure for PRs in this ${glossaryTerm("PR creation-date cohort", "creation-date cohort")} that were closed by the period end. ${glossaryTerm("open age", "Open age")} is measured at period end; PRs closed after the period end are treated as open at that cutoff. This is ${glossaryTerm("PR flow")}, not DORA production lead time.</p>
  ${distributionCards(glossaryTerm("completed PR duration", "Completed PR duration"), data.completed)}
  <section>
    <h2>Open at period end</h2>
    <p class="muted">${data.openAtEnd.count} PR${data.openAtEnd.count === 1 ? "" : "s"} in the cohort were still open at the cutoff.</p>
    ${distributionCards(glossaryTerm("open age", "Age of open PRs"), data.openAtEnd.ageDays)}
  </section>
  <p class="excluded">Cohort size: ${data.cohortCount}. Excluded records — missing/invalid creation timestamp: ${data.excluded.missingCreatedAt}; invalid closure timestamp: ${data.excluded.invalidClosureTimestamp}; invalid duration: ${data.excluded.invalidDuration}.</p>
</body>
</html>`
}
