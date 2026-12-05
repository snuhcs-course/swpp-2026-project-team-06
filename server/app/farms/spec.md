# server/app/farms spec

> 구현하는 기능: FEAT-02, FEAT-06(홈 포함), FEAT-12(자동 팔로우), FEAT-19 · 지키는 규칙: R-22, R-24, N-06 · 인수 조건: AC-02-1~2, AC-06-1~5, AC-06-13, AC-12-4, AC-19-1~3
> API 원본: docs/spec/screens.md 7.2 farms
> 동작·규칙·인수 조건 원본: docs/spec/functional/FEAT-02·06·19, rules.md (여기에 다시 쓰지 않는다)
> 흐름: docs/spec/tech-design/stack.md 5장 "공유 링크", ADR 0006

## 역할
홈·발견(시즌 히어로, 추천 상품, 농가 둘러보기), 농가 프로필, 농가 목록·검색, 팔로우, 농가 공유 링크(OG 페이지), 운영자의 농가 정지.

## 구조
- `router.py` — prefix `/farms`(앱에서는 `/api/farms`). 홈 라우터 `/home`(`GET /api/home`), 공유 링크 라우터 `/s/farms/<id>`, 관리 API `/admin/farms/...`는 기능 이슈에서 추가.
- `models.py` — 담당 엔티티: `Farm`, `Follow`
- `schemas.py` — 농가 카드·프로필·팔로우 입출력
- `service.py` — 홈 데이터, 목록 정렬(예약 마감 임박순, ia.md 3장), 검색, 팔로우, 승인 상태 변경
- `templates/` — 공유 링크 OG HTML(Jinja2). 기능 이슈에서 만든다.

## 계약
- `Farm.approvalStatus`(PENDING/APPROVED/REJECTED/SUSPENDED)와 반려·정지 사유는 이 모듈이 가진다. 생산자 권한 검사(`core/security.require_approved_producer`)가 이 값을 읽는다.
- 공유 링크 `/s/farms/<id>`: OG 태그(농가 이름·소개·대표 사진) HTML → 소비자 앱 `/farms/<id>`. 승인 취소된 농가는 OG 없이 ‘찾을 수 없는 농가’로(ADR 0006).
- 홈: 시즌 히어로는 서버 설정 값(시드), 운영자 관리는 I2. 추천 상품은 FEAT-06 정렬의 상위 N개(N은 설정 값, `reservedCount` 포함), 농가 둘러보기는 승인된 농가 카드(사진, 농가명, 지역, 팔로워 수). 홈에 소식 미리보기는 없다(screens.md 결정 23).
- 다른 모듈과의 경계
  - accounts: 가입 신청·승인은 accounts가 이 모듈 service로 `Farm`을 만들고 바꾼다.
  - catalog: 농가 목록 정렬에 필요한 현재 단계 마감일·가격은 catalog service에서 받는다.
  - orders: 농가 정지(R-24) 때 출하 전 주문 전액 환불은 orders service를 부른다.
  - messaging: 팔로워 목록(M-01)·팔로우 여부를 이 모듈 service가 주고, 채팅 시작 때 자동 팔로우도 이 service로 한다(AC-12-4).
  - catalog: 홈 추천 상품은 catalog service에서 판매 중 상품과 현재 단계 마감일을 받는다.

## 구현 결정
| 날짜 | 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-10-07 | 라우터 prefix는 `/farms`, 공유 링크는 별도 라우터 `/s` | ADR 0006 주소를 앱 API와 분리 | AC-19-1 |
| 2026-10-07 | 홈(`GET /api/home`)은 farms가 별도 라우터로 맡는다 | 홈은 FEAT-06 확장(P22 결정) | AC-06-4, AC-06-5 |
| 2026-10-07 | 홈은 소식 미리보기 대신 농가 둘러보기, 농가 상태 SUSPENDED, 팔로우는 소비자 계정만 | SWPP-81(screens.md 1.1) | AC-06-5 |
| 2026-10-08 | 팔로워 수는 `Farm.follower_count`에 두고 팔로우·해제 때 행 잠금 안에서 바꾼다. 시즌 히어로 문구는 `HERO`, 상품은 설정 `HOME_HERO_PRODUCT_ID` | 시드 128명 유지, screens.md 결정 19 | AC-06-3 |
| 2026-10-09 | 농가 페이지의 `latestNews`는 제거하고 nullable `detailContent`를 제공한다. 값이 없으면 intro를 쓰고 빈 blocks는 명시적 제거다 | storefront-1.5 | AC-02-4, AC-03-4 |
| 2026-10-09 | 내 농가 조회·수정은 모든 농가 소유 생산자, 상세 초안 생성은 승인 생산자만 허용한다 | storefront-1.5 | AC-03-4 |
| 2026-10-08 | `FarmAiSettings`는 farms가 가진다. 행이 없으면 기본값(켜짐, version 1). 설정 API는 1.2 (2/2) | contracts-1.2 5장 | AC-13-7 |
| 2026-10-08 | AI 설정 API는 `/api/farms/me/ai-settings`(조회·저장·미리보기), `/{farm_id}`보다 먼저 등록. 저장은 version 확인(STALE_VERSION)·멱등·이력, 미리보기는 쓰지 않음 | contracts-1.2 5장 | AC-32-1~4 |


DEV-38: `share.py`의 `/s/farms/{farm_id}`는 Jinja2 자동 이스케이프 HTML로 승인 농가의 OG 태그와 소비자 앱 이동을 제공한다. 농가 조회/내 농가/프로필 수정 응답의 shareUrl은 요청 서버 기준 절대 URL이다. 비승인·없는 농가는 no-store 404이며 농가 정보 없이 목록 링크만 표시한다. 상대 사진은 소비자 앱 기준 HTTP(S) URL로 만든다.
| 2026-10-17 | `GET /api/farms`(공개, `q`·`cursor`·`limit`)와 `GET /api/farms/following`(소비자)을 `/{farm_id}` 앞에 추가. 목록 정렬은 `farm_cards`와 같고 `q`는 농가명·지역·주 품목·판매 중 상품명 부분 일치. 팔로우 목록은 최근 팔로우가 위, 승인 취소 농가 제외. 페이지는 orders와 같은 offset cursor | Mock에만 있던 두 경로가 서버에 없어 소비자 검색·내 정보가 실서버에서 404(DEV-60) | AC-06-1, AC-06-3 |
| 2026-11-05 | 검색할 품종(대상은 FEAT-06 정상 흐름 3)은 `ProductCard`에 넣지 않고 `catalog.published_varieties`로 따로 읽어 `search_farms`에서 상품명과 함께 비교한다. 정규화 없이 부분 일치 | 카드 응답 모양을 바꾸지 않으려고. 품종으로 찾으면 실서버만 빈 결과였다(DEV-217) | AC-06-2 |
| 2026-12-04 | 홈 농가 둘러보기는 `home_farm_cards`가 `farm_cards` 결과를 다시 정렬한다: 감귤 상품 있음(0) → 공개 상품 없음(1) → 감귤 아닌 상품만(2), 묶음 안 팬 수 내림차순, 안정 정렬이라 같으면 `farm_cards` 순서. 감귤 판정은 공개 상품(`published_cards`, 중지·판매 완료 포함)의 상품명과 `published_varieties`의 품종에 `SEASONAL_ITEM_WORDS`가 공백 무시로 들어 있는지. 홈이 이미 읽은 `published`를 넘겨 상품을 다시 읽지 않는다. `search_farms`(SCR-02)는 그대로 | 상품 분류 칸이 없고 DB 칸을 늘리지 않으려고. `source_analysis`의 `cultivars`는 문구 안전 검사용이고 '감귤'·'조생' 같은 일반 이름이 없어 쓰지 않았다. 상품 없는 농가는 서비스 대상(감귤 산지)으로 보고 감귤 아닌 농가 앞에 둔다(DEV-566) | AC-06-13 |

## DEV-68 입금 계좌
- `Farm.bank_name`·`account_number`·`account_holder`·`account_updated_at`. `PATCH /api/farms/me`는 세 칸을 함께 받고(하나만 오면 400) 계좌번호는 숫자·하이픈 6~32자. `GET /api/farms/me`에만 내려주고 공개 `FarmDetail`에는 없다.
- `has_deposit_account`·`deposit_account`·`seller_info`를 orders가 쓴다(입금 안내·주문 상세). catalog는 초기 공급 승인 요청에서 `has_deposit_account`가 거짓이면 409 `NO_FARM_ACCOUNT`.

## DEV-307 운영자 정지
- `get_farm_shared`(FOR SHARE)는 orders 입금 안내가 쓴다. 운영자 정지(`admin/farm_status.py`)의 FOR UPDATE와 겹치면 기다린다.
- `decision_history`(`GET /admin/producers/{id}/decisions`)는 승인·반려 행만 돌려준다. 정지·풀기·되돌림(`SUSPENDED`·`UNSUSPENDED`·`REVERTED`)은 같은 `producer_decisions`에 쌓이고 `GET /admin/farms/{id}/history`에서 본다.

## DEV-465 참여 계약
- AC-ENG-1: set_follow는 Farm 행 잠금 안에서 engagement FollowReceipt를 생성/조회하고 firstFollow·fanNumber를 반환한다. 언팔은 receipt를 지우지 않는다. 기존 팔로워 수 계약은 유지한다.
- AC-ENG-2: /farms/{id}/temperature는 engagement 공개 라우터에서 승인 농가의 집계만 제공한다. 전체 기준은 docs/spec/customer-engagement.md.

- AC-ENG-2: Follow.farm_id has a dedicated index in 0042 so real-follow temperature aggregation does not scan all consumers.
- AC-ENG-1: the locking follow read refreshes any existing ORM Farm object before counting, preventing a cached earlier read from overwriting another committed follow.
## DEV-472 테스트 농가 공개 범위 (R-29)
- 공개 경로와 주문 생성은 `public_farm_clause(db, viewer)` 하나로 거른다. 조건은 `APPROVED`이고, 보는 사람이 테스트 계정(`accounts.account_kind`가 REAL이 아님)이 아니면 생산자가 테스트 계정(`accounts.test_account_clause`)인 농가를 뺀다. 한 농가는 `public_farm`, 여러 농가는 `public_farms`·`public_farm_names`로 같은 조건을 다시 조회한다. 승인 상태만 보던 `get_approved_farm`·`approved_farm_names`는 지웠다(호출부가 모두 옮겨 갔다). 주문 생성(`orders.create_order`)도 `public_farm(db, farm_id, consumer)`를 쓴다. 기존 주문의 입금 안내는 승인 상태만 본다(`get_farm_shared`).
- `viewer`(타입 `Viewer`)는 사용자 객체, 사용자 ID(messaging의 `consumer_id` — 이미 인증한 요청이라 세션에 있는 행을 다시 쓴다), `None`(비로그인), `ANY_VIEWER`(인증 헤더 없는 공개 사진 `/api/source-media/{id}`) 중 하나다. 공개 GET(`/api/home`, `/api/farms`, `/api/products/{id}`)은 `OptionalUser`로 보는 사람을 받는다. 공유 페이지 `/s/farms/{id}`는 로그인이 없어 늘 비로그인으로 본다.
- `APP_ENV=local`이면서 `MOCK_LOGIN_ENABLED`가 켜진 환경(pytest, `make dev`, 데모, Playwright `run-integration.mjs`는 `APP_ENV`를 주지 않아 기본값 local)은 거르지 않는다. 데모 시드의 강씨네 귤밭 주인부터 시드 테스트 계정이라, 거르면 비로그인 둘러보기가 비어 버린다. 운영은 `APP_ENV=production`이라 UAT 때 `MOCK_LOGIN_ENABLED`를 켜도(DEV-305 절차) 거른다.
- 홈 히어로 문구(`HERO.caption`)는 히어로 상품의 농가·상품 이름이라, 그 상품이 보는 사람에게 공개(`published_cards`)가 아니면 빈 문자열로 준다. 소비자 앱은 hero를 그리지 않는다.
- 내 농가(`GET`·`PATCH /api/farms/me`)의 `shareUrl`은 비로그인에게 공개인 농가만 준다. 테스트 농가의 공유 페이지는 누구에게나 404라서다. 생산자 앱은 값이 없으면 링크 칸과 현황 공유 막대를 숨긴다(승인 전 농가와 같은 처리, 앱 변경 없음).
- 테스트 계정 판정은 accounts의 기존 정의(`is_test_account` 또는 `ops_tester`)를 그대로 쓴다. `ops_tester`는 이제 '테스트 농가 숨기기 주문 검사'와 공개 범위 둘 다에 쓰인다(`admin/spec.md`, `accounts/models.py` 주석도 고침).
