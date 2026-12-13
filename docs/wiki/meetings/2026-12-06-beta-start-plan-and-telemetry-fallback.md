## 2026-12-06 — Beta start plan and the telemetry fallback

- **Record type** — Asynchronous standup via KakaoTalk (includes one message from the evening of Dec 5)
- **GitHub** — [Beta Testing Plan](Beta-Testing-Plan)

### Discussion

- **OneStore status.** On 12/5 Zahra asked whether the new store builds were still waiting for OneStore approval. On 12/6 Hyun confirmed they were and expected approval the next day; after approval, later changes would go out as over-the-air updates.
- **Telemetry fallback.** Beta starts 12/7 and the builds with Sentry were not approved by the 12/5 cut-off, so Zahra moved Beta to the backup plan: crashes and freezes are collected through PostHog. When the new builds are approved, the apps are updated and Sentry is used as well, and Android testers must be told to update the app from OneStore.
- **Team accounts and test builds.** Zahra asked Hyun to mark Hyun's own account as a test account in admin, so that account's use does not mix into the Beta data, and, if there was time, to run the JavaScript error test and the 8-second freeze test on the Android test build (`zahra/dev-497-anr-test-build`) so the results could be recorded.
- **Beta schedule.** Beta runs 12/7–12/11. On 12/7 only farms take part: Jinwoo asks the Beta farms to register and build product pages, with at least one reservable product per farm by the evening. From 12/8 consumers are invited to browse, follow farms and reserve. Short interviews are also required.
- **Guides.** Zahra shared the Beta Testing Plan, a farmer guide PDF for Jinwoo and a draft consumer guide. Minsun said they would make their own consumer guide and send it.
- **Participants.** Minsun had recruited three outside consumer testers. In the evening Jinwoo reported that one farm had dropped out, so farm-side Beta runs with three farms.

### Decisions

- Beta uses the PostHog fallback for crash and freeze reports; Sentry is added when the new store builds are approved.
- 12/7 is for farms only; consumers join from 12/8.
- Farm-side Beta runs with three farms.

### Action Items

| Item | Owner |
| --- | --- |
| Ask Beta farms to register and build product pages on 12/7 | Jinwoo |
| Consumer guide and outside testers | Minsun |
| Mark own account as a test account; run the error and freeze tests on the test build | Hyun |
| Beta telemetry | Zahra |
