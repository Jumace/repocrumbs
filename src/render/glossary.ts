const definitions = {
  cohort: "The set of pull requests selected by their creation dates within the report's inclusive date range.",
  "file-change event": "One recorded file/path change in a commit. A file can contribute multiple events across its history.",
  "first human review": "Elapsed time from pull-request creation to the first submitted review by a human other than the author. Pending, dismissed, and bot reviews do not count.",
  "first human approval": "Elapsed time from pull-request creation to the first qualifying human approval. Self-approvals, bots, pending reviews, and dismissed reviews do not count.",
  "open age": "Time from pull-request creation to the report's period-end cutoff for a pull request still open at that cutoff.",
  "p75": "75th percentile: 75% of measured observations are at or below this value. The remaining 25% are above it.",
  "p90": "90th percentile: 90% of measured observations are at or below this value. The remaining 10% are above it.",
  median: "The 50th percentile: half of measured observations are at or below this value and half are at or above it.",
  "PR flow": "Completed pull-request duration and age of pull requests still open at the period-end cutoff. It is not DORA production lead time.",
  "PR creation-date cohort": "Pull requests whose creation timestamps fall within the selected inclusive start and end dates. A pull request closed after the cutoff is counted as open at the cutoff.",
  "revision": "A later commit that changes a tracked line or function. A deletion counts as a change; intent is not inferred.",
  "surviving": "The tracked line or function identity is still present at the stated age without an observed removal.",
  "eligible": "Entities with enough observed history to have reached the full stated time window.",
  "sample size": "The number of records included in a distribution or rate. Interpret summary statistics in context of the measured count.",
  "completed PR duration": "Time from pull-request creation to closure for a PR closed by the report's period-end cutoff. PRs closed later are counted as open at the cutoff.",
  "changed-within rate": "The share of eligible tracked lines or functions that had an observed later change by the stated age. It is not a defect or fix rate.",
  "average revisions": "The average number of later changes observed for each tracked line or function. A deletion counts as a change; intent is not inferred.",
  "churn": "Added lines plus deleted lines across collected file changes. Directory totals include descendant paths and overlap.",
  "hotspot": "A file or directory with concentrated recorded changes. This is not a defect, risk, or individual-performance score.",
  "UTC day cutoff": "The inclusive daily boundary interpreted in Coordinated Universal Time (UTC)."
} as const

export type GlossaryTerm = keyof typeof definitions

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

export function glossaryTerm(term: GlossaryTerm, label: string = term): string {
  const definition = definitions[term]
  return `<abbr class="glossary-term" tabindex="0" title="${escapeHtml(definition)}" aria-label="${escapeHtml(`${label}: ${definition}`)}">${escapeHtml(label)}</abbr>`
}

export const glossaryStyles = `
  .glossary-term { position: relative; color: inherit; text-decoration: underline dotted #91c8ff 1px; text-underline-offset: .2em; cursor: help; }
  .glossary-term:focus-visible { outline: 2px solid #91c8ff; outline-offset: 3px; border-radius: 2px; }
`
