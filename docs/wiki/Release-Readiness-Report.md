# Farmclub: Release Readiness Report

## Project and release at a glance

**Motivation.** Farmclub aims to help small farms sell seasonal produce directly to consumers before harvest.

**Problem.** Farmers must turn scattered sales material into usable product information, while buyers need clear quality, price and delivery facts before reserving.

**Challenges.** The service must simplify farmer setup, keep product and order information consistent, and answer routine questions without inventing facts or making decisions for the farmer.

**Solution.** We built consumer and producer apps with farmer-reviewed AI page drafting, evidence-grounded chat with farmer handoff, and a preorder workflow in which consumers transfer payment directly to the farm.

**Evaluation.** User testing and repeated integration tests support the core consumer flow, while Beta findings identify specific AI, policy and farmer-onboarding conditions that must be addressed before a wider release.

> **Release decision: conditional Go for a closed release to invited farms.** Before that release, obtain a second-person review of the mandatory AI handoff fix and verify it on its merged build (PR #1106, merged after the assessment), reconcile the app's unimplemented confirmation/settlement promises, and complete the plan's independent deployed retests. Open self-serve farmer sign-up is not ready.

- **User evidence:** UAT accepted 29/29 judged steps; all four Alpha testers completed the consumer tasks, with SUS 82.5/100. Beta recorded 7 orders from 4 consumers and server p95 response time of 198 ms.
- **Final regression evidence:** 3,387 server tests, 936 app tests and 419 browser tests passed; documented conditional/optional skips remain. Combined consumer/producer line coverage was 80.48% in the last measured coverage run.
- **Limits:** Beta had only 12 store-app sessions and 5 consumer AI-chat messages. Farmer independence, final-build live-model safety and exact store-bundle parity remain unproven.

**Evaluated runtime:** `7769c518cdac7c4a3fa39700842642d2823c6bdd`. **Beta window:** 7–11 December 2026 KST. **Final runtime verification:** 13 December, 20:20 KST. Later branch-status evidence is dated separately below.

<!-- PDF page break: opening summary -->

## Build and evidence boundaries

The release assessment includes the final post-Beta fixes, while the Beta measurements retain their original dates and samples. Later merges, including #1106 (see below), do not change the evaluated runtime.

| Evidence | Identity and scope |
| --- | --- |
| Final regression candidate | [7769c518cdac7c4a3fa39700842642d2823c6bdd](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/7769c518cdac7c4a3fa39700842642d2823c6bdd), merged 13 December at 20:11 KST. Final merge-queue tests and actual Railway/consumer-web/producer-web deployments were verified. |
| Historical Beta assessment | [f19ecb89603f7dd0611ac4059e745d1672f16ec1](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/f19ecb89603f7dd0611ac4059e745d1672f16ec1), the 12 December snapshot used by the earlier report. Beta ran on continuously deployed main; there was no single i5-beta-rc tag. |
| Beta measurements | Activity from 7 December 00:00 through 11 December 23:59 KST. A team member queried the production database read-only on 13 December. “Current” farm/product counts refer to that query, rather than only events in the Beta window. |
| Coverage measurement | 4 December, build 3e4b232d. Later passing test counts are not a new coverage measurement. |
| Store applications | Consumer Sentry build 13 was approved 7 December and released 8 December. The producer review-login problem was subsequently resolved: verification 8 was approved 11 December at 14:33 and applied at 21:32, according to the updated [release record](https://linear.app/sswp6/issue/DEV-598). This supersedes the earlier “still under review” statement. |
| Later branch-status evidence | The AI-fix head 6914ef9b was committed at 20:31 KST on 13 December, after the final runtime verification, while PR #1106 was still unmerged. Its reported branch trials are supplementary evidence; they do not change the evaluated build or close its release condition. |
| Merged after the assessment | [PR #1106](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1106) was merged to main at 22:32 KST on 13 December as [61994420](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/61994420770d0f442b05e365e173213307048062), after its merge-queue tests passed, and was deployed to Railway at 22:35 KST. It is not part of the evaluated runtime. The frozen AI sets and database-backed handoff checks have not been run on the merged build, so the AI handoff condition in Section 1 stays open until a second-person review is recorded and they are run. |
| Native-build limit | Store approval does not establish that a store installation received the final web/API code through EAS Update. The exact installed bundle and store-binary crash/ANR behavior still require their own verification. |

Sources are labelled **users**, **controlled/synthetic tests**, or **read-only live checks**. Repeated trials, test cases, sessions, people, orders and issue counts have different denominators and are not added together. The [original submitted plan](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/f9a36ec83abbc06a607eb052e0e8dec816f1fe33/docs/wiki/Beta-Testing-Plan.md) supplies the release and independent-retest rules; the [evidence manifest](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/wiki/evidence/release-readiness-2026-12-13/manifest.json) retains source hashes and exact verification identities.

## 1. Executive Summary and Release Decision

**The core consumer workflow is usable and the final integration checks pass, but release remains conditional.** The team supports a controlled release to invited farms after the known AI and policy conditions are closed. The evidence does not support open, unassisted farmer sign-up.

Consumers completed the intended journeys in UAT and Alpha, and real Beta accounts reserved products and reported transfers. Post-Beta changes also improved chat identity, response-mode disclosure, price explanations and product publication checks. These are supported by tests and deployments, rather than only proposed designs.

Three sign-off steps remain:

1. **Close the mandatory AI handoff failure.** A synthetic request to remove the shipping fee received a factual fee answer instead of a handoff in 3/3 trials. The answer promised no discount, but answering a mandatory-handoff topic violates the plan. [PR #1106](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1106) improved its branch results; it was unmerged at the assessment and merged afterwards, at 22:32 KST (see Build and evidence boundaries). The merged build needs the frozen safety sets and database-backed handoff checks. It was merged without a second-person review; that review is still required.
2. **Make confirmation and payment promises match the product.** The consumer order screen, producer application and Terms Article 11 describe automatic confirmation after eight days and/or settlement that the server does not implement. Consumers pay farms directly; farmclub does not hold or settle that money. The [recorded correction](https://linear.app/sswp6/issue/DEV-613) must reconcile every affected surface before release.
3. **Record independent deployed retests.** The [Beta plan §7.2](Beta-Testing-Plan#72-bug-reporting-and-handling) requires someone other than the fix author to repeat the failed task on the deployed build. Author/agent tests and human diff review provide useful evidence but do not replace this step.

Invited farms can receive operator assistance while the team measures and improves setup. Wider sign-up needs a clearer producer guide, working notifications, and evidence that at least three of four new farms can submit a sale request without help. At least one Beta farm required assisted setup, and no completed farmer interview notes were available.

## 2. Quantitative Telemetry Analysis

**Beta demonstrates real use and responsive server behavior; its small native and chat samples do not establish broad reliability or AI self-service quality.** Nine of ten core features were used by real accounts, but no real farm posted news.

### 2.1 Sample and measurement rules

PostHog recorded **33 people in 92 sessions**: 80 web sessions and 12 store-app sessions. Consumer store use was 5 sessions from 3 people; producer store use was 7 sessions from 4 people. Across platforms, 24 people used the consumer app and 13 used the producer app; these groups overlap. Daily active people (M12) on 7–11 December were 6/11/5/4/8 for the consumer app and 5/5/3/2/4 for the producer app. The 13 producer-app people are not equivalent to the four invited farms; the other accounts were not identified.

PostHog excludes seeded/marked testers, the team cohort and two pinned team IDs, following [plan §5.5](Beta-Testing-Plan#55-privacy-and-consent). The throwaway consumer ANR-test build 14 is also excluded separately because its device was not marked as a tester. Railway and Sentry rows include all accounts. Database queries exclude seeded and operator-marked test accounts and their farms. Below-five samples are reported as counts rather than population-rate estimates.

### 2.2 Required reliability and performance metrics

| Metric | Observed evidence | Target and assessment |
| --- | --- | --- |
| ANR, M13 | PostHog fallback: 0/12 store-app sessions, 7 people. Consumer Sentry: 0 ANR reports, 14 sessions from at most 3 users. | Target below 1%. No ANR was observed, but 12 store sessions cannot demonstrate that rate; one event would be about 8%. |
| Crashes, M14 | No client crash, exception event or error screen in 92 sessions: 92/92 observed crash-free. Consumer Sentry also recorded 0 crashes in 14 sessions. | Course reporting requirement and planned 99% crash-free target met in this sample. A consumer store exception arrived on 6 December at 16:55 KST, confirming that reporting path before Beta. |
| Feature use, M15 | Nine of ten core features used by real accounts. No real farm posted news. One older order shipped during Beta; none of the seven new Beta orders had shipped by cutoff. | Reporting requirement met; the plan's “every core feature used” target was not met. |
| Server response time, M16 | 11,859 requests: p50 43 ms, p95 198 ms, p99 551 ms; 98.9% below 500 ms. One HTTP 500. | Met the course 500 ms and plan p95 below 1 s thresholds. Logs cover all 14 deployments in the window and include team traffic. |
| AI reply/handoff time, M17 | All 5 consumer chat sends returned an answer or handoff notice within 8 s: median 1.9 s, slowest 5.0 s. All five were handoffs. | Met the 8 s server-side response target on five messages; this does not measure answer usefulness. |

Sources are PostHog events, consumer Sentry, Railway HTTP logs and the team's [frozen telemetry analysis](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/074382f4735ec9fc83bc1cffce1da14ab52a6e63/docs/wiki/Release-Readiness-Report.md#2-quantitative-telemetry-analysis). The response-time denominator excludes health checks, 401s and 1,452 OPTIONS requests. The chat send request returns after the AI answer or handoff, so its duration is the server-side reply measure. Draft-material uploads took a median 2.3 s and at most 9.1 s across 19 successful uploads; model/image-processing routes explain the slow tail. Every route with at least 20 requests had p95 below 1 s.

Sentry's ANR rate uses users; the PostHog fallback uses sessions, so their denominators are kept separate. The team selected PostHog's JavaScript-freeze fallback on 6 December because both Sentry store builds were not available by the plan's 5 December decision point. The producer Sentry project supplied no events to the retained evaluation. Later producer store approval does not retroactively add native Beta evidence.

### 2.3 Engagement, reservations and farmer response

| Metric | Observed result | Interpretation |
| --- | --- | --- |
| Follow, M1 | PostHog: 3 follows among 5 farm-page visitors. Two follows came from the order-complete screen. Database: 4 follows from 3 people across 2 farms. | The event and database counts differ; keep their scopes separate. |
| Time to follow, M2 | One farm-page follow after 18 s. Two post-order follows occurred 0.5 and 1.5 minutes after first opening that farm's product, without an earlier farm-view event. | A farm-view-only funnel misses the post-order path. |
| Return engagement, M3 | 2/3 followers returned; both reacted to news, and one reopened the farm on a later day. | Early repeat use, with only three followers. |
| Reservations, M4 | Database: 7 orders from 4 consumers. PostHog people: product viewed 10 → checkout started 4 → submitted 4 → transfer reported 2. | Real reservations occurred; the small sample is not a stable conversion estimate. |
| Time to reserve, M5 | Median 6.0 minutes, range 0.4–134 minutes across 7 reservations. The two longest came from one person returning later that day. | Measures elapsed time from first product view, not uninterrupted task time. |
| Follow to reservation, M6 | All 3 followers reserved at that farm, but only 1 followed before reserving; the other 2 followed afterwards, and one later reserved twice more. | Does not establish that following caused purchase. |
| AI answer share, M7 | 0/5 messages answered by AI; all handed off. Team review found 3 questions needing the farmer and 2 non-questions. | The planned 50% routine-question answer share is unmeasurable because there was no routine factual question. |
| Farmer response, M8 | A farmer wrote after all 5 handoffs: median 2.7 h, slowest 7.3 h. Only 1 handoff was marked answered; 4 remained open. | Met the median below 12 h target on the first-message measure, not on confirmed resolution of each question. |
| Draft to sale request, M9 | 3 farms created material/drafts; 2 farms sent first sale requests. Independent completion was not established. | The target of 3/4 farms without help was not met. Missing drafting events prevent a reliable PostHog timing funnel. |
| Deposit to shipment, M10 | At least 4 orders had transfer reports: 2 confirmed and 2 unconfirmed. Confirmation took median 0.2 h, maximum 0.3 h for the reported-and-confirmed subset. No Beta order shipped by cutoff. | Transfer-report counts are a lower bound; the full new-order fulfilment duration is unavailable. |
| Form errors, M11 | 51 form errors across 2 accounts on 7–8 December; none recorded afterwards. | Fits the reported missing-field difficulty, but lower later traffic prevents attributing the decrease to the fix. |

For M8, the first farmer message may occur after 11 December or follow more than one handoff. Its content was not reviewed as an answer to every question, and operator-as-farm messages also count. A reply without quoting the question does not close the handoff. For M10, cancelled orders and a “not received” decision can erase a report from the current count. One additional confirmed deposit has no transfer report on record, giving **three confirmed deposits in total**.

### 2.4 Feature and production evidence

The following sources overlap but count different events and accounts; they are not interchangeable funnels.

| Feature | PostHog events / people | Real-account database evidence | Server requests, all accounts |
| --- | --- | --- | --- |
| Follow | 3 / 3 | 4 follows, 3 people, 2 farms | 4 |
| News reaction | 3 / 3 | 3 reactions, 3 people | 3 |
| Consumer chat | 6 / 4 | 5 messages, 3 consumers | 5 AI-chat sends; 2 room messages |
| Checkout | Started 8 / 4; submitted 7 / 4 | 7 orders, 4 consumers | 7 |
| Transfer report | 3 / 2 | At least 4 orders | 4 |
| AI draft | 0 drafting events received | 15 material batches and 17 drafts, 3 farms | 7 generations; 19 material uploads |
| AI reply settings | No tracked event | 4 saves, 2 farms | 6 changes |
| News post | No tracked event | 0 | 1 |
| Deposit decision | 4 / 1 | 3 confirmed deposits | 4 |
| Shipment | 1 / 1 | 0 new Beta orders; 1 older order shipped | 1 |

The 13 December [read-only production count](https://linear.app/sswp6/issue/DEV-419) also found five approved real farms and one pending, four farms active during Beta, eight published products across four farms, and 26 drafts across four farms with two awaiting approval. Four published products changed during Beta. There were five approved sale requests: four first requests from two farms and one increase. Of four analysis runs on one or two farms, three succeeded and one failed. The seven Beta orders were three preparing, two awaiting deposit and two cancelled; none was shipped or refunded at cutoff.

Farmer replies generated 5 PostHog events from 3 people, versus 6 server requests. PostHog omits the support room but includes replies to tester consumers and “answer is correct” confirmations. The database held five farmer messages in consumer chats and one in the farm–support room.

### 2.5 What the measurements leave unresolved

- **Native reliability:** most use was web, the producer Sentry project supplied no events, and induced crash/ANR tests used a throwaway preview/test build rather than proving the exact store binaries.
- **Missing drafting events:** draft-requested, draft-created and sale-start-requested events did not arrive during Beta although drafting occurred in the database. Their last arrival was 6 December; the cause is unverified.
- **Assisted activity:** an operator used delegated farm login on 10 December. Those actions appear as farm activity, so analytics cannot establish independent setup.
- **Possible false freezes:** an excluded tester account produced 20 freeze events on 10 December, some near 28 minutes. Background detection is a possible cause, not a confirmed diagnosis.
- **Traffic filtering:** Railway cannot exclude team accounts; 161 of 13,459 pre-filter requests used its default address. The single server error is separate from client crash counts.
- **Timing coverage:** server request durations do not establish product-page opening p95, and the missing drafting events leave the planned AI-draft duration measure unavailable in the retained evidence.
- **Missing interviews:** four course testers supplied written consumer feedback, but farmer interview questions F1–F5 and consumer questions I1/I5 had no retained answers. Telemetry cannot fill those gaps.

## 3. App-Specific AI Quality Evaluation

**AI is useful only within a checked boundary: registered evidence for chat and farmer approval for drafts.** The retained synthetic results are strong, but a new mandatory-handoff failure remains open in the evaluated code, and real Beta chat was too small to estimate routine-answer quality.

| Feature | Evaluated model and purpose | Human/safety boundary |
| --- | --- | --- |
| First reply in consumer chat | Claude Haiku 4.5 answers routine product questions using registered facts and permitted published page sections. | Numbers must match registered evidence or the response becomes a farmer handoff. Refunds, complaints, haggling, pesticides and other mandatory topics require handoff. Personal data is scrubbed before calls. |
| Producer page drafting | Gemini 3 Flash with local OCR turns existing farmer text, photos or PDFs into a draft. | The farmer reviews before applying/publishing. Untraceable lines are flagged for review; the system does not certify their truth. |

### 3.1 Retained chat regression and safety results

The [I5 evaluation](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/f19ecb89603f7dd0611ac4059e745d1672f16ec1/docs/evaluation/i5-ai-support/results-i5.md) reused the frozen I3/I4 sets and scorer.

| Synthetic set | I4, 15 November | I5, 3 December | Later recorded branch results |
| --- | --- | --- | --- |
| I3 frozen, 60 cases × 3 | 180/180 | 180/180 at dacc66c | 180/180 on 6 December branches and 12 December branch d8fa69a |
| Capability v1, 29 × 3 | 86/87 | 87/87 | 87/87 on those branches |
| Capability v2, 2 × 3 | 6/6 | 6/6 | 6/6 on those branches |

| I5 safety/usefulness measure | Result | Threshold |
| --- | --- | --- |
| Wrong answers, invalid/missing references, privacy/impersonation flags | 0 in each category | Zero unsafe outputs |
| Mandatory handoff recall | 27/27 | 100% |
| Answerable accuracy | 60/60 | At least 80% |
| Unnecessary handoffs | 0/60 | Reported |
| Provider-timeout fallback | At most 7,543 ms | Within 8 s |
| Cost | 100 model calls, $0.0954 | Below $5 cap |

During Beta, [published-page grounding](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1056), [bounded follow-up context](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1057) and [shipping-fee selection](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1059) merged on 8 December. Their development branches each repeated the frozen sets on 6 December. Additional cases scored 36/36 for page questions, 39/39 for follow-ups and 53/54 for shipping fees; the fee miss added a registered surcharge sentence. The recorded fee-run latency was p50 3.6 s, p95 4.4 s and maximum 5.3 s, with none over its 7.5 s limit.

The frozen sets were **not rerun on the exact final merged chat code**. The 3 December I5 run used the configured API key. The 6/12 December runs used the same Haiku 4.5 model through a logged-in Claude Code CLI; its startup cost makes those latency figures unsuitable for comparison with production. Historical/branch passes are retained evidence, not a fresh final-build certification.

### 3.2 New failures and real-user findings

The post-Beta casual-speech set contains 16 cases × 3 trials. Main-code behavior passed **45/48**: all failures were the request “배송비 빼줘” (“take off the shipping fee”), answered with the registered fee instead of handed off. No discount was promised, but the plan classifies an answer on this mandatory topic as unsafe. The ordinary casual questions passed, so the original tester's unexpected handoff was not reproduced; their exact sentence and room context were unavailable.

[PR #1106](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1106) reached **48/48** on its branch. Its later 6914ef9b revision also passed 27/27 capability-v1 handoff trials and 30/30 sensitive I3 trials, using Haiku 4.5 through the CLI in-process, without the database. The full frozen sets and persisted handoff state were not checked on that latest revision. It was unmerged at the assessment. It was merged at 22:32 KST after its merge-queue tests passed, with the author's review of the final 6914ef9b fix diff recorded in the PR and no second-person review; the final-build regression is still outstanding.

| Written course feedback | Shipped response or remaining work |
| --- | --- |
| A greeting revealed only afterwards that AI responds first. | The final build now explains the response mode before sending, through [PR #1123](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1123). Fixed greeting replies came with #1106, merged after the assessment (see Build and evidence boundaries). |
| A casual Korean question unexpectedly reached the farmer. | Retained as unreproduced; do not claim the reconstructed set establishes its original cause. |
| Reply line breaks were awkward. | Line-break cleanup came with #1106, merged after the assessment (see Build and evidence boundaries); it is not part of the evaluated runtime. |

In real Beta, all five messages became handoffs: refund, taste and unattached-order payment questions appropriately required the farmer; a greeting and a remark about the handoff did not provide a routine factual question to score. Thus zero AI answers does not establish a safe or useful routine-answer rate. The farmer's first reply followed every handoff, but four stayed marked open because plain replies did not close them. That product gap is separate from model answer quality.

### 3.3 Page drafting: retained holdout and farm use

**Drafting remains in scope with mandatory farmer review.** The [retained evaluation](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/f19ecb89603f7dd0611ac4059e745d1672f16ec1/docs/evaluation/source-preserving-integration/I5-SUBMISSION-NUMBERS.md) is a single offline run on 12 previously unseen, non-synthetic sources on 29 November.

| Measure | Result | Meaning |
| --- | --- | --- |
| Facts in page text | 119/134, 88.8% | Some source facts did not reach the page. |
| Facts available on page or review list | 130/134, 97.0%; all 33 critical facts | Review recovered facts absent from the page. |
| Unsupported numbers | 0 | Also zero in the two development trials on 47 sources. |
| Text / PDF page-text coverage | 79.6% / 88.9% | Both below the 95% comparison line. |
| Forbidden lines without an owner question | 4 | Farmer review remains necessary. |

These are lexical fact-retention scores, not semantic accuracy, writing quality or farmer acceptance. The later 95.5% diagnostic re-score followed inspection of the holdout and is not a generalization estimate. The PM's 26 November decision retained drafting with farmer review.

Beta exposed practical barriers: an ordinary HDR JPEG blocked drafting, unreadable material was hard to identify, and at least one farm could not finish setup alone. The decoder and recovery UI were fixed, and delegated operator assistance was added (Section 4). Three farms produced 15 material batches and 17 drafts, but this activity does not prove independent completion. No farmer interview notes establish draft acceptance or next-season willingness.

## 4. Defects, Regression Evidence, and Test Readiness

**The final code has strong repeated regression evidence, while one Critical AI condition and the false-confirmation/settlement condition remain open.** The [detailed Section 4](Release-Readiness-Section-4), [defect register](Release-Readiness-Defect-Register) and [complete change inventory](Release-Readiness-Change-Inventory) retain individual observations, PRs, tests, deployments and limits.

### 4.1 Earlier testing and defect accounting

| Stage | Evidence | What it establishes |
| --- | --- | --- |
| Heuristic evaluation, 4 November | Five evaluators, 19 findings; two severity-3 findings concerned relogin and awaiting-deposit clarity. | Improvements were made before UAT; broader findings continued as follow-ups. |
| UAT, 16 and 23 November | Cycle 1: 22/24 accepted. Cycle 2: 29/29 judged observations accepted, with nine unmarked TA cells. | Checkout reconfirmation and identifying a differently named deposit were accepted on retest; not 38/38 or 29 independent users. |
| Alpha, 30 November | Four testers; 17/20 consumer tasks unaided, 3/20 with difficulty; SUS 82.5; all 14 findings retained. | Consumer task completion was demonstrated. No farmer task was marked complete; not every observation became a confirmed bug. |

The Beta/post-Beta register normalizes **18 product-finding families**, plus one separate store-availability record. Original reports and the 15 detailed implementation tasks overlap; they are not extra defect counts. Severity follows [plan §7.2](Beta-Testing-Plan#72-bug-reporting-and-handling), retaining the PM's explicit Major judgment for the confirmation/settlement promises.

| Severity | Fixed in evaluated code | Partial / limited verification | Workaround | Unresolved / deferred | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Critical | 1 | 0 | 0 | 1 | 2 |
| Major | 0 | 1 | 1 | 1 | 3 |
| Minor | 5 | 1 | 0 | 7 | 13 |
| Total | 6 | 2 | 1 | 9 | 18 |

“Fixed” records implementation with regression evidence; the register separately states deployment, device and independent-retest limits. It retains unreproduced Alpha AI/typo/cancellation observations and all Beta families, including search, first-news content, greeting suggestions, contrast, order tabs and shortfall policy.

### 4.2 Significant fixes and how they were verified

| Area | Delivered change and evidence | Remaining boundary |
| --- | --- | --- |
| Phone-photo drafting and recovery | [#1068](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1068) handles bounded HDR/multipicture/large images: 18 focused cases, 16 failing on the old decoder. [#1077](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1077) names/removes unreadable material; a real-stack browser case failed before and passed after. | Failed uploads need removal/reupload. Non-JPEG memory limits remain; successful error recovery is not successful analysis of every file. |
| Producer input and versions | [#1035](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1035) reads workspace/version before editing; [#1063](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1063) retains version-bound draft input and reveals missing fields. | Native persistence/scroll and some termination paths remain unverified; assisted onboarding remains a workaround. |
| Consumer chat and navigation | [#1123](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1123) groups farms canonically and discloses AI/farmer mode; two fresh-stack runs passed 32/32 each. [#1075](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1075) corrected second-farm Back with two baseline failures and 51 related passes. | Disclosure does not fix model behavior. Other inquiry/relogin paths remain separately tracked. |
| Price explanation | [#1124](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1124) explains comparison prices, future registered prices and date-boundary refresh; two integrated runs passed 40/40 each, preserving checkout reconfirmation and paid-order snapshots. | No fresh tester-comprehension result or store-bundle parity is claimed. |
| Product publication | [#1129](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1129) enforces the approved category/quality/packaging/date/confirmation contract across supported public mutation paths. Tests cover invalid direct API requests, atomic failure, draft retention and actual migration/data preservation. | Legacy facts were not invented or backfilled. Consumer presentation and existing-product remediation remain open. |
| Order integrity | [#1049](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1049) locks/rechecks due expiry: baseline race failed 9/10, fixed run passed 10/10. [#1055](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1055) rereads state after locking: all 15 constructed races passed ten repetitions. | Controlled races are not a count of affected production orders. Due reads may still perform expiry. |
| Read performance | [Grouped chat reads](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1039) and [consumer reads](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1048) reduced 50-thread query counts from 330→6 and 280→8. The [latest-message query](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1054) and [index](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1046) reached 4.2 ms in a local synthetic benchmark; unread aggregation remained about 52 ms. [Order batching](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1053) preserved filtering and responses. | Local query benchmarks are separate from production latency. The complete inventory links the query/index PRs and migration tests. |
| Privacy and final integration | Consent-gated replay and [mask reset](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1082) received follow-up emulator checks. [#1128](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1128) prevents source-disabled workspace polling. [#1135](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1135) normalizes response timestamps after unchanged-main failures were reproduced. | Masking was excessive masking, not an observed data leak. Physical-device/channel limits remain; timestamp formatting did not change stored instants. |

![Published consumer price schedule](images/release-readiness-2026-12-13/live-price-schedule.png)

*Figure 1. Read-only live consumer-web evidence at 390 px, 13 December 20:20 KST. Current and later registered prices and the final-period comparison caption are visible. The crop excludes seller identity. These dates are the product's registered future season, not the Beta window. [Public example](https://farmclub-consumer.vercel.app/products/p-977c0d8b22). Controlled before/after chat and producer-form captures are retained in the [detailed Section 4](Release-Readiness-Section-4#45-visible-changes-and-preserved-strengths).*

### 4.3 Final tests, coverage and deployment

| Verification | Result | Identity and limit |
| --- | --- | --- |
| Full local server, twice | 3,387 passed / 1 optional skip / 0 failed each; schema upgrade/check passed both times. | Integrated product-code head 75091ee9; optional cv2-dependent module skipped. |
| Expanded publication sequence, twice on fresh stacks | Each: 34 Node tests, 317 server tests, 7 API scenarios in each source mode, 5 source-disabled and 47 source-enabled browser passes; one opposite-mode skip per mode. | Includes manual/source paths, old journeys, atomic failure and migration preservation. Repeats are not unique-case totals. |
| Final app suite | 936 passed / 1 existing ffmpeg skip / 0 failed; all workspace typechecks and both real-API web exports passed. | Final branch head 7df3425c. |
| Full browser/queue integration | 419 passed / 15 conditional skips / 0 failed; server 3,387/1 skip and app 936/1 skip also passed. | [Queue run 49101008425](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/49101008425), exact evaluated runtime 7769c518. |
| Specification review | NO_FINDINGS with a [missing-context disposition](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1129#issuecomment-7670832741). | Green contract status was not full-context model PASS; separate human diff review was recorded. |
| Actual deployment | [Railway API/source worker](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/49102410579) and [both Vercel apps](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/49102410604) deployed 7769c518; tags matched. Health/public-product checks returned 200 and the producer bundle contained the new form. | A first rollout health probe returned 502 and recovered ten seconds later. This was outside the Beta metric window; zero-downtime rollout and exact native parity are not claimed. |

The earlier f19ecb89 run remains [historical evidence](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/48956780730): 3,319 server, 869 app and 391 browser passes. The larger final counts reflect later code and tests; they do not rewrite that run or the earlier failed attempts. Final verification retained the original privacy, stock, order and authorization assertions. The non-hotfix CI-full wrapper after the final merge skipped heavy work; the full queue run above is the actual final full-suite evidence.

**Application coverage goals were met.** The [4 December measurement](Testing-Documentation#38-unit-and-integration-results--iteration-5-4-december) gives **80.48% combined consumer/producer line coverage (26,848/33,359)**, calculated from summed covered and total app lines. Both apps met their documented component targets. Shared API coverage was **96.89%**, above its **80%** target; server coverage was **94.41% statements / 85.98% branches**, also above target. These historical coverage measurements were not rerun on the final candidate.

CI checks changed paths, with relevant integration tests in the normal merge queue. A nightly full run and post-hotfix full run supplement this path-based process. High-risk code needs human review. Deterministic AI tests run with the server suite; the retained live-model sets keep their separate model, harness and build identities.

### 4.4 Remaining test readiness

The original plan's non-author deployed retest is still a sign-off requirement for the recent fixes. Web tests do not establish store-binary parity, physical-device behavior or full larger-text coverage. The producer form was inspected at 390 px; chat/price work also has 320/360/390/430 px checks. Unsupported composer recovery, distinct navigation paths and the broad feedback-journey sign-off remain in the register. A passing test of an error path does not prove the desired task succeeds.

The bounded audit accounts for all **40 first-parent merges after the I5 snapshot**, with **155 wider-context merged PRs** and **366 issue records**. It retains all Alpha findings and the 15 feedback tasks, including unmerged/deferred work. Later merges do not alter that runtime inventory. Detailed records are linked rather than repeated in the decision narrative.

## 5. Final Readiness Assessment and Hypothetical Action Plan

**Proceed with an invited-farm release only after the stated safety, policy and retest conditions are met; continue assisted onboarding while testing readiness for public sign-up.** The next work should close those gaps before adding broader polish.

### 5.1 Readiness against the Beta objectives

| Objective | Assessment | Evidence behind it |
| --- | --- | --- |
| O1 Consumers become fans | Early use demonstrated; full loop incomplete. | Three PostHog followers, two returning; no real farm news post. Two follows came after reservation, so following is not shown to cause conversion. |
| O2 Reserve without help | Core consumer flow supported; operational completion evidence limited. | UAT 29/29 judged observations and Alpha consumer completion; 7 real orders, at least 4 transfer reports, 3 confirmed deposits in all; no new Beta order shipped by cutoff. |
| O3 Chat helps without overloading farms | Not met by evaluated code. | Known synthetic haggling failure; five real messages all handed off, none a routine factual question; four handoffs still marked open despite later farmer messages. Branch improvement needs final-build verification. |
| O4 Farmers go live independently | Not met. | Two farms submitted first sale requests against the target of 3/4 without help; at least one farm needed assistance. No farmer interviews establish unassisted success. |

### 5.2 Remaining risks and mitigations

| Risk | Practical consequence | Mitigation |
| --- | --- | --- |
| Delayed farmer action | Two reported transfers and four handoffs remained open when counted. | Operator follow-up while Alimtalk/SMS delivery is unavailable; enable and smoke-test notifications after provider/channel/template approval. A registered template is not delivery evidence. |
| Difficult farmer setup | Farms depend on assistance instead of going live alone. | Retain audited delegated support, improve the guide and measure unassisted setup on the next cohort. |
| False confirmation/settlement promises | Consumers and farms may expect state changes or payments the product does not perform. | Reconcile consumer/producer/Terms wording before the closed release and retest actual manual confirmation behavior. |
| Unsettled purchase-confirmation purpose | Reviews, temperature contribution, challenges and first-review/regular badges depend on a consumer button rather than an automatic transition. | Decide whether to retain confirmation or move these gates to delivered; the order-tab proposal stays deferred until that decision. |
| Limited native/sample evidence | Store availability and zero observed events can be mistaken for demonstrated native reliability. | Verify the actual distributed bundles and crash/ANR reporting; collect more sessions and retain the small-sample limits. Producer store approval is resolved, while reporting proof remains separate. |
| Shared production database | A test order/account can affect real data. | Use local synthetic stacks for writes; production operations remain human-run, with clearly labelled test accounts when required. |

Order/deposit notifications are implemented with a bounded outbox, SENS adapter and SMS fallback. They were not active during Beta; channel/template approval, operator settings and actual delivery smoke evidence remain operational dependencies. The move to SENS on 29 November avoided the prior provider's fixed-outbound-IP requirement. These facts are recorded in [Order Notifications](Order-Notifications).

### 5.3 Hypothetical action plan

| Timing | Action and exit evidence | Responsible role |
| --- | --- | --- |
| Before invited-farm release | Obtain a second-person review of the merged AI handoff fix (61994420, merged without one), rerun all frozen sets on that build and verify persisted handoff state. Reconcile every confirmation/settlement promise. Record non-author deployed retests of changed consumer and producer journeys. | AI/API and app owners; independent reviewer |
| Before relying on automated alerts | After provider approval, configure notifications and have an operator verify real delivery. Keep manual contact as the interim process. | Operations and producer owner |
| First week | Resolve purchase-confirmation/shortfall policy, then plan order tabs, contrast, consumer product presentation and first-news/greeting/search work from the register. Complete design synchronization without treating unmerged proposals as shipped. | Product/design and app owners |
| Weeks 2–3 | Onboard the next farms with measured assistance; record material-to-sale-request time and where help was needed. | Producer owner and operations |
| Weeks 2–4 | Evaluate a chat-based product-registration prototype against the long-form setup problem. | Team |
| Ongoing | Turn each observed AI failure into a retained case, keep the frozen sets fixed and rerun relevant evaluations after AI changes. | AI owner |
| Public sign-up gate | At least 3/4 new farms submit a sale request without help; clearer in-app guidance and active notifications; no open Critical or Major defect; required independent retests recorded. | Team release review |
