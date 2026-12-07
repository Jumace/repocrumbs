import { describe, expect, test } from "vitest"

import { glossaryTerm } from "../src/render/glossary.js"
import { renderCodeLifecycleReport } from "../src/insights/code-lifecycle/render.js"
import type { CodeLifecycleReport, LifecycleMetrics } from "../src/insights/code-lifecycle/analyze.js"

const metrics: LifecycleMetrics = {
  population: 1,
  timeToFirstChangeDays: { count: 1, median: 2, p75: 2, p90: 2 },
  changedWithinDays: { "30": { eligible: 1, changed: 1, rate: 1 } },
  survivalDays: { "30": { eligible: 1, surviving: 0, rate: 0 } },
  revisionCounts: { "0": 0, "1": 1, "2": 0, "3+": 0 },
  averageRevisions: 1
}

const lifecycle: CodeLifecycleReport = {
  asOf: "2026-01-01T00:00:00.000Z",
  windowsDays: [30],
  lines: { overall: metrics, byIntroductionMonth: [], byDirectory: [] },
  functions: { overall: metrics, byIntroductionMonth: [], byDirectory: [] }
}

describe("rendered glossary tooltips", () => {
  test("renders definitions as escaped, keyboard-focusable tooltip content", () => {
    const term = glossaryTerm("p75", "75th percentile")

    expect(term).toContain('class="glossary-term" tabindex="0"')
    expect(term).toContain('title="75th percentile: 75%')
    expect(term).toContain('aria-label="75th percentile: 75th percentile:')
    expect(glossaryTerm("p75", '<img src=x onerror="alert(1)">')).toContain("&lt;img")
    expect(glossaryTerm("p75", '<img src=x onerror="alert(1)">')).not.toContain("<img")
  })

  test("adds percentile and metric tooltips to code-lifecycle output", () => {
    const html = renderCodeLifecycleReport(lifecycle)

    expect(html).toContain('title="75th percentile:')
    expect(html).toContain('title="90th percentile:')
    expect(html).toContain('title="The 50th percentile:')
    expect(html).toContain('title="Entities with enough observed history')
    expect(html).toContain('title="The tracked line or function identity')
    expect(html).toContain(".glossary-term:focus-visible")
  })
})
