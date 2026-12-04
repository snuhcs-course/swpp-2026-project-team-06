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
  - Earlier experiments are kept as open PRs ([#794](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/794)–[#816](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/816), DEV-445–464).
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

### Appendix — chronological evidence and original prompts

I used Claude Code for store release work, producer order notifications and a few fixes found along the way. The main session ran Fable 5.2 for planning, review and the console steps I did together with it. Code and document changes went to Opus 5.5 subagents. The excerpts below are copied from my Korean inputs in that session, typos included. Times are Korea Standard Time. The full conversation is not published.

Other merged PRs from this period that are not discussed below: Sentry for Android ANR and native crashes in both apps ([#899](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/899)), the collaboration map moved into the repo with a CI check ([#771](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/771)), store-review fixes after the first rejection ([#827](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/827), [#828](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/828), [#830](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/830), [#836](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/836), [#837](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/837), [#842](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/842), [#843](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/843), [#849](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/849)), and smaller account and store-config changes ([#705](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/705), [#747](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/747), [#749](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/749), [#750](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/750), [#751](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/751), [#767](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/767), [#768](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/768)).

#### November 24–27 · An upload that only failed in the app

**Work.** OneStore rejected both apps on November 24. In the producer app, the new-product and edit screens went blank. The consumer app showed test farms and products to the reviewer. I asked the agent to find the cause and also to look for other problems of the same kind before we resubmitted.

**Prompt · Claude Code (Fable 5.2), November 24, 18:46**

> 둘다 리젝당함
> 근원을 추측하고, 비슷하게 일아날만한 리젝사유를 나열하고 찾고 수정한다.

**Result and review.** The blank screen came from a web-only `window.addEventListener` call that React Native does not support, and the editor had no error boundary (#828). Test-account farms were hidden from public users on the server (#827). The audit produced fixes for several other issues, including an error screen with a retry button (#843). The consumer app was approved. On November 26 the producer app was rejected again: uploading a cover photo failed with `Unsupported FormDataPart implementation`. Expo SDK 57 replaces the global `fetch` in the app, and the new `fetch` rejects React Native style file parts. The PR records why we missed it: the earlier checks ran in mock mode, so no upload request was ever sent. The fix sends uploads with `XMLHttpRequest` in the app and adds a check that fails if the old pattern comes back (#869).

**Prompts · Claude Code (Fable 5.2), November 26, 18:28**

> 안드로이드 애뮬레이터에서 확인은 된거야?

> 애뮬레이터에서 확인해봐

The agent had reported version 9 as ready to submit. When I asked, it said it had checked that the fix was in the APK's files but had not run that APK. It had tested the fixed code by putting it into the previous version 8 APK. The emulator run I asked for showed "사진을 선택하지 못했어요" right after choosing a photo. The agent later found that this came from its own repackaged test APK, which had lost files under `META-INF/services`, and recorded the correction in the issue files. The real picker upload worked on Android 15. I resubmitted, and the producer app was approved on November 27. [Native upload fix, PR #869](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/869)

**What could still go wrong.** While testing the next fix (#872), the agent's test APK downloaded the production bundle through an over-the-air update. Its local-only test login was then sent to the production server four or five times. All attempts returned 401 and nothing was created, but it was a test hitting production. The agent now turns off `expo-updates` in test APKs. That fix itself had also started from a wrong cause. The issue was filed for a crash screen that only happened with a seed account the agent had modified locally. The real problem was a request loop: while an account waited for renewed consent, the chat badge request failed with 403, the session reloaded the user, and the badge request ran again. Before the fix the emulator logged 91 failed chat requests in 15 seconds. [Badge loop fix, PR #872](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/872) · [Issue record](https://github.com/snuhcs-course/swpp-2026-project-team-06/issues/870)

#### November 27–29 · Order notifications: SOLAPI, then NAVER Cloud SENS

**Work.** Producer QA found that a farm had no way to know when a new order came in. I asked the agent for options and chose KakaoTalk Alimtalk.

**Prompt · Claude Code (Fable 5.2), November 27, 21:56**

> 카카오 알림톡 하자

**Result and review.** The agent wrote the server side against SOLAPI: an outbox table, a sending loop with retries and limits, masked phone numbers in logs and an SMS fallback when Alimtalk fails (#875). SOLAPI was the vendor in the agent's design draft on November 27. I accepted its nine recommendations at once ("알림톡 추천대로 해", November 28, 02:27) without checking the vendor myself. Before merging, it told me every check had passed. I looked at the PR and replied:

> 아닌데 spec-code-review fail인데

(November 28, 13:40.) There were two `spec-code-review` runs on the same commit. One had failed because the PR body was edited while the check was running, and the agent had read only the successful one. It pushed an empty commit so the check ran once on a clean state. [Alimtalk server, PR #875](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/875)

On November 29 I went through the SOLAPI console with the agent. It told me to allow all IPs for the API key because Railway has no fixed outbound IP. The key screen then said SMS and RCS need a registered IP and cannot allow all IPs. The agent proposed creating an Alimtalk-only key. I did not understand what that meant for the fallback:

**Prompt · Claude Code (Fable 5.2), November 29, 17:39**

> 무슨말인지 이해못함.
> 알림톡 안되는 경우만 문자하는거아니었나? 너말대로 하면 문자는 못하는거 아닌가

It confirmed that its suggestion dropped SMS completely and apologized for not saying so. When I asked whether other vendors had the same rule and how prices compared, it found SOLAPI was the most expensive of nine vendors in a public comparison. It still recommended staying, partly because the business verification and sender number were already done on SOLAPI.

**Prompt · Claude Code (Fable 5.2), November 29, 17:57**

> 이미 했다고 솔라피 하자는 말은 별로임.
> 많이 쓰고 안정적이면서, 많은 서비스들이 쓰는 싼곳으로 하자. 그리고 고정ip이런거 없는곳으로

With those criteria it compared four vendors and found in NAVER Cloud's API documentation that IP restriction for SENS is optional. I replied "SENS로 가자" one minute later.

**What we changed.** The sender was rewritten for SENS with request signing tests, and SOLAPI code and settings were removed (#892, #898). The privacy policy was the harder part. #889 had already named SOLAPI as the processor for order notifications, and the agent checked with `curl` that this text was live on farmclub.kr/privacy. I wanted the record to stay honest, so #891 kept the November 29 change entry and added a correction on the same date. It names NAVER Cloud and states that no personal data had been sent to SOLAPI because sending had not started. The retention period was rewritten from the SENS terms instead of copying the one-year period from SOLAPI. [Policy entry, PR #889](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/889) · [Policy correction, PR #891](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/891) · [SENS sender, PR #892](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/892)

**What could still go wrong.** The first real order notification on production still has to be confirmed by a person (AC-18-8). The SENS Alimtalk templates and the Kakao business channel both needed review before anything can be sent. The vendor question should have been settled before #875 was written. Nobody checked the IP rule until I was on the key screen.

#### December 2 · Preparing the Kakao channel re-application

**Work.** Kakao rejected our business channel review because it could not see a connection between the business on the registration certificate and the Farmclub channel. It also asked for products to be visible on the website.

**Prompt · Claude Code (Fable 5.2), 14:17**

> 1
> 그리고 카카오톡 재신청전에 해야할거 리스팅

The agent answered with six items under headings like "꼭 확인할 것" and "하면 통과 가능성이 올라가는 것". They included rewriting the channel description and adding the Korean service name to the website.

**Prompt · Claude Code (Fable 5.2), 14:20**

> 카카오에서 리젝사유가 뭐였는데 너가 지금 말한게 다있었어?

**Result and review.** It quoted the rejection text and marked each of its six items. Two were in the rejection: products visible without logging in, and business information on the site. One was indirectly related: attaching evidence images. The other three came from a general notice on the review page, its own guess and its own suggestion. It said it had made them sound required. The only thing I still had to check was whether farmclub.kr shows products without logging in. That check led to the home-screen change in the last section.

**What could still go wrong.** The re-application has not been reviewed yet. Whether the site shows enough products depends on real listings, not on the code.

#### December 2 · A store build that waited at a prompt

**Work.** I built both apps for the OneStore resubmission with `make apk`, the target the agent added on November 25 (#851). It builds the consumer app and then the producer app.

**Prompt history · Claude Code (Fable 5.2)**

On November 25 at 12:07 I asked for the Makefile ("makefile PR 진행해"). At 12:26 the same day I pasted this line from my terminal into the session:

> ? Install and run the Android build on an emulator? › (Y/n)

On December 2, before the build, the agent told me to answer the keystore question with the existing keystore and to paste anything else it asked. It said the producer build would start on its own after the consumer build.

**Prompts · Claude Code (Fable 5.2), 15:39 and 15:40**

> 어떤상황이야?
> 빌드 끝났어?

> 터미널 안보임. 너가 쳐

**Result and review.** The consumer build had finished at 15:22. The producer build had not started because the terminal was waiting for an answer to the emulator prompt. The agent could not type into a running terminal. It brought the terminal window forward and told me to press `n`. Both builds were done when I checked at 16:32, version 13 for consumers and 10 for producers, from the same main commit.

**What could still go wrong.** `scripts/eas.mjs` still does not answer this prompt, so the next build will stop at the same place unless someone is watching. [make apk, PR #851](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/851)

#### December 2 · Ended and upcoming products on the home screen (in progress)

**Work.** We have few products, and products whose reservation period has ended disappear from the home screen. Both the Kakao review and first-time visitors see a near-empty store.

**Prompt · Claude Code (Fable 5.2), 16:44**

> 판매 완료된상품 메인에 보여주면안되나. 다마 판매완료라고 적어두고 어때

The agent checked the rules first. Sold-out products were already shown. Ended, paused and not-yet-open products were hidden. A product opening next season would not appear at all. I decided to show every ended product with no limit and to include products whose reservations have not opened yet. The agent then put three card treatments side by side on one home screen. It recommended (나), a light gray overlay with a dark band at the bottom, because the fruit stays visible and the text contrast is 12.5:1. Its own table noted that (나) differed less from a card that is still on sale.

**Prompt · Claude Code (Fable 5.2), 17:34**

> (가) 나머지는 판매하고있는상품과 별찿이없어보임.
> 품절도 같이 변경
> 일시중지는 안넣는거
> 추천대로 진행

**Result and review.** I chose (가), a dark gray overlay with white text in the center, and asked for sold-out cards to use the same style. Paused products stay off the home screen. (가) measured 4.2:1 on bright photos in the proposal, so the overlay is being darkened to reach at least 4.5:1. Development has started under DEV-541 and has no PR yet. I still need to compare the before and after captures on a phone before it merges.
