## 2026-11-30 — In-class Alpha testing and fix triage

- **Record type** — Asynchronous standup via KakaoTalk, around the in-class Alpha testing session
- **GitHub** — PR #885

### Discussion

- **Alpha preparation.** The course asked each PM to join the team's Slack testing channel before class and invite the team, the assigned testers and the TA. Zahra invited everyone in the afternoon. Jinwoo set up the consumer tester accounts (`uatc2a`–`uatc2d`) and the farmer accounts (`uatp2a`, `uatp2b`), including a news room post, an order waiting for deposit confirmation and an AI handoff question.
- **Tester guide.** Minsun prepared the consumer tester guide. Zahra added the farmer scenario and posted the final guide (v1.5) in the Slack channel. The last task originally needed a team member to step in during the test, so Zahra changed it. Unlike UAT, no team member intervenes during the Alpha (for example, by changing prices).
- **Optional farmer tasks.** Testers who finish the consumer tasks early can try the farmer tasks. There are only two farmer accounts, so the accounts are assigned: `uatc2a` uses farm A, `uatc2b` uses farm B, and `uatc2c` and `uatc2d` do only the consumer tasks. The shared tracking sheet did not need an update.
- **Alpha findings (Jinwoo's triage).**
  - P0 bugs: going back from order details closes the app when there is no page to go back to (likely the Android app); copying chat text copies the whole screen until a refresh; the AI chat misread a typo (달아요 ↔ 달라요), to be added to the bug set; a farmer login failed, to be checked first as an account assignment problem or a real bug; one AI chat got no reply, to be checked in the logs.
  - P1 UX: the news room, 1:1 chat and product chat are confusing (three testers, the biggest issue) — let consumers start a product question from the chat tab, open the news screen from "농가 소식 전체", and make the three kinds of chat clearly different; the "판매 품목" entry is hard to find; show a summary of the ordered product at the top of order details; make the buttons on the deposit guide screen ("입금 마쳤어요" and "예약 취소") clearly ranked; ask for confirmation before canceling a reservation; give the news room banner its own color.
- **AI page drafting (PR #885).** Zahra asked Jinwoo to review PR #885 and try the new product flow on a local setup, with a local database only: upload materials, check the extracted information and images, resolve the open questions, then publish. Jinwoo should try different materials (PDF, image, text, long image). Some known bugs remain and will be fixed later. Jinwoo's review notes: check the formatting, look at the product page UI/UX, and let a tapped photo open larger. Zahra will tell Jinwoo when the PR is finished.

### Decisions

- No team intervention during Alpha tests.
- Farmer accounts for optional farmer tasks are assigned (`uatc2a` → farm A, `uatc2b` → farm B).
- Alpha fixes are split into P0 bugs (reproduce, then fix) and P1 UX changes, with items raised by several testers first.

### Action Items

| Item | Owner |
| --- | --- |
| Split the Alpha fixes into tasks and assign them | Zahra |
| Work on the P1 UX items | Jinwoo |
| Review PR #885 and test the new product flow locally | Jinwoo |
| Finish PR #885 and tell Jinwoo | Zahra |
