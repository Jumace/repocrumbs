import type { CodeLifecycleReport, LifecycleGroup, LifecycleMetrics } from "./analyze.js"
import { glossaryStyles, glossaryTerm } from "../../render/glossary.js"

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;")
}

function formatNumber(value: number | null, suffix = ""): string {
  return value === null || !Number.isFinite(value) ? "—" : `${Number(value.toFixed(2))}${suffix}`
}

function percent(rate: number | null): number | null {
  return rate !== null && Number.isFinite(rate) && rate >= 0 && rate <= 1 ? rate : null
}

function formatRate(rate: number | null): string {
  const validRate = percent(rate)
  return validRate === null ? "—" : `${Math.round(validRate * 100)}%`
}

function metricCard(label: string, value: string, note: string): string {
  return `<article class="card"><span>${label}</span><strong>${value}</strong><small>${note}</small></article>`
}

function rateBar(label: string, value: number | null, count: number, eligible: number, color: string): string {
  const validRate = percent(value)
  const width = validRate === null ? 0 : validRate * 100
  const shown = validRate === null ? "—" : `${Math.round(width)}%`
  const accessibleValue = validRate === null ? "not available" : shown
  const accessibleLabel = label.replace(/<[^>]*>/g, "")
  return `<div class="bar-row"><span class="bar-label">${label}</span><div class="bar-track" role="img" aria-label="${escapeHtml(accessibleLabel)}: ${accessibleValue}"><span class="bar-fill ${color}" style="width:${width}%"></span></div><strong>${shown}</strong><small>${formatNumber(count)}/${formatNumber(eligible)} ${glossaryTerm("eligible")}</small></div>`
}

function windowSection(metrics: LifecycleMetrics, windows: readonly number[]): string {
  const rows = windows.map((days) => {
    const key = String(days)
    const changed = metrics.changedWithinDays[key] ?? { eligible: 0, changed: 0, rate: null }
    const surviving = metrics.survivalDays[key] ?? { eligible: 0, surviving: 0, rate: null }
    return `<section class="window"><h4>${formatNumber(days)} days</h4>${rateBar(glossaryTerm("changed-within rate", "Changed"), changed.rate, changed.changed, changed.eligible, "changed")}${rateBar(glossaryTerm("surviving", "Surviving"), surviving.rate, surviving.surviving, surviving.eligible, "surviving")}</section>`
  }).join("")
  return `<div class="windows">${rows}</div>`
}

function revisionTable(metrics: LifecycleMetrics): string {
  return `<table><thead><tr><th>Later revisions</th><th>Entities</th></tr></thead><tbody>
    <tr><td>0</td><td>${formatNumber(metrics.revisionCounts["0"])}</td></tr>
    <tr><td>1</td><td>${formatNumber(metrics.revisionCounts["1"])}</td></tr>
    <tr><td>2</td><td>${formatNumber(metrics.revisionCounts["2"])}</td></tr>
    <tr><td>3+</td><td>${formatNumber(metrics.revisionCounts["3+"])}</td></tr>
  </tbody></table>`
}

function groupTable(groups: LifecycleGroup[]): string {
  const rows = groups.map(({ group, metrics }) => {
    const changed = metrics.changedWithinDays["30"]
    const survival = metrics.survivalDays["30"]
    return `<tr><th scope="row">${escapeHtml(group)}</th><td>${formatNumber(metrics.population)}</td><td>${formatNumber(metrics.timeToFirstChangeDays.median, " d")}</td><td>${formatNumber(metrics.averageRevisions)}</td><td>${formatRate(changed?.rate ?? null)} (${formatNumber(changed?.eligible ?? 0)})</td><td>${formatRate(survival?.rate ?? null)} (${formatNumber(survival?.eligible ?? 0)})</td></tr>`
  }).join("")
  return `<div class="table-scroll"><table><thead><tr><th>Group</th><th>Population</th><th>Median to first change</th><th>Avg. revisions</th><th>Changed ≤30d (eligible)</th><th>Surviving ≥30d (eligible)</th></tr></thead><tbody>${rows || `<tr><td colspan="6" class="empty">No entities in this breakdown.</td></tr>`}</tbody></table></div>`
}

function section(title: string, metrics: LifecycleMetrics, cohorts: LifecycleGroup[], directories: LifecycleGroup[], windows: readonly number[]): string {
  const median = formatNumber(metrics.timeToFirstChangeDays.median, " days")
  const p75 = formatNumber(metrics.timeToFirstChangeDays.p75, " days")
  const p90 = formatNumber(metrics.timeToFirstChangeDays.p90, " days")
  return `<section class="entity-section">
    <h2>${title}</h2>
    <div class="cards">
      ${metricCard("Entities observed", formatNumber(metrics.population), "introduced lines or functions")}
      ${metricCard(glossaryTerm("median", "Median time to first change"), median, `${glossaryTerm("p75")} ${p75} · ${glossaryTerm("p90")} ${p90}`)}
      ${metricCard(glossaryTerm("average revisions", "Average revisions"), formatNumber(metrics.averageRevisions), "later edits/removals per tracked entity")}
      ${metricCard("Changed entities", formatNumber(metrics.timeToFirstChangeDays.count), "entities with a recorded later change")}
    </div>
    <h3>Change and survival by age</h3>
    <p class="muted">Rates use only entities with enough observed history to reach the full window. A removal counts as a change and ends survival.</p>
    ${windowSection(metrics, windows)}
    <h3>Revision frequency</h3>
    ${revisionTable(metrics)}
    <details><summary>Break down by introduction month</summary>${groupTable(cohorts)}</details>
    <details><summary>Break down by directory</summary>${groupTable(directories)}</details>
  </section>`
}

export function renderCodeLifecycleReport(data: CodeLifecycleReport): string {
  const asOf = data.asOf ? escapeHtml(data.asOf) : "No commit history collected"
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>RepoCrumbs: Code lifecycle analysis</title>
  <style>
    :root { color-scheme: dark; font: 16px/1.55 Inter, ui-sans-serif, system-ui, sans-serif; background: #0c1118; color: #e8edf4; }
    * { box-sizing: border-box; } body { max-width: 1200px; margin: auto; padding: 32px 20px 64px; }
    h1 { margin: 0; font-size: clamp(2rem, 5vw, 3.4rem); letter-spacing: -.04em; } h2 { margin-top: 0; }
    h3 { margin: 1.8rem 0 .5rem; } h4 { margin: 0 0 .6rem; color: #b9c8d8; }
    .muted, small { color: #9baabc; } .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin: 22px 0; }
    .card, .window, details { background: #151d28; border: 1px solid #2b3949; border-radius: 10px; padding: 14px; }
    .card span, .card small { display: block; color: #a9b7c7; } .card strong { display: block; font-size: 1.5rem; margin: 4px 0; }
    .entity-section { margin: 2.5rem 0; padding-top: 1.4rem; border-top: 1px solid #2b3949; }
    .windows { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 10px; }
    .bar-row { display: grid; grid-template-columns: 76px minmax(45px, 1fr) 42px 82px; align-items: center; gap: 8px; margin: 8px 0; font-size: .85rem; }
    .bar-track { height: 12px; overflow: hidden; border-radius: 99px; background: #253242; }
    .bar-fill { display: block; height: 100%; min-width: 0; border-radius: inherit; } .bar-fill.changed { background: #f1b955; } .bar-fill.surviving { background: #61d4b6; }
    table { border-collapse: collapse; width: 100%; font-size: .9rem; } th, td { padding: 9px 10px; text-align: right; border-bottom: 1px solid #2b3949; }
    th:first-child, td:first-child { text-align: left; } .table-scroll { overflow-x: auto; margin-top: 12px; }
    details { margin: 12px 0; } summary { cursor: pointer; font-weight: 650; } details table { margin-top: 12px; min-width: 760px; }
    .empty { text-align: center !important; color: #9baabc; } footer { color: #9baabc; border-top: 1px solid #2b3949; margin-top: 3rem; padding-top: 1rem; }
    ${glossaryStyles}
  </style>
</head>
<body>
  <header><h1>Code lifecycle</h1><p class="muted">Repository history through ${asOf}. Change events are observations, not inferred fixes.</p></header>
  ${section("Lines", data.lines.overall, data.lines.byIntroductionMonth, data.lines.byDirectory, data.windowsDays)}
  ${section("Functions", data.functions.overall, data.functions.byIntroductionMonth, data.functions.byDirectory, data.windowsDays)}
  <footer>Generated by RepoCrumbs from code-lifecycle JSON · “Surviving” means the tracked identity has not been removed by that age.</footer>
</body>
</html>`
}
