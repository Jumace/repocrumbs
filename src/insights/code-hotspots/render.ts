import type { CodeHotspotsReport, Hotspot } from "./analyze.js"
import { glossaryStyles, glossaryTerm } from "../../render/glossary.js"

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;")
}

function hotspotTable(title: string, entries: Hotspot[]): string {
  const rows = entries.map((item) =>
    `<tr><th scope="row">${escapeHtml(item.path)}</th><td>${item.changes}</td><td>${item.additions}</td><td>${item.deletions}</td><td>${item.churn}</td></tr>`
  ).join("")
  return `<section><h2>${title}</h2><div class="table-wrap"><table><thead><tr><th scope="col">Path</th><th scope="col">Changes</th><th scope="col">Added lines</th><th scope="col">Deleted lines</th><th scope="col">Churn</th></tr></thead><tbody>${rows || `<tr><td class="empty" colspan="5">No file changes were collected.</td></tr>`}</tbody></table></div></section>`
}

export function renderCodeHotspotsReport(data: CodeHotspotsReport): string {
  const title = `RepoCrumbs: Code hotspots for ${data.repository}`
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
    .muted, small { color: #aab5c2; } .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: .75rem; margin: 1rem 0 2rem; }
    .card { padding: 1rem; border: 1px solid #384452; border-radius: .75rem; background: #1b222b; }
    .card span, .card strong { display: block; } .card strong { font-size: 1.35rem; margin-top: .35rem; }
    section { margin-top: 2rem; } .table-wrap { overflow-x: auto; border: 1px solid #384452; border-radius: .75rem; }
    table { width: 100%; border-collapse: collapse; min-width: 640px; } th, td { padding: .7rem .8rem; border-bottom: 1px solid #303b47; text-align: right; }
    th:first-child, td:first-child { text-align: left; } thead { background: #1b222b; } tbody tr:last-child > * { border-bottom: 0; }
     .empty { color: #aab5c2; text-align: center; } .notice { padding: 1rem; border-left: 3px solid #91c8ff; background: #171d25; color: #c5d0dc; }
     ${glossaryStyles}
  </style>
</head>
<body>
  <header><h1>Code hotspots</h1><p class="muted">${escapeHtml(data.repository)} · history through ${escapeHtml(data.asOf ?? "no collected commits")}</p></header>
  <p class="notice">${glossaryTerm("hotspot", "Hotspots")} show where collected file changes are concentrated; they are not defect, risk, or individual-performance scores. ${glossaryTerm("churn", "Churn")} is added plus deleted lines. Directory rows include changes from all descendant paths, so directory totals overlap.</p>
  <div class="cards">
    <article class="card"><span>Commits with file changes</span><strong>${data.commitCount}</strong></article>
    <article class="card"><span>Changed files</span><strong>${data.fileCount}</strong></article>
    <article class="card"><span>${glossaryTerm("file-change event", "File-change events")}</span><strong>${data.fileChangeCount}</strong></article>
    <article class="card"><span>Added / deleted lines</span><strong>${data.totalAdditions} / ${data.totalDeletions}</strong></article>
    <article class="card"><span>Total churn</span><strong>${data.totalChurn}</strong></article>
  </div>
  ${hotspotTable("Most frequently changed files", data.topFiles)}
  ${hotspotTable("Most frequently changed directories", data.topDirectories)}
  <p class="muted">Shows up to 20 files and directories, ranked by change count then churn. Renamed files are represented by the path recorded on each change, so a rename can split history across paths.</p>
</body>
</html>`
}
