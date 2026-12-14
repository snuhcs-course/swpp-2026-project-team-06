# server/app/messaging spec

> 구현하는 기능: FEAT-12(소식·채팅), FEAT-13(채팅·전달 쪽), FEAT-15(소식 목록·좋아요) · 지키는 규칙: M-01, M-02, M-03, M-04, M-05, M-06, M-07, M-08, M-09, M-14, M-16, N-04, N-05, N-06 (M-17은 I2) · 인수 조건: AC-12-1~5, AC-13-1~4(AC-13-5는 I2), AC-15-1~5
> 동작·규칙·인수 조건 원본: docs/spec/functional/FEAT-12·13·15, rules.md (여기에 다시 쓰지 않는다)
> API 원본: docs/spec/screens.md 7.2 messaging

## 역할
농가의 소식(공개·팔로워 전용), 소식 좋아요, 소비자와 농가의 1:1 채팅, AI 응답 저장, 농가에 전달(질문함), 생산자 답변, 연락처 가림. 운영자의 메시지 삭제. 화면 용어는 ‘소식’(Broadcast)과 ‘채팅’(Thread)이다.

## 구조
- `router.py` — prefix `/messaging`(앱에서는 `/api/messaging`). 소식 `/news`, 농가별 공개 소식 `/farms/{farmId}/news`, 좋아요 `/news/{broadcastId}/reaction`, 채팅 `/chats`, 질문함 `/questions`. 관리 API `/admin/messages/...`는 기능 이슈에서 추가.
- `models.py` — 담당 엔티티: `Broadcast`, `Reaction`, `RoomReply`, `RoomRead`(소식방 읽음 위치, DEV-297), `Thread`, `ThreadMessage`, `Escalation`
- `schemas.py` — 소식·좋아요·채팅·질문함 입출력
- `service.py` — 소식 올리기, 팔로우한 농가의 소식 목록, 좋아요 켬·끔, 채팅 시작(자동 팔로우), 질문 → AI 응답 시도 → 전달, 연락처 가림(M-16)

## 계약
- `Thread`는 (Farm, Consumer)당 1개. `ThreadMessage.senderType`은 CONSUMER/PRODUCER/AI(farmclub 문의 대화방은 OPERATOR, 아래 구현 결정), AI 응답은 `senderType = AI`와 근거(`sourceRefs`)를 가진다(M-08). 채팅에는 소식이 섞이지 않는다(AC-12-5).
- 소식 탭(`GET /news`)은 그 사용자가 팔로우한 농가의 공개·팔로워 전용 소식, 농가 페이지(`GET /farms/{farmId}/news`)는 공개 소식만(M-14, AC-15-1).
- `Reaction`은 (broadcastId, userId) 유일. 그 사용자가 볼 수 있는 소식(공개, 또는 팔로우한 농가의 팔로워 전용)에만 만들 수 있고, 아니면 404(AC-15-5). 응답에 반응 수와 내 반응을 담는다.
- 채팅은 팔로우한 농가와만(M-04). `POST /chats`(`farmId`)는 팔로우하지 않았으면 farms service로 팔로우를 먼저 만들고 대화를 연다(AC-12-4). 메시지 경로는 `/chats/{farmId}/messages`이고(대화가 농가·소비자당 1개), 팔로우하지 않은 농가면 403. 채팅 목록은 팔로우 중인 농가만.
- 채팅은 그 소비자와 농가만 본다(M-02). 남의 대화는 404.
- 첨부: 소식 사진 최대 5장(장당 10MB)·영상 1개(60초, 100MB), 채팅 사진 최대 3장(장당 10MB). 서버에서 다시 검사하고 넘으면 413(stack.md 6장 FQ-05). 저장소(R2)는 기능 이슈에서.
- AI 답변 확인 요청(M-17, AC-13-5, I2: 옛 이름 ‘틀렸어요’)은 `POST /chats/{farmId}/messages/{messageId}/report`. 농가의 ‘답이 맞아요’는 `POST /producer/chats/{consumerId}/messages/{messageId}/confirm`, 바로잡기는 그 AI 답변을 인용한 생산자 답장(DEV-296, AC-13-11~13).
- 다른 모듈과의 경계
  - ai: 질문이 오면 ai 어댑터에 문의 응답을 요청한다. 시간 초과·실패·답할 수 없음은 `Escalation`(전달)으로 처리한다(N-04, M-06). 연락처 가림은 이 모듈, AI 전송 전 개인정보 제거는 ai 모듈이 한다.
  - farms: 팔로워 목록(M-01), 팔로우 여부 확인, 자동 팔로우는 farms service를 부른다.
  - catalog: AI 근거용 상품 정보는 catalog service에서 받는다.
  - analytics: `broadcast_sent`, `chat_message_sent`(채팅 질문), `reaction_toggled`, `ai_replied`, `escalated` 서버 이벤트(본문 없이, N-05).

## 구현 결정
| 날짜 | 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-10-07 | 라우터 prefix는 `/messaging` | 소식·채팅을 한 모듈이 맡음 | — |
| 2026-10-07 | 좋아요는 `Reaction`(broadcastId, userId 유일), 종류 필드 없음 | P22 결정: 반응은 ‘좋아요’ 하나, 한 사람 한 번 | AC-15-3, AC-15-5 |
| 2026-10-07 | 채팅 시작 때 팔로우하지 않았으면 자동 팔로우 | P22 결정, M-04 유지 | AC-12-4 |
| 2026-10-07 | 홈 소식 미리보기 제공을 없애고, 질문 목록 응답에 그 소비자 채팅(`thread`)을 담아 소비자별 채팅 하위 화면이 쓴다. 채팅·소식 반응은 소비자 계정만 | SWPP-81(screens.md 1.1 결정 23·31) | AC-13-2 |
| 2026-10-08 | 1.1 Must는 농가 공개 소식 조회만. 좋아요 수는 `Broadcast.reaction_count`에 둔다. cursor는 (createdAt, id) | screens.md 7.2 | AC-15-1 |
| 2026-10-08 | 소식방은 방송 + 소비자는 본인 답장만, 생산자는 모든 답장(이름 앞 글자). 권한 필터 뒤에 (createdAt, id) keyset으로 자르고 cursor는 사용자·자원에 묶는다 | contracts-1.2 4장, M-19 | AC-12-6 |
| 2026-10-08 | 소비자 전송은 대화 행을 FOR UPDATE로 잠그고 AI 답까지 같은 트랜잭션에 저장, 저장 직전 대화·농가 설정 버전을 다시 확인한다. HUMAN·농가 AI OFF면 `needsHuman` | contracts-1.2 4장, M-20 | AC-13-6, AC-13-7 |
| 2026-10-08 | 생산자 답변은 저장과 HUMAN 전환을 함께, 지정한 전달 질문만 ANSWERED. 질문함 API(1.1)는 같은 Thread·Escalation을 쓴다 | M-09 | AC-13-2 |
| 2026-10-08 | 첨부는 1.2 (2/2)에서. 지금은 `attachmentIds`가 비어 있지 않으면 404 (1.2 (2/2)에서 아래 행으로 대체) | 단계적 구현 | — |
| 2026-10-08 | 비공개 사진은 `private_attachments`(I1은 DB 바이트), 업로드 때 형식 확인·메타데이터 제거(`core/images.py`), 조회는 `Cache-Control: private, no-store`. 문의는 `order_inquiries`, 대화를 HUMAN으로, 열린 문의는 답변 필요 | contracts-1.2 6장, M-21 | AC-33-1~4 |
| 2026-10-09 | 승인 농가 소식방의 공개 방송은 비로그인·미팔로우도 읽는다. 팔로워만 전용 방송·본인 답장, 소유 생산자만 모든 답장을 보며 필터 뒤에 요약·cursor를 계산한다 | storefront-1.5 | AC-12-10, AC-15-6 |
| 2026-10-20 | 소비자 보내기의 선택 `productId`는 그 농가의 판매 중 상품만(아니면 404, 메시지 저장 전). AI 근거로만 쓰고 대화에 저장하지 않는다. 근거 상품은 주문 > `productId` > 판매 중 상품 1개 | 상품이 2개 이상인 농가에서 상품 페이지 채팅이 근거 없이 전달되던 문제(DEV-97). 저장하지 않아 마이그레이션 없음 | AC-13-1, AC-13-3 |
| 2026-12-06 | `build_evidence`는 근거 상품이 공개 중(`status=PUBLISHED`, 숨김 아님)일 때만 `Product.module_detail`의 허용 섹션 글과 등록 옵션 중량(`ProductOption.weight_kg`, 옵션 이름에 중량이 없어도 견주기 위해서다)을 근거에 담는다(DEV-510). 초안·작업 공간 스냅샷은 읽지 않는다. 숨긴·게시 전 상품과 설정 미리보기의 게시 전 상품은 페이지 근거가 없다 | 소비자가 지금 보는 글만 근거로 쓴다 | AC-13-15 |
| 2026-12-15 | `build_evidence`: 주문·상품이 정해지지 않았고 게시 상품이 2개 이상이면 근거 상품은 비워 두고 `Evidence.farm_products`에 그 상품들(최대 `FARM_PRODUCTS_LIMIT`=10개)의 등록 사실·이름(`ai.safe_product_name`)·옵션 이름(`ai.safe_option_labels`)·공개 페이지 글·옵션 중량을 담는다. 정리한 이름이 두 상품에 겹치면 비운다. 보내기는 AI 답이 인용한 `product:<id>`마다 잠가 다시 읽어 숨김·게시 해제면 답을 버린다 | 채팅 목록·농가 소식에서 연 채팅은 `productId`가 없어 다상품 농가의 상품 질문이 모두 전달됐다(12/14 베타). 숨김 검사는 DEV-479와 같은 이유 | AC-13-22 (DEV-634) |
| 2026-10-22 | farmclub 문의 대화방(DEV-111, FEAT-34, M-22)은 기존 Thread를 쓰고 상대는 운영팀 계정 `u-farmclub`(ADMIN), 운영팀 메시지는 `OPERATOR`다(`support.py`). 농가 승인과 같은 트랜잭션에서 만들고(`accounts.decide_producer_application`), 기존 승인 농가는 마이그레이션 0019가 넣는다. `ai_mode` HUMAN 고정·AI 모드 변경 400, 생산자 안 읽음은 OPERATOR도 센다, 생산자 목록에 `isSupport`로 표시(고정하지 않고 최근 순). 운영자 읽음은 `consumer_last_read_message_id` 칸을 쓴다 | 생산자 목록·방·답장 API를 그대로 써서 바꿀 곳이 가장 적다. 소비자 경로는 소비자 본인 ID로만 찾으므로 노출되지 않는다 | AC-34-1~4 |
| 2026-10-29 | 소비자 farmclub 문의 대화방(DEV-150, AC-34-6~8)은 `support_threads`(사용자당 하나)·`support_messages`(CONSUMER·OPERATOR)에 둔다. 가입(`kakao_signup`)·시드에서 만들고, 기존 소비자는 마이그레이션 0022가 넣는다. 소비자 경로 `/messaging/support/messages`·`/support/read`, 채팅 목록에 `is_support` 행을 섞는다. 연락처 가림 유지, AI 없음, 첨부 없음. 탈퇴 때 소비자 문의 본문을 지운다 | 소비자 1:1(Thread)은 농가 FK가 필수이고 팔로우·AI·전달·환불 알림에 묶여 있다. 가짜 농가는 농가·카탈로그·관리 목록에 샌다. 운영 중인 생산자 방은 그대로 둔다 | AC-34-6~8 |
| 2026-11-03 | (10-08 결정 수정) 소비자 전송은 AI 호출 동안 대화 행을 잠그지 않는다. 시작할 때 모드·대화 버전·농가 AI ON·설정 버전을 캡처하고, 호출 뒤 저장 직전에 행을 FOR UPDATE로 잠가 다시 확인한다. 하나라도 바뀌었으면 AI 답을 저장하지 않고 질문을 `needsHuman`으로 남긴다. AI 답이 저장되지 않는 질문은 모두 `needsHuman`. 한 트랜잭션은 그대로(멱등 기록과 함께 커밋) | contracts-1.2 5장, I3-T09(CS-059/060, AIGUARD-05) | AC-13-6 |
| 2026-12-06 | 소비자 전송은 AI를 부를 때 같은 방의 최근 글 메시지(`_recent_history`: 소비자·농가·AI, 순번 역순 6개를 오래된 순으로)를 `ai.answer_question(history=)`로 넘긴다. 이모티콘·글 없는 메시지·전달 안내(`handoff_status`가 있는 AI 메시지)는 뺀다. 조회는 AI 호출 전, 대화 행을 잠그지 않고 한다. 저장·버전 검사는 그대로 | 이어지는 질문을 이해하게(DEV-564). 길이·개인정보 처리는 ai 어댑터가 맡는다 | AC-13-16 |
| 2026-11-10 | AI 답변 확인 요청 깃발(DEV-296): `escalations.resolution`(CONFIRMED·CORRECTED)·`resolved_by`(마이그레이션 0032). `status`는 OPEN·ANSWERED 그대로. 메시지 응답 `checkState`는 `_check_state`(OPEN → REQUESTED, ANSWERED는 `resolution` 그대로, resolution 없는 0032 전 옛 행은 null = 깃발 없음, `reported`는 true). 확인 요청은 AI 답변 인용(또는 지정)으로만 닫히고(소비자 질문 인용은 전달 질문만 닫는다) CORRECTED이며, 인용 대상 없이 하나만 닫으면 그 AI 답변을 인용해 저장한다. `confirm`은 행 잠금 후 OPEN일 때만 닫고, 이미 CONFIRMED면 그대로, CORRECTED면 409. CONFIRMED 뒤 그 AI 답변을 인용한 답장은 평범한 답장이라 결과를 바꾸지 않는다(PM 11/10). `needsReply`(목록 필터)는 확인 요청을 포함하고, 현황 `open_question_count`는 `_needs_reply(checks=False)`로 확인 요청만 열린 대화를 뺀다. 건수는 `_ai_check_count`·`ai_check_request_count` | 질문함 계약(status)을 유지하면서 누가·언제·어떻게 닫았는지 남기고, 현황에서 같은 일을 두 줄에 세지 않는다(PM 11/09 승인 Figma) | AC-13-5, AC-13-11, AC-13-12, AC-13-13 |
| 2026-11-04 | 소식 삭제 `DELETE /news/{broadcastId}`(승인 생산자, 자기 농가만, 다른 농가·없는 소식 404, 이미 지운 것 204). `broadcasts.deleted_at` 소프트 삭제(마이그레이션 0025), 모든 조회가 `_LIVE` 조건으로 뺀다. 방송 응답에 `visibility`를 담아 삭제 시트 안내에 쓴다. 본문 수정은 아래 DEV-289의 본인 메시지 PATCH 계약을 따른다 | HE P3(DEV-210), M-23. 운영자 복구·분쟁 확인용으로 행을 남기고 좋아요·답장·첨부 정리가 필요 없다 | AC-12-14, AC-12-15 |
| 2026-11-17 | 생산자 대화 시작 `POST /producer/chats`에 `orderId`(DEV-342). `producer_start`는 orderId가 있으면 orders `buyer_of_farm_order`(자기 농가의 입금 대기 주문만 — 지난 구매자 연락 방지)로 소비자를 정하고 `ensure_thread`. 함께 온 consumerId가 다르거나 탈퇴 소비자면 404, 둘 다 없으면 400. 멱등 범위는 `producer-start-order:{orderId}`(기존 consumerId 범위는 그대로). 메시지는 만들지 않는다(미리 넣는 글은 생산자 앱이 입력칸에만). 주문으로 열면 `ThreadOrderContext`를 `source=PRODUCER`로 남긴다(0034에서 `source` 칸 추가, 옛 행은 CONSUMER). PM 11/17: 생산자 쪽 문맥은 구매자가 팔로우하든 말든 그 대화를 보게 하고(`has_order_context`), 팔로우하지 않아도 주문 없이 보통 메시지로 답하게 한다(`has_producer_context` → `_may_send_without_order`). 연결 주문(`page.orders`, 주문 문의 모드·자동 선택)에는 소비자 쪽 문맥(CONSUMER)과 문의만 쓴다(`eligible_order_ids` 기본값). 그래서 열고 나서 팔로우하거나, 팔로우한 채 열고 나서 끊어도 대화는 보통 대화로 보인다. 저장된 문맥은 지금 본인 주문이 결제 이력 또는 입금 대기일 때만 유효(`get_chat_order_of`, 돈 없이 취소되면 다시 막힘). 소비자가 직접 결제 주문으로 진입하면 같은 행을 CONSUMER로 바꾼다. 소비자 메시지에 붙이는 orderId·연결 주문 요약(`linked_order_summaries`)·주문 단위 사진은 예전처럼 결제 주문만이다(입금 대기 주문이 메시지에 붙어 연결 주문이 되지 않게). 생산자 쪽 문맥 대화에서는 팔로우하지 않은 구매자도 대화 단위 사진(threadId, 예: 입금 확인증)을 보낼 수 있다(의도한 동작, AC-12-18). 소비자의 주문 대화 시작·문제 문의도 계속 결제 주문만(DEV-248) | 입금 확인이 안 되는 주문의 소비자에게 농가가 먼저 묻는 길. 임의 고객 검색은 계속 없음(M-04) | AC-12-17, AC-12-18 |
| 2026-11-17 | 소비자 채팅 목록(`consumer_chats`)에서 팔로우하지 않은 농가 대화는 `_listed_without_follow`로 거른다(DEV-362): 연결 주문(소비자 쪽 문맥·문의, `eligible_order_ids` 기본값)이 있으면 올리고, 생산자 쪽 문맥(PRODUCER)만 있으면 메시지가 하나라도 있을 때만 올린다. 대화 열기·보내기 권한(`_has_inquiries`, `_may_send_without_order`)과 팔로워 목록·생산자 목록은 그대로 | 생산자가 ‘채팅하기’만 누르고 보내지 않은 빈 대화가 구매자 목록에 ‘대화를 시작해 보세요’로 남지 않게 | AC-12-18 |
| 2026-12-05 | 생산자 대화 목록·현황 문의 수 묶음 조회(DEV-577): `_producer_thread_states`가 농가의 모든 대화(메시지 없는 대화 포함)의 안 읽음 수·`needs_reply`·`open_question`(확인 요청만 열린 대화 제외)·확인 요청 수를 조회 3번(대화+읽음 위치+메시지 GROUP BY, OPEN escalation GROUP BY, OPEN 주문 문의 DISTINCT)으로 구한다. 옛 `_needs_reply`·`_ai_check_count`와 같은 규칙: 읽음 위치는 메시지 id의 seq(못 찾으면 0, 다른 대화 메시지여도 그 seq), 답 필요는 OPEN 전달 질문·OPEN 주문 문의·마지막 농가 답 뒤 needs_human 소비자 메시지. 목록은 마지막 메시지를 `DISTINCT ON (thread_id)`로 한 번에 읽어 조회 6번, `open_question_count`·배지 합계 `GET /producer/chats/summary`는 3번. 정렬·페이지는 메모리에서 그대로(응답·순서 같음, 옛 구현과 비교 테스트). 인덱스는 따로 | 운영에서 목록 50개 요청이 3.9~5.4초(대화당 4~8번 조회, 50개면 약 330번). 배지는 합계만 필요 | DEV-577 |
| 2026-12-06 | `thread_messages`에 복합 인덱스 `ix_thread_messages_thread_id_seq (thread_id, seq)`(마이그레이션 0044, DEV-581). 소비자 목록 마지막 메시지(`thread_id = ? ORDER BY seq DESC LIMIT 1`)·`_unread`(`seq >`)·메시지 페이지(`seq <`, 정렬 없이 LIMIT)가 쓴다. 생산자 목록·합계 묶음 조회(`_producer_thread_states`, `_last_messages` DISTINCT ON)와 escalation·주문 문의 조회는 기존 인덱스로 충분하거나 인덱스로 나아지지 않아 더하지 않는다. 기존 `ix_thread_messages_thread_id`는 앞부분이 겹치지만 남긴다. 일반 `CREATE INDEX`(CONCURRENTLY 전례 없음) | 소비자 목록 마지막 메시지가 seq 유일 인덱스를 거꾸로 훑어 오래된 대화면 표 전체를 읽었다(로컬 20만 행 17ms → 0.01ms). 조회별 근거·실행 계획은 `server/tasks/DEV-581.md` | DEV-581 |
| 2026-12-06 | 소비자 대화 목록 묶음 조회(DEV-580): `consumer_chats`가 대화마다 묻던 마지막 메시지·안 읽음·팔로우하지 않은 대화의 주문 문맥(`_listed_without_follow` → `eligible_order_ids`·`has_producer_context`, 주문마다 주문·상품 조회)을 묶음 조회로 바꾼다. 마지막 메시지는 생산자 목록과 같은 `_last_messages`(DISTINCT ON), 안 읽음은 `_consumer_unread_counts`(대화+읽음 위치+메시지 GROUP BY, `_unread(producer=False)`와 같은 규칙: 읽음 위치는 메시지 id의 seq, 못 찾으면 0), 주문 문맥은 `order_context.context_sources`(문맥·문의 UNION을 주문·상품과 JOIN, `get_chat_order_of`·`order_belongs_to_farm`과 같은 조건: 그 대화 소비자 본인 주문, 결제 이력 또는 입금 대기, 그 농가 상품). 위 2026-11-17 `_listed_without_follow` 규칙(연결 주문이면 올림, 생산자 쪽 문맥만이면 메시지가 있을 때만)은 그대로이고 함수만 목록 안으로 옮겼다. 목록은 대화 수와 상관없이 조회 8번(farmclub 문의 대화방이 있으면 그 조회가 더해짐), 옛 코드는 대화 3개 25번·50개 280번. 정렬·페이지는 메모리에서 그대로(옛 구현과 비교 테스트). 대화 열기·보내기 권한 쪽 `eligible_order_ids`·`has_producer_context`는 그대로 쓴다 | 생산자 목록(DEV-577)과 같은 N+1. 팔로우하지 않은 대화는 주문마다 주문·상품·옵션·단계까지 읽었다 | DEV-580, AC-12-18 |
| 2026-12-06 | 마지막 메시지 묶음 조회 `_last_messages`(생산자·소비자 목록 공용)를 `DISTINCT ON` 대신 대화마다 `LATERAL (… ORDER BY seq DESC LIMIT 1)`로 읽는다(DEV-586). 조회 수·결과는 같다(seq는 표 전체에서 유일, 메시지 없는 대화는 빠짐). `_producer_thread_states`의 GROUP BY는 그대로 둔다 | 로컬 20만 메시지·큰 농가 1,001 대화에서 인덱스 없는 지금은 54.7 → 53.8ms(같음), `(thread_id, seq)` 인덱스가 있으면 54.1 → 4.2ms. 안 읽음·답 필요를 대화마다 `seq >` 범위로 읽는 모양은 인덱스가 없으면 52 → 89ms로 나빠지고 있어도 48ms라 버렸다(`tasks/DEV-586.md` 표) | DEV-586 |
| 2026-12-11 | 운영자 소식 숨김(DEV-602): `broadcasts.operator_hidden_at`·`_by`·`_reason`(마이그레이션 0045). 조회 조건을 둘로 나눈다: `_LIVE`(지우지 않음)는 소유 생산자 조회(자기 소식방, 팬 답장 시트·읽음, 수정·삭제), `_SHOWN`(지우지 않고 숨기지 않음)은 소비자·비로그인 조회(농가 공개 소식, 팔로우 소식, 소식방·방 목록 미리보기, 좋아요, 읽음 위치, 내 댓글, 답장 대상 고르기·기본 대상). `_room_rows`는 생산자면 `_LIVE`, 아니면 `_SHOWN`. 생산자 방송 줄에 `operatorHidden`·`operatorHiddenReason`. 숨기기 API는 `app/admin/broadcasts.py` | 숨긴 소식도 지운 소식이 빠지는 곳에서 똑같이 빠져야 한다. 생산자는 자기 글을 고칠 수 있어야 해서 남긴다 | DEV-602, FEAT-23 AC-23-34 |

## DEV-235/213 메시지 표시 계약
기존 ThreadMessage.seq를 ChatMessage.sequence로 전달한다. 목록·전송·소비자·생산자 조회의 값은 동일하며 읽음/커서의 기존 순번을 그대로 쓴다. FORWARDED 메시지는 저장 시 source_summary를 비우고 과거 행도 응답에 이유를 노출하지 않는다. 일반 ANSWER 근거는 유지한다.

## DEV-245 결제 주문 대화 문맥
- ThreadOrderContext는 (thread_id,order_id) 복합 PK와 부모 삭제 시 연결만 정리하는 FK를 가진다(0026). 기존 문의는 backfill 없이 함께 조회한다.
- order_context.py는 orders service를 통해 결제 이력·소유·농가를 매번 검사한다. 연결은 기록이며 영구 권한이 아니다. 읽기 helper는 쓰기/팔로우/문의 접수를 하지 않는다.
- 빈 주문 대화의 재진입을 지원한다. 일반 시작과 문제 문의 접수는 별도 기존 동작을 유지한다(M-04, AC-33-2). 순차 배포는 스키마 → 서버 → 클라이언트, rollback 시 추가 테이블은 남길 수 있다.


### DEV-289
인용 답장과 서버 기준 10분 직접 응대 계약은 FEAT-12·13 DEV-289 절을 따른다. 전체 AI 설정의 다른 정책 필드는 보존하고 폴링은 설정 버전을 역행시키지 않는다. 주문 문의 접수의 별도 직접 응대는 일반 타이머와 구분한다.

- 본인 메시지 본문 수정은 `PATCH /messages/{messageId}`와 `PATCH /rooms/{farmId}/messages/{messageId}`로 제공한다. 마이그레이션0029는 `edited_at`·`edit_version`을 추가한다. 버전 충돌 및 멱등 재시도를 검증하고, 미디어·원래 시각·인용·AI 대기 상태는 유지한다. 수정은 Thread.version을 올려 이전 질문에 대한 진행 중 AI 응답을 무효화한다.
- 소식방 소비자 원문은 비공개를 유지한다. 생산자가 같은 농가 글에 답장하면 익명 인용 스냅샷을 FOLLOWERS Broadcast의 `reply_to`에 저장한다(0030). 전화·계좌·이메일 가림, 선택 원문 버전409 검증과 별도1:1 이동은 FEAT-12를 따른다.

### DEV-297 소식별 읽음 수·팬 답장
동작·권한은 FEAT-15 DEV-297 절(AC-15-9~11), API는 contracts-1.2 소식방 절. 구현 결정은 `tasks/DEV-297.md`.

- 읽음은 `room_reads`(농가·소비자당 하나)의 위치 하나다. `read_room`이 PostgreSQL upsert(`ON CONFLICT DO UPDATE WHERE 더 뒤`)로 앞으로만 옮긴다. 읽음 수는 `_broadcast_counts`가 위치의 (작성 시각, id) ≥ 방송인 행을 방송별로 센다(소유 생산자 응답에만).
- 소비자 답장은 `send_room`에서 그 순간 가장 최근 지우지 않은 방송을 `room_replies.broadcast_id`에 저장하고 바꾸지 않는다. 소비자 답장에는 인용이 없고 DEV-289 `reply_to`는 반대 방향 익명 스냅샷이라 명시 대상이 없다. 응답 `broadcastId`(답장은 null)로는 내보내지 않는다.
- 안 읽음은 `room_replies.producer_read_at`이 없는 답장(시트에서 확인 전). 시트 읽음 처리·생산자 인용이 채운다. 0031은 기존 답장을 그때 지우지 않았던 가장 최근 방송에 연결하고 읽음으로 채운다.
- 인용 방송은 원문 답장 id를 `broadcasts.quoted_reply_id`(서버 전용)에 둔다. `room_replies.broadcast_id`와 FK 고리가 생기지 않게 FK 없이 둔다(`seed.clear`·삭제 순서).
- 예약 고객은 orders service `paid_customer_ids`(결제 확인 + RESERVED~COMPLETED)로 판단하고, 탈퇴한 회원(`deleted_at`)은 빼고 보인다.

### DEV-454 자동 전달 답장 요청
메시지 조회는 OPEN이고 reported_message_id가 없는 기존 Escalation의 thread_message_id로 `replyRequested`를 계산한다. 원래 소비자 질문에만 표시하고 AI 확인 요청의 checkState와 분리한다. 새 테이블·상태 변경 없이 페이지별 질문 ID 묶음으로 조회하며, 기존 인용 답장만 해당 전달을 닫는다.

## 소식방 답장 대상·답장 사진 (DEV-467, 2026-11-24)
- 소비자 `send_room`은 선택 `broadcast_id`로 답한 소식을 받는다(그 농가의 지우지 않은 방송만, 아니면 404). 없으면 DEV-297대로 가장 최근 소식. `RoomReply.broadcast_id`에 저장하므로 읽음·답장 수·팬 답장 시트가 그대로 따른다. 생산자가 `broadcast_id`·`attachment_ids`를 보내면 400.
- 답장 사진은 `PrivateAttachment`(1:1과 같은 업로드·검사·24시간·3장)를 쓰고 새 칸을 만들지 않는다. 자원 키를 `thread_id` 문자열에 둔다: 업로드 `room:<farmId>`(폼 `roomFarmId`, 팔로워 소비자만) → 답장에 묶이면 `roomreply:<replyId>`. 읽기는 `_may_see_room_reply`(답장 쓴 소비자·그 농가 생산자). 행 응답 `attachment_ids`는 `_room_reply_photos`로 모은다. `admin/purge_except`는 이 키를 모른다(후속 후보). 깔끔한 대안은 `room_replies.attachment_ids` 칸 추가(마이그레이션).


## DEV-468 이모티콘

AC-12-21·22 / AC-15-14. optional emoticonId와 고정 캡션을 저장·전달한다. 공통 카탈로그 ID 외 값과 혼합 메시지는 거부한다. UI는 공통 + 도구·160px 투명 그림·독립 전송 초안 보존을 사용한다. 이모티콘만 보낸 소비자 메시지는 AI를 호출하지 않고, 기존 권한·멱등성·비공개 답장을 유지한다. 상세는 tasks/DEV-468.md.
