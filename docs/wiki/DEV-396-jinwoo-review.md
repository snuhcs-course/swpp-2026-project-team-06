# AI Collaboration Report – Iteration 5 – Jinwoo Jang

## Contribution to the team report

In our second UAT cycle, I initially asked Codex to make the producer’s reply button easier to find. Reviewing the design changed my request: “답장 요청 저거는 ui가 메시지에 딸려있어야지..” A farm could have two unanswered questions in the same chat. The producer needed to see which one the AI had handed over and quote it with one tap. Codex traced the handoff to an open request already linked to the buyer’s message. The regression test opened two requests, answered one, and checked that the other stayed open. Three failures also revealed that editing a message could lose the request marker in the API response. We corrected that before merge. [Implementation and tests, PR #802](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/802)

Design review required a different check. When I asked the agent to make our sticker captions consistent, I had to clarify that I wanted to keep the typeface and placement and change the relative text sizes. Seeing the stickers side by side gave me a reference I could point to. For chat, the equivalent was following two questions through the same conversation and checking what remained after one reply. [Sticker revision, PR #835](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/835)

I learned why I needed to repeat the QA myself even after the agent’s tests passed. A browser test can tap the right control on its first try because the author has already chosen it. A buyer still has to decide where to tap. In alpha, one tester expected to start a product inquiry from the chat tab. Another described going from chat to the product and back to chat to ask a question. Walking through these tasks myself and comparing my experience with theirs helped me catch friction that our tests had skipped. [Alpha feedback, DEV-518](https://github.com/snuhcs-course/swpp-2026-project-team-06/issues/911)

[Appendix — chronological member evidence and original prompts](DEV-396-jinwoo-appendix.md)

Draft preparation effort — Agent 약 0.5h / Tokens / Human 1.5h
