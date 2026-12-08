# server/app/orders spec

> 구현하는 기능: FEAT-08, FEAT-09, FEAT-10, FEAT-11, FEAT-14(주문 쪽), FEAT-17(상태 변경·송장) · 지키는 규칙: R-01, R-02, R-03, R-05, R-06, R-07, R-08, R-09, R-10, R-11, R-12, R-13, R-14, R-15, R-17, R-19, R-20, R-21, R-23, R-24, N-05, N-06 · 인수 조건: AC-08-1~5, AC-09-1~2, AC-09-12~14, AC-10-1~3, AC-11-1~2, AC-14-1~2, AC-09-3, AC-17-2~5(AC-17-1은 I2)
> 동작·규칙·인수 조건 원본: docs/spec/functional/FEAT-08·09·10·11·14·17, rules.md (여기에 다시 쓰지 않는다)
> 주문 상태 전이표: [docs/spec/tech-design/README.md "주문 상태"](../../../docs/spec/tech-design/README.md#주문-상태-orderstatus), 데이터 불변 조건 1·2·4·8

> API 원본: docs/spec/screens.md 7.2 orders

## 역할
예약 주문, 무통장 입금 안내·확인(DEV-68), 출하 전 취소·환불(농가 송금 완료 표시), 배송 대기·출하, 배송 완료, 구매 확정. 운영자의 배송 완료·환불·입금 확인·만료 일괄.

## 구조
- `router.py` — prefix `/orders`(앱에서는 `/api/orders`). 관리 API `/admin/orders/...`는 기능 이슈에서 추가.
- `models.py` — 담당 엔티티: `Order`, `Payment`, `Refund`
- `deposit_code.py` — 입금자명(짧은 입금 코드) 순수 함수(DEV-342, R-28). Mock `packages/api/src/depositCode.ts`·마이그레이션 0034와 같은 규칙
- `schemas.py` — 주문서·주문 내역·주문 상세·결제·출하 입출력
- `service.py` — 주문 생성(차감 포함), 상태 전이, 환불, 출하 반영

## 계약
- **상태 전이**는 tech-design/README.md "주문 상태" 표만 허용하고, 표에 없는 전이는 막는다(409). 전이 표는 service 한 곳에 둔다.
- **R-06 물량 차감**: 주문 생성(결제 성공)과 `StageAllocation.reservedCount` 증가는 한 트랜잭션에서 하고, 해당 행을 `SELECT … FOR UPDATE`로 잠근 뒤 `reservedCount + quantity ≤ quantity`를 확인한다. 동시 결제에서 마지막 물량은 한 건만 성공한다(AC-09-1). 출하 전 최종 전액 환불에서만 남은 수량을 한 번 되돌린다.
- `Order.unitPrice`는 주문 시점 `StagePrice` 복사본(R-17). `totalAmount = unitPrice × quantity`, 배송비 별도면 더해 결제(R-20). 금액은 원 단위 정수.
- 결제일·배송 완료일·구매 확정일을 기록한다(R-13). 금전성 필드(잔액·포인트 등)는 만들지 않는다(R-08).
- 받는 사람·연락처·주소는 주문 시점 값을 `Order`에 복사해 저장한다. `ShippingAddress`(accounts)를 참조하지 않는다 — 저장 배송지를 나중에 바꿔도 지난 주문이 바뀌지 않게.
- 생산자는 배송 완료 전 주문의 배송 정보만 본다(R-15, AC-17-13). 공통 생산자 주문 직렬화에서 DELIVERED·COMPLETED 또는 `delivered_at`이 있는 주문은 수령인 이름을 고정 `○○○`, 전화·우편번호·주소·상세주소를 빈 문자열, 배송 메모를 null로 반환한다. 배송 완료 뒤 환불해도 다시 노출하지 않는다. 소비자 본인·운영자 응답과 저장 원본은 유지한다.
- 송장 수정의 `run_idempotent` 성공 응답은 현재 농가 소유를 다시 확인하고 현재 배송 정보 가림을 덮어쓴다. 송장·버전 등 비개인정보는 최초 결과 그대로다. 기존 멱등 레코드도 같은 응답 경계를 거친다(AC-17-9 개인정보 예외).
- 생산자가 바꿀 수 있는 전이는 입금 대기 → 배송 대기(생산자·운영자 입금 확인), 배송 대기 → 출하(택배사 `carrier`·송장 번호 선택)뿐이다. SHIPPED 택배사·송장 정정은 상태 전이가 아닌 별도 버전/멱등 API(AC-17-9)다. 여러 건 출하는 앱이 주문별 API를 반복하고, 서버에 일괄 API는 없다. 배송 완료는 운영자 관리 API만(R-19, AC-17-4).
- `POST /api/orders`·`POST /api/orders/{orderId}/deposit`는 `Idempotency-Key`로 중복 처리를 막는다(AC-09-3, server/spec.md).
- **무통장 입금(DEV-68, R-28)**: 물량은 입금 안내(`deposit`) 시점에 선점하고 주문은 `AWAITING_DEPOSIT`이 된다. `holds_stock(order)`(입금 대기 또는 `paid_at` 있음)가 물량·중량 집계의 기준이다. 입금 확인(`confirm_deposit`)은 자기 농가 생산자 또는 운영자만, 멱등이며 `paid_at`=확인 시각에 `Payment(BANK_TRANSFER/FARM_ACCOUNT)`를 만든다. 기한(`deposit_due_at` = 안내 + `DEPOSIT_DEADLINE_HOURS`)이 지난 입금 대기는 소비자 조회·취소, 생산자 목록·현황·확인 시점에 `expire_overdue_deposits`로 취소(`CANCELED`, `cancel_reason`)하고 물량을 돌려주며, 운영자 `POST /admin/orders/expire-deposits`가 일괄 처리한다(스케줄러 없음). 조회 경로의 검사는 만료할 주문이 없으면 SELECT 한 번이고(생산자 쪽은 농가 상품을 하위 쿼리로 거름), 만료는 상품 → 주문을 잠근 뒤 주문 행을 `populate_existing`으로 다시 읽어 동시 조회에서도 물량을 한 번만 돌려준다(DEV-582). 입금 대기 취소는 환불 없이 `CANCELED`. 환불 송금은 농가가 하고 `Refund.settled_at`만 기록한다. 농가 계좌·판매자 정보는 `holds_stock`인 본인 주문 응답에서만 내려준다.
- 다른 모듈과의 경계
  - accounts: 주문서 기본값으로 저장 배송지(`ShippingAddress`, AC-08-5)를 accounts service에서 읽어 오고, 값만 복사한다.
  - catalog: 단계 가격 조회·물량 잠금·차감·되돌리기는 catalog service를 같은 세션으로 부른다.
  - ai: I1에는 없다. (I2) 출하 문장 해석(FEAT-17)은 ai 어댑터가 후보 주문을 돌려주고, 확정·반영은 이 모듈이 한다. AI에 받는 사람 이름·주소를 보내지 않는다(M-18).
  - farms: 농가 정지(R-24) 때 farms가 이 모듈의 일괄 환불을 부른다.
  - analytics: `order_paid`, `order_canceled` 서버 이벤트.
  - notifications(DEV-495, FEAT-18): `request_deposit`이 입금 대기로 바꾼 직후 `notifications.order_awaiting_deposit`, `report_deposit`이 `deposit_reported_at`을 처음 채운 때 `notifications.deposit_reported`를 같은 세션으로 부른다. 알림 쪽은 savepoint 안에서 행만 넣고 실패해도 예외를 올리지 않으며, 외부 발송은 커밋 뒤 발송 루프가 한다. 주문 쪽은 알림 결과를 기다리거나 보지 않는다.

## 구현 결정
| 날짜 | 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-12-06 | DEV-582: 조회 때 도는 입금 기한 만료 검사를 그대로 두고 싸게 만든다. `expire_overdue_deposits(farm_id=…)`는 농가 상품 전체(`catalog.farm_products`, 쿼리 5개)를 읽던 것을 `Product.farm_id` 하위 쿼리로 바꿔 후보 SELECT 한 번으로 끝낸다. `_expire_if_overdue`의 잠근 뒤 재조회에 `populate_existing=True`를 붙인다 | 생산자 현황·목록은 약 8초마다 다시 읽는다. 만료를 조회에서 빼려면 정기 작업이 있어야 하는데 없다(새 기반 시설은 이 이슈 범위 밖). 재조회가 세션의 옛 객체를 돌려줘 동시 조회가 같은 주문의 물량을 두세 번 돌려주는 것을 테스트로 확인했다(R-28 '한 번') | AC-09-7 |
| 2026-12-06 | DEV-585: 잠그기 전에 주문을 읽고 상품·주문을 잠근 뒤 다시 SELECT하는 경로는 그 재조회에 `populate_existing=True`를 붙인다(`_my_order(lock=True)`, `admin_refund`, `confirm_deposit`, `_note_target`; 생산자 경로는 이미 `undo._locked_order`가 한다). 잠금 순서·검사·응답은 그대로 | 없으면 세션의 옛 주문 객체가 돌아와 그사이 끝난 전이를 못 본다. 동시 요청 테스트로 물량 이중 반환·선점, 결제된 주문의 환불 없는 취소, 취소된 주문의 입금 확인, 출하된 주문의 소비자 환불을 재현했다(R-06, R-28) | AC-09-2, AC-09-3, AC-09-8, AC-09-9, AC-11-3, AC-17-5 |
| 2026-12-02 | 생산자 주문 응답(`ProducerOrder`)에 `shipped_at`(nullable)을 싣는다. 목록 정렬은 `created_at desc, id desc` 그대로 두고, 출하 탭의 출하 시각순 정렬은 앱이 cursor 전 페이지를 받은 뒤 한다. 출하 실행 취소는 상태 스냅숏(`undo.STATE_FIELDS`)으로 `shipped_at`을 None으로 되돌린다 | 서버 정렬을 바꾸면 전체 탭 순서와 페이지 경계가 함께 바뀜(DEV-551) | AC-17-14 |
| 2026-12-02 | 한 주문 상한 `ORDER_MAX_BOXES=10`(모든 상품 고정). 주문 생성에서 수량 형식 검사 바로 뒤, 판매 중지보다 먼저 409 `QUANTITY_LIMIT`(`maxQuantity`). 남은 박스 = min(남은 총중량 // 옵션 중량, 지금 기간 옵션 남은 박스)를 주문 생성·입금 안내 둘 다 같은 `_shortage`로 판정: 1 이상이면 409 `NOT_ENOUGH_LEFT`(`remainingQuantity`), 0이면 `TOTAL_LIMIT_REACHED`(중량으로 1박스도 못 삼) 또는 `SOLD_OUT`(둘 다 `remainingQuantity: 0`). 입금 안내는 상한을 다시 보지 않는다. 상품의 `max_quantity_per_order` 열은 쓰지 않는다(UAT 뒤 입력 칸 없음, 열 삭제는 마이그레이션이라 따로) | 입금 대기 선점(R-28)으로 한 사람이 물량을 다 잡는 일 방지, 1박스라도 남으면 품절로 보이지 않게(DEV-542 PM 12/2) | AC-08-11, AC-08-12 |
| 2026-11-23 | ship_order는 농가·상태 검사 뒤 송장 번호를 trim하고, 번호가 있는데 carrier가 없으면 상태·출하일 변경 전에 invalid carrier 오류를 낸다. 빈 번호는 None으로 정규화하고 carrier 선택 입력을 유지한다. | UI 검증을 우회한 직접 API 호출도 같은 조건을 지킴(DEV-442) | AC-17-5, R-19 |
| 2026-10-07 | 물량 차감은 트랜잭션 + `SELECT … FOR UPDATE`(StageAllocation 행 잠금) | 동시 결제 시 초과 판매 방지(R-06, ADR 0007) | AC-09-1 |
| 2026-10-07 | 주문은 배송지를 참조하지 않고 주문 시점 주소를 `Order`에 복사 | 저장 배송지 수정·삭제가 지난 주문에 영향 없게(팀 결정) | AC-08-5 |
| 2026-10-07 | 라우터 prefix는 `/orders` | ia.md 경로와 같은 말 | — |
| 2026-10-07 | 출하는 주문별 상태 변경 + 송장 번호(`trackingNumber`), 자연어·AI는 I2 | P22 결정 | AC-17-2, AC-17-5 |
| 2026-10-07 | `Order.carrier`(택배사 코드) 추가, 여러 건 출하는 주문별 ship 반복, 대시보드에 상품별 `reservedCount`·주문 수, 주문 API는 소비자 계정만 | SWPP-81(screens.md 1.1 결정 32) | AC-17-2 |
| 2026-10-08 | 결제는 `catalog.lock_allocation`(FOR UPDATE)으로 잠근 뒤 차감, 주문 생성은 물량을 잡지 않는다. 409(STAGE_CHANGED·SOLD_OUT)도 멱등 결과로 저장 | FQ-03, contracts 1장 | AC-09-1, AC-09-3 |
| 2026-10-08 | 주문 번호는 `FC-MMDD-NNNN`(`order_no_seq`). (2026-10-18 DEV-68: 형식은 그대로, NNNN은 무작위 4자리·충돌 시 재시도. 입금자명으로 쓰며 연번이면 거래 건수가 드러나서 바꿈. 시퀀스는 미사용) 도서산간은 우편번호·주소 예시 규칙, 생산자 지역 설정은 후속 | Mock과 같음, R-20 | AC-08-4 |
| 2026-10-08 | 현황의 `openQuestions`는 채팅 구현 전까지 0, 대표 상품은 지금 단계가 가장 일찍 끝나는 판매 중 상품 | FEAT-14 | AC-14-1 |
| 2026-10-08 | 주문 문의 API(`POST·GET /api/orders/{id}/inquiries`)는 orders 라우터, 로직은 messaging 서비스. 결제한 본인 주문·그 농가 생산자만 | contracts-1.2 6장 | AC-33-1 |
| 2026-10-16 | 모든 환불 경로는 `_refund`에서 `Refund` 이력과 `Payment.status`를 함께 기록한다. 부분 환불은 주문 상태·환불 필드·물량을 바꾸지 않고 결제액(배송비 포함)의 잔액만 줄인다 | DEV-35 정책 결정 | AC-10-6, AC-11-3 |
| 2026-10-18 | 리뷰 반영: 기한 지난 입금 대기라도 `deposit_reported_at`이 있으면 취소하지 않는다(돈이 들어갔을 수 있음, 운영자가 `GET /admin/orders/deposit-overdue`로 찾아 생산자에게 연락). `POST /admin/orders/expire-deposits`는 다른 운영자 변경 API처럼 `Idempotency-Key`·`run_manager_action` 감사 기록. 생산자 목록은 `paid_at` 없는 `CANCELED`를 빼고, `paid_at` 없는 주문은 연락처·주소·배송 메모를 비운다(R-15). 주문 번호 UNIQUE 충돌은 savepoint로 새 번호를 뽑아 최대 5번 다시 넣는다. 부분 환불의 농가 송금 표시는 이번 범위가 아니다(나중 고려). |
| 2026-10-18 | 농가 미승인: `reject-deposit {reason, cancel}`(사유 필수, 입금 대기 유지 또는 취소 `cancel_reason="입금 미승인 · 사유"`), `refund-issue {reason}`(송금 보류 사유). `orders.deposit_issue·refund_issue(_at)`(0015). 승인·송금 완료 시 사유를 지운다. |
| 2026-11-04 | 주문 생성은 선택 필드 `expected_stage_id`·`expected_unit_price`·`expected_unit_weight_grams`(주문서가 본 값)를 받아, 판매 중지 → 지금 기간 없음 → 전체 물량 → 기간 물량 검사 뒤 마지막에 지금 값과 비교하고 다르면 409 `STAGE_CHANGED`. details는 `_stage_changed`가 `{productId, optionId, previous, current|null, nextStageStartsAt}`로 만들고 `request_deposit`도 같은 모양(previous = 주문 스냅샷). 보낸 값만 비교하고 None이면 예전처럼 지금 값으로 만든다(오래된 앱 보호, 다음 이터레이션에 필수). 기대값은 `run_idempotent` 본문 해시에 그대로 들어간다(같은 키·다른 기대값은 `IDEMPOTENCY_MISMATCH`). 상품 `version`은 소개 글 수정에도 올라가 쓰지 않는다. `SOLD_OUT`에 `optionId` 추가 | I3-PRE-05 FAIL, R-17, capacity-1.4 3장 | AC-08-8, AC-08-9 |
| 2026-10-18 | `AWAITING_DEPOSIT` 신설, `/pay`·`mockResult` 삭제 → `deposit`·`deposit-reported`·`confirm-deposit`·`refund-settled`, 관리 `confirm-deposit`·`expire-deposits`. 만료는 지연 검사 + 일괄 API(스케줄러 없음). 입금 대기 줄의 배송지는 생산자에게 숨김 | DEV-68(C안: farmclub은 통신판매중개자), R-28 | AC-09-1·2·3·7·8, AC-17-7 |
| 2026-12-06 | 생산자 목록(`producer_orders`)과 소비자 내 주문(`list_orders`)은 상품(`catalog.load_products`, 생산자는 이미 읽은 `farm_products`)·환불 송금 시각(`_refund_settled_map`, 주문마다 마지막 환불 행 `DISTINCT ON`)·쪽지(소비자)를 목록 단위로 한 번씩 읽어 `producer_order_view`·`order_view`의 키워드 인자로 넘긴다. 넘기지 않으면 예전처럼 직접 읽어 단건 응답은 그대로. 소비자 목록은 농가·판매자 계정을 `get_farms`·`get_users`로 한 번 읽어 목록을 만드는 동안 붙잡아 둔다(`db.get`이 세션의 행을 다시 쓰게). 응답·정렬·필터·페이지·가림 규칙은 그대로이고, 옛 구현을 테스트에 옮겨 비교한다. 조회 수는 주문 수와 상관없다(생산자 16번, 소비자 11번) | 생산자 앱이 8초마다 다시 읽는 목록이 주문당 약 5.7번(시드 92건 510번) 조회했다(DEV-584) | AC-17-2, AC-10-1, R-15, AC-FAN-2·3 |
| 2026-11-22 | 소비자 `GET /api/orders`에 선택 질의 `productId`(본인 주문 중 그 상품만). 응답 모양·정렬·제외 규칙 그대로, 빈 값이면 전체 | 상품 상세 '이미 예약했어요'가 페이지 수와 상관없이 한 번에 판단(DEV-379, 새 필드 없음) | AC-07-10 |

| 2026-11-02 | SHIPPED 정정은 PATCH orders/:id/tracking + tracking_version(0024) + run_idempotent. 행 잠금·농가 소유권·상태·버전 검사를 적용한다. 실제 변경은 기존 ManagerEvent(order.tracking_updated)의 request_summary.previous/result와 actor_id/created_at에 같은 트랜잭션으로 기록한다. | 기존 운영자 감사 조회를 재사용하고 양쪽 주문 응답에 이력을 넣지 않는다. 소비자 조회는 Order의 최신 필드를 사용한다. | AC-17-9, R-19 |
| 2026-11-05 | 수확 시작은 기존 `harvest-start`에 `stageId`(없으면 상품 전체)·`Idempotency-Key`(필수, `run_idempotent` scope `orders.harvest_start`)를 더해 기간 단위로 옮기고, 옮긴 주문이 있을 때만 `ManagerEvent(orders.harvest_started)` 한 행. '수확 시작함'은 저장 칸 없이 출하 준비 이후 주문 유무로 계산(마이그레이션 없음) | PM 결정 B(DEV-231). 재시도 중복 없음, 모델 변경 없이 감사 | AC-17-11·12, AC-14-5 |
| 2026-11-10 | 현황 `todo.aiCheckRequests`(DEV-296)는 messaging `ai_check_request_count`(농가의 열린 AI 답변 확인 요청 수). `openQuestions`는 확인 요청만 열린 대화를 빼고 센다 | 할 일 ‘AI 답변 확인 요청’과 ‘답하지 않은 문의’를 따로 세기(Figma 1:62) | AC-14-3 |
| 2026-11-10 | 입금 안내(`request_deposit`)는 농가 행을 `farms.get_farm_shared`(FOR SHARE)로 읽고 승인 농가가 아니면 404 ‘판매 중이 아닌 상품이에요’(주문 생성과 같은 응답). 운영자 정지는 같은 행을 FOR UPDATE로 잠그고 출하 전 주문을 세므로 둘이 겹쳐도 정지된 농가에 입금 대기가 생기지 않는다. 잠금 순서는 상품 → 주문 → 농가(정지는 농가만)라 교착 없음 | 정지는 출하 전 주문이 있으면 거부하는데, 입금 안내 전(`PENDING_PAYMENT`) 주문이 정지 뒤 입금 대기로 바뀌는 길이 있었다(DEV-307) | AC-23-2·7, R-24 |
| 2026-11-17 | 입금자명 `orders.deposit_code`(0034). 규칙은 `deposit_code.py` 순수 함수(R-28): 가림 이름(`accounts.public_name`: 닉네임, 없으면 이름 앞 글자)에서 한글·로마자만 남긴 앞 3글자, 없으면 ‘주문’(PM 11/17 — 계정 실명·받는 사람 이름은 쓰지 않는다), 숫자 2자리, 100개가 다 쓰였으면 숫자 3자리, 모두 쓰였으면 409. `request_deposit`이 입금 대기로 바꾸기 직전에 정하고 확인·취소 뒤에도 지우지 않는다. 겹침 검사는 대소문자를 가리지 않고 같은 농가의 입금 대기 + 입금 기한이 끝난 지 3일(`DEPOSIT_CODE_HOLD_DAYS`)이 안 된 돈 없이 취소된 주문(기한 초과로 취소된 뒤 늦게 보낸 돈이 새 주문과 헷갈리지 않게). 같은 농가의 다른 상품 입금 안내는 상품 잠금으로 줄 서지 않으므로 `pg_advisory_xact_lock(hashtextextended('deposit-code:'||farm_id))`로 ‘겹치는지 보고 정하기’를 직렬화한다(잠금 순서 상품 → 주문 → 농가(공유) → 이 잠금, 실행 취소 복구(DEV-455 `undo_action`→`used_deposit_codes`)도 같은 순서로 잡아 교착 없음). 백필은 0034 때 입금 대기이고 아직 ‘입금했어요’를 보내지 않은 주문만, 나머지는 null(앱은 주문 번호). 생산자 주문 대화 시작은 `buyer_of_farm_order`(자기 농가의 `AWAITING_DEPOSIT` 주문만 — 지난 구매자 연락 방지)로 messaging이 부른다. 대화를 보게 하는 주문 문맥용 `get_chat_order_of`(본인 주문, 결제 이력 또는 입금 대기 — PM 11/17 팔로우하지 않은 구매자도 그 대화를 봄). 연결 주문 요약 `linked_order_summaries`는 예전처럼 결제 주문만 | UAT 2.2·2.3: 은행 ‘받는 분 통장 표시’(약 7자)에 12자 주문 번호가 들어가지 않아 농가가 주문을 못 맞춤. PM 11/17 | AC-09-12~14, AC-12-17 |
| 2026-11-18 | 수확 시작은 새 `POST /producer/harvest-orders {orderIds}`(`run_idempotent` scope `orders.harvest_orders`). 중복 id는 한 번, 하나라도 없거나 다른 농가(`PRODUCER_VISIBLE` 밖 포함)면 404·변경 없음, 잠근 뒤 지금 `RESERVED`인 것만 옮기고 `skipped`로 센다. 감사는 기존 `orders.harvest_started` 한 행(대상 `farm`). 현황 `toHarvest`는 농가의 모든 `RESERVED` 수(PM 11/18, 예약 탭 버튼과 같은 수). 기간 단위 `harvest-start`와 `stages[]` 주문 수·`harvestTargets`는 예전 앱 빌드 호환으로 남김(앱은 안 씀) | PM 결정(DEV-361 11/17): 받는 시기가 상품마다 하나라 기간별 수확이 의미 없음. 이미 열린 웹 탭·캐시된 빌드가 옛 엔드포인트를 부를 수 있음 | AC-17-11·12, AC-14-5 |

## DEV-455 생산자 마지막 작업 실행 취소
주문 처리 결과에 마지막 실행 취소 토큰을 제공하고, 같은 농가의 해당 작업만 현재 주문·결제·환불 스냅샷이 같을 때 복구한다. 감사 기록과 역전 기록을 보존한다. 상세 동작은 FEAT-09/17 DEV-455 절을 따른다.

## DEV-364 농부님의 쪽지·★ 우리 팬 (AC-FAN-2·3)
- 쪽지는 orders 모듈의 새 표 `farmer_notes`(order_id PK, 200자, 0043)에 둔다. 주문당 하나, 쓰기·고치기·지우기는 주문 행 잠금 뒤 PREPARING·★를 확인한다. 출하 되돌리기로 PREPARING이 되면 다시 고칠 수 있다.
- ★ 판정(`top_fan_numbers`)은 orders 서비스가 engagement·farms 모델(FollowReceipt·Follow)만 읽는다. 서비스끼리 import하지 않는다. 한도 `TOP_FAN_LIMIT`=10은 `app/engagement/models.py`.
- 생산자 목록은 ★·쪽지를 묶음 조회한다. 소비자 OrderView.farmerNote는 SHIPPED=SEALED, DELIVERED·COMPLETED=OPEN, 그 밖·환불=null.
