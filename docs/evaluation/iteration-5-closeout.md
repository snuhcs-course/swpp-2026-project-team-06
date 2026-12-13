# Iteration 5 closeout — Team 06

**Prepared 13 December 2026 (DEV-388).** This register lists what the final submission contains, where each file comes from and what is still open. It separates prepared files from human review, Wiki publication and the eTL upload. The deadline is **13 December, 23:59 KST**. Nothing is backdated.

## What the course asks for on 13 December

The course guideline "Release Readiness Report Guidelines" (section 2, Submissions) asks for one deliverable: the Release Readiness Report, **written in English, published on the team's GitHub Wiki, and submitted to eTL as a PDF** by 13 December, 23:59. It names no file name. The I5 brief (recorded in the I5 PM issue on 26 November) lists the 4 December package separately; that package was submitted on 4 December (DEV-424).

Not confirmed from a course notice: whether the requirements, design and testing PDFs must be submitted again on 13 December. The facts-only fix for those pages (#1126) assumes they are reprinted. **The submitter decides before upload.**

## Deliverable register

| Item | Source | Status (13 Dec, 18:00 KST) | Remaining |
| --- | --- | --- | --- |
| Release Readiness Report, Wiki page | `docs/wiki/Release-Readiness-Report.md`, PR #1107 (DEV-387, Jinwoo; Section 2 telemetry and production counts by Zahra) | Draft PR; the page reaches the Wiki only after merge | TODOs in Sections 1, 4.3 and 5 and the Hyun rows; human review; merge; check the Wiki page |
| Release Readiness Report, PDF | Printed from the merged Wiki page. File name `team06-release-readiness.pdf` (DEV-387 task file, decision of 13 Dec: `team06-*`) | Not made | Print after merge; open every page (no cut tables or raw wiki links); upload to eTL |
| Evaluated build | `main` `f19ecb89` (12 Dec 06:17 KST); server tag `deploy/railway-api` at `c31fa1ae`, same server code | Recorded in the report | — |
| Beta telemetry evidence | Railway HTTP logs, PostHog project, Sentry consumer project, read-only production query (DEV-419, DEV-420) | Results in the report, Section 2. Raw Railway logs stay on a team member's machine (they contain client IP addresses) | — |
| Poster | `team06_poster.pdf` | Submitted 11 Dec | Presentation 14 Dec (DEV-422) |
| Demo branch | `iteration-5-demo` at `d1081535` (4 Dec) | Unchanged since the 4 December package | Live demo plan and fallbacks in DEV-422 |
| Supporting Wiki pages | Meeting logs to 13 Dec (PR #1130, DEV-432); risk register and roles (PR #1131, DEV-431); facts in Requirements, Design and Testing (#1126) | Draft or open PRs | Review and merge before printing any PDF that includes them |

## Final handoff checklist

- [ ] Fill or remove every TODO in the report; the team confirms the Section 1 decision and Section 5.
- [ ] Second person reads the report against the five guideline items: build and testers, telemetry against the plan, AI quality, defects and regression, readiness and action plan.
- [ ] Merge PR #1107 after human review; check that the Wiki page shows it.
- [ ] Print `team06-release-readiness.pdf` from the Wiki page and open every page.
- [ ] Decide whether the requirements, design and testing PDFs go in again (see above).
- [ ] Upload to eTL and keep the receipt (time and file names); link it in DEV-388.
- [ ] Reconcile the Schedule sheet and Linear after submission; do not mark issues Done only to make the report look complete.

No item above is ticked for a person. The eTL upload is done by a person.
