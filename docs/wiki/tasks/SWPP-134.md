## SWPP-134 Section 4: Defects, Regression Evidence, and Test Readiness

- Issue: https://linear.app/sswp6/issue/SWPP-134
- Current branch: `llovablanche/swpp-134-polish-release-report`
- Approved first publication branch: `llovablanche/swpp-134-release-readiness-evidence`
- References: Release Readiness Report Guidelines Section 4; submitted Beta Testing Plan Sections 6–7; N-03/N-04/N-05; relevant FEAT/AC references stay attached to their implementation evidence.
- Status: Full-report implementation and PDF complete; human diff review approved; final queue/publication checks pending.

### Goal
Write the whole-team Section 4 contribution with a complete bounded change audit, defect dispositions, significant regression evidence, honest remaining blockers and a reviewed PDF.

### Allowed scope
- `docs/wiki/spec.md`
- `docs/wiki/tasks/SWPP-134.md`
- `docs/wiki/Release-Readiness-Section-4.md`
- `docs/wiki/Release-Readiness-Report.md` (all five sections and a compact opening summary, expressly requested by the user after approval of the first publication)
- `docs/wiki/Release-Readiness-Defect-Register.md`
- `docs/wiki/Release-Readiness-Change-Inventory.md`
- `docs/wiki/evidence/release-readiness-2026-12-13/**` (sanitized inventories/manifest only)
- `docs/wiki/images/release-readiness-2026-12-13/**` (reviewed, nonprivate captures)
- `output/pdf/release-readiness-section-4*.pdf` (local deliverable, not committed)
- `output/pdf/release-readiness-report.pdf` (new complete report PDF with a one-page opening summary, local deliverable only)
- `tmp/pdfs/release-readiness-*/**` (local rendering intermediates, not committed)

### Outside scope
Runtime code, production mutations, paid AI reruns, unrelated Wiki pages, Home/sidebar, eTL submission, replacement of the already submitted poster, and completion of the parent team's second-person report review.

### Decisions
- Full-report revision, 2026-12-13: The user relayed the TA’s request to lead AI-written documents with their main points and connect Motivation → Problem → Challenges → Solution → Evaluation in one sentence each. The user expressly requested revisions to the entire report, plus a compact first-page project/release summary. Rewrite all five required sections with short conclusions first, clearer tables, preserved evidence/sample limits and links to the detailed registers. Keep the historical Beta build/measurements distinct from the already verified final runtime. This later authorization expands the earlier paragraph-only scope. New text needs its own human diff review before merge.
- 2026-12-13 user revision: assess coverage for the consumer and producer apps and their shared application code; the temporary supplementary admin UI is outside this release coverage assessment. Remove its percentage/target-miss/follow-up from the report and registers. Preserve historical source measurements and the complete PR inventory. State that the documented app targets were met; any combined percentage must be derived from covered/total app lines, with scope and measurement date explicit. After the parent full-report PR merged, apply the same narrow paragraph correction there without altering other sections.
- 2026-12-13: The user supplied the guideline PDF and requested this section for all team changes, not only the author's PRs. Audit all main PRs after I5 snapshot `3e4b232d23a9884aa07ead90d1a844f0e178e049`, with 22 November onward UAT/Alpha context. Record an explicit evidence cutoff rather than claim coverage of future changes.
- 2026-12-13: Keep original Beta measurements/build `f19ecb89603f7dd0611ac4059e745d1672f16ec1` separate from the newly integrated post-Beta regression candidate. Freeze the final candidate only after queue and deployment verification.
- 2026-12-13: Deduplicate the overlapping Beta umbrella issues and the fifteen detailed tasks. Linear priority is not defect severity. Technical safeguards and operational enhancements are tracked without inventing tester reports.
- 2026-12-13: The submitted plan requires non-author deployed retests. Author/agent checks and human diff approval are useful evidence but do not silently satisfy that independent-retest requirement.
- 2026-12-13: Use separate new pages/registers so the ongoing full-report and final-package PRs do not overlap. Parent report ownership and submission obligations remain intact.

### Acceptance checklist — approved first publication
- [x] Complete bounded PR inventory and relevant issue register.
- [x] Severity/status and deduplication are explicit, including unresolved and deferred findings.
- [x] Significant fixes link reproduction, implementation, regression and deployment evidence.
- [x] Latest unit/integration/AI results identify build, source, counts, skips and limits.
- [x] Live and controlled images have accurate captions and no private data.
- [x] English content, links and exact scope checked; all PDF pages rendered and inspected.
- [x] AI first review completed; concrete findings corrected.
- [x] Human diff review and required checks recorded for the approved first publication.
- [x] Approved first merge and actual Wiki sync verified; Section 4 PDFs delivered.

### Record
- 2026-12-13: Read the one-page guideline, submitted 14-page Beta plan, I5 testing evidence and current full-report draft. Queried all 184 I5 issues and all 364 issues updated since 22 November (pagination exhausted); union is 364. Retrieved more than 90 detailed relevant records and reviewed their requirement/result passages with implementation evidence; queried discussions for 15 key readiness/AI/operations issues. Retrieved all 154 merged PRs since 22 November and confirmed all are ancestors of main; 39 are after the I5 snapshot before the final publication PR merges.
- 2026-12-13: Approved publication PR #1129 has passed final branch CI and is in the normal queue. Its queue head is `7769c518cdac7c4a3fa39700842642d2823c6bdd`; this is not yet claimed as merged or deployed. Earlier approved timestamp PR #1135 is merged/deployed as `2a207e3f`.
- 2026-12-13: Confirmed producer OneStore verification 8 was approved 11 December and applied at 21:32, correcting stale report text. Confirmed the existing final poster is one-page A0 with app/demo QR codes; the new poster work log records prior work and user-provided hours.
- Effort supplied by the user: Agent 2h / Tokens / Human 5h. No additional human testing or review is inferred from these hours.

- 2026-12-13 final evidence cutoff, 20:20 KST: The approved publication PR merged through the normal queue as `7769c518cdac7c4a3fa39700842642d2823c6bdd`. Queue results were 3,387 server passed/one optional skip, 936 app passed/one existing skip, and 419 browser passed/15 conditional skips, with no failures. Railway API/source-worker and both Vercel actual deployment commits/tags match; health/public product return 200. The first health probe was a recovered rollout-window 502, not a Beta-window metric. The current main still matched the evaluated build at the final preparation check.
- 2026-12-13: Final audit includes exactly 40 post-I5 first-parent commits/PRs, 155 wider merged PRs with full Git-derived paths and 366 unique issue metadata records. All 184 I5 issues are included. The register retains 12 UAT rows, 14 Alpha findings, 19 Beta/store rows, 15 feedback tasks and 10 technical findings. Beta severity counts use 18 product families, excluding the store-availability record and avoiding duplicate sub-tasks.
- 2026-12-13: `python3 /tmp/check-release-evidence.py` passed all inventory counts, source/image checksums, local links, register counts and placeholder checks. All 25 cited Linear issues and all 20 GitHub issue references matched the bounded metadata/cached issue attachments. All seven images were visually inspected; incomplete sheet-animation baselines were excluded.
- 2026-12-13: PDF copies built with embedded fonts, clickable evidence links and bookmarks: main section nine pages/61 links; supporting registers 16 pages/192 links. All 25 final pages were rendered and visually inspected. Review found three unresolved hash placeholders in the inventory and narrow family labels; corrected the hashes and table layout, regenerated the supporting PDF and inspected every final page again. Text extraction confirms the exact evaluated SHA and no replacement glyphs/placeholders. No runtime files changed; no new paid-model evaluation or production mutation was performed.
- Pending: push the completed review artifacts, obtain a person's review of this new documentation diff, pass the required checks and verify actual Wiki sync after the authorized publication merge. The parent report still owns its separate whole-report second-person review and eTL submission.

- AI first review: compared all 17 changed paths with this scope, evidence-writing decisions, guideline Section 4 and original-plan rules. Resolved the inventory hash placeholders, rejected incomplete baseline images, normalized CSV line endings/empty metadata and refreshed checksums. No remaining must/should findings; metadata ancestry/path checks passed for all 155 wider and 40 post-I5 PRs. Requirements mapping passed. Human review and publication remain pending.

- User-requested coverage revision: removed the supplementary admin percentage, target-miss statement and browser-coverage follow-up from the readiness assessment/register. The complete historical change inventory remains intact; its support-tool row no longer characterizes the tool as a coverage gap. Updated the now-published full report only at its matching Section 4.1 coverage paragraph, within the expressly recorded scope.
- Recalculated consumer/producer app coverage directly from every file under both app source prefixes in the unchanged 4 December c8 JSON: consumer 11,025/12,653 and producer 15,823/20,706, combined 26,848/33,359 = 80.48%. Both documented app component targets were met; shared API 96.89% exceeds its 80% target. No per-file exclusions, simple percentage averaging, altered historical reports or new final-build measurement. Recorded raw-source hash, measurement build and evidence-publication commit in the manifest. Verified the immutable source at `dd92719d6a9bb1cba87de55fb272196e2c5d844d`; it was published after the measured `3e4b232d` build.
- Coverage-revision verification: inventory/hash/link/placeholder checks still pass. The standalone contribution now cites 23 Linear issues and 20 GitHub issues after removing the supplementary-tool and coverage-CI follow-ups. Regenerated both PDFs; all 25 final pages visually inspected again. Main: nine pages/60 links; appendix: 16 pages/190 links. Extraction confirms 80.48% is present and the supplementary-tool shortfall/follow-up is absent. App code and historical raw coverage remain unchanged. Latest main was merged; its two later merges are documentation-only and do not alter the frozen runtime identity or bounded inventory.
- AI revision review: checked scope, exact covered/total aggregation, historical component targets, source publication versus measurement identity, the single-paragraph full-report diff and both updated PDF copies. No remaining must/should findings. Await the user's review of the final documentation diff before publication; the coverage revision request is not treated as confirmation that the entire diff was read.

### Approved first publication result
- PR #1136 merged through the normal queue on 13 December at 21:07:43 KST as `3cb8ef44cedfd62d97644f79b290120dcaa7261d`. The user explicitly confirmed reading the updated diff and approved merging. Queue CI and specification contract passed; runtime jobs appropriately skipped for documentation-only changes.
- Wiki sync run `49107584549` succeeded. Read-only requests returned HTTP 200 for the rendered full report. Raw published Section 4 and full-report Markdown matched the approved source exactly; 80.48% was present and the removed supplementary-tool shortfall absent.
- The report issue continues for the newly requested full-report editorial revision. Existing Agent 2h / Tokens / Human 5h is the user’s report allocation, not a second allocation for this follow-up. Other parent report/submission obligations remain separate.

### Full-report revision checklist
- [x] First-page summary contains a connected five-sentence project account, a clear decision and essential evidence.
- [x] All five report sections lead with their main conclusion and retain supporting counts, sources and uncertainty.
- [x] Integrate the final regression candidate and approved evidence; correct superseded status statements without rewriting Beta measurements.
- [x] Review full-report content, links, scope and the complete PDF, including its first-page boundary.
- [x] AI review and human review of the new text recorded; required PR checks pass.
- [ ] Final normal-queue merge and live Wiki publication verified.

### Full-report revision result before human review
- Follow-up PR #1138 owns only the full report, these task records and the evidence-writing decisions. All five guideline sections were revised. A 290-word opening summary connects Motivation, Problem, Challenges, Solution and Evaluation in one sentence each, then states the conditional release decision, key evidence and limits. Replaced the long seven-column telemetry table with narrower result/interpretation tables and moved detailed defect history to the already published linked registers.
- Preserved Beta counts, sources, small samples, filters and original coverage. Updated the evaluated runtime to the already tested/deployed `7769c518` while retaining the historical `f19ecb89` assessment separately. Corrected superseded store-review status, final test/queue versus skipped CI-full wrapper wording and Sentry user-based ANR versus PostHog session-based freeze denominators. Later AI branch `6914ef9b` was committed at 20:31 KST and is explicitly separate from the 20:20 final runtime verification. No new product, telemetry or paid AI evaluation was run.
- Content validation passed: all five numbered guideline sections lead with conclusions; the five summary statements are one sentence each and in the TA’s requested order; all local links resolve; all 22 distinct PR citations are in the retrieved inventory or the separately checked open AI fix. Key numeric/build/date invariants and absence of placeholders/private paths/removed supplementary-tool coverage claims were checked. `python3 /tmp/check-release-evidence.py`, `node scripts/ci/check-collaboration.mjs` and `git diff --check` passed.
- Complete PDF: `output/pdf/release-readiness-report.pdf`, 13 nonblank pages, 53 link annotations, embedded fonts and bookmarks. The full 290-word summary fits page one and build details start page two. All 13 final rendered pages were visually inspected; no replacement glyphs, printed markup, clipped text or overlapping content found. Render log is empty. Earlier helper syntax error was corrected before rendering and is not a product/test failure.
- AI first review of the final text found no remaining must/should issues after the corrections above. The new full-report diff needs its own human review before merge; previous approval covered the first publication only. Existing report allocation remains Agent 2h / Tokens / Human 5h with no duplicate record.

### Human review of the full-report revision
- The user explicitly replied “I reviewed PR #1138; publish it.” Reviewed report head: `3df983ac019ea12f8ead0c8f11ddda6d6163fe09`. The complete report bytes match that head exactly (SHA-256 `407d1d71727fd5bf24a6251a5bb4c47d29ec8302ded8ab99a80384556db54874`). This final commit changes this approval record only; report content and PDF are unchanged.
- Required ci-ok/checker-tests/figma-line and collaboration checks passed. The entire specification report from run `49108607049` was read: NO_FINDINGS with Wiki diff excluded, not full-context model PASS. Its missing-context disposition is posted with the manual review evidence. Normal merge-queue checks and actual published Wiki verification follow the recorded approval.
