# 고객 참여 기능 — DEV-465

2026-11-24 · FEAT-06/12/15 확장 · 이번 사용자 요청의 구현 기준.

## 목적·디자인
소비자가 농가를 직접 선택하고 응원하며 소식을 기다리도록 첫 팔로우 환영, 농가 온도, 실제 활동 도전과제를 구현한다. 기존 ui 토큰·기존 브랜드 강조색·크림·둥근 카드·아이콘·여백을 재사용한다. 본문16px, 누름48px, 작은 화면 줄바꿈과 접근성 레이블. 랭킹·현금 보상·가짜 활동은 없다.

2026-11-25 사용자가 실제 앱 스크린샷으로 승인한 환영·도전과제 디자인을 적용한다. Figma 현재 소비자 시안의 Pretendard, 화이트/회색 면, 16px 모서리·좌우 여백과 기존 burnt orange 토큰을 유지한다. 본문16px·보조14px·메타12px를 사용하고, 환영 카드의 실제 손님 번호만44px로 강조한다. 작은 상태 글자는 기존 accentPressed 토큰을 써서 연한 강조 면에서도 구분한다. 승인된 [환영](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=787-4021)·[도전과제](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=787-3820)를 기존 Figma 파일에 동기화했다. 앱 대조·글꼴 환경의 제한은 PR #814에 기록한다.

## 공식 조사
[당근 공식 제품 사례](https://careers.daangn.com/blog/post/당근마켓-매너온도-해외시장-진출-1/)는 36.5°C 시작·99°C 상한·활동과 평가·정확한 산식 비공개를 설명한다. [현재 공식 FAQ](https://www.daangn.com/wv/faqs/158)는 최근3년·최신 평가 가중을 설명한다. Farmclub은 표현 방식을 참고한 **자체 산식**을 사용한다. 당근 산식 복제나 품질 보증으로 표현하지 않는다.

## AC-ENG-1 팔로우 환영
- PUT /api/farms/{id}/follow: 기존 following/followerCount + firstFollow:boolean, fanNumber:positive int|null. DELETE는 firstFollow=false.
- 실제 첫 성공만 “팔로우 완료” 상태, “{닉네임}님, 반가워요!” 인사(닉네임이 없으면 “고객”), 기존 고마워요 감귤 일러스트와 농가명·실제 “{N}번째 소중한 손님” 번호 카드를 보인다. 부제 “이제 농가의 소식을 함께 기다려요”. CTA “농가 소개 보기”. 확인/닫기/뒤로는 /farms/{id}/info로 한 번 이동. 자동 타이머 없음. 일러스트는 장식이며 화면 읽기에서 중복 안내하지 않는다.
- 별도 영속 FollowReceipt의 pair PK·(farm_id,fan_number) UNIQUE. Farm 행 잠금 안에서 max receipt+1. 언팔해도 receipt 유지. 중복/재팔로우/실패는 새 번호·새 환영 없음. 실제 첫 팔로우만 번호를 받는다.
- migration은 기존 실제 Follow를 created_at,consumer_id 순으로 backfill. 도입 시 확인 가능한 기록 기준임을 도움말에 명시. 과거 언팔 이력과 fixture follower_count 숫자를 추정에 쓰지 않는다.
- 모든 명시적 팔로우 진입에서 공통 성공 UI. 채팅 자동 팔로우는 채팅 흐름 유지, 서버 기록은 반영. 쓰기 중 중복 차단, 세션 변경 뒤 늦은 응답으로 배너/이동 금지, 실패 배너 금지.

## AC-ENG-2 농가 온도
정수 tenths: **T=clamp(0,990,365+F+P+L+H+R-M)**. 1점=0.1°C, 마지막 표시만 나누어 소수1자리. 마지막 합계만 clamp하여 overflow 뒤 reversal 보존. 온도 쓰기 API 없음.

|항목|정확한 근거·기여|
|---|---|
|F|현재 유효 소비자 distinct Follow 수, 최대100. 취소 제거·재팔로우 누적 불가|
|P|최근28일 삭제되지 않은 공개 Broadcast, KST 날짜당1·월요일 시작 주당3. 미래 제외|
|L|최근28일 저장된 Reaction의 유효 소비자 distinct 수, 최대30. 삭제 소식 제외·취소 제거|
|H|최근28일 실제 PRODUCER ThreadMessage가 앞선 CONSUMER 메시지 뒤 저장된 Thread의 유효 소비자 distinct 수, 최대30. AI/OPERATOR 제외|
|R|해당 농가 COMPLETED·completed_at 있음·refunded_at 없음 주문당 검증별점1개. stars4/5:+1,3:0,1/2:-1. 수정 대체·환불이면0|
|M|운영자 CONFIRMED 농가 신고 incident distinct 수. PENDING/REJECTED/OVERTURNED=0. 같은 incident 중복 차감 금지|

- F/L/H/R의 유효 소비자=User.role CONSUMER·deleted_at 없음. 운영자가 확정한 M은 별도 검토 근거이므로 신고자 탈퇴로 사라지지 않고 판정 반전으로만 제거한다. 로컬 테스트 계정도 실제 저장 행동만 반영.
- 창: now-28days <= created_at <= now, UTC 비교. 날짜·주 cap만 Asia/Seoul. 무활동으로 창 밖 P/L/H 제거, F/R/M은 현 근거 유지.
- GET /api/farms/{id}/temperature: R-29의 보는 사람별 공개 조건을 만족하는 승인 농가만 공개한다. 숨긴 테스트 농가는 익명·일반 계정에 없는 농가와 같은404, 테스트 계정에는 조회 허용. temperatureTenths·contributions(F/P/L/H/R/M)·calculatedAt·policyVersion=1. 개인정보/신고 이유/대화 미노출.
- 소개 상단 “농가 온도 36.5°C” 누름 카드→산식·기간·별점·신고 설명 시트. 로딩/실패·재시도 구분, 실패에 임의36.5 표시 금지.
- 소개 화면의 팔로우/해제 성공 뒤와 계정 변경 때 서버 온도를 다시 조회한다. 화면을 떠나지 않아도 현재 기여를 반영하며 클라이언트가 점수를 임의 가산하지 않는다.

## AC-ENG-3 검증 별점·신고
- GET /api/engagement/reviews/{orderId}: 본인 주문만 조회하고 {orderId,stars:number|null}로 기존 별점을 반환한다. 미완료·환불 주문은 stars=null이며 쓰기는 거절한다.
- PUT /api/engagement/reviews/{orderId}: OnboardedConsumer 본인 주문, 위 R 조건. stars strict integer1..5. order PK upsert·수정 대체. 남의 주문404, 미완료/환불409. 완료 주문 상세에 별점 입력 UI.
- POST /api/engagement/farms/{farmId}/reports: OnboardedConsumer·R-29에서 본인에게 공개인 승인 농가, trim reason10..1000자, 실제 PENDING 저장. 숨긴 농가는404이며 신고를 저장하지 않는다. pair당1개, 중복은 기존 기록 반환(첫 내용 유지). 제출만으로 차감 없음. 소개의 “농가 신고” UI와 제출 결과·에러.
- GET /api/engagement/reports?status=PENDING: Admin 전용, 기본20·최대50·cursor 페이지로 {items:[{reportId,farmId,reason,status,incidentKey,createdAt,reviewedAt}],nextCursor} 반환. 소비자 식별자는 노출하지 않으며 다른 역할은 차단한다. 검토자가 실제 접수 내용을 찾고 판정하도록 제공한다.
- PATCH /api/engagement/reports/{reportId}: Admin만 status CONFIRMED/REJECTED/OVERTURNED, incidentKey trim1..100(CONFIRMED 필수). 같은 farm·incidentKey 여러 신고는1회 차감. 판정/반전 원자 저장·재계산. 기존 관리자 인증 API/Swagger로 운영, 별도 관리자 UI 범위 밖.
- AI 답변 확인요청은 농가 신고가 아니다.

## AC-ENG-4 도전과제
GET /api/engagement/achievements: Consumer 자기 레코드만. task id/title/description/completed/progress(0|1)/target=1/action 경로, completedCount·total=5. 완료 쓰기 API·localStorage flag·낙관적 완료 없음.

|id|이름|현재 판정|
|---|---|---|
|first_follow|첫 팔로우|승인 농가 실제 활성 Follow>=1|
|first_reaction|첫 소식 공감|삭제되지 않은 소식 실제 Reaction>=1|
|first_message|첫 인사|자기 Thread CONSUMER 메시지 또는 자기 RoomReply>=1. 삭제 행 제외 가능한 경우 제외|
|first_purchase|첫 상품 구매|자기 COMPLETED·completed_at 있음·refunded_at 없음 Order>=1|
|first_review|첫 구매 후기|위 유효 주문에 자기 별점>=1|

언팔/반응 취소/환불로 근거가 사라지면 미완료 복귀. “현재 저장된 활동 기준” 표시. 주문서·입금신고·미확인 입금은 구매 달성 아님. CTA는 탐색 /farms, 소식 /chats?view=news, 채팅 /chats, 구매·후기 /orders 실제 화면 이동만 한다. /me/achievements와 내 정보 링크. focus마다 서버 재조회, 계정 전환 이전 데이터 노출 금지, 로딩/오류·재시도 구분.

화면은 “나의 작은 발자국” 요약에 실제 달성 개수와5개의 독립 활동 스탬프를 보인다. 달성 스탬프는 채운 강조색, 미달성은 비어 있는 점선 모양이며 강제 순서·연결 경로를 만들지 않는다. “하나씩, 내 속도로” 아래 간결한 활동 목록을 두고, 달성해도 활동별 아이콘을 유지하며 체크 배지와 “달성”/“도전 중” 글자를 함께 제공한다. 미달성 행 전체(최소90px)가 기존 CTA 경로를 열고, 접근성 이름은 제목·상태·설명·이동 행동을 포함한다. 첫 소식 공감의 화면용 짧은 설명은 “소식에 좋아요를 남겨요”이며 API 설명·판정은 바꾸지 않는다. 완료 반전 안내는 목록 아래에 유지한다.

## AC-ENG-5 테스트·CI
- pytest: 신호별 양수/음수/0/1/cap, stars0/1/2/3/4/5/6/소수/bool, 중복·동시 팔로우·재팔로우, KST 일/주 및28일 양끝, 삭제/환불, 신고 판정·중복·반전, 상하한 overflow 반전, 권한/계정 격리, 실제 과제 완료/취소.
- scripts/test-engagement.mjs: mock 실제 상태 전이/실패/중복/계정 격리. 기존 test-*.mjs 자동발견 사용.
- scripts/e2e/customer-engagement.spec.ts: 실제 스택 팔로우→환영 번호→소개, 온도 설명, 실제 행동 전후 과제·새로고침, 별점·신고. 실패 시 불변.
- 기존 CI pytest·mock/typecheck·Playwright 자동포함 및 경로분류 검증. make test-engagement 추가. migration upgrade/check·단일 head 검증.
- 실행 결과로만 완료 기록. 독립 AI 리뷰 후 PR, 병합/배포 금지. Figma 반영 불가 시 PR에 추적 후속 이슈.

## AC-ENG-6 기존 데이터 수명주기 통합
관리자 purge_except의 명시 테이블 보존 목록에 신규3개를 등록한다. 기존 정리는 모든 소비자·주문을 지우므로 소비자 소유 영수증·신고·별점3개 테이블도 명시 false 규칙으로 정리한다. 기존 미리보기·백업·대상 일치·거부 가드는 유지한다. 이는 기존 정리 도구 호환성만이며 이 작업에서 운영 정리를 실행하지 않는다. 일반 탈퇴의 익명 User 행은 유지되므로 영수증/운영 확정 M의 일반 수명주기와 구별한다.

## 실행된 대표 테스트 행렬

|분류|입력/행동|기대 결과|
|---|---|---|
|양수|기본 농가에 첫 활성 팔로우1개|365→366, 첫 환영 true·번호1|
|음수|실패/무권한 팔로우·동일 요청 반복|새 receipt 없음/기존 번호 유지, 완료 가산 없음|
|경합|다른2명 동시 팔로우·같은 사람 중복|고유 번호1,2·활성 pair당1개, stale 캐시에도 count 정확|
|경계|stars0/6/소수/bool vs1/2/3/4/5|잘못된 값 거절; 유효 별점 −1/−1/0/+1/+1점|
|반전|5점→1점 수정·환불|R +1→−1→0, 누적 가산 없음|
|경계|팔로우100/101, 공감·답변30/31|F100, L/H30 상한 유지|
|경계|KST 자정/월요일,28일 양끝·1마이크로초 밖/미래|일·주 cap 정확, 창 양끝 포함·밖과 미래 제외|
|반전|PENDING→CONFIRMED→OVERTURNED 신고|M0→1→0, 중복 incident는1, 신고자 탈퇴는 확정 근거 보존|
|경계|상하한 밖 기여 후 제거|최종 clamp만 적용, 정확한 반전 결과|
|실재성|과제 버튼 클릭/주문 열기/입금 신고 vs 실제 구매 확정·후기 저장|전자는 미완료 유지, 후자는 실제 저장 뒤 달성·새로고침 유지|
|격리|지연된 첫 팔로우 응답 중 계정 전환|새 계정에 환영·이동·완료 누출 없음|
|수명주기|레거시 backfill·upgrade/downgrade·정리 preview/commit|실제 Follow 기준 순번, 기존 데이터 유지, preview rollback·허용한 정리만 commit|

실행 결과: 전체 서버2191통과/1skip(신규44케이스), 전체Mock497통과/1skip(신규6그룹), 실제 브라우저18통과, CI선택22통과, 모든 타입·lint·마이그레이션 검사 통과. 구체적 명령은 tasks/DEV-465.md 및 PR에 기록했다.

## 팬 카드·배지·농부님의 쪽지 — DEV-364

2026-12-01 · Zahra 승인 [보드](../design/proposals/dev-364-fan-badges-note.html). 랭킹·포인트·시즌 TOP 10은 없다. 손님 번호는 AC-ENG-1의 FollowReceipt를 그대로 쓴다.

## AC-FAN-1 팬 카드·배지
- GET /api/engagement/farms/{farmId}/fan-card: Consumer 본인 것만. R-29에서 본인에게 공개인 농가만(숨긴 농가는 404). {farmId, fanNumber:int|null, following:boolean, topFan:boolean, badges:[{id,title,description,earned}], notes:[{orderId, productName, body, deliveredAt}]}.
- fanNumber가 null(이 농가를 팔로우한 적 없음)이면 앱은 팬 카드를 그리지 않는다.
- 배지 4개, 이 농가 주문만, 저장된 기록으로 매번 계산한다. 쓰기 API·로컬 저장·낙관적 표시 없음. 근거가 사라지면 다시 미획득.

|id|이름|획득 조건|
|---|---|---|
|first_reservation|첫 예약|paid_at 있고 상태가 CANCELED·REFUNDED가 아닌 주문 ≥ 1|
|early_bird|얼리버드|위 주문 중 stage_id가 그 상품 Stage 중 seq가 가장 작은 것(첫 판매 기간)인 주문 ≥ 1|
|first_review|첫 후기|AC-ENG-3 유효 주문(COMPLETED·completed_at 있음·refunded_at 없음)에 본인 별점 ≥ 1|
|regular|단골|COMPLETED·completed_at 있음·refunded_at 없음 주문 ≥ 2|

- 농가 소개(SCR 농가 정보) '팔로잉' 아래 팬 카드: "내 팬 카드", "{N}번째 소중한 손님", topFan이면 "★ 우리 팬", 배지 4개(승인 A안 귤 스탬프 그림: 획득=크림 스탬프·점선 테두리, 미획득=회색 그림·점선 원, 순서 없음), notes가 있으면 "받은 쪽지 N장". 배지를 누르면 이름·조건 한 줄 시트. focus마다 서버 재조회, 계정 전환 이전 데이터 노출 금지, 로딩·오류·재시도 구분.
- 배지는 내 정보 '나의 작은 발자국'(AC-ENG-4)에 넣지 않는다.

## AC-FAN-2 ★ 우리 팬
- topFan = 주문자가 지금 이 농가를 팔로우 중(Follow 행 있음)이고 FollowReceipt.fan_number ≤ 10. 언팔하면 사라지고, 다시 팔로우하면 같은 번호로 돌아온다.
- 생산자 주문 목록·주문 응답(ProducerOrder)에 topFan:boolean, fanNumber:int|null(topFan일 때만, 아니면 null)을 더한다. 번호 11 이상과 팔로우 여부는 생산자에게 보내지 않는다.
- 생산자 앱 배송 현황 카드: topFan이면 이름 옆 "★ 우리 팬 · {N}번째".

## AC-FAN-3 농부님의 쪽지
- 저장: 주문당 1개(order_id PK), 앞뒤 공백을 뺀 1~200자, 줄바꿈 허용. PUT /api/orders/{orderId}/farmer-note {body} → ProducerOrder, DELETE /api/orders/{orderId}/farmer-note → ProducerOrder. 그 농가 생산자만(남의 주문 404). 쓰기·고치기·지우기는 topFan 주문이고 상태가 PREPARING일 때만, 아니면 409. 출하 되돌리기(DEV-455)로 PREPARING이 되면 다시 고칠 수 있다.
- ProducerOrder.farmerNote: string|null(생산자 본인 것).
- 소비자 OrderView.farmerNote: null | {state:"SEALED"} | {state:"OPEN", body}. SHIPPED이면 SEALED(내용 없음), DELIVERED·COMPLETED이면 OPEN. PREPARING·CANCELED·REFUNDED이면 null. 본인 주문에서만.
- 쪽지는 운영자 API, 다른 소비자, 소식방·채팅에 나오지 않는다. 서버는 내용을 걸러 내지 않고, 쓰기 시트에 "전화번호·계좌번호는 쓰지 말아 주세요"를 보인다.
- 생산자 앱: topFan·PREPARING 카드에 "농부님의 쪽지 쓰기"(점선), 쓴 뒤 첫 줄과 "고치기". 시트: 제목 "{받는 사람} 님께 쪽지", 글자 수 n/200, "쪽지 저장", 쓴 쪽지가 있으면 "쪽지 지우기". 출하 뒤 카드에는 "쪽지 담김"만.
- 소비자 앱 주문 상세: SEALED이면 "이번 박스엔 농부님의 마음이 담겨 있어요 / 도착하면 열어 볼 수 있어요", OPEN이면 "농부님의 쪽지가 도착했어요 · 쪽지 열기" → 시트("{농가명}에서 온 쪽지", 내용, "{농가명} · {N}번째 손님께"는 번호가 있을 때만, "농가에 답장하기"=기존 1:1 채팅 이동, "닫기").
- 출하 알림(FEAT-18) 문구와 푸시는 바꾸지 않는다.
- PostHog: farmer_note_saved {orderId, length}, farmer_note_deleted {orderId}, farmer_note_opened {orderId, farmId}. 내용은 보내지 않는다.

## AC-FAN-4 테스트
- pytest: 배지 4개 획득·미획득·취소/환불 반전, early_bird 경계(첫 Stage vs 둘째), topFan 9/10/11·언팔·재팔로우, 쪽지 0/1/200/201자·공백만·상태별 409·남의 주문 404·non-topFan 409·되돌리기 뒤 수정, OrderView 상태별 null/SEALED/OPEN, 다른 소비자·운영자 비노출.
- scripts/test-*.mjs Mock 계약: 같은 규칙.
- Playwright: 생산자 ★ 카드에서 쪽지 저장 → 출하 → 소비자 SEALED → 배송 완료 → 쪽지 열기, 팬 카드 배지.
