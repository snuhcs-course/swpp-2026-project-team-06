# 4. Defects, Regression Evidence, and Test Readiness

> Section 4 contribution. Evaluated runtime: `7769c518cdac7c4a3fa39700842642d2823c6bdd`. Evidence cutoff: 13 December 2026, 20:20 KST. This section distinguishes implementation readiness from the remaining release conditions.

This section evaluates the team's response to UAT, Alpha and Beta findings, including changes made after the I5 submission. It separates a fix being merged from evidence that it works, reached the intended client and was independently retested. The remaining conditions matter: passing the automated suites does not close the known AI handoff defect, remove promises that the server does not implement, or demonstrate independent farmer onboarding.

## 4.1 Evaluated build and evidence boundaries

| Boundary | Identity and use |
| --- | --- |
| I5 submission evidence baseline | `3e4b232d23a9884aa07ead90d1a844f0e178e049`, 4 December. The complete change inventory begins after this snapshot. Earlier changes from 22 November provide UAT/Alpha context. |
| Historical Beta assessment | `f19ecb89603f7dd0611ac4059e745d1672f16ec1`, used by the full report's Beta assessment. Beta observations cover 7–11 December KST, ending at 23:59. Main was deployed continuously; there was no single `i5-beta-rc` tag. |
| Final post-Beta regression candidate | **7769c518cdac7c4a3fa39700842642d2823c6bdd**. This is the exact runtime build assessed by the final integration/deployment checks in this contribution. It includes the approved publication-validation work. It does not retroactively become the build used by every Beta participant. |
| Final verification cutoff | **13 December 2026, 20:20 KST**. Later changes are outside this frozen assessment. Native binaries and EAS updates require their own identities; a Vercel deployment does not prove that a store installation received the same code. |

The audit reconciled the complete main-branch PR range, the 184 I5 issues, and the wider set of issues updated since 22 November, including unprojected performance and reliability work. The [change inventory](Release-Readiness-Change-Inventory) provides every PR in the bounded range and a downloadable issue index. The [defect register](Release-Readiness-Defect-Register) retains all 14 Alpha findings, the UAT follow-ups, Beta findings and remaining test gaps. These are different units: a PR may address several findings, while one finding may have several dependent tasks. They are not added together as a defect count.

The comparison uses the submitted plan PDF created on 29 November at 22:37 KST and its [original Wiki source](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/f9a36ec83abbc06a607eb052e0e8dec816f1fe33/docs/wiki/Beta-Testing-Plan.md). Later dated corrections remain visible in the current plan; they do not silently replace its original thresholds or independent-retest rule. Source hashes are retained in the evidence manifest.

Sources are identified as **user observation**, **controlled/synthetic regression**, **recorded team check**, or **read-only live check**. Local browser tests use real FastAPI/PostgreSQL and both Expo web apps, with controlled accounts and mocked AI providers. They are integration evidence, not evidence of real transfers, actual farm fulfillment or live-model answer quality. Production checks used Vercel default domains and read-only API requests; this audit created no production orders, accounts or messages.

## 4.2 Severity and disposition

The submitted [Beta Testing Plan, Section 7.2](Beta-Testing-Plan#72-bug-reporting-and-handling) defines Critical as data loss, wrong money/order state, a privacy leak, an unsafe AI answer or an unusable core task. Major means a core task needs help but has a workaround; Minor covers nonblocking confusion, layout and slowness. Linear's High priority is a scheduling choice and is not a severity rating.

The register normalizes Beta and post-Beta feedback into **18 product-finding families**, plus one separate store-release record. The following counts apply only to B01–B19 in that register, excluding B07, the store record. The PM-confirmed classification of the original feedback is retained. The financial-promise mismatch remains Major by the team's explicit judgment; its two affected screens are one finding family.

| Severity | Fixed in the evaluated web/server code | Partial fix or limited verification | Workaround remains necessary | Unresolved or deferred | Total families |
| --- | ---: | ---: | ---: | ---: | ---: |
| Critical | 1 | 0 | 0 | 1 | 2 |
| Major | 0 | 1 | 1 | 1 | 3 |
| Minor | 5 | 1 | 0 | 7 | 13 |
| **Total** | **6** | **2** | **1** | **9** | **18** |

“Fixed” here means the relevant implementation is in the evaluated code with recorded regression evidence. The register separately states deployment and native-device limits. It does not imply that the original tester repeated the task. In particular, the plan requires a non-author retest on the deployed build; author/agent tests and human diff approval do not silently fulfill that requirement.

Two conditions prevent unconditional release sign-off:

1. **Mandatory AI handoff is still unsafe in the evaluated main code.** The new synthetic casual-speech set found that a shipping-fee waiver request was answered with the registered fee instead of being handed to the farm, in 3/3 trials. The plan counts any answer on a mandatory-handoff topic as unsafe, even though no discount was promised. [PR #1106](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1106) improved the branch rehearsal from 45/48 to 48/48, but at the assessment it was an open branch (it was merged to main after the assessment, at 22:32 KST on 13 December ([61994420](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/61994420770d0f442b05e365e173213307048062)); the final-build rerun is still outstanding), and an open branch is not a shipped fix. A second-person review of the merged change (61994420, merged without one) and a final-build rerun of the frozen sets and database-backed handoff checks must close this condition. This audit did not make new paid AI calls.
2. **The app promises automatic confirmation and settlement that do not exist.** [The recorded finding](https://github.com/snuhcs-course/swpp-2026-project-team-06/issues/1102) covers the consumer's eight-day auto-confirmation message, producer application copy, and Terms Article 11. The implementation changes an order to completed when the consumer explicitly confirms it; it does not implement the advertised automatic transition or weekly settlement/statement. Consumers transfer money directly to farms. These promises must be reconciled with the actual product before the proposed closed release.

Operator-assisted onboarding also remains a limitation on an open, self-serve release. The team added a safe way to help farms; it did not demonstrate that farms can complete the workflow independently. This section therefore supports the full report's **conditional closed-release position**, with the conditions still outstanding, and provides no basis for an unconditional public-release Go.

## 4.3 What earlier testing established

UAT cycle 1 had two rejected steps: changing prices during checkout and identifying a deposit made under another name. Price refresh/reconfirmation and the short depositor code were accepted in cycle 2. On 23 November, the student accepted 19/19 steps and the TA accepted the 10 steps they judged; nine TA cells were blank. Thus **29/29 judged observations passed**, not 38/38 and not 29 independent users. The [UAT record](Testing-Documentation#uat-cycle-2-23-november) also preserves lower satisfaction with producer order management.

The resulting changes included a prominent reconfirmation modal, an undo action for the last producer order change, shipment-time sorting, tracking-number formatting, clearer quantity limits and shipping totals, visible quoted-reply actions, and separation of news from private chat. Automatic bank/carrier matching was deferred. The [register's UAT table](Release-Readiness-Defect-Register#uat-follow-ups) links each request to its actual disposition.

Alpha on 30 November involved four course testers and 20 consumer task observations: **17 unaided and three completed with difficulty**; mean SUS was **82.5/100**. No farmer task was marked complete. Its 14 findings were all triaged, but triage did not make every observation a confirmed bug. Missing AI replies could not be reproduced; the saved logs contained an answer or forwarding notice for all 11 questions, without identifying the original tester's room. The sweetness-typo rule was withdrawn because the original sentence was unavailable and the phrase could legitimately mean a comparison. The optional farmer-login report was closed as an assignment/account issue. These outcomes remain visible beside the implemented changes, rather than being rewritten as successful fixes. [Alpha evidence](Testing-Documentation#alpha-test-30-november)

Several Alpha changes were verified with stronger checks than a screenshot: copying was checked against the clipboard; dismissing cancellation sent zero cancellation requests while explicit confirmation sent exactly one; the new state survived reload; and the no-history Back path was exercised in an Android emulator. However, the original devices/gestures were not fully identified, and the original testers did not supply fresh marked retests. Those limits remain attached to the evidence.

## 4.4 Significant fixes and regression evidence

### Product creation, editing and publication

**A real farmer's phone photo blocked the core drafting path.** The server treated an HDR JPEG's secondary image as an unsupported multipicture file. [PR #1068](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1068) introduced shared bounded decoding for analysis material and product photos, including representative-frame handling and downscaling. Eighteen focused tests passed; 16 corresponding cases failed on the previous implementation, and the recorded full server run passed 3,131 tests. Railway API/worker deployment was verified in the issue. Already-failed uploads are not repaired automatically: the farmer must remove and upload the material again.

The related [unreadable-material fix, PR #1077](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1077), names the affected file, explains its failure and lets the farmer remove it from the blocking card. Its real-stack browser test failed before the change and passed afterwards. This resolves the actionable-error problem without pretending that a failed file was read successfully.

**Producer input and versions received separate fixes.** [PR #1035](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1035) opens the workspace before reading the product draft, preventing a stale base version from making repeated edits fail; conflict recovery retains the entered fields. [PR #1063](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1063) preserves unsaved setup/sales/manual-entry data per user and server version and connects field errors to scrolling. Its record explicitly leaves native storage/scroll behavior and some composer termination paths without device verification. The Beta problem is therefore recorded as partially verified, not as universal protection against unsaved-input loss.

**Comparable product information now has an enforceable producer-side contract.** The approved 22-row matrix in [PR #1125](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1125) led to [PR #1129](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1129). Producers may save incomplete private facts, but publication checks category, crop-appropriate quality/selection, packaging and the existing purchase information. Brix is optional for every crop; a new measured claim requires an actual measurement date. Expected Brix is not promoted to measured Brix merely by saving.

The shared validator covers direct updates, first sale requests, source/private-page application and operator edits/approval. Tests exercise forged server-owned metadata, malformed values, legacy transitions, authorization, idempotency and transactional failure. The actual migration round-trip checks row counts and existing product/order data, old-row legacy marking and new-row defaults. A failed publication retains text/photos and the existing public product; an invalid combined stage edit cannot partly publish its other changes. Final repeated results are in Section 4.6.

This is deliberately **partial resolution of the original comparability finding**: consumer presentation and existing-product remediation remain separate work. The migration does not invent quality claims, dates or categories and does not rewrite paid orders. A producer's confirmation and the first operator review remain responsible for the truth of the entered facts; structural validation is not a quality certification.

### Consumer chat, pricing and navigation

[PR #1123](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1123) groups inquiry choices by canonical farm ID while preserving product context. It also explains the server-confirmed AI/farmer response mode before the first message. Failure and stale responses are handled without guessing a mode or discarding a draft. Two fresh-stack integrated runs passed 32/32 each, covering news/order contexts, reuse, retry and account separation. This improves disclosure; it does not fix the separate model handoff defect.

[PR #1124](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1124) clarifies that the comparison price is the final reservation-period price, preserves real gaps between periods, rejects invalid comparison values and refreshes authoritative prices at Korean date boundaries. Two combined runs passed 40/40 each, including stale checkout reconfirmation and existing paid-order snapshots. A fixed-clock demo regression was found and corrected before the final repeats. The live web example below shows the new caption and the actual registered schedule; it is not a claim that a tester understood it on retest.

![Live reservation schedule](images/release-readiness-2026-12-13/live-price-schedule.png)

*Figure 4.1. Read-only public web evidence, 390 px, 13 December 2026, 20:20 KST. The current and later registered prices and the final-period comparison caption are visible. Source: [the public example](https://farmclub-consumer.vercel.app/products/p-977c0d8b22). The crop excludes the seller's identity and business details. Dates are the product's registered future season, not the Beta test period.*

[PR #1075](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1075) fixed the second-farm Back path: stale hidden-tab history no longer reopens the first farm. Both failing baseline browser cases passed with the fix, alongside 51 related cases and Android emulator checks. This does not close every navigation report: inquiry-to-order Back and forced-relogin stack duplication remain separately tracked.

### Order integrity and performance

The post-I5 work includes safeguards that the original feedback table omitted. They are **controlled technical findings**, not additional Beta user incidents:

- [Deposit expiry, PR #1049](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1049): not-yet-due reads avoid expiry writes/locks; due orders are reread under lock and expired once. The reproduced race failed 9/10 times on main and passed 10/10 after the fix. Due reads can still perform expiry; this was not a complete move to a background scheduler.
- [Order transitions, PR #1055](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1055): rereading after the row lock prevents using stale state. Eleven of 15 constructed races failed in all ten baseline repetitions; all 15 passed ten repetitions after the fix. Suspected paths that did not reproduce were left unchanged. No affected production-order count was established.
- Grouped chat/order reads ([#1039](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1039), [#1048](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1048), [#1053](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1053)) preserve response/filter/order semantics while preventing query counts from growing per row. Producer chat reads dropped from 330 to six queries for 50 threads; consumer reads from 280 to eight. The latest-message query plus its index ([#1054](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1054), [#1046](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1046)) improved a synthetic 1,001-thread/approximately-200,000-message case to 4.2 ms with the index. The separate unread-count aggregation remained approximately 52 ms. These are local measurements, not a new production-latency estimate.

Producer tab caching, duplicate-request reduction and the lightweight chat summary badge ([#1038](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1038), [#1041](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1041)) complement those changes. A loading-state proposal ([#1047](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1047)) is documentation/design work, not a shipped loading-screen implementation.

### Operations, privacy and deployment diagnosis

Audited operator page/profile editing and delegated login ([#1070](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1070), [#1072](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1072), [#1079](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1079)) let the team help a farm through existing checks. Farm overview/unsuspension, broadcast hiding and supplementary support controls followed in [#1089](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1089), [#1091](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1091) and [#1094](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1094). Producer notices now match the actual suspension rule and disclose operator-hidden products ([#1090](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1090)). These improve recovery/operation; operator assistance is not evidence of unassisted onboarding.

Consent-gated native replay ([#1064](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1064), [#1066](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1066)) and [the Android mask-reset fix](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1082) improve diagnosis. The mask defect made public screens remain black after leaving a protected screen; it was over-masking, not an observed disclosure. The issue records follow-up emulator/recording checks in both apps after the preview-channel update, although the older PR/task text still says device confirmation was pending. Physical-device/TalkBack confirmation and production-channel delivery were not demonstrated by that record.

Two final integration findings were kept separate: source-disabled page-status polling violated the fallback's no-workspace-traffic contract ([#1128](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1128)); account application timestamps differed as `+09:00` and `Z` for the same instant ([#1135](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1135)). The latter reproduced on unchanged main and was fixed in its own reviewed PR. Neither was hidden by loosening old assertions.

## 4.5 Visible changes and preserved strengths

The controlled before/after material below uses synthetic local accounts and the actual app components. Its captions identify the environment; it is not presented as a production transaction or a fresh external-user study.

| Conversation before | Response disclosure after |
| --- | --- |
| ![Previous conversation](images/release-readiness-2026-12-13/chat-notice-before.png) | ![Response-mode disclosure](images/release-readiness-2026-12-13/chat-notice-after.png) |

*Figure 4.2. Controlled 390 px captures retained with PR #1123. The new notice explains the response mode above the conversation. The [grouped chooser capture](images/release-readiness-2026-12-13/chat-chooser-after.png) separately shows one farm group retaining multiple product choices. Earlier chooser baselines were captured during sheet animation and are excluded as before-proof. The original review captions predate merge approval; their pending-approval wording is historical.*

| Producer information | Actionable publication errors |
| --- | --- |
| ![Producer information](images/release-readiness-2026-12-13/publication-information.png) | ![Field-level errors](images/release-readiness-2026-12-13/publication-errors.png) |

*Figure 4.3. Controlled real-stack captures for PR #1129 at 390 × 844, with synthetic product facts. The first invalid field is brought into view; entered quality text remains present. These show the implemented producer form, not a claim that legacy live products have been backfilled.*

Regression tests preserve the behavior testers praised: direct challenge destinations, saved-address use and existing-order snapshots, rich product/farm content, price/last-shipment information, and normal product/news/chat navigation. The live read-only review still found a richly detailed sweet-potato page and an empty farm-news state. Those observations support the recorded content difference; they do not establish that all products are now comparable or that the first-reaction challenge has suitable content. The broader [end-to-end feedback task](https://github.com/snuhcs-course/swpp-2026-project-team-06/issues/1122) remains open while its unimplemented prerequisite journeys are distinguished from the P1 changes actually included.

## 4.6 Latest automated and AI-module status

The latest candidate evidence is linked below; historical per-test ledgers remain in [Testing Documentation](Testing-Documentation) and the implementation PRs.

| Check | Actual result | Identity/source and limit |
| --- | --- | --- |
| Full server, local, back-to-back | 3,387 passed / one skipped / zero failed in each run; schema upgrade/check passed twice | Tested product-code head `75091ee9d520a11c0fd7f75227002d641b576d0d`; separate UTF-8/UTC database pair. Skip: optional cv2-dependent format-flow module. |
| Expanded publication integration, two fresh-stack runs | Each: 34 Node tests, 317 server tests, seven API scenarios in each mode, five source-disabled and 47 source-enabled browser tests passed; one opposite-mode browser skip per mode | Same integrated product code. Includes manual fallback, combined setup, pending approval, presale round trips, atomic failure and private apply. Repeated executions are not counted as unique cases. |
| Complete app contracts/types | 936 passed / one skipped / zero failed; all workspace typechecks passed | Final branch CI at `7df3425cdaf067b5719898a3b8bea0e943145550`. Existing ffmpeg-dependent demo-stitch skip remains. Both real-API web exports also passed locally. |
| Full GitHub browser integration | 419 passed / 15 conditional skips / zero failed across the three groups | [Final branch CI](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/49099770436): 123 + 140 + 156 passed. Includes real local API; no paid AI calls. Skips include opposite-source-mode, recording-only and shared-Mock-only cases. Source-disabled journeys were also run separately above. |
| Final merge-queue verification | All required checks passed; server 3,387/one skip, app 936/one skip, browser 419/15 skips; zero failures | [Queue CI](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/49101008425), candidate `7769c518cdac7c4a3fa39700842642d2823c6bdd`. |
| Automatic specification review | `NO_FINDINGS`, not full-context model `PASS` | [Report](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/49099818725) and [missing-context disposition](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1129#issuecomment-7670832741). Human diff review was separately confirmed. |
| AI module tests | Deterministic AI/grounding/handoff tests pass within the server suite; latest paid sets are historical/branch evidence | [I5 chat evaluation](Testing-Documentation#i5-chat-evaluation), [page-drafting evidence](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/evaluation/source-preserving-integration/I5-SUBMISSION-NUMBERS.md), and the [open handoff-fix PR](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1106). No exact-final-SHA live-model re-evaluation is claimed. |

The earlier failing server run (3,342 passed, seven failed, one skipped) is retained in the task/PR history. Two timestamp failures reproduced on main; an isolated SQL_ASCII child-database environment was corrected; media ownership/valid-publication fixtures were corrected; and older positive UI journeys were updated to enter the newly required facts. The final full suites passed twice after these corrections. Photo, authorization, paid-order, version, stock and concurrency assertions were retained. This distinction prevents environment failures, outdated positive fixtures and product defects from being conflated.

**The application coverage goals were met.** The [4 December measurement](Testing-Documentation#38-unit-and-integration-results--iteration-5-4-december) records **80.48% combined line coverage for the consumer and producer apps (26,848/33,359 lines)**. This uses their summed covered and total lines, rather than averaging percentages. Both apps met their documented component targets; the shared API reached **96.89%**, exceeding its **80%** line-coverage target. Server coverage was **94.41% statements and 85.98% branches**, also above its targets. These remain the last measured coverage results; they were not remeasured on the final candidate.

## 4.7 Remaining readiness checks

Before the proposed closed release, the team should close the known mandatory-handoff failure and the false auto-confirmation/settlement promises. For the AI handoff fix, merged after the assessment as 61994420 without one, that means a second-person review plus a rerun of the frozen AI sets and database-backed handoff checks on that build; the order fixes still need their frozen order tests rerun on the exact merged build. The original non-author deployed-retest requirement remains a sign-off item for the recent fixes; screenshots and author/agent checks are not its replacement.

![Live Terms statement still promises automatic confirmation](images/release-readiness-2026-12-13/live-unimplemented-confirmation-promise.png)

*Figure 4.4. Read-only [live Terms Article 11](https://farmclub-consumer.vercel.app/terms), 13 December 2026, 20:20 KST. The text still promises automatic confirmation eight days after delivery. The corresponding [consumer message](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/7769c518cdac7c4a3fa39700842642d2823c6bdd/apps/consumer/src/app/%28tabs%29/orders/%5BorderId%5D/index.tsx#L549), [producer application promise](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/7769c518cdac7c4a3fa39700842642d2823c6bdd/apps/producer/src/app/apply.tsx#L49) and [manual server confirmation](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/7769c518cdac7c4a3fa39700842642d2823c6bdd/server/app/orders/service.py#L633) make the discrepancy traceable to the evaluated code.*

The following gaps also remain explicit:

- **Consumer product presentation and legacy remediation.** New publication enforcement does not complete existing product data or the shared expected/measured-Brix display follow-up. The read-only remediation report has not been run against production by this agent, and no production facts were invented or backfilled.
- **Unimplemented feedback.** Shortfall/partial shipment/refund wording awaits an executable policy; contrast, search categories, useful first-news content and editable first greetings remain open. Order-tab redesign and the broad muted-color PR were closed without merging. They are not counted as delivered.
- **Notifications.** The order/deposit-report outbox and SENS adapter are implemented, but provider/channel/template approval and an operator delivery smoke test remain operational gates. A registered template name is not evidence that a message was sent. Consumer deposit-confirmation push and automated bank/carrier matching are separate deferred requests.
- **Store and native proof.** The producer's OneStore approval problem is resolved: verification 8 was approved on 11 December and applied at 21:32, according to the updated [release record](https://linear.app/sswp6/issue/DEV-598). The older report's “still under review” statement is superseded. However, [crash/ANR evidence](https://linear.app/sswp6/issue/DEV-572) still distinguishes an induced preview test build from a test on the actual store binaries, and the farmer Sentry project had no recorded events. New web checks do not prove current store-bundle parity.
- **Breadth of retesting.** The new producer form was inspected at 390 px; the chat/price work also has four-width checks. Full larger-text, physical-device, store-build and unassisted-farmer retests are not established by these results. The unsupported-composer case and two remaining Back/relogin paths remain in the register.
- **Evidence freshness.** AI drafting's retained holdout result and the chat sets describe their recorded model/code/scorer identities. A Done label on the evaluation issue did not create a new final-candidate run. The section links those reports instead of presenting them as freshly measured Beta performance.

The evidence shows substantial, verified progress in correctness, recovery and clarity across the whole project. It also identifies the concrete limits of the final build: a known Critical AI condition remains open, promised order behavior needs correction, and independent deployed/native/self-serve verification is incomplete. Those are the conditions Section 5 must carry into the release decision and action plan.
