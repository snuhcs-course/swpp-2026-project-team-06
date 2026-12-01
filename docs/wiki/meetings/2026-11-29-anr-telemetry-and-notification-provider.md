## 2026-11-29 — ANR telemetry and notification provider

- **Record type** — Asynchronous standup via KakaoTalk

### Discussion

- **ANR telemetry.** The course requires ANR, crash reports, feature usage and response time in telemetry, with an ANR rate under 1%. Zahra found that PostHog reports ANRs only for apps on Google Play, by importing them from Play Console, and its SDK has no ANR detection. Our apps are distributed on OneStore, so PostHog cannot measure ANR for them.
- **Plan.** Add Sentry to both apps, build them and resubmit to OneStore by Dec 2, aiming for approval before Beta starts on Dec 7. If the builds are not approved by Dec 5, the fallback is the PostHog freeze measure (the app blocked for 5 seconds or more), which ships as an over-the-air update and needs no new review. Hyun agreed: Sentry had been the plan for monitoring from the start, with PostHog for user analytics, and OneStore usually approves quickly.
- **New-order notifications.** Hyun set the rules: a KakaoTalk notification by default, and a text message when KakaoTalk fails or the farmer prefers texts. Hyun first chose Solapi as the sending service, because KakaoTalk notifications must go through a sending service and it also handles texts. Solapi needs a fixed IP address, which our Railway plan does not have, so Hyun switched to NAVER Cloud SENS. Hyun has applied. The sender number review takes up to 3 business days and the KakaoTalk business channel review takes 3–7 days.
- **Sentry progress.** Hyun invited the team to Sentry as admins and finished adding Sentry to the apps the same evening (in the merge queue). Hyun will resubmit to OneStore once Sentry is in the privacy policy.
- **Alpha preparation.** Zahra shared the Beta testing plan and asked Minsun and Jinwoo to finish their Linear tasks before the Alpha test the next day.

### Decisions

- Use Sentry in new store builds for ANR and native crash reports. Keep the PostHog freeze measure as the fallback if the builds are not approved by Dec 5.
- Send new-order notifications with KakaoTalk by default and text messages as the fallback, through NAVER Cloud SENS.

### Action Items

| Item | Owner |
| --- | --- |
| Add Sentry to both apps, build and resubmit to OneStore (by Dec 2) | Hyun |
| Add Sentry to the privacy policy before the new builds are released | Zahra |
| Follow the SENS sender number and KakaoTalk channel reviews | Hyun |
