# 채팅 시작과 응대 안내 제안

상태: 사용자의 구현·검증 후 PR 확인 요청에 따라 검토용으로 제작. 최종 디자인 승인 대기.

## 설계
- 상품 문의 시트의 제목·검색·상품 선택은 유지. 농가 이름을 각 그룹 머리로 한 번 보이고 상품은 그 아래 들여쓰기한다. 동일 이름 농가도 ID가 다르면 별도 그룹이다.
- 헤더 아래 본문16px·중립 surface·padding12의 응대 안내. AI: “AI가 등록된 정보로 먼저 안내해요. 확인이 필요한 질문은 농가에 전달해요.” 농가: “농가가 직접 답변해요. 답변이 오면 이 대화에서 확인할 수 있어요.”
- 첫 메시지 전부터 보이며 대화 중에도 현재 모드를 설명한다. 실패는 중립 문장과 “응대 방식 다시 확인”. 소식방·운영팀 화면에는 추가하지 않는다.
- 기존 24시간 상담 칩, 메시지 AI 안내, 전달 상태, 개인정보 주의 띠는 유지한다. 칩은 실효 AI 모드가 확인된 경우만 보인다.

## 검증과 승인
- before/after 캡처와 320/360/390/430 화면 검증 결과는 이 폴더에 추가한다.
- 디자인 승인과 Figma 현재 시안 동기화는 PR 사용자 검토 전까지 완료로 표시하지 않는다.

## Review comparison (local synthetic data)

| View | Before | After |
| --- | --- | --- |
| Product inquiry, 320 px | ![Before](before-chooser-320.png) | ![After](after-chooser-320.png) |
| AI conversation, 390 px | ![Before](before-chat-390.png) | ![After](after-ai-390.png) |
| Farmer response, 390 px | — | ![Farmer](after-farmer-390.png) |

Additional after captures cover 320, 360, 390, and 430 px. The notice uses the existing body text and a white header area with 8 px vertical spacing. Final visual approval remains pending the user's requested PR confirmation; Figma synchronization is tracked in the existing beta-design follow-up.

## Verification approach

Real local FastAPI/PostgreSQL plus both Expo apps; AI provider mocked. No production data was modified. Focused tests exercise duplicate cursor/product records, same-name farms, filtering, partial/total failure, unknown response mode, live farm-setting changes, draft preservation, stale responses, empty conversation creation/reuse, product-context sending, AI authorship, and handoff behavior. Regression suites cover news navigation, order contexts, lost-response idempotency, attachments, and session isolation.

## Diagnostic history

Earlier runs are retained as failures, not counted as passing: 30/31 (the shared fixture disables AI), 16/32 (that fixture refuses non-prefixed AI-generated text and prevents subsequent fixture cleanup), and 12/13 (the test looked for a direct-response status instead of the actual AI-forwarded bubble). The final test uses a separate fresh consumer/farm pair in the disposable database and asserts the existing FORWARDED response and message text. No old cleanup guard was loosened. The isolated retest passed 1/1. The initial API attempt failed during SQL_ASCII database setup; recreating only the isolated test DB as UTF8 yielded 46/46.


## Final executed checks
| Check | Result |
| --- | --- |
| Complete app contracts | 889 passed, 1 pre-existing skip |
| Focused grouping/mode + revised chat checks | 30 passed |
| Existing API contracts | 46 passed |
| Back-to-back real-stack sequence A | 32 passed, 0 failed |
| Fresh-seed sequence B | 32 passed, 0 failed |
| Workspace types | Passed |
| Consumer + producer web export | Both passed |
| Integration mapping | Passed, 90 specs covered |

These local results support the implementation review; they do not constitute native-device testing, human design approval or deployment verification.
