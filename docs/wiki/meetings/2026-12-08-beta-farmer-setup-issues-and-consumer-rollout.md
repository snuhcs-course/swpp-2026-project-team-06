## 2026-12-08 — Farmer setup problems, OneStore review and consumer rollout

- **Record type** — Asynchronous standup via KakaoTalk
- **GitHub** — #1061, #1062, #1065

### Discussion

- **Test link.** The test link was due on 12/7; Jinwoo posted it in the testing channel on 12/8.
- **OneStore.** Hyun asked the team not to suspend the OneStore review account while a review is running. The consumer app was approved; Hyun reapplied for the farmer app.
- **Farmer setup problems.** Farmers often could not finish registering products and asked the team to do it for them. Two causes were seen: leaving the screen without saving lost the input, and an empty required field blocked the request without the farmer knowing why. Jinwoo asked whether these could be seen in PostHog, for example with session replay, and wondered whether fixing them this late was worth it. Hyun asked for issues so he could fix them right away; Zahra suggested sending a guide or onboarding the farmers. Issues followed for the lost input and missing fields (#1062) and for session replay in both apps (#1061, #1065).
- **Consumer rollout.** Minsun had wanted to start outside consumers once more farms were registered, because with one farm testers cannot try browsing and choosing between farms. Course testers already had the link from the previous round. The team agreed to go ahead with the registered farm because of time, and outside testers focus on browsing and choosing.
- **A product that was already ordered.** Zahra wanted to hide a product listed by a team member during Beta, but a tester had already ordered it, so it could not be hidden. Hyun said it is a real listing for next year's harvest; the team kept it listed, and Minsun said she would explain to the tester.
- **Presentation.** Hyun will attend on 12/14.

### Decisions

- Consumer Beta continues with the registered farm; outside testers focus on browsing and choosing.
- The already-ordered product stays listed.

### Action Items

| Item | Owner |
| --- | --- |
| Fix lost input and missing-field guidance in product setup (#1062) | Hyun |
| Session replay in both apps (#1061, #1065) | Hyun |
| Explain the listed product to the tester who ordered it | Minsun |
| Farmer resubmission to OneStore | Hyun |
