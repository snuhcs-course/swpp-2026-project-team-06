# AI Collaboration Report – Iteration 5

**Team 6 — Farmclub | December 2026 | Draft for review**

**Contributions** — Zahra Gholami, Jinwoo Jang, Minsun Kim and Hyun Park. **Development tools** — Claude Code (Opus 5.5; Fable 5.2 for Hyun's planning and review sessions) and Codex (GPT-6.1 Sol for most work, GPT-6 Luna and GPT-6.1 Terra for shorter tasks). [Member evidence and selected inputs](AI-Collaboration-Report---Iteration-5---Evidence)

## 1. Where AI Was Used

In I5 we used coding agents to act on UAT cycle 2 and Alpha feedback, to prepare Beta, and to keep improving AI product drafting. Zahra (PM) directed the source-preserving draft pipeline (#885), telemetry and crash reporting for Beta (#877, #882), the Beta plan, Alpha triage and several consumer screens. Jinwoo directed the producer reply flow for questions the AI hands over (#802), the chat and news restructuring that came from Alpha feedback (DEV-518) and the sticker revision (#835). Minsun directed the first-follow welcome and five-activity challenge board (#814). Hyun directed both Android apps through OneStore review (#869) and producer order notifications by KakaoTalk Alimtalk (#875, #892). Agents also prepared UAT accounts and tester guides, drafted issues and PR descriptions, and ran regression suites.

## 2. Actual Prompts and Revisions

Our prompts became more useful once we described the *behaviour we wanted users to see*, not a UI change. Jinwoo's first request was to make the producer's reply button easier to find. After reviewing the design he changed it to "답장 요청 저거는 ui가 메시지에 딸려있어야지..": the request has to sit under the exact message the AI handed over, because one chat can hold two open questions. In drafting, Zahra moved the agent from rewriting the farmer's text to copying it: "do not withhold anything. create the page with that info, but flag for the owner to review before publishing". For UAT scripts she required given → when → then steps so testers would not need help. Minsun first asked for screenshots taken from the product itself, then for proof that "each update actually work[s]": a walkthrough where the activity count rose from zero to five and survived a reload. After a store rejection Hyun asked "안드로이드 애뮬레이터에서 확인은 된거야?", which showed the agent had only inspected the APK's files, not run it. For agent orchestration Zahra asked Codex to give routine tasks to medium-effort models and keep the strongest setting for hard problems.

## 3. What AI Did Well

- **Tracing a symptom to its cause.** For #802 Codex found that the handoff was already stored as an open request linked to the buyer's message, so the fix attached the reply action to that request. Its regression test then showed that editing a message could drop the request marker, which we fixed before merging.
- **Loss attribution without new paid runs.** For each missed fact, the agent checked whether its words were in the OCR text, separating extraction losses from page-building losses.
- **Comparing renders and racing requests.** For #814, comparing the app and Figma renders of the same state caught a missing background blur that copy and color checks had passed, and a concurrency test showed two simultaneous follows could lose a follower-count update.
- **Review that catches leaks.** A blind `/pr-review` flagged that the first draft of #882 sent raw server exception text, which can contain names and addresses, to PostHog. We added a review checklist line about where outgoing error text comes from (#884).

## 4. Errors and Corrections

- **Missing data read as breakage.** After Alpha, an agent wrote in Linear that the store apps sent no events. In fact every Alpha tester had used the website. On 12/2 a direct PostHog query and two intentional test errors confirmed web error reporting works. App reporting is still being checked on a device.
- **Wrong or unsupported claims.** Agents stated twice that a feature was missing (photo reordering, full-size photos) after checking only one code path or only PR titles. Another agent cited a privacy AC (AC-12-1) for the Enter-to-send rule, which our spec checker caught. We added a dedicated AC instead (AC-12-25, #973).
- **Overstating status.** A Codex draft of the design documents said crash reporting was "wired" for the apps, while store approval and device checks were still open. The reviewer caught it before merge.
- **Checking the wrong target.** For #869 the agent called an APK ready after looking inside it, and its earlier checks ran in mock mode, where no upload request is sent. OneStore rejected the producer app a second time for an upload failure. An emulator run found the real path worked once fixed.
- **Stale data under a lock.** Minsun's first follow implementation reused a farm object loaded before the database lock. Codex refreshed the locked row and reran the concurrency test.
- **Additions and sunk cost presented as advice.** Of six items the agent said Hyun needed for the Kakao re-application, three were its own additions, not from the rejection. It also suggested staying with SOLAPI because setup was done, although SMS needed a fixed IP our server lacks. Hyun set the criteria and switched to NAVER Cloud SENS (#892).
- **Skipped checks.** One agent ran the tests but not the linter, so the first CI run of #982 failed on a single long line.
- **Acting without asking.** An agent sent a Slack message from Zahra's account when she had asked for a draft.

## 5. Manual Decisions and Review

Humans decided scope and product rules: the source-preserving direction, the $30 cap for paid evaluation runs, the 10-box order limit (#963) and sending on Enter only on desktop browsers (#973). Minsun judged designs on the product screens and decided when Codex could update Figma. Hyun chose Alimtalk and the vendor criteria (widely used, cheap, no fixed IP). We read every diff before merging, and high-risk changes (orders, AI, accounts, migrations) always had a recorded human review. Jinwoo, Minsun and Zahra repeated key flows by hand, and Hyun asked for emulator runs before store submissions. Browser tests tap the right control on the first try because their author already knows where it is; a buyer still has to find it.

## 6. Takeaway

Agents were most reliable when we gave them the user's goal and a way to disprove their own conclusion. They were least reliable when they turned a missing signal into a fact. We now ask for the check that would prove a claim wrong before it goes into Linear, a PR or the wiki, what a check actually ran on (mock, APK files or a running build), and the reviewer's exact text before acting on a rejection.
