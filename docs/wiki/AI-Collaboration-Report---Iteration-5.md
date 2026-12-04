# AI Collaboration Report – Iteration 5

**Team 6 — Farmclub | December 2026 | Draft for review**

**Contributions** — Zahra Gholami, Jinwoo Jang, Minsun Kim and Hyun Park. **Development tools** — Claude Code (Opus 5.5; Fable 5.2 for Hyun's planning and review sessions) and Codex (GPT-6.1 Sol for most work, GPT-6 Luna and GPT-6.1 Terra for shorter tasks). [Member evidence and selected inputs](AI-Collaboration-Report---Iteration-5---Evidence)

## 1. Where AI Was Used

In I5 we used coding agents to act on UAT cycle 2 and Alpha feedback and to prepare Beta. Zahra (PM) directed the source-preserving draft pipeline (#885), Beta telemetry and crash reporting (#877, #882), Alpha triage and consumer screens. Jinwoo directed the producer reply flow for questions the AI hands over (#802) and the chat and news restructuring from Alpha feedback. Minsun directed the first-follow welcome and challenge board (#814). Hyun took both Android apps through OneStore review (#869) and added producer order notifications (#875, #892). Agents also prepared UAT accounts and guides, drafted issues and PRs, and ran regression suites.

## 2. Actual Prompts and Revisions

Prompts worked better once they described what a user should see, or what evidence we needed. Jinwoo changed "make the reply button easier to find" to "답장 요청 저거는 ui가 메시지에 딸려있어야지..", because one chat can hold two open questions. Zahra moved drafting from rewriting the farmer's text to keeping it: "do not withhold anything … flag for the owner to review before publishing". Minsun asked for screenshots from the product itself, then a walkthrough showing the activity count rise from zero to five and survive a reload. Hyun asked "안드로이드 애뮬레이터에서 확인은 된거야?", which showed the agent had only looked inside the APK, not run it.

## 3. What AI Did Well

- **Tracing causes.** For #802 Codex found the handoff was already stored as an open request on the buyer's message and attached the reply there. Its regression test caught that editing a message dropped the request marker.
- **Loss attribution without paid runs.** For each missed fact, the agent checked whether the OCR text contained it, separating reading losses from page-building losses.
- **Checks that screenshots miss.** For #814, comparing app and Figma renders caught a missing background blur, and a concurrency test showed two simultaneous follows could lose a follower-count update.
- **Blind review.** `/pr-review` flagged that a #882 draft sent raw server errors, which can contain names and addresses, to PostHog. We added a checklist line (#884).

## 4. Errors and Corrections

- **Missing data read as breakage.** After Alpha, an agent wrote in Linear that the store apps sent no events. Every Alpha tester had used the website. A PostHog query and two test errors on 12/2 confirmed web reporting works.
- **Checking the wrong target.** For #869 the agent called an APK ready after inspecting its files; earlier checks ran in mock mode, where no upload is sent. OneStore rejected the producer app a second time.
- **Unsupported claims.** Agents said features were missing after checking one code path or only PR titles, cited the wrong AC (caught by our spec checker, fixed in #973), and called app crash reporting "wired" before device checks.
- **Advice presented as requirements.** Three of six items for the Kakao re-application were the agent's own additions. It also suggested keeping SOLAPI because setup was done, although SMS needed a fixed IP we lack. Hyun switched to NAVER Cloud SENS (#892).
- **Stale data under a lock.** Minsun's first follow code reused a farm row loaded before the lock; Codex refreshed it and reran the concurrency test.
- **Acting without asking.** An agent sent a Slack message from Zahra's account when she had asked for a draft.

## 5. Manual Decisions and Review

Humans set scope and product rules: the source-preserving direction, a $30 cap on paid evaluation runs, the 10-box order limit (#963), Enter-to-send on desktop only (#973), the notification vendor criteria (widely used, cheap, no fixed IP) and when Codex could update Figma. We read every diff before merging, and high-risk changes always had a recorded human review. We repeated key flows by hand and on an emulator, because browser tests find controls their author already knows; a buyer still has to.

## 6. Takeaway

Agents were most reliable when given the user's goal and a way to disprove their own conclusion, and least reliable when they turned a missing signal into a fact. We now ask, before anything goes into Linear, a PR or a store submission: what would prove this wrong, and what did the check actually run on?
