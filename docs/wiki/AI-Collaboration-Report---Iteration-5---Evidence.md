# AI Collaboration Report – Iteration 5 – Member Evidence and Selected Inputs

**Team 6 — Farmclub**

This appendix accompanies the [team report](AI-Collaboration-Report---Iteration-5) and collects each member's I5 contribution. Each entry identifies the source, preserves the contributor’s account and keeps their selected prompts in the original language.

## Zahra Gholami

[Original contribution](https://linear.app/sswp6/issue/DEV-391/i5-contribute-ai-collaboration-report-zahra#comment-5f5dc7bb-02ac-49f9-99ba-91d47b74c5fb)

Personal contribution · December 2, 2026 · DEV-391.

Period: November 23 – December 2, 2026, Asia/Seoul.

**Records reviewed.**
- I used the course Session Exporter 0.1.0 (commit `3251f6338e647fda5e7abb6f6108f6f176b5ae9f`) with `--tool both --from 2026-11-23 --to 2026-12-02 --timezone Asia/Seoul`.
- It selected 79 sessions in this repository: 20 Claude Code and 59 Codex. Many of the Codex sessions are worker agents started by an orchestrator session, not sessions I typed in. Two Claude Code sessions were excluded because their working directory moved outside the repository.
- The final re-scan passed. The redacted archive is kept privately, outside the repository (SHA-256 `37d375c3465e0b25cfd74b24e096c29a18f08e4a676a394f7451abcc59165151`).
- I read the messages I typed in those sessions. Automatic continuation notices, pasted teammate text, tool output and Codex's automatic approval reviewer are left out.
- Tool output, pasted teammate text, credentials, holdout material and the original logs are not published.

**Tools and models.**
- Claude Code with `claude-opus-5-5`, as recorded in the session metadata (a few `claude-sonnet-5-5` calls inside agent runs).
- Codex with `gpt-6.1-sol` for most of the drafting-pipeline work and UAT preparation, and `gpt-6-luna`, `gpt-6.1-terra` and `gpt-6-astra` in shorter sessions.
- Product models under test, not tools I wrote code with: the OCR and stage-1/stage-2 models of the draft pipeline, and the chat model (Claude Haiku 4.5).

### 1. Where AI Was Used

In I5 I was PM and kept working on draft filling. I used agents to:
- prepare UAT cycle 2 and the Alpha test (accounts, tester guides, sheets)
- redesign and measure the draft pipeline
- set up telemetry and crash reporting for Beta, and the matching privacy-policy text
- build consumer screens from tester feedback
- write the Beta plan, meeting logs and Linear issues, and draft team messages

I set the scope, made the product, privacy and evaluation decisions, tested the flows in the preview and approved merges.

- **UAT cycle 2 (11/23)** ([#770](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/770) DEV-439, [#774](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/774) DEV-440, merged): ID login for the existing UAT producer, account-label fixes and test fixtures. The agents also ran the tester scenarios in the browser before class and made the tester guide pages.
- **Source-preserving draft pipeline** ([#885](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/885), DEV-452, merged 12/01, high-risk). The page now copies the producer's own sentences instead of rewriting them, and asks the producer about anything risky. The product setup and file upload are one screen.
  - Benchmark v3.1, two paid runs on 47 development sources (public farm material and synthetic fixtures): 342 and 341 of 353 page facts, critical facts 150/152, 0 facts wrongly removed, 0 unasked forbidden phrases, 0 numbers not in the source.
  - Holdout, one run on the same code: 119/134 page facts, 9 facts wrongly removed, 4 unasked forbidden phrases. After fixing option prices, sold-out lines and extra fees found there, a $0 re-score gave 128/134 and 0 wrongly removed. That second number is not clean, because the fixes came after opening the holdout.
  - Earlier experiments (DEV-445–464) were opened as PRs [#794](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/794)–[#816](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/816). Most were closed without merging on 24 November and 2 December; [#798](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/798), [#799](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/799) and [#816](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/816) stay open as drafts.
- **Telemetry and crash reporting for Beta**: app crashes and freezes to PostHog ([#877](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/877) DEV-496), unexpected server errors to PostHog ([#882](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/882) DEV-498, high-risk), product events ([#897](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/897) DEV-492), privacy policy for PostHog and Sentry ([#871](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/871), [#873](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/873), [#921](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/921)), and a review-checklist line from what DEV-498 taught us ([#884](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/884) DEV-501).
- **Beta plan and Alpha triage** ([#867](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/867) DEV-386, [#925](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/925), [#929](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/929) DEV-407).
- **Consumer screens from tester feedback**: a welcome screen and its Back rules ([#919](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/919), [#927](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/927), [#930](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/930), merged; [#933](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/933) open), fan-card badges and a farmer's note ([#931](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/931), merged), a farm row on home ([#938](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/938), open) and a new farm profile page ([#941](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/941), open).

### 2. How I Revised the Prompts and Scope

- **From rewriting to copying the source.** While reviewing drafts on 11/24, I asked why the page did not simply keep the producer's own wording. The next day I chose the source-preserving version, with two conditions: fix broken or repeated sentences, and send time- or price-specific lines to a separate owner review. On 11/25 I added: "do not withhold anything … flag for the owner to review before publishing." That changed the pipeline from "drop what is risky" to "keep it and ask".
- **Orchestration with cheaper models.** For the experiment issues I asked the Codex orchestrator to give easy tasks to medium-effort agents and keep the strongest setting for hard ones. When results were low, I asked for a strong-model and weak-model run of the same change to see how much model strength mattered, and raised the test budget from $5 to $30 in total.
- **Failed runs are not results.** Two sources that failed during processing counted 19 essential facts as missed. I decided that a failed trial is not diagnostic and has to be retried, and that the app should retry and then ask the producer to try again, instead of showing a half-read page.
- **UAT scripts.** I made the agent compare everything with cycle 1 and the TA's sheet, and rewrite the cases in given → when → then form so testers would not need help.
- **Smaller pieces.** After a long DEV-452 branch I asked for "commits that are small units and manageable", and split the server-and-app PR from the evaluation tools.
- **Wording that fits the product.** For the welcome screen I rejected the feature list ("직접 채팅") and asked for copy about a fan community around farmers.

### 3. What AI Did Well

- **Loss attribution without new runs.** For each missed fact, the agent checked whether its words were in the text the OCR had read. Facts missing in both v3 runs were 19: 13 lost at extraction or page building, 6 at reading. That told me which stage to fix.
- **A blind review caught a privacy leak.** The first DEV-498 draft sent raw server exception text to PostHog. Database and validation errors can include names and addresses. When I asked whether our AI checks would have caught it, the agent reverted to that draft and ran a blind `/pr-review`, which flagged it as must-fix. I then added a checklist line: check where outgoing error and log text comes from (#884).
- **Root cause, not symptom, in the preview.** When the preview calendar showed past dates and every upload failed, the agent found the cause in its own setup, not in the code: it had copied my demo `.env`, which fixes the clock to 2026-10-07 and uses the mock AI provider.
- **Alpha triage.** It mapped every tester finding to existing issues, and found that `main` already had the cancel confirmation one tester reported as missing.

### 4. Errors and Limitations

- **Wrong conclusion written into Linear.** After Alpha, the agent read "no app events in PostHog" as "the store apps don't send data" and wrote that into DEV-407. I had already checked the apps on a phone on 11/29. A device breakdown showed that no tester used Android in Alpha; everyone used the website. It also used its own guess (an Android Back button) as evidence for this. The record was corrected, and I added rules: missing data is not breakage, and run the query that could disprove a failure before recording it.
- **Pipeline output that made no sense.** In preview QA I found a "구매 전 확인" section with nothing sensible in it, line breaks copied from the source layout, typos in the product name that were not flagged, and 18 approved photos that did not appear on the page. I went through five rounds of preview QA before merging.
- **Combining branches broke generation.** When I asked Codex to apply the latest producer-editor changes on top of my pipeline branch, generation broke: no photos, missing facts and incomplete review cards. The fix was a new single setup screen, decided with me.
- **UAT preparation.** Codex mixed up cycle 1 and cycle 2, answered about the test scope without reading the UAT sheet, and wrote a team message with wrong task assignments until I asked it to fact-check.
- **Acting without asking.** When I asked Claude Code to ask a teammate for access, it sent the Slack message from my account instead of drafting it. It also kept working after I had asked for a handoff, and agents kept asking whether PostHog exception autocapture was on after I had confirmed it (now recorded, #922).
- **Limits of the results.**
  - I changed the development gold after seeing failures, because some labels were too strict or contradicted each other. So the development scores are not independent.
  - The holdout was used once; the 128/134 figure comes after fixes made with the holdout open.
  - Owner review questions went from about 104 to 356 per run. The keep/drop list that should make this manageable is only a design proposal so far.
  - App events from the OneStore builds are still unverified; Alpha did not use them.

### 5. Human Decisions and Review

- **Evaluation:** benchmark labels and forbidden rules (11/28), the source-preserving direction (11/25), "removed is not deleted" (excluded text stays visible to the owner), health claims kept unless they promise exaggerated benefits, and a $30 total cap for paid runs.
- **Telemetry:** PostHog first for Alpha. When ANR needed native reporting, I decided to try Sentry and keep PostHog as the backup (11/29). The privacy-policy changes take effect immediately.
- **Screens:** I tested each change in the preview and chose the designs (welcome screen B, farm row B, profile design A, Back never opens the login screen).
- **Merges:** I read the diffs before merging. #776, #882, #884, #885 and #931 are high-risk; my review is recorded in each PR.
- **Hours** (from the PRs; Human is my own estimate, Agent is the agent's estimate): #885 Human 33h / Agent 약 35h; #770 Human 7h; #774 3h; #919 3h; #882 2h; #927 2h; #930 2h; #938 2h; #941 2h; the rest 0.5–1h each. I did not measure tokens.

### 6. Lessons and Next Steps

- **Check that the path was used before calling it broken.** The Alpha telemetry mistake came from reading missing data as failure.
- **Keep the producer's words and ask, rather than rewrite or drop.** This raised coverage on development data, but the owner review load is now the main cost.
- **A failed run is not a score.** Count it separately and run it again.
- **Next:** finish the keep/drop review list, verify app events on the store builds before Beta, and run a fresh holdout only once the pipeline is frozen.

### Later I5 Work (December 2–4, from PR records)

My contribution above covers November 23 – December 2. These merged PRs came after it. Each PR body records the tools, effort, what I did and any AI error; the details below are taken from those records.

- **Order and chat rules after Alpha.** A 10-box cap per order, with larger orders sent to the farm ([#963](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/963)); Enter sends on desktop only, while phone browsers keep Enter as a new line ([#973](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/973)); the producer 출하 tab shows the most recently shipped orders first ([#982](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/982)). I decided each rule and read each diff before merging.
- **One editor for every product** ([#974](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/974), Agent 약 5.5h / Human 3h). I decided that no one sees the old editor, including farms whose page was typed by hand: "they should just see the screen from the new flow when a farmer sets up a page that was created with only manually input text."
- **Consumer screens from the design board.** The farm-room sale row as a product button ([#993](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/993)), deposit reporting as the main action on order details ([#995](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/995)), Back on order details staying in the app ([#989](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/989)), and wording changes on the welcome, farm profile and home screens ([#1003](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1003), [#1004](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1004), [#1005](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1005)). I chose the designs and wording on the proposal boards and checked the captures.
- **Evaluation and testing records.** I set the clean holdout as the headline draft-pipeline number, with the re-score reported only as a diagnostic ([#977](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/977)), and added UAT cycle 2, Alpha and telemetry to the testing documentation ([#992](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/992)).

**AI errors recorded in these PRs.**
- [#963](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/963): the agent first added "많이 사/주문" to the bulk-order rule, which would have sent popular questions like "많이 사가나요?" to the farm. I removed it.
- [#989](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/989): the first fix hooked only the product screen and created a product ↔ farm loop on the emulator. The first "after" run used old code, because Metro had not picked up the worktree change.
- [#974](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/974): the agent asked a question again without reading my earlier answer, and put the Linear estimate into Human time.
- [#995](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/995): the old Expo web copy could report success when copying had failed; it now reports only a confirmed write.

### Representative Prompts

Times are Asia/Seoul as recorded in the session log. Typos are kept as typed.

- **2026-11-23 05:44 · Codex `5f372af8`:** but it's still wrong, because it should be given -> when -> then format
- **2026-11-24 14:26 · Codex `1b6aa10b`:** let's do it like this: I need you to coordinate/orchastrate implementing this using agents with different models based on task difficulty. however, do not use high sol unless it is a very difficult task. I believe all of the tasks here are not that difficult. so medium sol should work just well. If you disagree, write your reasoning in detail
- **2026-11-24 23:30 · Codex `1b6aa10b`:** i am reviewing right now, but I don't understand why we don't like just repeat the wrodings of the original material exactly as they are? why the current wording and propsoed wording change that?
- **2026-11-25 01:42 · Codex `1b6aa10b`:** do not withhold anything. create the page with that info, but flag for the owner to review before publishing the page (with an explanation)
- **2026-11-25 15:21 · Codex `1b6aa10b`:** in evaluation, if processing failure, that trial is not diagnostic; another trail needs to happen. what do you think?
- **2026-11-28 15:20 · Claude Code `94ab1512`:** I want to test to see if pr-review would have caught it. can you revert back to that version and run the test and tell me?
- **2026-11-28 20:41 · Claude Code `151c132d`:** from now on I want you to only make commits that are small units and manageable.
- **2026-12-01 16:10 · Claude Code `bd0fa57f`:** don't say 직접채팅. I want to highlight taht this i s like a fan community app for farmers, so use better wording to get that across. it is focusing too much on the features of the app but not so much on the essence and the human aspect of the app
- **2026-12-01 22:37 · Claude Code `af4a8954`:** how and why did you miss this before?

## Jinwoo Jang

[Original contribution](DEV-396-jinwoo-review) · DEV-396.

### Contribution to the team report

In our second UAT cycle, I initially asked Codex to make the producer’s reply button easier to find. Reviewing the design changed my request: “답장 요청 저거는 ui가 메시지에 딸려있어야지..” A farm could have two unanswered questions in the same chat. The producer needed to see which one the AI had handed over and quote it with one tap. Codex traced the handoff to an open request already linked to the buyer’s message. The regression test opened two requests, answered one, and checked that the other stayed open. Three failures also revealed that editing a message could lose the request marker in the API response. We corrected that before merge. [Implementation and tests, PR #802](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/802)

Design review required a different check. When I asked the agent to make our sticker captions consistent, I had to clarify that I wanted to keep the typeface and placement and change the relative text sizes. Seeing the stickers side by side gave me a reference I could point to. For chat, the equivalent was following two questions through the same conversation and checking what remained after one reply. [Sticker revision, PR #835](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/835)

I learned why I needed to repeat the QA myself even after the agent’s tests passed. A browser test can tap the right control on its first try because the author has already chosen it. A buyer still has to decide where to tap. In alpha, one tester expected to start a product inquiry from the chat tab. Another described going from chat to the product and back to chat to ask a question. Walking through these tasks myself and comparing my experience with theirs helped me catch friction that our tests had skipped. [Alpha feedback, DEV-518](https://github.com/snuhcs-course/swpp-2026-project-team-06/issues/911)


Draft preparation effort — Agent 약 0.5h / Tokens / Human 1.5h

### Appendix — chronological evidence and original prompts

I used Codex and Claude Code to translate UAT findings into changes to producer orders, AI-assisted chat and the news room. The excerpts below come from my original Korean inputs in project sessions on November 24. Times are Korea Standard Time. Each case links to its implementation or review record.

#### November 24 · Undoing a mistaken order update

**Work.** In the second UAT cycle, the discussion grouped several producer problems together. I separated a wording question from a more serious mistake: a producer could press the wrong order action. Making an order easier to identify and giving the producer a way to recover were two distinct requirements.

**Prompt excerpt · Codex, 11:47**

> 1번이랑 입금거절 실행취소 이거는 주문 관리에서 실행취소 이런거 버튼 필요하다는거임. 하나 잘못눌러버리면 곤란해짐 지금 구현해서.

**Result and review.** The change paired redesigned order cards with a server-backed undo action. That distinction mattered for acceptance: changing the label on a card would do little for a producer who had already recorded the wrong action. The merged PR records 18 passing server tests for order undo and identifies browser coverage for the producer flow. Those are engineering checks. We had yet to see how a farmer would use the revised controls in beta. [Order cards and undo, PR #819](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/819)

#### November 24 · Following an unanswered question from buyer to producer

**Work.** During our second UAT cycle, we discussed making the reply button easier to find. My first suggestion was to borrow a pattern from other messengers. When I reviewed the proposal, I realized that an always-visible reply button answered the wrong question. A producer opening a conversation needed to know *which buyer question the AI had handed over*. The thread could contain several.

**First prompt excerpt · Codex, 11:47**

> 5번은 답장 버튼을 좀 보이게 해야될거같긴 하더라. 다른 메신저 참고하면 좋을듯

**Revised prompt excerpt · Codex, 13:12**

> 대신 농가에 답장을 요청했어요 뜨는 거 기본적으로 유저가 답장 명시적으로 요청했을 때처럼 얘네도 생산자한테 답장 요청하게 하셈.

**Review comment excerpt · Codex, 13:24**

> 답장 요청 저거는 ui가 메시지에 딸려있어야지..

**What the agent found.** Codex asked whether tapping the request should open a reply quoting the original buyer question. I confirmed. It then traced the automatic handoff to an open request the server already stored against that message. The implementation used that relationship to mark the question with `replyRequested`. This also preserved a distinction we needed in the same thread: asking the farm to answer an unanswered question and asking it to check an answer the AI had already given. [Implementation and review, PR #802](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/802)

**What could still go wrong.** A screenshot with one question would look right even if sending a reply cleared every request in the conversation. The server test opened two handoffs, answered the first, and checked that the second stayed open. It also checked that a separate request to verify an AI answer kept its own status. During regression testing, three failures exposed a different defect: the reply-request marker was missing from message-edit responses. The implementation was corrected and the existing checks were kept. I reviewed the interaction and approved the change. [Two-question regression test](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/22b66cc5621323b516fd00917b570620c5585950/server/tests/test_handoff_reply_request.py) · [Verification record](https://github.com/snuhcs-course/swpp-2026-project-team-06/issues/800)

#### November 24 · Reviewing the news card before implementation

**Work.** I preferred the structure of the first order and news-card proposals, but wanted to inspect the spacing, photos and actions against the existing app. I asked for a side-by-side comparison so I could approve the parts that improved and keep the parts that already worked.

**Prompt excerpt · Claude Code, 16:51**

> 원본 A안을 보존하고 같은 로컬 페이지에 전후 비교로 띄워줘.

**Result and review.** The selected news layout grouped a post’s author, photos, text and reactions into one card. A buyer could reply privately to the farm. Producers had a separate view of replies. The November 30 alpha feedback exposed the limit of that change: participants still had trouble deciding whether to open news or chat. On December 2 we chose a separate news board and reserved the chat tab for one-to-one conversations. The board and its comment visibility rules were still at the design stage. [News cards, PR #820](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/820) · [Alpha findings and design decision, DEV-518](https://github.com/snuhcs-course/swpp-2026-project-team-06/issues/911)

#### November 24 · Correcting the agent’s sticker revision

**Work.** Seeing the generated stickers side by side showed that their captions varied in size. My first instruction mentioned both size and position. Fifteen minutes later I had to tell the agent which parts of the previous version I wanted to keep.

**Prompt · Codex, 19:04**

> 좀더 1:1 정사각형에 잘 들어가게 하고, 이모티콘들끼리 글자 위치랑 크기 좀 맞추면 좋을듯

**Correction · Codex, 19:19**

> 아까 폰트랑 위치 자체는  좋았는디. 걍 일관성있게 이미지를 다시 뽑으라는 말이었음. 이모티콘 간 텍스트 크기가 일정하게..

**Result and review.** My initial request for consistent captions had left the agent to decide whether the typeface and caption placement should also change. My correction named the approved reference and the one property I wanted to equalize. I then asked to see a sticker together with text in the redesigned news room. That gave me two concrete things to judge: whether the set looked coherent and whether an individual sticker still read well inside a post. The merged change included ten stickers and shared attachment controls. [Sticker assets and chat integration, PR #835](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/835)

#### November 24 · Removing a tap from photo sharing

**Work.** I had originally asked for a shared plus menu for photos and stickers. Once I saw the two extra buttons, I asked for a preview based on a messenger our users already knew.

**Prompt excerpt · Claude Code, 22:16**

> 카톡 참고해서 좀 해바.. 아티팩트 만들어서 보여조

**Result and review.** In the revised design, plus opens the photo picker directly. The smile button opens stickers, and selecting a sticker shows a preview that the sender can send or cancel. The PR records 22 passing browser cases in its post-review run, including preview, send and cancel. Its author also recorded that native iOS and Android devices had not been checked. That leaves the real-device keyboard and touch interaction as a separate verification question. [Revised photo and sticker controls, PR #844](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/844)

#### Takeaway

I found a blind spot in how I used AI for testing. Once I told the agent which control to press, its test started with a piece of knowledge that a first-time user still had to discover. That is why I spent time repeating the QA myself, even on flows that already had passing browser tests. On the producer side, I reviewed how a reply request appeared in the conversation. Seeing the control on screen helped me explain that it belonged on the buyer’s original question. On the buyer side, walking through photo sharing made me reconsider the extra tap I had asked the agent to build. [Handoff review, PR #802](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/802) · [Photo-sharing revision, PR #844](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/844)

Alpha testing also showed me the limit of my own familiarity with the app. I knew where product inquiries started. One tester expected to start in the chat tab; another described going from chat to the product and back to chat just to ask a question. [Alpha feedback, DEV-518](https://github.com/snuhcs-course/swpp-2026-project-team-06/issues/911)

### Other I5 Work (compiled from PR records)

This list was compiled by the PM from the PR bodies Jinwoo wrote; it is not his own account. It covers his merged I5 PRs not discussed above.

- **UAT cycle 1 fixes (11/23).** Stock alerts at checkout ([#780](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/780)), waybill formatting ([#781](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/781)), Enter to send with Korean input kept intact ([#782](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/782)), recovering failed sales-page saves ([#783](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/783)) and sales-period checks ([#784](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/784)). For these he had Codex write tests from the spec separately from the implementation and review each diff independently. He compared the screens, decided how the final stock dialog behaves and approved each merge.
- **Producer sales management (11/25–26).** Editing sale-period dates from the card ([#858](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/858)), allowing date changes on periods with orders and blocking only deletion ([#860](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/860)), dropping per-period box counts ([#861](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/861)) and one sales-management sheet on product cards ([#862](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/862), Agent 약 3h). He made each rule decision and directed the layout over several rounds.
- **Refund wording** ([#831](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/831), Agent 약 1.5h / Human 2h). He set how far to soften the refund labels. Recorded AI error: a plain text replacement duplicated the cancel wording, and a test locator was changed on the ordinary cancel button too; both were reverted and re-checked.
- **Admin visibility per product** ([#841](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/841)). He requested it and ran the prepared operations command himself.
- **After Alpha (12/2).** News moved out of the chat tab and inquiries start from chat ([#951](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/951), Agent 약 4h / Human 1.5h): he chose the wording, icons and badges on the design board and, reviewing the built screens, had the agent remove "농가 운영자만 봐요" from one-to-one chats. Also chat-list reply mode ([#957](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/957), run by a subagent and checked by him before merge), copying only the selected message ([#949](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/949)), product photo fitting ([#950](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/950)), and AI draft paragraph formatting with Claude Haiku 4.5 through OpenRouter ([#958](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/958)), where he compared before-and-after examples and chose the approach.

## Minsun Kim

[Original contribution](DEV-392-minsun-review) · DEV-392.

### Contribution to the team report

I used Codex to build and verify Farmclub’s first-follow welcome and five-activity challenge board. A buyer should see a welcome once, reach the farm introduction, and later see which actions actually counted. I asked to see those transitions in the product before approving the design. Codex connected the UI to saved activity, tested a returning follower, and compared the approved app screens with editable Figma frames. That comparison caught an error the functional tests could not see. Testing the same flow against the database also exposed a problem that a screenshot could never show: two buyers following at once could lose an update to the farm’s follower count. [Feature and review record](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/814)

### How the request changed the evidence

Three short excerpts show how my requests changed the work. My initial instruction was “provide screenshots directly from our product web-app.” After seeing the design, I asked for confirmation “by giving me screenshots, before syncing the new engagement screens to our Figma file too”. I approved the revised screens on November 25. The welcome reused the existing citrus illustration and showed the buyer’s persistent guest number. The challenge board used the same visual language, with a separate stamp and action for each activity. The 320-pixel app check exposed an awkward single-character wrap in Korean. Codex adjusted the layout and included each row’s state and action in its accessibility label. [Consumer task and design record](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/c291ea1c97e2fa5cb9a280ee0fcde57c5291c67a/apps/consumer/tasks/DEV-465.md)

My follow-up was “show me the each update actually work in the dashboard.” On one synthetic account, the recorded local app began at zero. Following a farm opened the welcome. Its button opened that farm’s introduction. The count reached one for the follow, two for a news reaction, three for a greeting, four for confirming a seeded delivered order, and five for saving a review. Reloading retained the result. This was one scripted web walkthrough backed by the real API. It demonstrated saved state across screens. It does not measure whether a first-time buyer can find each action unaided. The broader November 25 run on the approved screen revision passed seven API scenarios and 18 browser tests across four related suites. [Product tests](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/c291ea1c97e2fa5cb9a280ee0fcde57c5291c67a/scripts/e2e/customer-engagement.spec.ts) · [CI on the reviewed design revision](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/45599471406)

### Two errors and what corrected them

1. **The first Figma reproduction lost the blur behind the welcome.** Background lettering showed through the translucent card much more sharply than it did in the app. Checking the copy, colors and component names had missed this. The reviewer compared renders of the same state. Codex restored the 20-pixel background blur and exported the frame again. The app rendered Pretendard Variable, while the connected Figma environment still marked the font missing at review time. I could approve the layout and artwork with that limitation visible. [Approved frames and verification record](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/814)
2. **Taking a database lock still left the agent’s code using stale data.** The first implementation could reuse a farm object loaded before the lock. A second follower could overwrite the first buyer’s count even though both actions succeeded. Codex changed the locked query to refresh the row and reran the concurrency regression. On December 1 a separate integration step renumbered the migration to follow the latest main branch. The first automated specification review then flagged an unmapped migration path. Updating the PR’s evidence table and rerunning the check supplied the missing trace. [Server repair record](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/c291ea1c97e2fa5cb9a280ee0fcde57c5291c67a/server/tasks/DEV-465.md) · [Integration check](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/46660340461) · [Corrected specification review](https://github.com/snuhcs-course/swpp-2026-project-team-06/actions/runs/46661571638)

My part was judging the two designs on the product screens and deciding when Codex could update the shared file. The edits to the Figma blur and the database query were agent work. The first correction cost another export and visual comparison. The second required a regression run with overlapping requests. Zahra later reviewed the integrated revision before merging it on December 1. For a similar feature I would again ask for three pieces of evidence: the transition a buyer sees, the record that survives a reload, and the failure case that would invalidate the implementation. Each answered a different review question here. [Merge and human review](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/814)

Feature effort recorded for PR #814 — Agent 약 2.5h / Tokens / Human 5.5h. This covers the feature work. Report preparation is recorded in the [handoff](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a60971e6/docs/submission/tasks/DEV-392.md).

## Hyun Park

[Original contribution](DEV-438-hyun-review) · DEV-438.

### Contribution to the team report

Most of my work in this iteration was getting our two Android apps through OneStore review and fixing what the reviews exposed. OneStore rejected both apps on November 24 and the producer app again on November 26. The second rejection was a photo upload that failed with `Unsupported FormDataPart implementation` only inside the app. The agent had checked the first round of fixes in mock mode, where no upload request leaves the app. When it then reported the rebuilt APK as ready, I asked "안드로이드 애뮬레이터에서 확인은 된거야?" It had inspected the files in the APK but had not run that build. The emulator run I asked for turned up a separate picker error, which the agent later traced to how its own test APK had been repackaged. The producer app was approved on November 27. [Native upload fix, PR #869](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/869)

Producer QA found that a farm had no way to know when an order came in. I chose KakaoTalk Alimtalk. The agent proposed SOLAPI as the sending service, I approved its plan without checking the vendor, and it built the server side (#875). On November 29, while I was creating the API key, the console said text messages need a registered fixed IP. Our server on Railway has none. The agent had told me a few minutes earlier to allow all IPs. Once the restriction was on screen, it proposed dropping the SMS fallback and staying with SOLAPI, partly because the account setup was already finished. I rejected that reason ("이미 했다고 솔라피 하자는 말은 별로임.") and gave the criteria myself: widely used, cheap and without a fixed-IP requirement. We switched to NAVER Cloud SENS that evening (#892). The privacy policy naming SOLAPI had already been deployed, so the correction in #891 kept the original change record and added a dated fix to it. [Privacy policy correction, PR #891](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/891) · [SENS sender, PR #892](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/892)

On December 2 the agent gave me six things to prepare before re-applying for our Kakao business channel. I asked "카카오에서 리젝사유가 뭐였는데 너가 지금 말한게 다있었어?" It then quoted the rejection and separated its list. Two items came from the rejection and one was indirectly related. The other three were its own additions, written as if they were required. The same afternoon the store build stopped at an EAS prompt asking whether to run the APK on an emulator. The consumer build finished at 15:22, and the producer build could not start until I answered the prompt after 15:40. We had hit the same prompt on November 25, before the agent wrote `make apk` (#851). The script still does not handle it, and the agent's notes before this build named only the keystore question. [make apk, PR #851](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/851)

I now ask the agent what a check actually ran on before I submit anything to a store or a review. Mock mode, a look inside the APK and the APK running on an emulator gave three different answers in this iteration. For reviews from Kakao and OneStore, I ask for the reviewer's exact text first and compare the agent's plan against it.


Draft preparation effort — Agent 약 0.5h / Tokens / Human 0.5h

Hyun's chronological evidence and original prompts are on his own page: [appendix](DEV-438-hyun-appendix).
