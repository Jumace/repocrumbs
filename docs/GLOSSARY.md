# Glossary

## Collection
Retrieving facts from a source and storing normalized records in the local dataset.

## Dataset
The reusable local store of collected repository facts. The current implementation is SQLite.

## Collector
A module that reads a source such as Git or GitHub and writes its facts into the dataset.

## Analysis
A repeatable computation over dataset facts. Analyses produce JSON results and do not fetch external source data.

## Renderer
A module that consumes analysis results and presents them in another format. The report-plan renderer composes selected insight renderers into one standalone HTML report.

## Commit
A Git revision identified by its SHA. Commits form a directed graph through parent SHAs; history is not necessarily linear.

## File change
A path/status/content change recorded for a commit, with associated diff hunks and available snapshots.

## Code lifecycle
An aggregate analysis of when introduced lines and functions are first changed, how many later revisions are observed, and whether they remain present at selected ages.

## Revision
A later commit that changes a tracked entity. A deletion counts as a change; no attempt is made to infer why it changed.

## PR activity
Daily metrics reconstructed from pull request and discussion timestamps available from GitHub.

## PR flow
PR duration and age summaries for a creation-date cohort. Completed duration runs from PR creation to closure; open age is measured at the report's period-end cutoff. This is not DORA change lead time, which measures code committed through production.

## PR creation-date cohort
The set of PRs whose creation timestamps fall within the inclusive `start` and `end` dates. PRs closed after the cutoff are counted as open at the cutoff. Completed-duration and open-age distributions are reported separately.

## Review feedback
Elapsed time from PR creation to the first submitted human review and first human approval. The PR author, bots, pending reviews, and dismissed reviews are excluded. PRs without a qualifying response by the cutoff are counted separately.

## Percentile
A value at or below which the stated percentage of observations falls. RepoCrumbs reports the median (50th percentile), p75, and p90 for duration and age distributions; each includes its measured count. Empty distributions have null percentile values.

## Median
The 50th percentile: half of the measured observations are at or below this value and half are at or above it.

## P75 (75th percentile)
The value at or below which 75% of measured observations fall. The other 25% are above it. It helps show how long slower cases take without letting a few extreme values dominate as an average can.

## P90 (90th percentile)
The value at or below which 90% of measured observations fall. The other 10% are above it. It highlights the slower tail of the measured distribution.

## Eligible entities
For a fixed-age code-lifecycle metric, entities with enough collected history to reach the entire stated observation window. Entities too recent to have reached that age are excluded from its denominator.

## Survival
For code lifecycle, a tracked line or function identity that is still present at the stated age without an observed removal. It describes observed persistence, not code quality.

## Open age
Time from pull-request creation to the report's period-end cutoff for a pull request still open at that cutoff.

## Completed PR duration
Time from pull-request creation to closure for a PR closed by the report's period-end cutoff. PRs closed later are counted as open at the cutoff instead.

## Sample size
The number of records included in a particular distribution or rate. A percentile is meaningful only in the context of this count; RepoCrumbs shows the measured count alongside its PR-flow and review-feedback distributions.

## Average revisions
The average number of later changes observed for each tracked line or function. A deletion counts as a change; the average does not infer whether a change was a fix.

## Changed-within rate
The share of eligible tracked lines or functions that had an observed later change by the stated age. It is not a defect or fix rate.

## Review-feedback latency
Elapsed time from PR creation to the first qualifying human review or approval. The PR author, bots, pending reviews, and dismissed reviews do not count.

## Code hotspot
A file or directory ranked by the number of recorded file-change events, with line churn used as the tie-breaker. Hotspots describe change concentration, not defects, risk, or individual performance.

## Churn
Added lines plus deleted lines across collected file changes. Directory totals include descendant paths and therefore overlap with one another and with file-level totals.

## Git history limit
An optional positive commit limit applied separately to each selected branch's ancestry. Hotspot results describe only the collected history, not necessarily the repository's full lifetime.

## Changed
A later source change was observed for a tracked line/function. This does not imply the prior code was defective or that the edit was a fix.

## Fixed
An intent label that would require additional evidence, for example a linked issue or explicit classification rule. The current analyses do not attempt to infer this; they report changes and their frequency.

## Bot
A user classified by the GitHub response as a bot or by a login ending in `[bot]`.

## UTC day cutoff
The inclusive time boundary used to calculate daily PR activity. Dates are interpreted in UTC.

## Refresh
The explicit `collect github --refresh` action that replaces existing locally stored GitHub records for a repository.
