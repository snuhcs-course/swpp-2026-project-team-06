## 2026-11-27 — New-order notifications and OneStore release

- **Record type** — Asynchronous standup via KakaoTalk

### Discussion

- **Farmer QA (Jinwoo).** When a consumer places an order, the farmer gets no notification, so they have no way to know a new order arrived.
- **Notification options.** Hyun listed the options: web push is hard on a plain web app; push works if the farmer installs the PWA or the store app; KakaoTalk notifications and text messages to the farmer's phone number also work. Jinwoo said a KakaoTalk notification alone would be enough. Hyun will start with KakaoTalk as the default.
- **OneStore builds.** The consumer app on OneStore is version code 12 (internal build). The farmer app was resubmitted as version code 9 (internal build). Both apps were approved in the evening, and Hyun published them on OneStore that night.
- **Beta farms.** One candidate farm could not be reached, so the Beta goes ahead with four farms.
- **AI page drafting.** Jinwoo has tried one AI-drafted product page so far.

### Decisions

- New-order notifications for farmers use KakaoTalk by default.
- The Beta runs with four farms.
- Both apps are published on OneStore.

### Action Items

| Item | Owner |
| --- | --- |
| Build new-order notifications for farmers (KakaoTalk first) | Hyun |
| Try the remaining AI-drafted product pages | Jinwoo |
