## SWPP-134 Section 4: Defects, Regression Evidence, and Test Readiness

- Issue: https://linear.app/sswp6/issue/SWPP-134
- Branch: `llovablanche/swpp-134-release-readiness-evidence`
- References: Release Readiness Report Guidelines Section 4; submitted Beta Testing Plan Sections 6–7; N-03/N-04/N-05; relevant FEAT/AC references stay attached to their implementation evidence.
- Status: Evidence and PDF preparation complete; AI review, human diff review, checks and Wiki publication follow.

### Goal
Write the whole-team Section 4 contribution with a complete bounded change audit, defect dispositions, significant regression evidence, honest remaining blockers and a reviewed PDF.

### Allowed scope
- `docs/wiki/spec.md`
- `docs/wiki/tasks/SWPP-134.md`
- `docs/wiki/Release-Readiness-Section-4.md`
- `docs/wiki/Release-Readiness-Defect-Register.md`
- `docs/wiki/Release-Readiness-Change-Inventory.md`
- `docs/wiki/evidence/release-readiness-2026-12-13/**` (sanitized inventories/manifest only)
- `docs/wiki/images/release-readiness-2026-12-13/**` (reviewed, nonprivate captures)
- `output/pdf/release-readiness-section-4*.pdf` (local deliverable, not committed)
- `tmp/pdfs/release-readiness-*/**` (local rendering intermediates, not committed)

### Outside scope
Runtime code, production mutations, paid AI reruns, unrelated Wiki pages, the teammate-owned `Release-Readiness-Report.md`, Home/sidebar, eTL submission, replacement of the already submitted poster, and completion of the parent team's second-person report review.

### Decisions
- 2026-12-13: The user supplied the guideline PDF and requested this section for all team changes, not only the author's PRs. Audit all main PRs after I5 snapshot `3e4b232d23a9884aa07ead90d1a844f0e178e049`, with 22 November onward UAT/Alpha context. Record an explicit evidence cutoff rather than claim coverage of future changes.
- 2026-12-13: Keep original Beta measurements/build `f19ecb89603f7dd0611ac4059e745d1672f16ec1` separate from the newly integrated post-Beta regression candidate. Freeze the final candidate only after queue and deployment verification.
- 2026-12-13: Deduplicate the overlapping Beta umbrella issues and the fifteen detailed tasks. Linear priority is not defect severity. Technical safeguards and operational enhancements are tracked without inventing tester reports.
- 2026-12-13: The submitted plan requires non-author deployed retests. Author/agent checks and human diff approval are useful evidence but do not silently satisfy that independent-retest requirement.
- 2026-12-13: Use separate new pages/registers so the ongoing full-report and final-package PRs do not overlap. Parent report ownership and submission obligations remain intact.

### Acceptance checklist
- [x] Complete bounded PR inventory and relevant issue register.
- [x] Severity/status and deduplication are explicit, including unresolved and deferred findings.
- [x] Significant fixes link reproduction, implementation, regression and deployment evidence.
- [x] Latest unit/integration/AI results identify build, source, counts, skips and limits.
- [x] Live and controlled images have accurate captions and no private data.
- [x] English content, links and exact scope checked; all PDF pages rendered and inspected.
- [x] AI first review completed; concrete findings corrected.
- [ ] Human diff review and required checks recorded.
- [ ] Approved merge and actual Wiki sync verified; PDF delivered.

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
