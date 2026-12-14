# Future metrics: development workflows and AI

**Proposal, not implemented functionality.** RepoCrumbs currently stores Git history and GitHub PRs, comments and reviews locally; it does not collect CI, deployments, incidents, AI usage or surveys ([architecture](ARCHITECTURE.md)). Updated 2026-12-14.

## Metrics at a glance

Priority 1 uses GitHub data; priority 2 connects changes to later rework or delivery outcomes (with external records where needed); priority 3 needs voluntary, tool-neutral input. The links lead to definitions, collection methods and cautions.

| Metric | Priority | What it tells us |
| --- | --- | --- |
| [Time to first review](#time-to-first-review) | 1 | How long a ready PR waits for human feedback. |
| [Human review coverage](#human-review-coverage) | 1 | Which changes receive a second person's review. |
| [Review load](#review-load) | 1 | How much review work is requested from a team. |
| [PR size](#pr-size) | 1 | How large the changes arriving for review are. |
| [PR outcomes](#pr-outcomes) | 1 | How many PRs merge, close unmerged, or remain open. |
| [Review iteration](#review-iteration) | 1 | Whether changes continue after reviewers request revisions. |
| [CI feedback](#ci-feedback) | 1 | How long automated checks take and how often they fail or rerun. |
| [Reverted changes](#reverted-changes) | 2 | How often merged work is later reversed. |
| [Production delivery](#production-delivery) | 2 | How long committed changes take to reach production. |
| [Production stability](#production-stability) | 2 | How often deployments need intervention. |
| [AI-assisted work by task](#ai-assisted-work-by-task) | 3 | Where people report using AI across their work. |
| [Verification and friction](#verification-and-friction) | 3 | Whether saved effort is replaced by checking, waiting or rework. |
| [Work reaching customers](#work-reaching-customers) | 3 | Whether completed work gets shipped, beyond PR activity. |

For PR comparisons, use [human-authored PRs by default](#bot-prs-and-cohorts); show bot-authored PRs separately and use all PRs when measuring total demand. None of these measures alone establishes AI impact. See [metrics not to use as impact claims](#metrics-not-to-use-as-impact-claims).

## Metric details

Report cohort size, observation window, missing data and denominators with each result. Show distributions (for example median/p75/p90) for durations. These definitions are proposals, not current RepoCrumbs capabilities.

### Time to first review

**Tells us:** Whether ready PRs are waiting for human feedback.

- **Measure:** Ready-for-review to first submitted review by someone other than the author or a bot; report PRs still awaiting review at the cutoff separately. Keep the existing creation-to-first-review metric under its own name.
- **Collect:** Ready/draft transitions and review requests from the [GitHub issue timeline](https://docs.github.com/en/rest/issues/timeline); submitted reviews from the [reviews API](https://docs.github.com/en/rest/pulls/reviews).
- **Watch out:** Creation-to-review includes draft time; review latency does not say how useful the review was. DX [reports longer first-review waits alongside larger PRs](https://getdx.com/blog/the-gap-between-code-velocity-and-trust-is-growing), but does not establish why.

### Human review coverage

**Tells us:** Whether changes receive an additional human check, especially changes classified as sensitive.

- **Measure:** Merged PRs with a qualifying non-author human review / eligible merged PRs; break out configured sensitive paths and unclassified PRs.
- **Collect:** PR authors, submitted reviews and optional configured risk classes based on changed paths ([PR API](https://docs.github.com/en/rest/pulls/pulls), [reviews API](https://docs.github.com/en/rest/pulls/reviews)).
- **Watch out:** A review event is not proof of careful validation. [Linear's risk-based approach](https://linear.app/data/code-review.md) illustrates why neither universal review nor universal self-approval is a useful target.

### Review load

**Tells us:** Whether incoming work is stretching available reviewer attention.

- **Measure:** Review requests per team per week; optionally requests per eligible reviewer when a roster is available. Keep requests and completed reviews separate.
- **Collect:** Review-request timeline events and a configured team/reviewer roster; aggregate by team, not by person.
- **Watch out:** Requests do not equal time spent or review quality. A requested reviewer may be reassigned; bot requests must not count as human demand.

### PR size

**Tells us:** Whether changes arriving for review are becoming bigger or harder to split.

- **Measure:** Files and lines changed per PR (median/p75/p90), with generated or bulk-update paths separated if configured.
- **Collect:** PR `changed_files`, `additions`, `deletions` and changed paths from the [PR API](https://docs.github.com/en/rest/pulls/pulls); retain the observation time of mutable PR snapshots.
- **Watch out:** Size is not complexity, value or AI authorship. Compare [review wait](#time-to-first-review) within size bands rather than attributing a change in wait to AI.

### PR outcomes

**Tells us:** Whether more proposals are merging, being abandoned, or staying open.

- **Measure:** Opened, merged, closed-unmerged and still-open PR counts separately; among PRs closed in a period, closed-unmerged / all closed.
- **Collect:** PR creation, closure and merge timestamps; these are already stored ([architecture](ARCHITECTURE.md)).
- **Watch out:** A closed-unmerged PR may be a useful experiment, not wasted work. [Linear describes discarded implementations as part of exploration](https://linear.app/data/code-review.md).

### Review iteration

**Tells us:** Whether reviewed changes tend to need another revision before merge.

- **Measure:** Reviewed PRs with a later observed revision / reviewed PRs; report review-to-merge elapsed time separately.
- **Collect:** Submitted change requests, PR head/commit revisions and (for exact response times) push event timestamps ([PR API](https://docs.github.com/en/rest/pulls/pulls)).
- **Watch out:** A later commit need not address the review. Commit author time is not push time; rebases and force pushes limit what can be reconstructed.

### CI feedback

**Tells us:** Whether test/build feedback is slow or frequently needs another attempt.

- **Measure:** Check start-to-completion and Actions run creation-to-completion; completed failures / completed attempts; reruns / attempts.
- **Collect:** Check ID, SHA, state and timestamps from [GitHub Checks](https://docs.github.com/en/rest/checks/runs), [Actions workflow runs](https://docs.github.com/en/rest/actions/workflow-runs), and [commit statuses](https://docs.github.com/en/rest/commits/statuses) if used.
- **Watch out:** Missing checks are unknown, not passes. Preserve earlier PR head SHAs and attempts; push-to-feedback requires a real push timestamp. CI elapsed time is not developer waiting time.

### Reverted changes

**Tells us:** Whether merged work is subsequently undone.

- **Measure:** Verified reverted original PRs / eligible merged non-revert PRs within a fixed follow-up period; report too-recent PRs separately.
- **Collect:** Link revert commits or PRs to their originals using Git and PR records; verify ambiguous matches.
- **Watch out:** A revert is a rework signal, not a confirmed defect or production incident. [DX recommends reading revert rate beside other quality measures](https://getdx.com/blog/5-metrics-in-dx-to-measure-ai-impact/).

### Production delivery

**Tells us:** Whether committed work reaches production quickly rather than merely merging quickly.

- **Measure:** Commit-to-first-successful-production-deployment for commits that can be mapped; successful production deployments per service per week. Publish the share of commits that could be mapped.
- **Collect:** Explicit service/environment mapping, deployment SHA and success timestamp from [GitHub deployments](https://docs.github.com/en/rest/deployments/deployments) and [statuses](https://docs.github.com/en/rest/deployments/statuses), or a configured release export.
- **Watch out:** A deployment request is not a successful production release, and a release can contain many commits. PR open-to-merge is **not** DORA change lead time ([DORA definitions](https://dora.dev/guides/dora-metrics-four-keys/)).

### Production stability

**Tells us:** Whether releases cause problems needing immediate attention.

- **Measure:** Production deployments requiring intervention / eligible production deployments; recovery time only for incidents linked to a deployment.
- **Collect:** Configured incident/rollback source linked to successful production deployments and service IDs.
- **Watch out:** A revert or failing CI check alone does not establish a production failure. If incidents cannot be linked, do not label this a DORA change failure rate ([DORA](https://dora.dev/guides/dora-metrics-four-keys/)).

### AI-assisted work by task

**Tells us:** Which kinds of work people choose to do with AI, beyond code generation.

- **Measure:** Reported AI-assisted work by task (coding, tests, debugging, review, docs, research); show `yes`, `no` and `unknown` shares among consenting, eligible responses.
- **Collect:** Optional, tool-neutral local event or PR-metadata import keyed by PR number, not a single provider's usage feed ([import design](#how-to-collect-it)).
- **Watch out:** Unreported work stays unknown; bot PRs do not establish AI involvement. Self-report and local events can be incomplete, and one PR can contain both assisted and unassisted work ([*Frictionless* excerpt](https://newsletter.pragmaticengineer.com/p/frictionless-why-great-developer)).

### Verification and friction

**Tells us:** Whether AI makes work easier or shifts effort into validating output and fixing mistakes.

- **Measure:** Team-level survey/diary responses about validation effort, blocked time, confidence in changes, focus and trust; report response count and question wording.
- **Collect:** Optional short, repeated pulse or sampled diary; store aggregated team results, not named responses.
- **Watch out:** Self-reports are not automatically saved hours. GitHub elapsed time cannot measure human effort. [DORA's analysis of engineer survey responses](https://dora.dev/insights/balancing-ai-tensions/) describes drafting gains being spent on auditing.

### Work reaching customers

**Tells us:** Whether completed tasks turn into shipped outcomes rather than more repository activity.

- **Measure:** Recorded work-item start to shipped outcome, split by work type and service; report linked/unlinked coverage.
- **Collect:** Configured work-item source plus a trusted release or customer-outcome source.
- **Watch out:** A merged PR is not a shipped feature; work-item definitions and release links differ across teams.

### Bot PRs and cohorts

Bot-authored PRs should be a separate, selectable report cohort. The existing collector records `authorIsBot` using GitHub's `Bot` type or a `[bot]` login, and PR activity already reports bot counts ([collector](../src/github.ts), [architecture](ARCHITECTURE.md)). Future classification could add an auditable allowlist for automation accounts such as Dependabot and an `unknown` category where the current boolean is insufficient. Bot identity, commit text and PR content do not establish AI use.

- Offer `human` (default), `bot`, and `all` PR-author cohorts; show the selected cohort and its count on every chart. A human-authored AI-assisted PR stays in `human`.
- First-*human*-review calculations exclude bot reviewers and the author, regardless of PR cohort; report bot-review activity separately if needed. For total queue/CI load, `all` can be useful even when human development-flow comparisons use `human`.
- Apply the same filter and denominator to before/after comparisons. Keep automation and bulk-update changes visible in their own cohort rather than silently deleting them. A configured account override must be traceable; account names or `[bot]` suffixes alone can be imperfect identifiers.
- The existing `pr-flow` and `review-feedback` insights do **not** yet offer this cohort filter; `review-feedback` filters bot *reviewers* but not bot-authored PRs ([analysis](../src/insights/review-feedback/analyze.ts)). This is a proposed change, not a description of current behavior.

## How to collect it

1. **Start from current seams.** Add explicit sources in [`src/insights/types.ts`](../src/insights/types.ts) and [`src/collection/source-registry.ts`](../src/collection/source-registry.ts); normalize records in [`src/github.ts`](../src/github.ts); extend the [`Dataset` interface](../src/domain/history.ts) and [versioned SQLite schema](../src/dataset/sqlite.ts). Keep analyses independent of network I/O. Do not make CI collection an implicit cost of every PR insight.
2. **Preserve facts and coverage.** Key PRs by repository + number, checks by run ID/attempt/SHA, deployments by ID; store occurrence time *and* fetch time, source, window, `complete/partial/unavailable/unauthorized`, and retry cursor. PR labels/draft flags are mutable snapshots; past states need actual events or saved observations. Paginate, resume interrupted fetches and test reruns, force pushes, missing permissions and multiple repositories. GitHub check-run history defaults to the latest run; request `filter=all` when earlier attempts are needed ([API](https://docs.github.com/en/rest/checks/runs#list-check-runs-for-a-git-reference)).
3. **Keep AI input independent of vendors.** Accept optional, user-controlled JSONL/CSV with `schema_version`, `event_id`, UTC time, event/task category, source description, collection method and policy version; optional repository, team key and **explicit** PR/work-item link. Allow local tools, hosted tools, or manually reported usage without requiring any one of them. Do not import provider-admin usage dashboards as a proxy for *all* AI work. Unknown/missing linkage stays unknown; never relabel unobserved PRs “unassisted.”
4. **Minimize people data.** The proposed AI import should not store prompt/output text, source snippets, keystrokes, raw chat logs, named survey responses or per-person productivity scores. (The existing Git collector separately stores code snapshots.) Make imports voluntary, aggregate at team level, set retention/access rules and suppress small survey groups (for example, fewer than five respondents). Consult affected developers and privacy/legal owners before collecting identity-linked events ([*Frictionless* authorized excerpt](https://newsletter.pragmaticengineer.com/p/frictionless-why-great-developer)).
5. **Evaluate carefully.** Establish baseline windows and record tool rollout, staffing, task mix, CI policy and major releases. Compare similar cohorts over time; display missingness and open PRs separately. Observational differences are associations, not proof AI caused a gain. A credible causal claim needs a planned comparison/intervention and observed adoption; do not convert CI minutes or PR age into “hours saved.”

**Build order:** (1) cohort/bot filter and PR metadata; (2) review events and CI with coverage tests; (3) aggregate flow/feedback report; (4) configured deployment/incident joins; (5) privacy-reviewed, vendor-neutral event and survey imports. Stop short of DORA production metrics if service/deployment mapping cannot be verified.

## Metrics not to use as impact claims

| Avoid claiming… | Because… | Use instead |
| --- | --- | --- |
| More LOC, commits or PRs = more AI productivity | Work differs in scope; generated code and split PRs inflate counts. | PR size and count as context; pair flow with stability and developer experience ([SPACE](https://queue.acm.org/doi/10.1145/3454122.3454124)). |
| Bot PR count = AI adoption | Dependabot and other automation are bots; humans may use local or hosted AI. | Separate bot cohort; optional self-report and `unknown` AI exposure. |
| AI suggestion acceptance, tool seats or prompts = value | These measure interactions/access, not whether the work helped. A single provider also misses other/local tools. | Voluntary task-level context plus independent workflow outcomes; never a single-vendor “AI adoption” denominator. |
| PR cycle time = DORA change lead time | DORA measures commit to **production deployment**. | Keep PR flow separate; require a successful deployment link ([DORA](https://dora.dev/guides/dora-metrics-four-keys/)). |
| CI failures, reverts or code churn = defect rate | They are distinct feedback/rework signals, not confirmed production incidents. | Label each signal; join verified incident and deployment records for production stability. |
| Minutes of CI or PR lifetime × salary = time saved | Jobs can run unattended/parallel; PR duration is not human hours. | Sample actual blocked/validation time with uncertainty; do not present a salary scenario as realized ROI ([*Frictionless* excerpt](https://newsletter.pragmaticengineer.com/p/frictionless-why-great-developer)). |
| A before/after gap proves AI caused improvement | Adoption and task selection are not random; policy or staffing may change too. | State “associated with”; use a planned comparison/experiment for causal claims. |
| One AI score or a per-person leaderboard | It hides speed/quality/experience trade-offs and invites gaming. | Small, team-level set of measures with denominators and caveats ([DORA](https://dora.dev/guides/dora-metrics-four-keys/)). |

## Evidence and sources

Sources motivate what to test; vendor-reported trends are **not** local causal estimates.

- Forsgren & Noda, [*Frictionless*, authorized excerpts of chapters 9 and 59](https://newsletter.pragmaticengineer.com/p/frictionless-why-great-developer) (2025): retain SPACE/DORA, examine prompting, validation and trust, and measure actual toil rather than invented savings.
- DX, [“The gap between code velocity and trust is growing”](https://getdx.com/blog/the-gap-between-code-velocity-and-trust-is-growing) (2026): reported larger PRs and longer first-review waits in AI-heavy organizations; the authors note competing explanations. Measure **size and review wait together**.
- DX, [AI productivity longitudinal analysis](https://getdx.com/blog/ai-productivity-gains-are-10-percent-not-10x) (2026) and [five candidate metrics](https://getdx.com/blog/5-metrics-in-dx-to-measure-ai-impact/) (2025): use PR throughput and reverts as context alongside flow, quality and experience, not proof of AI impact.
- Google DORA, [2026 engineer-workflow analysis](https://dora.dev/insights/balancing-ai-tensions/) and [delivery metric definitions](https://dora.dev/guides/dora-metrics-four-keys/): faster drafting can move effort into verification; production delivery needs deployment/incident facts.
- Linear, [“Code review at Linear”](https://linear.app/data/code-review.md) (2026): its changed review policy, growing review load and closed-unmerged PRs show why risk, review coverage and exploration need separate measures; its choices are not universal targets.
- METR, [2025 randomized trial on experienced open-source developers](https://metr.org/Early_2025_AI_Experienced_OS_Devs_Study-paper.pdf): AI users took longer on that study's tasks, underscoring why an assumed universal speedup is unsafe; sample and task setting limit generalization.
