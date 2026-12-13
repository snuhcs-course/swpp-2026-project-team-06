# Release Readiness: Complete Change Inventory

Evaluated runtime: **7769c518cdac7c4a3fa39700842642d2823c6bdd**. Verification cutoff: **13 December 2026, 20:20 KST**. This inventory supports [Section 4](Release-Readiness-Section-4) and the [defect register](Release-Readiness-Defect-Register).

## Audit method and completeness

The post-I5 set is the exact **first-parent Git range** `3e4b232d23a9884aa07ead90d1a844f0e178e049..7769c518cdac7c4a3fa39700842642d2823c6bdd`: **40 commits and 40 merged PRs**, all accounted for below. Every PR merge commit was checked for ancestry of the evaluated build. The wider context query found **155 merged PRs since 22 November**, all reachable from that build. The complete changed-path lists come from each Git commit's actual first-parent diff, not a potentially paginated PR-file preview; the largest context PR changes 150 paths.

The Linear audit exhausted both the I5-project query (**184 issues**, archived included) and the broader updated-since query (**366 issues**, archived included, filter `updatedAt >= 2026-11-22T00:00:00Z`). I5 issues are included in that wider index. Detailed descriptions were retrieved for more than 90 relevant pre-existing issues; their requirement/result passages were checked alongside the PR evidence. Discussions were queried for 15 key readiness/AI/operations issues, including records with no substantive discussion. PR bodies, relevant source/specifications, test/deployment logs and existing evaluation reports provide the disposition evidence. This is a bounded evidence audit, not a claim that every line in 155 PRs received a new independent code review.

The broader search is context, not a second post-I5 defect denominator. It includes planning, design debt, documentation and older carryovers that were merely updated. The two new report/poster work-log issues are administrative records, not newly found product defects. Original title strings in the CSV are source metadata; the report's interpretations are English. Private descriptions, user identities, credentials, production exports and AI source data are not exported.

## Every merge after the I5 snapshot

Times are actual PR merge times in KST, not commit-author timestamps. “Verification” is a pointer to recorded evidence and limits, not a claim that proposals changed runtime behavior. The PR link supplies the full requirements/diff/test history; the register expands significant findings.

| PR | Merged (KST) | Commit | Change | Verification / scope |
| --- | --- | --- | --- | --- |
| [1031](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1031) | 2026-12-04 19:49 | `dd92719d` | Documentation: I5 course-guideline/coverage reconciliation | I5 evidence baseline; no runtime change |
| [1033](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1033) | 2026-12-04 20:02 | `79a2ec14` | Documentation: Record I5 PDF/ZIP verification | Submission evidence; no runtime change |
| [1035](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1035) | 2026-12-05 20:41 | `ae844fcf` | Producer correctness: Read workspace before product draft; recover stale versions | T01; fail-first edit regression |
| [994](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/994) | 2026-12-05 22:51 | `4cc7ecbf` | Consumer usability: Ordered-product summary near the top of order detail | A07; controlled order/navigation checks |
| [1038](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1038) | 2026-12-05 23:11 | `8e5adb5e` | Producer performance: Render cached-user tabs and reduce duplicate first-load reads | T02; local GET count 10 to six |
| [1039](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1039) | 2026-12-05 23:43 | `f19c44a7` | Server performance: Group producer chat queries; expose badge summary | T03; 50-thread query count 330 to six |
| [1041](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1041) | 2026-12-06 01:04 | `904ad1fa` | Producer performance: Use lightweight chat summary for the tab badge | T02; zero list/one summary request |
| [1048](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1048) | 2026-12-06 02:39 | `505afc4f` | Server performance: Group consumer chat queries | T03; 50-thread query count 280 to eight |
| [1054](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1054) | 2026-12-06 03:56 | `beb21bc2` | Server performance: Read one latest message per thread | T03; benefit measured with the separate index |
| [1047](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1047) | 2026-12-06 11:01 | `7c68bf8f` | Design proposal: Propose producer loading states | Proposal only; no loading-screen implementation |
| [1046](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1046) | 2026-12-06 13:01 | `d9f973a3` | Database performance: Add thread/message sequence index | T03; migration round-trip and query-plan evidence |
| [1053](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1053) | 2026-12-07 01:50 | `30982570` | Server performance: Batch product reads for both order lists | T04; response/query-count comparisons |
| [1049](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1049) | 2026-12-07 01:57 | `69c444af` | Order integrity: Avoid unnecessary expiry writes; reread due orders under lock | T05; once-only expiry, repeated baseline/retest |
| [1055](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1055) | 2026-12-07 03:07 | `530608c1` | Order integrity: Reread state after acquiring the order lock | T05; 15 races repeated ten times |
| [1060](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1060) | 2026-12-08 14:36 | `c0b79a0d` | Diagnostic evidence: Record crash/ANR tests and store resubmission | Preview/test-build evidence; not store-binary proof |
| [1064](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1064) | 2026-12-08 18:27 | `810d8db3` | Privacy/observability: Consent-gated native producer replay | Native plugin requires a compatible binary |
| [1063](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1063) | 2026-12-08 18:52 | `a1f8da3d` | Producer recovery: Retain unsaved setup input; reveal invalid fields | B02; native/termination limits retained |
| [1056](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1056) | 2026-12-08 19:57 | `73fd4327` | AI support: Ground answers in permitted published page sections | T06; recorded frozen/page evaluation sets |
| [1068](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1068) | 2026-12-08 20:24 | `ac8ccc78` | Photo decoding: Read bounded HDR/multipicture/large phone images | B01; 18 focused cases, fail-first evidence |
| [1057](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1057) | 2026-12-08 20:32 | `d5c04c4b` | AI support: Use bounded scrubbed conversation context | T06; recorded follow-up evaluation |
| [1070](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1070) | 2026-12-08 20:37 | `d95c801b` | Operations API: Audited operator product-page/media editing | T07; access/version/idempotency tests |
| [1059](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1059) | 2026-12-08 21:07 | `5a4a6660` | AI support: Select registered shipping-fee facts for remote questions | T06; fee set 53/54, not perfect |
| [1072](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1072) | 2026-12-08 21:31 | `332df3fc` | Operations API: Extend product-section and farm-profile editing | T07; measured values remain producer-controlled |
| [1075](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1075) | 2026-12-08 21:36 | `e8ecf824` | Consumer navigation: Return Home after a second-farm visit | B05; two baseline failures and 51 related passes |
| [1077](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1077) | 2026-12-08 21:59 | `2df706cf` | Producer recovery: Name/remove the unreadable source on the blocking card | B04; fail-first real-stack browser evidence |
| [1079](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1079) | 2026-12-09 21:27 | `52f2ae2b` | Operations workaround: Audited attach/revoke of delegated producer login | B03/T07; assistance, not independent onboarding |
| [1066](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1066) | 2026-12-10 11:25 | `519e4a04` | Privacy/observability: Consent-gated consumer replay and shared controls | Native binary/consent/masking limits retained |
| [1082](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1082) | 2026-12-10 13:36 | `9057e269` | Native replay: Explicitly clear stale Android replay masking | B06; later emulator frame checks in the issue |
| [1088](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1088) | 2026-12-10 17:02 | `4e3e87fb` | Design proposal: Approved admin farm-menu proposal boards | Design precursor; no admin runtime behavior alone |
| [1090](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1090) | 2026-12-10 17:55 | `cb9f7a16` | Producer clarity: Correct suspension copy and expose operator-hidden status | T08; old promised automatic cancellation removed |
| [1089](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1089) | 2026-12-11 22:13 | `075178e0` | Operations API: Farm overview/detail and unified lift-suspension | T07; protected state/visibility tests |
| [1093](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1093) | 2026-12-11 23:24 | `c31fa1ae` | Operations documentation: Record registered SENS template codes/names | No proof that provider delivery is enabled |
| [1091](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1091) | 2026-12-11 23:24 | `11a82e5a` | Moderation API: Broadcast hiding/listing and public visibility enforcement | T07; migration and repeated focused tests |
| [1094](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1094) | 2026-12-12 06:18 | `f19ecb89` | Admin web: Farm list/detail, confirmations, hiding and delegated login | T07; supplementary support tooling, 50 unit cases and recorded manual checks |
| [1123](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1123) | 2026-12-13 15:47 | `a0261d07` | Consumer chat: Group farms while retaining product context; disclose response mode | B12; 32 then 32 integrated passes |
| [1124](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1124) | 2026-12-13 16:34 | `fa7aae5e` | Pricing clarity: Explain registered comparison/schedule; refresh at date boundaries | B18; 40 then 40 integrated passes |
| [1125](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1125) | 2026-12-13 16:54 | `d30bb81d` | Approved contract: Category-aware minimum-information field matrix and rollout | B14; decision document, not enforcement alone |
| [1128](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1128) | 2026-12-13 17:32 | `61f5f754` | Capability fallback: Gate producer workspace polling on explicit source capability | T09; repeated source-on/source-off evidence |
| [1135](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1135) | 2026-12-13 19:30 | `2a207e3f` | Application response: Normalize application timestamps without changing instants | T10; 55 API plus 35 browser cases twice |
| [1129](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1129) | 2026-12-13 20:11 | `7769c518` | Publication validation: Enforce required producer facts at supported public boundaries | B14; repeated full server/both-mode tests and queue |

## Downloadable audit records

- [All 155 merged PRs in the wider context, with full Git-derived changed paths](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/wiki/evidence/release-readiness-2026-12-13/merged-pr-inventory.csv).
- [The exact 40-PR post-I5 set](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/wiki/evidence/release-readiness-2026-12-13/post-i5-pr-inventory.csv).
- [The complete bounded Linear issue index](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/wiki/evidence/release-readiness-2026-12-13/linear-issue-index.csv). Status is the tracker label; it is not automatically a fixed/deployed verdict.
- [Evidence manifest, source hashes and verification identities](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/wiki/evidence/release-readiness-2026-12-13/manifest.json).

## Changes that are not in the evaluated build

| Record | Actual disposition at cutoff | Consequence |
| --- | --- | --- |
| [#1104](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1104), order tabs/steps | Closed without merge | Proposed labels/step bar are not shipped. Re-plan after purchase-confirmation policy. |
| [#1105](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1105), muted color | Closed without merge | The calculated contrast improvement is branch evidence only. |
| [#1106](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1106), casual speech/greetings/haggling | Open at the assessment; merged to main after the assessment, at 22:32 KST on 13 December ([61994420](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/61994420770d0f442b05e365e173213307048062)); the final-build rerun is still outstanding | Branch live-model and deterministic tests do not close the main-build handoff condition. |
| [#920](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/920), preview/error/photo-slot browser tests | Open | Author's branch tests are not part of the evaluated integration suite. |
| [#1107](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1107), full report | Open draft | Its frozen Beta measurements remain distinct; its older release-status sentences need the corrections in this contribution. |
| [#1130](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1130), meeting records | Open draft | Team-reported submission/release history is identified as such; it is not an independently viewed receipt. |
| [#1131](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1131), risk/roles | Open draft | Preserve the owner’s pending update; no overlapping edits here. |
| [#1132](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1132), final Testing/Requirements/Design | Open draft | Current main evidence and pending documentation are distinguished. |
| [#1133](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1133), closeout register | Open draft | Submission completeness remains a separate team decision. |

These are status observations at the frozen cutoff. Later merges require a new build/evidence addendum rather than silently replacing the Beta measurements.

## Deployment and test identity

| Surface / evidence | Verified identity and observation |
| --- | --- |
| Final branch tests | `7df3425cdaf067b5719898a3b8bea0e943145550`; CI [49099770436](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/49099770436). |
| Full queue run | `7769c518cdac7c4a3fa39700842642d2823c6bdd`; CI [49101008425](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/49101008425), server 3,387/one skip, app 936/one skip, browser 419/15 skips; zero failures. |
| Railway API/source worker | [49102410579](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/49102410579): actual Deploying commit and API tag match `7769c518cdac7c4a3fa39700842642d2823c6bdd`; worker SUCCESS observed three times. |
| Consumer/producer Vercel | [49102410604](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/49102410604): both actual deployments and tags match `7769c518cdac7c4a3fa39700842642d2823c6bdd`. Admin/demo correctly skipped. |
| Read-only runtime responses | Health 200; public product 200 with new sanitized publicationInformation; unchanged legacy flags contractVersion 0/requiresV1 false/confirmed false. Producer bundle includes new publication/date/category/confirmation code. No authenticated production mutation. |
| Rollout limitation | First health probe returned 502 during startup; next probe was healthy ten seconds later. This recovered deployment-window observation is outside the 7–11 December Beta metrics; zero-downtime rollout is not claimed. |
| Main CI/Wiki | Main CI and publication-validation Wiki sync passed. The non-hotfix CI-full wrapper skipped heavy work; it is not counted as another full-suite execution. The actual full proof is the queue run above. |

The documentation publishing this inventory may have a later commit. That does not change the evaluated runtime identity. No store-binary or EAS-update equivalence is inferred from the web/API deployment tags.
