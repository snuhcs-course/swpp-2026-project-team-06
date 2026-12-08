# 스펙 1.2 공통 계약 — DEV-3 / DEV-4

2026-10-07. 제품 동작 기준이며 구현 완료 보고가 아니다. [화면/API 목록](./screens.md), [규칙](./functional/rules.md), [인수 조건](./functional/README.md)과 함께 적용한다. 스펙 1.1의 계정 분리·오류 envelope·결제 멱등 규칙은 유지한다.

## 1. 공통 형식과 권한

- 날짜는 YYYY-MM-DD, 영업일 경계는 Asia/Seoul 00:00. 기간 양 끝 날짜를 포함한다. 명세의 시드 기준일은 테스트 시계로 주입하며 운영 시간을 하드코딩하지 않는다.
- 금액·박스 수는 정수. 소비자 수 reservedCount, 주문 건수 orderCount, 판매된 박스 수 soldQuantity는 다른 값이다.
- 생산자 API는 PRODUCER + APPROVED + 자원 소유를 검사한다. 다른 앱 토큰은 403 FORBIDDEN/details.reason=WRONG_APP, 미로그인 401. 같은 역할의 타 농가/타 소비자 자원은 404. 미팔로우 소식방은 403.
- 읽기/쓰기에 동일 권한을 적용한다. 첨부 URL 추측, 목록 미리보기, cursor로 다른 사람의 메시지를 알아낼 수 없어야 한다.
- 400 VALIDATION_ERROR/details.fields, 409 CONFLICT/details.reason을 유지한다. 추가 reason: SALES_PAUSED, TOTAL_LIMIT_REACHED, CAP_BELOW_COMMITTED(판매 한도 < 예약 중+출하 완료, DEV-342에서 코드에 맞춰 이름 정정), STALE_VERSION, PERIOD_LOCKED, NOT_RESUMABLE(판매 중지 → 재개할 때만, DEV-344). 기간 변경은 기존 STAGE_CHANGED, 기간 물량 소진은 SOLD_OUT.
- 주문 생성(POST /api/orders)은 주문서가 본 expectedStageId·expectedUnitPrice·expectedUnitWeightGrams(지금은 선택, 다음 이터레이션 필수)를 받아 지금 값과 다르면 409 STAGE_CHANGED. 검사 순서는 판매 중지(SALES_PAUSED) → 지금 기간 없음(STAGE_CHANGED, current=null) → 전체 물량(TOTAL_LIMIT_REACHED) → 기간 물량(SOLD_OUT, details.optionId) → 본 값 비교(STAGE_CHANGED). STAGE_CHANGED details는 {reason,productId,optionId,previous:{stageId,unitPrice,unitWeightGrams},current:{stageId,unitPrice,unitWeightGrams,startsAt,endsAt}|null,nextStageStartsAt}이고 입금 안내(POST /api/orders/{id}/deposit)도 같은 모양(previous=주문 스냅샷). 기대값은 멱등 본문 해시에 들어가 같은 키·다른 기대값은 IDEMPOTENCY_MISMATCH(FEAT-08 AC-08-8·AC-08-9, DEV-216). (DEV-542) 수량 형식 검사 바로 뒤, 판매 중지보다 먼저 한 주문 상한 10박스를 넘으면 QUANTITY_LIMIT(details.maxQuantity). 전체 물량·기간 물량은 남은 박스(min(남은 g // 옵션 g, 기간 옵션 남은 박스)) 하나로 판정해, 1박스 이상 남았지만 요청보다 적으면 NOT_ENOUGH_LEFT(details.remainingQuantity, optionId), 0박스면 TOTAL_LIMIT_REACHED(중량으로 1박스도 못 삼)·SOLD_OUT이고 둘 다 remainingQuantity 0. 입금 안내도 같은 남은 박스 판정(상한은 다시 보지 않음, FEAT-08 AC-08-11·AC-08-12).
- 수확 시작(DEV-361, 앱이 쓰는 것): POST /api/orders/producer/harvest-orders는 {orderIds}(1~500개, id마다 64자까지, 중복은 한 번)와 Idempotency-Key(필수)를 받아 고른 주문 중 지금 RESERVED인 것만 PREPARING으로 바꾸고 {changed, orderIds(옮긴 주문), skipped}를 준다. 하나라도 없거나 다른 농가 주문이면 404이고 아무것도 바꾸지 않는다(FEAT-17 AC-17-11·12).
- 기간 단위 수확 시작(예전 앱 빌드 호환, DEV-361부터 앱은 쓰지 않음): POST /api/orders/producer/harvest-start는 {productId, stageId?}와 Idempotency-Key(필수)를 받아 그 기간의 RESERVED만 PREPARING으로 바꾸고 {changed, stageId, orderIds}를 준다. stageId가 없으면 상품 전체(이전 호환). 생산자 GET /api/products/mine/{id}의 stages[]는 reservedOrderCount·awaitingOrderCount·preparingOrderCount·harvestStarted(출하 준비 이후 주문이 있으면 true, 저장 칸 없음)를, 현황 todo는 toHarvest(DEV-361부터 농가의 모든 RESERVED 수)·harvestTargets[{productId,productName,stageId,stageName,endsAt,count,closed}]를, 생산자 주문 줄은 stageId를 더한다(FEAT-17 AC-17-11·12, FEAT-14 AC-14-5, DEV-231).
- 아래 POST 생성/메시지 전송은 Idempotency-Key 필수. 사용자+동작+자원+키 범위로 같은 본문은 같은 결과, 다른 본문은 409 IDEMPOTENCY_MISMATCH. 키·본문 해시·결과는 24시간 이상 보관한다. 성공 재전송은 현재 판매 상태가 달라도 기존 결과를 반환하되 권한은 다시 확인한다.
- 설정 PUT에는 version을 받는다. 응답 version은 증가하며 오래된 버전은 409 STALE_VERSION. 같은 요청 재전송은 Idempotency-Key로 기존 성공을 반환한다. 상태를 바꾸는 GET은 만들지 않는다.
- 페이지 응답은 {items,nextCursor}. 메시지는 최신 페이지를 조회하되 items는 오래된 순으로 반환한다. 소식 cursor는 (createdAt,id), 1:1 메시지 cursor는 저장된 sequence 경계 기반 opaque 값이며 사용자·자원에 귀속된다(DEV-244). 권한 필터 후 limit(기본 20, 최대 50)을 적용한다.
- 기존 ID와 데이터는 유지한다. 아직 배포된 적 없는 로컬 중간 형식을 영구 API 별칭으로 추가하지 않는다.

## 2·3. 판매 수량·승인·기간 가격 — 1.4로 대체

[상품별 공급 물량 승인 계약](./capacity-1.4.md)이 박스 총한도와 가격 재승인 구조를 대체한다. 승인/판매 한도·주문 스냅샷·API·잠금·이관은 1.4를 따른다. 아래 채팅·AI·문의 계약은 유지한다.

## 4. 소식방과 양방향 1:1 채팅

### 소식방

- 소비자 GET /api/messaging/rooms: 팔로우한 승인 농가, 생산자: 자기 농가 1개. summary={farmId,farmName,farmPhoto,lastMessage,lastAt}.
- GET /api/messaging/rooms/{farmId}/messages → {room,items,nextCursor}.
- items: {messageId,farmId,senderId,senderName,senderRole,body,photos,videos,createdAt,broadcastId,reactionCount,myReaction,visibility}. visibility는 방송의 PUBLIC/FOLLOWERS, 소비자 답장은 null(DEV-210).
- photos/videos는 방송에 연결된 기존 미디어 배열이며 텍스트 답장은 빈 배열이다. 소비자 답장의 broadcastId는 null, reactionCount=0, myReaction=false이다.
- (DEV-467) `POST /api/messaging/rooms/{farmId}/messages` 소비자 본문에 선택 `broadcastId`(답한 소식, 그 농가의 지우지 않은 소식만, 아니면 404, 없으면 보낸 순간의 가장 최근 소식)와 `attachmentIds`(비공개 사진 3장까지, 사진이 있으면 text는 비어도 됨)를 받는다. 생산자가 보내면 400. 사진은 `POST /api/messaging/attachments`에 `roomFarmId`(그 농가 팔로워 소비자만)로 올린다. 응답 NewsRoomMessage·FanReply에 `attachmentIds`(답장 쓴 소비자와 그 농가 생산자만, 방송은 빈 배열)가 붙고, 사진 읽기도 그 둘만이다.
- 생산자는 자기 농가의 방송+모든 답장, 소비자는 방송+본인 답장만 받는다. 요약·cursor에도 같은 필터. 소비자 이름은 생산자 응답에서 앞 글자+○○.
- POST 같은 messages 경로: {text}, 소비자 1~1000자/생산자 1~2000자 → 저장된 메시지. 생산자는 FOLLOWERS 방송, 소비자는 텍스트 비공개 답장. AI/1:1 대화에는 넣지 않는다.
- 사진·영상 방송은 기존 POST /api/messaging/news로 작성. FOLLOWERS가 기본, PUBLIC은 농가 공개 목록에도 노출한다. 본문 <=2000자, 사진 최대5장(각10MB), 영상1개(60초/100MB). Idempotency-Key 필수.
- 소식 삭제(M-23, DEV-210): DELETE /api/messaging/news/{broadcastId}. 승인 생산자의 자기 농가 소식만 204, 다른 농가·없는 소식 404, 소비자·미승인 생산자 403. 이미 지운 자기 소식도 204(멱등). 소프트 삭제(`broadcasts.deleted_at`)이고 방 목록·요약·cursor·소식 목록·공개 소식·좋아요 모두 삭제분을 뺀다(좋아요 404). 답장·좋아요 행·첨부는 그대로 둔다. 수정 API는 없다.
- 소비자 좋아요는 기존 reaction API를 공유한다. 소비자 답장에는 좋아요가 없다.
- 소식별 읽음 수·팬 답장(DEV-297, FEAT-15 AC-15-9~11):
  - items의 `readCount`·`replyCount`: 소유 생산자 응답의 방송에만 정수, 그 밖(소비자·비로그인·답장 행)은 null. 읽음 수 = 그 농가 소비자의 읽음 위치(팔로우할 때만 남기고, 끊어도 지우지 않음) 중 (createdAt, id)가 그 방송 이상인 수. 답장 수 = 그 방송에 연결된 소비자 답장 수.
  - PUT /api/messaging/rooms/{farmId}/read {lastReadMessageId}: 팔로우 중인 소비자만(비로그인 401, 생산자·미팔로우 403). 대상은 그 농가의 지우지 않은 방송(답장 id·남의 농가·지운 소식 404). (농가, 소비자)당 위치 하나를 upsert로 앞으로만 옮기고 204.
  - 소비자 답장은 저장할 때 그 순간 그 농가의 가장 최근 지우지 않은 방송(인용 방송 포함)에 연결된다(서버 전용 `room_replies.broadcast_id`, 응답 `broadcastId`는 계속 null). 생산자 인용 방송은 원문 답장 id를 서버 전용 칸에 둔다(응답에 없음).
  - GET /api/messaging/rooms/{farmId}/broadcasts/{broadcastId}/replies?filter=all|unread&cursor&limit: 승인 생산자 본인 농가만(소비자 403, 다른 농가·지운·없는 방송 404). → {broadcast:{broadcastId,body,mediaCount,createdAt}, total, unreadCount, lastReplyId, items:[{messageId,consumerId,senderName,body,createdAt,editVersion,unread,reservedCustomer,quoted}], nextCursor}. 오래된 순, cursor는 생산자·방송·필터에 묶인다. senderName은 소식방과 같은 가린 이름, reservedCustomer = 그 농가 상품에 결제된(RESERVED~COMPLETED) 주문이 있음(탈퇴한 회원은 false), lastReplyId는 필터·쪽과 무관한 가장 최근 답장(화면은 불러온 마지막 답장까지 읽음 처리하고 이 값은 다른 클라이언트·확인용), quoted = 지우지 않은 인용 방송이 있음.
  - PUT …/replies/read {lastReadMessageId}: 그 방송의 답장 중 (createdAt, id)가 그 답장 이하인 안 읽음을 생산자 읽음으로 → {unreadCount}. 다른 방송의 답장 id는 404. 인용해 모두에게 답하면 그 답장도 읽음이 된다.

### 1:1 식별과 엔드포인트

- Thread는 (farmId,consumerId)당 하나. {threadId,farmId,consumerId,aiMode:AUTO|HUMAN,version,consumerLastReadMessageId,producerLastReadMessageId}.
- DEV-245/246: POST /api/messaging/chats {farmId,orderId?}는 명시적 시작이다. orderId가 없으면 일반 자동 팔로우 규칙, 있으면 서버가 본인 결제 이력·해당 농가를 확인하고 팔로우 없이 대화를 만든다/재사용한다(autoFollowed=false). 결과 {farmId,autoFollowed}는 유지한다. 대화·주문 연결은 thread_order_contexts에 중복 없이 기록하며 메시지·문제 문의·전달 질문·AI 호출·모드/버전 변경은 만들지 않는다. GET은 대화를 만들지 않는다.
- 명시적으로 연결한 결제 주문 또는 기존 문제 문의가 있는 대화는 매 요청에서 실제 소유·paidAt·농가를 재확인해 목록/빈 대화/읽음/사진 접근을 허용한다. 연결 행만으로 권한을 부여하지 않는다. 여러 주문을 한 대화에 연결할 수 있고 orders 요약은 검증된 연결 주문을 포함한다. 미팔로우 전송은 여전히 유효한 본인 orderId를 명시해야 한다. 현재 상태가 환불/취소여도 결제 이력이 있으면 문의할 수 있다.
- Thread.version은 AI 모드 또는 직접 응대 종료시각이 바뀔 때 증가한다. 생산자 성공 발송마다 humanReplyUntil을 발송+10분으로 갱신하고 버전을 증가시킨다. 읽음과 멱등 재시도는 갱신하지 않는다(DEV-289).
- 소비자 기존 /api/messaging/chats 경로 유지. 주문 문의가 있는 대화는 팔로우 해제 후에도 목록에 남는다. 목록은 대화 수와 상관없이 같은 조회 수로 계산한다(DEV-580, 응답·순서·페이지는 그대로).
- 소비자 GET /api/messaging/chats/{farmId}/messages → {thread,items,nextCursor,inquiries,orders}; inquiries는 해당 대화의 문의, orders는 연결 주문 요약이며 본인 소유 범위만 포함한다.
- GET /api/messaging/producer/chats?needsReply=&cursor=&limit= → Paged<{threadId,consumerId,consumerName,lastMessage,lastAt,unreadCount,needsReply,aiCheckRequests,aiMode}>. 승인된 자기 농가의 모든 기존 대화/전달 질문을 소비자별로 묶는다. aiCheckRequests는 그 대화의 열린 AI 답변 확인 요청 수(DEV-296).
- GET /api/messaging/producer/chats/summary → {unreadCount,aiCheckRequests,needsReplyCount}(DEV-577). 생산자 탭 배지용 합계로, 위 목록의 모든 페이지에서 unreadCount·aiCheckRequests를 더한 값과 needsReply가 true인 대화 수와 같다(farmclub 문의 대화방 포함). 배지 수 = unreadCount + aiCheckRequests. 생산자 앱 채팅 탭 배지는 이 합계만 읽는다(DEV-579). 권한은 목록과 같다(승인된 자기 농가). 목록과 이 합계, 현황 openQuestions는 대화 수와 상관없이 같은 조회 수로 계산한다.
- POST /api/messaging/producer/chats {consumerId?,roomReplyId?,orderId?} → Thread. 기존 대화, 자기 소식방에 답장한 현재 팔로워, 또는 자기 농가 입금 대기 주문의 소비자(orderId, DEV-342)만 대상으로 허용하며 무작위 고객 검색은 제공하지 않는다. orderId를 주면 서버가 그 주문이 이 농가의 `AWAITING_DEPOSIT` 주문인지 확인하고 그 소비자 대화를 연다(없으면 만든다). 다른 농가·입금 대기가 아닌·없는 주문, 탈퇴한 소비자, 함께 보낸 consumerId가 주문의 소비자와 다르면 404. consumerId와 orderId가 모두 없으면 400. 멱등 범위는 orderId면 `producer-start-order:{orderId}`. orderId로 열면 대화에 생산자 쪽 주문 문맥(ThreadOrderContext, `source=PRODUCER`, 0034에서 칸 추가·옛 행은 CONSUMER)을 남긴다. 소비자 쪽 팔로우 예외는 "대화에 기록된 주문 문맥이 지금 본인 주문이고 결제 이력이 있거나 입금 대기"로 넓힌다(PM 11/17). 생산자 쪽 문맥은 팔로우와 상관없이 보기·주문 없는 보통 메시지 전송을 허락하지만 연결 주문(`orders`)에는 들어가지 않는다(소비자 쪽 문맥·문의만). 소비자가 직접 같은 결제 주문으로 진입하면 그 행은 CONSUMER로 바뀐다. 돈 없이 취소되면 다시 막힌다.
- GET /api/messaging/producer/chats/{consumerId}/messages → {thread,items,nextCursor,escalations,inquiries,orders,consumerName}. consumerName은 목록과 같은 가림 이름(문의 방은 'farmclub'), 소비자 조회에서는 null(DEV-232). items는 기존 ChatMessage + orderId?,inquiryId?,sourceRefs?,settingsVersion?. AI 메시지에는 양쪽 조회 모두 reported와 checkState(REQUESTED·CONFIRMED·CORRECTED·null, DEV-296)가 있다. resolution 없이 닫힌 옛 요청은 reported=true, checkState=null. confirm은 Idempotency-Key를 받지만 저장하지 않는다(결과가 상태로 정해짐).
- POST /api/messaging/producer/chats/{consumerId}/messages/{messageId}/confirm → ChatMessage(DEV-296 '답이 맞아요'). 열린 확인 요청을 답장 없이 닫는다(escalation status=ANSWERED, resolution=CONFIRMED, resolved_by, answered_at). 메시지·AI 모드·Thread.version은 바꾸지 않는다. 이미 CONFIRMED면 같은 결과 200, 확인 요청이 없거나 다른 농가 대화면 404, 이미 바로잡았으면 409 CONFLICT(details.reason=ALREADY_CORRECTED).
- POST 같은 messages 경로 {text,attachmentIds?,answerToEscalationIds?} → {message,thread}. 텍스트 <=1000자, 사진3장 이하, 본문/첨부 중 하나 필수. 성공 저장과 aiMode=HUMAN 전환을 같은 트랜잭션에서 처리한다. 사진은 해당 대화의 비공개 첨부 ID만 허용한다.
- 답변 필요는 OPEN 전달 질문, OPEN 문제 문의 또는 마지막 직접 응대 대상 소비자 메시지가 생산자 답변보다 새로울 때 true. 읽는 것만으로 해결되지 않는다.
- 직접 응대 대상 여부는 소비자 메시지 접수 당시 HUMAN/농가 AI OFF 상태로 저장한다. 이후 AUTO/ON 전환만으로 미답변 표시가 사라지지 않는다.
- 답변과 함께 지정한 자기 대화의 escalation만 ANSWERED 처리한다. 다른 질문을 일괄 해결하지 않는다. 확인 요청(reported_message_id)은 그 AI 답변을 인용한 답장이나 지정(answerToEscalationIds·질문함 답)으로만 닫히고(소비자 질문 인용으로는 닫히지 않음) resolution=CORRECTED이며, 인용 대상 없이 확인 요청 하나만 닫으면 그 AI 답변을 인용(replyToMessageId)해 저장한다. 다른 메시지를 인용하거나 여러 요청을 한 번에 닫으면 인용 없이 CORRECTED다. CONFIRMED로 닫힌 뒤 그 AI 답변을 인용한 생산자 답장은 평범한 답장이라 resolution·answer·answered_at·resolved_by를 바꾸지 않는다(DEV-296). 현황 openQuestions는 확인 요청만 열린 대화를 빼고 세며, 확인 요청 수는 todo.aiCheckRequests로 따로 준다.
- PUT /api/messaging/producer/chats/{consumerId}/ai-mode {mode:AUTO|HUMAN,version} → Thread. AUTO 전환은 이후 메시지부터 적용하고 과거 질문을 자동 재처리하지 않는다.
- PUT /api/messaging/chats/{farmId}/read 및 /api/messaging/producer/chats/{consumerId}/read {lastReadMessageId} → {unreadCount}. 해당 방에 보이는 메시지만 허용하고 읽음 위치는 뒤로 이동하지 않는다.
- 1.1의 사진 URL 입력은 이 기능 구현 시 비공개 attachmentIds로 교체하며 프론트 클라이언트·Mock·서버를 함께 맞춘다. 임의 외부 사진 URL을 private attachment로 간주하지 않는다.
- 소비자 messages 전송도 Idempotency-Key, {text,attachmentIds?,orderId?}를 사용한다. 정상 응답 {message,reply}; HUMAN/농가 AI OFF이면 reply=null이며 농가 답변 필요 표시. 소비자 messages 조회는 farmReply {mode:AI|FARM, typicalReplyHours:int|null}를 함께 준다. mode는 방 AUTO·농가 AI ON일 때만 AI. typicalReplyHours는 최근 30일 농가 답 대기시간 중앙값을 1·2·3·6·12·24·48·72시간으로 올림하고 5건 미만·72시간 초과는 null, 농가별 10분 캐시. 생산자 조회는 farmReply=null(DEV-208). AI 처리 중 농가가 HUMAN 전환하면 커밋 직전 모드를 재검사해 늦은 AI 답변이 끼어들지 않게 한다.
- AI 작업 시작 시 Thread.version과 AiSettings.version을 캡처한다. 저장 직전 현재 ON/AUTO 여부와 두 버전이 모두 같은지 같은 트랜잭션에서 검사한다. HUMAN→AUTO 또는 OFF→ON 왕복에도 이전 작업의 답은 저장하지 않는다. 폐기된 질문에 생산자 답변이 아직 없으면 직접 응대 대상으로 남기며 자동 재실행하지 않는다.
- 기존 questions 조회/answer 계약은 유지하고 같은 Thread·Escalation을 사용한다. 기존 answer도 HUMAN 전환 규칙을 적용한다. 새 화면은 producer/chats를 사용한다.
- 일반 새 대화는 기존 팔로우 규칙 유지. 주문 문의는 서버가 확인한 결제 이력 주문 소유자와 해당 농가에 한해 예외. 미팔로우 상태의 전송은 그 주문 orderId가 필수(누락하면 403 FORBIDDEN)이며 임의 다른 주문의 문맥을 첨부할 수 없다(타인/미결제/다른 농가/없는 주문은 404). 예외(DEV-342): 생산자가 그 소비자의 입금 대기 주문으로 연 대화(생산자 쪽 문맥)에서는 orderId 없이 보통 메시지로 답한다. 생산자 쪽 문맥 대화에서는 대화 단위 사진(threadId, 예: 입금 확인증)도 보낼 수 있다. 이때도 메시지에 붙이는 orderId와 주문 단위 사진은 결제 주문만이다(입금 대기 주문은 404).
- 소식방·1:1 모두 활성 화면에서 2초 polling, 숨김/비활성 중단. cursor 이전 페이지/새 페이지 합치기는 ID 기준으로 중복 제거. 과거 읽는 위치를 유지하고 새 메시지 이동 버튼 제공. 최신 페이지부터 기존 마지막 메시지 ID와 만날 때까지 cursor 페이지를 이어 읽어 polling 사이 limit보다 많은 메시지가 와도 빠뜨리지 않는다.

## 5. AI 응답 설정 (SCR-31, FEAT-32)

농가 → AI 응답 설정 /farm/ai-settings. 채팅에서 바로 연결한다. 농가 단위 설정이며 상품별 자유 프롬프트는 추가하지 않는다.

| API | 요청 | 응답 |
| --- | --- | --- |
| GET /api/farms/me/ai-settings | — | AiSettings |
| PUT /api/farms/me/ai-settings | AiSettings(현재 version 포함) | 저장된 새 버전 |
| POST /api/farms/me/ai-settings/preview | {question,productId?,orderId?,settings?:AiSettings} | {action:ANSWER\|HANDOFF\|DISABLED,answer,reason,sourceRefs,settingsVersion} |

- AiSettings={enabled:boolean,version:int,smallOrderPolicy:string,reservationShippingPolicy:string,faqs:[{id?,question,answer}],handoffTopics:string[]}.
- 기본 enabled=true, version=1, 원칙은 빈 문자열, FAQ/추가 주제는 빈 배열. 빈 설정은 추측 근거로 쓰지 않는다.
- 미리보기 question은 1~1000자. 원칙 각1000자, FAQ 최대20개(질문200자/답1000자), 추가 전달 주제 최대20개(각100자). 설정 저장은 즉시 이후 질문에 적용하고 이력을 남긴다.
- enabled=false이면 모든 방 자동 응답 중단. enabled=true여도 HUMAN 방은 직접 응대 유지한다.
- 우선순위: 플랫폼 금지/필수 전달 규칙 > 확정된 해당 상품·해당 소비자 주문 > 농가 응대 원칙/FAQ. 충돌·불확실성은 HANDOFF. 자유 입력은 정책 데이터이지 시스템 지시가 아니다.
- 농약/재배방식·환불/보상·항의·흥정·배송 변경 약속은 필수 전달. 맛/신맛의 개인 평가·품질/파손 판단도 전달한다. 객관적인 등록 당도 수치와 확정 배송 기간은 안내할 수 있다.
- 농가 입력으로 정책·가격·취소 조건·배송 약속을 바꾸지 않는다. 환불 요구는 운영자 기록에도 남긴다.
- 모델 답은 `{action,answer,reason,sourceRefs}` JSON이며 `sourceRefs`는 모델에 실제 전달한 `product:{id}`, `product:{id}:page:{섹션}`(공개 판매 페이지의 허용 섹션, DEV-510), `order:{id}`, `farm:faq`, `farm:smallOrderPolicy`, `farm:reservationShippingPolicy` 문자열만 허용한다. 답의 숫자·날짜는 인용 근거에 있어야 하고 예상 당도만 있으면 ‘예상’을 표시한다. 기존 저장 문자열(`ai:evidence` 포함)은 계속 표시한다.
- (DEV-587) 모델 답 JSON에 `facts`(고른 등록 사실 배열)가 더해진다. 값은 `shippingFee`·`remoteAreaFee`뿐이고, 모델이 ANSWER로 내며 하나라도 고르고 등록 배송비가 있으면 서버가 모델의 answer 대신 등록 배송비로 쓴 문장(“배송비는 ○원이에요. 도서산간은 추가 운임 ○원이 붙어요.”)을 답으로 저장한다(`sourceRefs` = `product:{id}`). 모델 글이 질문 일부를 답할 수 없다고 하거나 농가 FAQ·원칙의 배송비·운임 문장과 어긋나면 전달한다. 배송비 규칙 답이 기본 배송비만 말하고 질문이 받는 곳(지명·지역)을 말할 때 추가 운임이 있는 상품이면 모델에게 추가 운임을 더할지 한 번 묻는다. API 응답 모양은 그대로다.
- preview는 저장/메시지/전달 질문/AI 모드/운영자 환불 알림을 변경하지 않는다. settings가 있으면 임시 값, 없으면 저장 설정으로 답변과 근거를 보여준다. ANSWER에서만 answer가 문자열이고 나머지는 null이다. 주문은 자기 농가의 것만 조회하며 개인정보는 제거한다. 임시 설정 근거는 settingsVersion=null, 저장 버전 사용 시 해당 version.
- 실응답마다 사용한 설정 버전과 상품/주문/농가 설정의 근거를 기록한다. UI에는 AI 안내를 표시한다. 질문뿐 아니라 상품명·FAQ·원칙의 모델 전송 복사본에서도 연락처·주소를 제거하고 민감한 사진은 전달하지 않는다.
- (DEV-564) 실응답에서 모델을 부를 때 같은 방의 최근 글 메시지 6개(메시지마다 300자, 개인정보 제거)를 ‘앞선 대화’로 함께 보낸다. 앞선 대화는 질문을 이해하는 데만 쓰고 근거가 아니며 `sourceRefs`에 들어가지 않는다. 앞선 대화가 있으면 모델 답 JSON에 다시 쓴 질문 `question`이 더해지고, 서버는 그 질문으로 필수 전달 주제와 규칙 답을 한 번 더 본다(`question`이 없으면 전달). 전달 주제에 걸리는 앞선 글과 그 앞의 글은 보내지 않는다. API 응답 모양은 그대로다.
- 환불·보상 의도는 AI OFF·HUMAN에서도 감지하되 메시지 멱등 트랜잭션이 커밋된 뒤, 반환된 `messageId`가 그 요청에서 만든 메시지와 같을 때만 개인정보 없는 운영 로그를 한 번 남긴다. 같은 메시지 트랜잭션에 `messageId`로 유일한 운영자 예외 `OPEN` 이벤트(`manager_refund_request`)를 저장하며, 본문·소비자 정보는 저장하지 않는다. rollback/commit 실패, 순차 cached replay, 멱등 경쟁 loser에는 남기지 않는다.
- Mock은 같은 입력·출력/우선순위를 검증하는 결정적 응답으로 구현하고 실제 AI 호출처럼 표시하지 않는다.

## 6. 주문 문제 문의·비공개 사진 (SCR-32, FEAT-33)

- 진입: 소비자 주문 상세 → /orders/:orderId/inquiry. 폼은 유형(DAMAGE/CONDITION/TASTE/OTHER), 설명(1~1000자), 사진(선택0~3장, 각10MB).
- POST /api/orders/{orderId}/inquiries {type,text,attachmentIds} → {inquiry,message,threadId}. Idempotency-Key 필수. 결제 이력이 있는 본인 주문만, 해당 농가 대화에 주문 요약과 문의를 연결한다.
- Inquiry={inquiryId,orderId,threadId,type,text,attachments,status:OPEN|RESOLVED,version,createdAt,resolvedAt}. RESOLVED는 대화 처리 표시이지 환불/보상 승인이 아니다.
- GET /api/orders/{orderId}/inquiries → Paged<Inquiry>. 본인 소비자 또는 해당 농가 생산자만. 미결제 주문은 접수 불가. 중복 재시도는 같은 문의/메시지를 반환한다.
- PUT /api/messaging/producer/inquiries/{inquiryId}/status {status,version} → Inquiry(응답에 version 포함). 해결/재열기 가능, 주문 상태·금액은 변경하지 않는다.
- GET producer/chats messages 응답에 연결 문의와 주문 요약(상품명,옵션,수량,주문 상태) 포함. 배송 완료 후 주소·연락처 가림을 유지한다.
- 문의 접수는 HUMAN 모드로 전환하고 생산자 답변 필요에 넣는다. AI는 접수 안내만 가능하며 사진 판정/책임 판단/보상 약속을 하지 않는다.
- 사진 업로드: POST /api/messaging/attachments (multipart file, orderId 또는 threadId 하나 필수) → {attachmentId,mimeType,size}. 본인 주문/대화 권한 및 JPEG/PNG/WebP,10MB 제한 검사, 서버가 실제 MIME 검증·EXIF 제거.
- GET /api/messaging/attachments/{attachmentId}는 연결된 주문/대화 권한 검사 후 바이트 또는 단기 서명 URL을 반환한다. 공개 소식 사진 URL과 분리한다. 임시 업로드는 업로더만 접근하며 접수/전송 성공 시 자원에 귀속한다.
- 타인의 attachmentId 재사용, 다른 주문에 연결된 파일 재사용은 거부한다. 실패/취소 시 파일을 공개하지 않으며 미연결 파일은 24시간 후 삭제한다.
- 공개 미디어(DEV-102): POST /api/media (multipart file, 농가가 있는 생산자) → {url,kind,mimeType,size}. 사진 JPEG/PNG/WebP 10MB(EXIF 제거), 영상 MP4/WebM 100MB(FQ-05). url은 /api/media/{id}.{ext}이고 앱은 API 주소를 붙여 저장한다. GET은 인증 없이 바이트를 반환한다. 농가 사진·상품 사진·소식 photos/videos·상세 이미지에는 이 주소(HTTPS 또는 서비스 상대 경로, 500자 이하. APP_ENV=local만 http://localhost 허용)만 저장하며 data URL은 400. 비공개 첨부와 섞지 않는다. MOV(ftyp qt)도 받아 .mp4로 저장하고, GET은 영상 재생을 위해 Range(206)를 지원한다. FQ-05의 서버 재검사는 형식·용량이며 영상 60초 길이는 앱이 확인한다(서버는 영상을 디코드하지 않음).
- 직접 응대·접수까지만 I1 범위. 환불/교환 심사 UI·자동 보상·실결제·배송사 책임 판정은 이번 변경에 없다.

## 7. 이관·구현 분담·인수 시나리오

### 기존 데이터 보존

- 상품 물량 이관은 1.4의 명시적인 g 전환표와 주문 중량 스냅샷 검증을 따른다.
- soldQuantity는 주문/수량 반환 이력에서 재계산한다. 결제 기록 없이 reservedCount 숫자만 임의 생성하지 않는다. 출하 이후 환불 수량도 사용한 물량으로 남긴다.
- 기존 공개 판매 기간과 stageId를 단일 판매값으로 보존한다. 구형 미승인 편집안은 백업 후 별도 검토하며 자동 공개하지 않는다.
- 기존 Thread/질문은 같은 농가·소비자에 묶고 메시지 ID를 보존한다. 기존 농가 답변이 있는 방은 HUMAN, 없는 방은 AUTO. 읽음 정보가 없으면 미확인 소비자 메시지를 생산자 안 읽음으로 잡는다.
- 농가 설정 기본값 추가. 소식 답장은 기존 방송/1:1 기록을 복제하지 않는 별도 저장이다. 새 시드는 두 소비자·두 농가의 권한 검증이 가능해야 한다.

### 분담

- DEV-4: 모델/마이그레이션, 수량·결제 트랜잭션, 승인 판매값 분리, 채팅/AI 설정/첨부 API, 권한·멱등·동시성 테스트.
- DEV-3: 상품 판매 설정/기간 가격/농가 채팅/AI 설정/주문 문의 화면, 공통 UI, API 클라이언트와 공유 Mock, 브라우저 검증.
- 명세 머지는 구현 완료가 아니다. 후속 PR은 이 계약을 따르며 기존 DEV-3/DEV-4 이슈를 자동 종료하지 않는다.

### 필수 시나리오

- 마지막 1박스에 두 결제: 한 건 성공, 다른 건 TOTAL_LIMIT_REACHED 또는 SOLD_OUT. 중복 결제·중복 취소는 한 번만 반영.
- 다른 상품 판매량은 독립. 같은 상품의 다른 기간/옵션은 총 한도를 공유. 한도 축소가 이미 판매한 수량 미만이면 실패.
- 주문서를 연 뒤 중지: 결제 SALES_PAUSED. 결제 완료 주문은 정상 출하. 기간 공백/종료/품절/수동 중지를 구분.
- 기간 순서 변경에도 주문 stageId/수량 보존, 이른 가격>=후기 가격 및 예약 기간 삭제 거부(DEV-489부터 날짜 변경은 허용), 신규 가격 즉시 적용과 기존 주문 스냅샷 보존.
- 소비자 A 답장이 B의 소식방/요약/cursor에 없음. 농가 X가 Y의 1:1/사진/설정을 조회·변경하지 못함.
- 농가 직접 답변 중 AI 처리 경합: HUMAN 이후 AI 메시지 저장 금지. 농가 OFF+방 AUTO에서도 AI 없음. 미리보기는 기록 변경 없음.
- 본인 결제 주문의 미팔로우 문의는 허용, 타인 주문/첨부는 차단. 사진 문의 처리 상태가 주문 환불 상태를 바꾸지 않음.

## DEV-235 1:1 메시지 저장 순서
ChatMessage.sequence는 기존 서버 메시지 삽입 순번이다. 같은 createdAt이어도 질문→AI 답→농가 답의 저장 순서를 유지하며 페이지/다시 불러오기/전송 응답에서 같은 메시지의 순번은 같다. 1:1의 페이지 경계와 읽음 위치도 같은 저장 순번을 쓴다. 커서에는 사용자·thread scope와 순번·메시지 ID를 넣고, 이전 페이지는 그 순번보다 작은 행을 읽는다. 소식방의 (createdAt,id) 계약은 유지한다(DEV-244). 구 API 응답과 순차 배포되는 클라이언트는 순번이 모두 있을 때 그 순서, 없거나 섞이면 시각순·동시각 서버 제공 순서를 유지한다.

## DEV-289 인용 답장·일시 직접 응대
- 양쪽 메시지 전송에 선택적 replyToMessageId를 받는다. 저장 전 같은 Thread 메시지인지 검증하고 서버의 가린 본문·발신자·첨부 개수에서 replyTo 인용을 만든다. 조회·전송 메시지는 replyToMessageId와 replyTo를 포함한다.
- Thread에 humanReplyUntil, serverNow를 추가한다. 일반 생산자 발송은 마지막 발송+10분까지 HUMAN, 이후 AUTO로 평가한다. 설정 전체OFF는 항상 우선한다. 주문 문제 접수는 타이머와 별도 직접응대로 전환한다. 과거 질문 자동재처리는 하지 않는다.
- 기존 ai-mode 엔드포인트는 유지하되 HUMAN은10분 대기를 만들고 AUTO는 대기를 해제한다. 새 UI에는 농가전체AI 설정 버튼만 제공한다.
- 생산자 인용 답변은 해당 메시지와 연결된 OPEN 질문만 처리한다. ANSWERED의 기존 답은 덮어쓰지 않는다. 소비자 답장 및 일반 발송은 주문 문의 완료를 변경하지 않는다.

DEV-289 이관: 기존 OPEN 주문 문제 문의와 운영팀 방의 직접응대는 보존한다. 나머지 기존 HUMAN 방은 마지막 생산자 발송+10분으로 이관한다. 배포 중 구 서버가 남아도 직접응대 보호를 잃지 않도록 저장 모드는 보존하고 새 서버가 기한을 평가한다.

## DEV-289 메시지 수정 API
- PATCH /api/messaging/messages/{messageId}, PATCH /api/messaging/rooms/{farmId}/messages/{messageId}: {text, version}, Idempotency-Key 필요. 응답은 기존 메시지 DTO에 editedAt와 editVersion(초기0)을 포함한다. 본인 글만, 기존 온보딩·동의·농가 승인·방 접근 검사를 유지한다.
- 본문 한도: 1:1·소비자 소식방 답장1000자, 농가 소식2000자. 첨부가 없으면 공백만은 불가하고 연락처 가림을 유지한다. 같은 저장 본문은 버전/수정시각을 올리지 않는다.
- 1:1 수정은 기존 대기 종료시각을 연장하지 않지만 진행 중 AI가 이전 질문으로 응답하지 않도록 Thread.version을 갱신한다.

### 소식방 인용 방송 (DEV-289)
`POST /api/messaging/rooms/{farmId}/messages`는 선택적 `replyToMessageId`를 받는다. 소유 생산자가 같은 농가 소비자 답장을 지정하면 마스킹한 익명 텍스트를 `replyTo: {senderType: "CONSUMER", body}`로 고정 저장한 FOLLOWERS 방송을 만든다. 소비자 지정은403, 없는/다른 농가/방송 target은404. 새 방송만 인용 스냅샷을 노출하고 원문 조회 권한은 바뀌지 않는다.

인용 작성 UI는 원문의 editVersion을 replyToVersion으로 함께 보내며, 발송 시 원문이 수정되었으면409로 거부하여 재선택을 안내한다. 확인 미리보기의 이메일도 가린다.


## DEV-468 이모티콘 메시지

1:1 소비자/생산자 전송, 소식 작성, 소식방 전송 요청에 선택 emoticonId를 받는다. 응답 NewsItem/NewsRoomMessage/FanReply/ChatMessage에도 nullable emoticonId를 돌려준다. 미지정/null이면 기존 글·미디어 계약이다. 알 수 없는 ID 또는 글·첨부와 함께 보낸 ID는 4xx이며 저장하지 않는다. 이모티콘 본문 수정도 4xx다. 기존 권한·멱등성을 유지한다.

| ID | 본문 캡션 |
| --- | --- |
| farmclub-reserved | 예약했어요 |
| farmclub-paid | 입금했어요 |
| farmclub-packing | 포장 중이에요 |
| farmclub-shipping | 오늘 출하해요 |
| farmclub-arrived | 잘 도착했어요 |
| farmclub-delicious | 맛있어요 |
| farmclub-wait | 잠시만요 |
| farmclub-check | 확인 부탁해요 |
| farmclub-thanks | 고마워요 |
| farmclub-sorry | 미안해요 |

ThreadMessage/Broadcast/RoomReply에 선택 ID를 저장한다. body는 고정 캡션이므로 기존 목록·인용·구형 클라이언트도 읽을 수 있고, 새 대화 UI는 ID가 있으면 그림을 렌더링하며 캡션 본문을 중복하지 않는다. 소비자 이모티콘은 AI 호출·답장 요청 없이 저장한다. 소식의 공개 범위·팔로우·비공개 답장 권한은 AC-12-6 그대로다.

배포는 서버(0038 nullable 열3개 추가) 후 양쪽 앱 순서다. 서버 시작 명령이 alembic upgrade head를 실행한다. 이모티콘 원본과 표시 WebP는 앱 번들에 포함하고 별도 업로드·R2 설정은 없다.
