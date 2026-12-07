import type { ReportBundle } from "../run-plan.js"

const insightNames: Record<string, string> = {
  "code-lifecycle": "Code lifecycle",
  "code-hotspots": "Code hotspots",
  "pr-activity": "PR activity",
  "pr-flow": "PR flow",
  "review-feedback": "Review feedback"
}

export function renderRunSummary(
  bundle: ReportBundle,
  outputs: { json?: string; html?: string } = {}
): string {
  const repositoryNames = new Set<string>()
  const failures: string[] = []
  const insightLines = Object.entries(bundle.insights).map(([type, insight]) => {
    let succeeded = 0
    let failed = 0
    for (const outcome of insight.repositories) {
      repositoryNames.add(outcome.repository)
      if (outcome.error) {
        failed += 1
        failures.push(`  - ${insightNames[type] ?? type} · ${outcome.repository}: ${outcome.error}`)
      } else if (outcome.result !== undefined) {
        succeeded += 1
      }
    }
    return `  ${insightNames[type] ?? type}: ${succeeded} succeeded, ${failed} failed`
  })

  const lines = [
    bundle.failed ? "RepoCrumbs report completed with errors" : "RepoCrumbs report complete",
    `${repositoryNames.size} repositories · ${insightLines.length} insights`,
    "",
    "Results:",
    ...insightLines
  ]
  if (failures.length) lines.push("", "Failures:", ...failures)
  if (outputs.json || outputs.html) {
    lines.push("", "Reports:")
    if (outputs.json) lines.push(`  JSON: ${outputs.json}`)
    if (outputs.html) lines.push(`  HTML: ${outputs.html}`)
  } else {
    lines.push("", "No JSON or HTML output path is configured.")
  }
  return `${lines.join("\n")}\n`
}
