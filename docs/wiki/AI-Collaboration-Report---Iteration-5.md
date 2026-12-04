# AI Collaboration Report – Iteration 5

**Team 6 — Farmclub | December 2026**

**Contributions** — Zahra Gholami, Jinwoo Jang, Minsun Kim and Hyun Park. **Development tools** — Claude Code (Opus 5.5, Fable 5.2) and Codex (GPT-6.1 Sol for most work, GPT-6 Luna and GPT-6.1 Terra for shorter tasks). [Member evidence and selected inputs](AI-Collaboration-Report---Iteration-5---Evidence)

## 1. Where AI Was Used

Zahra (PM) directed the source-preserving draft pipeline ([#885](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/885)), Beta telemetry ([#877](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/877), [#882](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/882)), Alpha triage and consumer screens. Jinwoo directed the producer reply flow for handed-over questions ([#802](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/802)), order undo ([#819](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/819)), stickers ([#835](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/835)) and the chat and news restructuring. Minsun directed the first-follow welcome and challenge board ([#814](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/814)). Hyun handled the OneStore releases ([#869](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/869)) and order notifications ([#892](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/892)).

**Where we did not use AI.** Product rules and design choices, running UAT and Alpha sessions with testers, production settings and production commands (a team rule), and merge approval.

## 2. Actual Prompts and Revisions

Prompts worked better once they described what a user should see, or what evidence we needed. Jinwoo changed "make the reply button easier to find" to "답장 요청 저거는 ui가 메시지에 딸려있어야지..", because one chat can hold two open questions. Zahra moved drafting from rewriting the farmer's text to keeping it: "do not withhold anything … flag for the owner to review before publishing". Minsun asked for screenshots from the product itself, then a walkthrough showing the activity count rise from zero to five and survive a reload. When the agent reworked his stickers' fonts and placement as well as size, Jinwoo named what to keep: "아까 폰트랑 위치 자체는 좋았는디 … 이모티콘 간 텍스트 크기가 일정하게.."

## 3. What AI Did Well

- **Tracing causes.** For [#802](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/802) Codex found the handoff already stored on the buyer's message and attached the reply there; its test caught that editing a message dropped the marker (Agent about 3h, Human 0.5h).
- **Loss attribution without paid runs.** For each missed fact, the agent checked whether the OCR text contained it ([#885](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/885)).
- **Checks that screenshots miss.** For [#814](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/814), comparing app and Figma renders caught a missing background blur, and a concurrency test showed two simultaneous follows could lose a count update.
- **Blind review.** `/pr-review` flagged that a [#882](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/882) draft sent raw server errors, which can contain names and addresses, to PostHog. We added a checklist line ([#884](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/884)).

We did not measure time saved; each PR records agent and human hours instead.

## 4. Errors and Corrections

- **Missing data read as breakage.** After Alpha, an agent wrote in Linear that the store apps sent no events; every tester had used the website. Cost: a record to correct and a PostHog check on 12/2.
- **Checking the wrong setup.** Wrong dates and failed uploads in Zahra's preview QA came from the agent's demo `.env`, not the code. Cost: a QA round spent on bugs that did not exist.
- **Unsupported claims.** Agents cited the wrong AC (caught by our spec checker, fixed in [#973](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/973)) and called crash reporting "wired" before device checks.
- **Answering without reading the source.** Preparing UAT cycle 2, Codex mixed up cycles 1 and 2 and drafted a team message with wrong assignments. Cost: the message was redrafted after Zahra asked for a fact-check.
- **Stale data under a lock.** Minsun's follow code reused a farm row read before the lock; Codex refreshed it and reran the test.
- **Combining branches without checking.** Merging the latest editor changes into the draft-pipeline branch broke generation. Cost: five rounds of preview QA before [#885](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/885) merged.

## 5. Manual Fixes and Review

The PR records show no code edited by hand in I5. When agents kept getting something wrong, we stopped prompting and decided ourselves: the source-preserving direction, a $30 cap on paid runs, the 10-box limit ([#963](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/963)), Enter-to-send on desktop only ([#973](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/973)) and order undo as a separate requirement ([#819](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/819)). We read every diff before merging and repeated key flows by hand.

## 6. Takeaway

Agents were most reliable when given the user's goal and a way to disprove their own conclusion, and least reliable when they turned a missing signal into a fact. We now ask, before anything goes into Linear, a PR or the wiki: what would prove this wrong, and what did the check actually run on?
