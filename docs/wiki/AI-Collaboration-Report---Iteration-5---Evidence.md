# AI Collaboration Report – Iteration 5 – Member Evidence and Selected Inputs

**Team 6 — Farmclub**

This appendix collects each member's I5 contribution. Each entry identifies the source, preserves the contributor’s account and keeps their selected prompts in the original language.

## Zahra Gholami

[Original contribution](https://linear.app/sswp6/issue/DEV-391/i5-contribute-ai-collaboration-report-zahra#comment-5f5dc7bb-02ac-49f9-99ba-91d47b74c5fb)

Personal contribution · December 2, 2026 · DEV-391.

Period: November 23 – December 2, 2026, Asia/Seoul.

**Records reviewed.**
- I used the course Session Exporter 0.1.0 (commit `3251f6338e647fda5e7abb6f6108f6f176b5ae9f`) with `--tool both --from 2026-11-23 --to 2026-12-02 --timezone Asia/Seoul`.
- It selected 79 sessions in this repository: 20 Claude Code and 59 Codex. Many of the Codex sessions are worker agents started by an orchestrator session, not sessions I typed in. Two Claude Code sessions were excluded because their working directory moved outside the repository.
- The final re-scan passed. The redacted archive is kept privately, outside the repository (SHA-256 `37d375c3465e0b25cfd74b24e096c29a18f08e4a676a394f7451abcc59165151`).
- I read the messages I typed in those sessions. Automatic continuation notices, pasted teammate text, tool output and Codex's automatic approval reviewer are left out.
- Left out on purpose: sessions and messages where I asked an agent what other teammates had worked on or contributed. Those were for my PM follow-up, not for building anything.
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

[Contribution and appendix](DEV-396-jinwoo-review) (DEV-396). Chronological evidence and original prompts: [appendix](DEV-396-jinwoo-appendix).

## Minsun Kim

[Contribution](DEV-392-minsun-review) (DEV-392). Linked records: [PR #814](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/814).

## Hyun Park

[Contribution](DEV-438-hyun-review) (DEV-438). Chronological evidence and original prompts: [appendix](DEV-438-hyun-appendix).
