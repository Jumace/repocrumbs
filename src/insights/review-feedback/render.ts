import type {
  FirstHumanApprovalLatency,
  FirstHumanReviewLatency,
  ReviewFeedbackReport
} from "./analyze.js"
import { glossaryStyles, glossaryTerm } from "../../render/glossary.js"

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")
}

function days(value: number | null): string {
  return value === null ? "—" : `${Number(value.toFixed(2))} days`
}

function distribution(
  title: string,
  metric: FirstHumanReviewLatency | FirstHumanApprovalLatency,
  noResponseLabel: string
): string {
  return `<section><h2>${title}</h2><div class="cards">
    <article><span>${glossaryTerm("sample size", "PRs with response")}</span><strong>${metric.count}</strong></article>
    <article><span>${glossaryTerm("median", "Median")}</span><strong>${days(metric.median)}</strong></article>
    <article><span>${glossaryTerm("p75", "75th percentile")}</span><strong>${days(metric.p75)}</strong></article>
    <article><span>${glossaryTerm("p90", "90th percentile")}</span><strong>${days(metric.p90)}</strong></article>
    <article><span>${noResponseLabel}</span><strong>${"noReviewCount" in metric ? metric.noReviewCount : metric.noApprovalCount}</strong></article>
  </div></section>`
}

export function renderReviewFeedbackReport(data: ReviewFeedbackReport): string {
  const title = `RepoCrumbs: Review feedback for ${data.repository}`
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
    .muted, article span { color: #aab5c2; } .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: .75rem; margin: 1rem 0 2rem; }
    article { padding: 1rem; border: 1px solid #384452; border-radius: .75rem; background: #1b222b; }
    article span, article strong { display: block; } article strong { font-size: 1.3rem; margin-top: .35rem; }
    .notice { padding: 1rem; border-left: 3px solid #91c8ff; background: #171d25; color: #c5d0dc; }
    ${glossaryStyles}
  </style>
</head>
<body>
  <header><h1>Review feedback</h1><p class="muted">${escapeHtml(data.repository)} · PRs created ${escapeHtml(data.start)} through ${escapeHtml(data.end)} · as of ${escapeHtml(data.asOf)}</p></header>
  <p class="notice">Measures time from PR creation to the ${glossaryTerm("first human review")} and to the ${glossaryTerm("first human approval")}. Pending and dismissed reviews, bots, and self-reviews are excluded. These are review-feedback signals, not individual performance measures.</p>
  <p class="muted">Cohort: ${data.cohortCount} PRs. Missing review data: ${data.excluded.missingReviewData}; missing/invalid creation timestamps: ${data.excluded.missingCreatedAt}.</p>
  ${distribution("Time to first human review", data.firstHumanReview, "No human review by cutoff")}
  ${distribution("Time to first human approval", data.firstHumanApproval, "No approval by cutoff")}
</body>
</html>`
}
