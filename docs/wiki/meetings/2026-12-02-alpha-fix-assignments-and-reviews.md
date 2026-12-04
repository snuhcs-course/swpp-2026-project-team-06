## 2026-12-02 — Alpha fix assignments, deadlines and page reviews

- **Record type** — Asynchronous standup via KakaoTalk, plus a direct message between Zahra and Jinwoo
- **GitHub** — PR #885, PR #938, PR #941, PR #947, PR #951

### Discussion

- **Deadlines to Beta.** Zahra posted the remaining I5 schedule: 12/2 personal sections of the AI Collaboration Report and the OneStore resubmission; 12/3 demo video and demo branch, Testing Documentation and demo segments; 12/4 I5 package submission; 12/5 Alpha and UAT fixes done, Beta participants recruited and the Sentry build approved; 12/6 Beta candidate build check; 12/7 Beta starts. Members should check their Linear issues and say the same day if anything is too much.
- **Assignments.**
  - Jinwoo: his AI report section, the demo branch, README and video, the farmer demo segment, the chat and news room restructure, the Alpha chat fixes (copying, AI typo, AI no reply, news banner color), the farmer photo fixes, farmer Beta recruitment, the Beta candidate check, and closing or finishing PR #831 (refund wording).
  - Minsun: her AI report section, Testing Documentation (UAT cycle 2 and Alpha results), the consumer demo segment, the Alpha order, deposit and navigation fixes, and consumer Beta recruitment.
  - Hyun: build both store apps from main, test a crash in each build and check it in Sentry, then resubmit to OneStore the same day (approval needed by 12/5). If there is time, a separate ANR test build that is not uploaded to OneStore.
- **News room restructure.** The news room moves out of the chat tab into a board, buyers answer with comments, and the chat tab keeps only 1:1 chats. The same complaint came up four times from the 11/4 evaluation to the Alpha. Jinwoo starts with a design proposal; if it cannot all ship before Beta, labels and navigation go first. Jinwoo's PR #951 moved farm news out of the chat tab and starts product inquiries from chats; Jinwoo agreed that Zahra could review and adjust it.
- **Zahra's status.** Done: the AI page pipeline (PR #885, merged and deployed 12/1), crash, freeze and server error reporting to PostHog, PostHog in the store apps, Sentry in the privacy policy, the Beta testing plan, the welcome screen and sign-in entry, the courier rule for tracking numbers, test account fixes, and the Alpha triage. In progress: back navigation and a home login button, welcome animation, E2E tests for the new product screen, helping merge Minsun's PR #814, fan badges, and the Beta telemetry plan.
- **Alpha fixes closed.** Jinwoo closed the "AI no reply" issue because it could not be reproduced, and closed the AI typo issue because it needs a larger change together with the chat work.
- **OneStore and Kakao.** Hyun resubmitted to OneStore. He reported that the Kakao Business review was rejected because the channel had no product, so he added a product listing and asked the team not to delete it.
- **Linear cleanup.** Zahra cleaned up issues that had stayed open in Linear for a long time.
- **TA comment from UAT cycle 2.** Zahra asked what the TA meant by "AI to the producer side". Jinwoo had already fixed it: the AI speaks for the farmer, so its chat bubbles should appear on the farmer's side, not always opposite the user.
- **Review follow-up (direct message).** Zahra merged PR #885 and opened issues for the formatting and product page UI/UX points from Jinwoo's review. She also added the welcome screen (shown on first visit) and a new farm page on main. Jinwoo liked them and left review comments on PR #947 (welcome screen), PR #941 (farm profile page) and PR #938 (home farm row), to be handled after urgent work. Zahra opened one fix issue for each review. Jinwoo asked about an emoji CI failure he could not see; it was the emoji E2E isolation issue, which Linear had closed by mistake.

### Decisions

- The news room becomes a board with comments, and the chat tab keeps only 1:1 chats. Labels and navigation ship first if the full change misses Beta.
- Beta starts 12/7.

### Action Items

| Item | Owner |
| --- | --- |
| Alpha chat and farmer fixes, news room restructure, demo branch and video | Jinwoo |
| Alpha order and deposit fixes, Testing Documentation, consumer demo segment | Minsun |
| Store builds, Sentry crash check, OneStore resubmission | Hyun |
| Fix the review comments on PR #938, #941 and #947 | Zahra |
| Personal sections of the AI Collaboration Report | Each member |
