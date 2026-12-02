# AI Collaboration Report – Iteration 5 – Jinwoo Jang

I used Codex and Claude Code to translate UAT findings into changes to producer orders, AI-assisted chat and the news room. The excerpts below come from my original Korean inputs in project sessions on November 24. Times are Korea Standard Time. Each case links to its implementation or review record.

## November 24 · Undoing a mistaken order update

**Work.** In the second UAT cycle, the discussion grouped several producer problems together. I separated a wording question from a more serious mistake: a producer could press the wrong order action. Making an order easier to identify and giving the producer a way to recover were two distinct requirements.

**Prompt excerpt · Codex, 11:47**

> 1번이랑 입금거절 실행취소 이거는 주문 관리에서 실행취소 이런거 버튼 필요하다는거임. 하나 잘못눌러버리면 곤란해짐 지금 구현해서.

**Result and review.** The change paired redesigned order cards with a server-backed undo action. That distinction mattered for acceptance: changing the label on a card would do little for a producer who had already recorded the wrong action. The merged PR records 18 passing server tests for order undo and identifies browser coverage for the producer flow. Those are engineering checks. We had yet to see how a farmer would use the revised controls in beta. [Order cards and undo, PR #819](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/819)

## November 24 · Following an unanswered question from buyer to producer

**Work.** During our second UAT cycle, we discussed making the reply button easier to find. My first suggestion was to borrow a pattern from other messengers. When I reviewed the proposal, I realized that an always-visible reply button answered the wrong question. A producer opening a conversation needed to know *which buyer question the AI had handed over*. The thread could contain several.

**First prompt excerpt · Codex, 11:47**

> 5번은 답장 버튼을 좀 보이게 해야될거같긴 하더라. 다른 메신저 참고하면 좋을듯

**Revised prompt excerpt · Codex, 13:12**

> 대신 농가에 답장을 요청했어요 뜨는 거 기본적으로 유저가 답장 명시적으로 요청했을 때처럼 얘네도 생산자한테 답장 요청하게 하셈.

**Review comment excerpt · Codex, 13:24**

> 답장 요청 저거는 ui가 메시지에 딸려있어야지..

**What the agent found.** Codex asked whether tapping the request should open a reply quoting the original buyer question. I confirmed. It then traced the automatic handoff to an open request the server already stored against that message. The implementation used that relationship to mark the question with `replyRequested`. This also preserved a distinction we needed in the same thread: asking the farm to answer an unanswered question and asking it to check an answer the AI had already given. [Implementation and review, PR #802](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/802)

**What could still go wrong.** A screenshot with one question would look right even if sending a reply cleared every request in the conversation. The server test opened two handoffs, answered the first, and checked that the second stayed open. It also checked that a separate request to verify an AI answer kept its own status. During regression testing, three failures exposed a different defect: the reply-request marker was missing from message-edit responses. The implementation was corrected and the existing checks were kept. I reviewed the interaction and approved the change. [Two-question regression test](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/22b66cc5621323b516fd00917b570620c5585950/server/tests/test_handoff_reply_request.py) · [Verification record](https://github.com/snuhcs-course/swpp-2026-project-team-06/issues/800)

## November 24 · Reviewing the news card before implementation

**Work.** I preferred the structure of the first order and news-card proposals, but wanted to inspect the spacing, photos and actions against the existing app. I asked for a side-by-side comparison so I could approve the parts that improved and keep the parts that already worked.

**Prompt excerpt · Claude Code, 16:51**

> 원본 A안을 보존하고 같은 로컬 페이지에 전후 비교로 띄워줘.

**Result and review.** The selected news layout grouped a post’s author, photos, text and reactions into one card. A buyer could reply privately to the farm. Producers had a separate view of replies. The November 30 alpha feedback exposed the limit of that change: participants still had trouble deciding whether to open news or chat. On December 2 we chose a separate news board and reserved the chat tab for one-to-one conversations. The board and its comment visibility rules were still at the design stage. [News cards, PR #820](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/820) · [Alpha findings and design decision, DEV-518](https://github.com/snuhcs-course/swpp-2026-project-team-06/issues/911)

## November 24 · Correcting the agent’s sticker revision

**Work.** Seeing the generated stickers side by side showed that their captions varied in size. My first instruction mentioned both size and position. Fifteen minutes later I had to tell the agent which parts of the previous version I wanted to keep.

**Prompt · Codex, 19:04**

> 좀더 1:1 정사각형에 잘 들어가게 하고, 이모티콘들끼리 글자 위치랑 크기 좀 맞추면 좋을듯

**Correction · Codex, 19:19**

> 아까 폰트랑 위치 자체는  좋았는디. 걍 일관성있게 이미지를 다시 뽑으라는 말이었음. 이모티콘 간 텍스트 크기가 일정하게..

**Result and review.** My initial request for consistent captions had left the agent to decide whether the typeface and caption placement should also change. My correction named the approved reference and the one property I wanted to equalize. I then asked to see a sticker together with text in the redesigned news room. That gave me two concrete things to judge: whether the set looked coherent and whether an individual sticker still read well inside a post. The merged change included ten stickers and shared attachment controls. [Sticker assets and chat integration, PR #835](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/835)

## November 24 · Removing a tap from photo sharing

**Work.** I had originally asked for a shared plus menu for photos and stickers. Once I saw the two extra buttons, I asked for a preview based on a messenger our users already knew.

**Prompt excerpt · Claude Code, 22:16**

> 카톡 참고해서 좀 해바.. 아티팩트 만들어서 보여조

**Result and review.** In the revised design, plus opens the photo picker directly. The smile button opens stickers, and selecting a sticker shows a preview that the sender can send or cancel. The PR records 22 passing browser cases in its post-review run, including preview, send and cancel. Its author also recorded that native iOS and Android devices had not been checked. That leaves the real-device keyboard and touch interaction as a separate verification question. [Revised photo and sticker controls, PR #844](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/844)

## Takeaway

I found a blind spot in how I used AI for testing. Once I told the agent which control to press, its test started with a piece of knowledge that a first-time user still had to discover. That is why I spent time repeating the QA myself, even on flows that already had passing browser tests. On the producer side, I reviewed how a reply request appeared in the conversation. Seeing the control on screen helped me explain that it belonged on the buyer’s original question. On the buyer side, walking through photo sharing made me reconsider the extra tap I had asked the agent to build. [Handoff review, PR #802](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/802) · [Photo-sharing revision, PR #844](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/844)

Alpha testing also showed me the limit of my own familiarity with the app. I knew where product inquiries started. One tester expected to start in the chat tab; another described going from chat to the product and back to chat just to ask a question. [Alpha feedback, DEV-518](https://github.com/snuhcs-course/swpp-2026-project-team-06/issues/911)
