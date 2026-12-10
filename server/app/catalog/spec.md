# server/app/catalog spec

> 구현하는 기능: FEAT-03(저장·편집 쪽), FEAT-04, FEAT-05, FEAT-07, FEAT-14(상품·단계 쪽) · 지키는 규칙: R-05, R-06, R-16, R-17, R-18, R-20, R-21, R-23, R-25, M-11, M-12, M-13, M-15, N-06 · 인수 조건: AC-03-1~3, AC-04-1~4, AC-05-1~3, AC-07-1~2, AC-14-1~2
> 동작·규칙·인수 조건 원본: docs/spec/functional/FEAT-03·04·05·07·14, rules.md (여기에 다시 쓰지 않는다)
> 데이터 불변 조건: docs/spec/tech-design/README.md "데이터 불변 조건" 3·5·6·7

> API 원본: docs/spec/screens.md 7.2 catalog

## 역할
상품, 중량 옵션, 단계·단계 가격·단계 물량, AI 상품 초안 저장, 운영자의 상품 승인·반려.

## 구조
- `router.py` — prefix `/products`(앱에서는 `/api/products`). 관리 API `/admin/products/{productId}/capacity-requests/{requestId}/approve·reject`, 공급 물량 신청 목록 `GET /admin/capacity-requests?status=`(DEV-87, 상품·농가 이름과 현재 승인량 포함).
- `models.py` — 담당 엔티티: `Product`, `ProductOption`, `Stage`, `StagePrice`, `StageAllocation`, `ProductDraft`
- `schemas.py` — 상품 상세·편집, 단계 설정, 초안 입출력
- `service.py` — 상품 상태 전이(DRAFT/PENDING_APPROVAL/PUBLISHED/CLOSED), 현재 단계 찾기, 기본값 단계 구성, 재승인 판단(R-25)

## 계약
- 현재 단계는 `Stage.startsAt ≤ 지금 < endsAt`인 단계 하나다. 한 상품의 단계 구간은 겹치지 않는다(불변 조건 3).
- `StageAllocation`은 이 모듈이 가지지만, 주문 때 차감은 orders가 자기 트랜잭션 안에서 이 모듈 service 함수(행 잠금 조회·차감·되돌리기)를 불러 한다(R-06). 직접 UPDATE하지 않는다.
- 다른 모듈과의 경계
  - ai: 초안 생성(FEAT-03)은 ai 어댑터가 하고, 이 모듈은 입력·결과를 `ProductDraft`로 저장하고 편집 화면 데이터로 바꾼다. 가격·단계는 AI 결과로 채우지 않는다(M-12).
  - orders: 주문 시 단계 가격 복사(R-17), 물량 차감·환불 시 되돌리기.
  - farms: 농가 목록 정렬과 홈 추천 상품용 현재 단계 마감일·가격을 제공한다.
  - messaging/ai: 문의 응답 근거(상품 정보·당도, M-15)를 제공한다.

## 구현 결정
| 날짜 | 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-10-07 | `ProductDraft`는 catalog가 가진다. ai 모듈은 저장하지 않는다 | ai는 모델 호출 어댑터만 맡아 다른 모델로 바꾸기 쉽게(ADR 0004) | AC-03-1 |
| 2026-10-07 | 라우터 prefix는 `/products` | ia.md 경로와 같은 말 | — |
| 2026-10-07 | 상품 응답에 `reservedCount`(결제된 주문의 소비자 수, 중복 없음), 상품 상세 농가 요약에 `brixRecordCount`. 상품 상세의 최신 소식은 없앰 | SWPP-81(screens.md 1.1 결정 24·26) | AC-07-1 |
| 2026-10-08 | 옵션 기본 키는 (상품, 옵션 ID). 단계 ID는 전체 유일(`st-house-1`). 단계 저장은 stageId로 기존 행을 고쳐 ID와 예약 박스를 유지하고, 예약보다 적은 물량·예약 있는 단계 삭제는 400 | Mock의 opt-5 공유, R-06 | AC-05-1, AC-05-2 |
| 2026-10-08 | `reservedCount`는 저장하지 않고 orders의 결제 주문 소비자 수로 계산한다. 상태에 REJECTED를 둔다(스펙 1.1 화면) | tech-design 데이터 모델 | AC-04-2 |
| 2026-10-08 | 게시 요청 빠진 칸에 원산지·보관 방법도 넣는다 | FEAT-04 입력·검증 | AC-04-1 |
| 2026-10-09 | `Product.detailContent`는 nullable JSON이고 공개·내 상품 응답에서 null은 생략한다. 초안 생성은 기존 수정 가능 상태·소유권을 따른다 | storefront-1.5 | AC-03-4, AC-07-5 |
| 2026-10-16 | 공급 물량 결정은 기존 사유 이력 구조를 유지하고 `CapacityRequest.decidedBy`만 추가한다 | 별도 사유 분류 없이 운영자 책임 추적 | AC-04-8 |
| 2026-11-10 | 생산자 목록 카드(`MyProductCard`)에 `options: [{optionId,label,weightKg,reserved,quantity,price}]`. `card_options`가 이미 읽은 `Loaded`(`stage_values`)만 써서 모든 기간 예약+출하·판매 박스를 옵션마다 더하고, 가격은 `current_stage` 기간 값(없으면 null). 카드마다 쿼리를 더하지 않는다. `MyProduct`에도 같은 `current_stage_id`를 준다 | 앱이 카드마다 상품 상세를 읽던 N+1 제거, 11/10 생산자 인터뷰(옵션별 가격·박스가 주, kg 총량은 보조, DEV-300) | AC-14-3 |
| 2026-11-10 | 공급 물량 목록 `GET /admin/capacity-requests`에 `kind`(real 기본·test·all, 농가 주인 계정)와 행 `producerId`·`accountKind`·`withdrawn`(DEV-307) | 관리자 개편 목록 계정 필터(PM 결정 11/10) | AC-23-12 |
| 2026-12-10 | 생산자 목록 카드에 `operatorHidden`(`is_hidden`)·`operatorHiddenReason`. 사유는 상품 행에 없어 숨긴 상품만 모아 한 번에 운영자 감사 기록(`app.admin.models.ManagerEvent`, `product.hide`, `SUCCEEDED`·`RECOVERED`)의 가장 최근 `original_body.reason`을 읽는다(읽기만, admin 모듈은 바꾸지 않음). 없으면 null | 마이그레이션 없이 농가에게 숨긴 이유를 보임(DEV-604) | AC-23-25 |
| 2026-11-17 | 기존 기간은 stageId로만 대응하고 누락 ID만 삭제한다. ID 없는 입력은 새 기간, 모르는·중복 ID는 400. 날짜순 seq와 이름을 다시 매긴다 | DEV-336: 삭제·정렬 뒤에도 주문/예약을 다른 기간으로 옮기지 않음 | AC-05-4 |
