# server spec

> 구현하는 기능: FEAT-01~15, FEAT-17, FEAT-19의 서버 쪽(모듈별 spec.md) · 지키는 규칙: N-03, N-05, N-06, N-07
> 동작·규칙·인수 조건 원본: docs/spec/functional/ (여기에 다시 쓰지 않는다)
> API 계약(엔드포인트·오류 형식·페이지네이션·멱등 키): docs/spec/screens.md 7장
> 스택·레포 구조: docs/spec/tech-design/stack.md 2·3장, 데이터 모델·주문 상태: docs/spec/tech-design/README.md, 결정: docs/spec/tech-design/adr/

## 신청 응답 시각 (AC-01-3/7, N-03)
`accounts.service._application_view`만 신청/결정 시각을 새 UTC datetime으로 변환한다. DB·clock·입력·권한은 바꾸지 않으며 None 결정 시각을 보존한다. 기록: `tasks/DEV-632.md`.

## 역할

DEV-90 (2026-10-19): 운영 자료 분석은 API와 별도 Railway worker를 사용한다. `Dockerfile.worker`/`railway-worker.json`, 빌드 시 pinned OCR 모델 배치, 동일 DB·private R2 참조 및 $5 원장을 유지한다. API는 migration, worker는 head/모델 검증 후 polling을 담당한다. 운영 검증·복구 절차는 `server/README.md`, 현재 제품/잔여 인수 상태는 `docs/spec/source-integration.md`를 따른다.
FastAPI 서버 하나(ADR 0007). 두 앱의 API, 운영자 관리 API(ADR 0008), 농가 공유 링크 OG 페이지(ADR 0006)를 맡는다. Railway에 배포하고 DB는 PostgreSQL이다.

## 구조
```
server/
  pyproject.toml, uv.lock   uv 프로젝트
  alembic.ini, migrations/  Alembic (env.py는 core/config의 DB URL, core/db의 Base.metadata를 쓴다)
  docker-compose.yml        로컬 PostgreSQL 16
  .env.example              환경 변수 이름만
  app/
    main.py                 FastAPI 앱 생성, /health, 모듈 라우터 등록
    core/                   config.py(설정), db.py(엔진·세션·Base), security.py(현재 사용자·역할 검사)
    accounts/ farms/ catalog/ orders/ messaging/ media/ ai/ analytics/
                            모듈마다 router.py·models.py·schemas.py·service.py, 맡은 일은 각 spec.md
  tests/                    pytest
```

| 모듈 | 맡는 FEAT | spec |
| --- | --- | --- |
| accounts | FEAT-01(Mock 로그인), 08(저장 배송지) | [app/accounts/spec.md](./app/accounts/spec.md) |
| farms | FEAT-02, 06(홈 포함), 12(자동 팔로우), 19 | [app/farms/spec.md](./app/farms/spec.md) |
| catalog | FEAT-03, 04, 05, 07, 14 | [app/catalog/spec.md](./app/catalog/spec.md) |
| orders | FEAT-08, 09, 10, 11, 14, 17 | [app/orders/spec.md](./app/orders/spec.md) |
| messaging | FEAT-12, 13, 15(좋아요) | [app/messaging/spec.md](./app/messaging/spec.md) |
| media | 공개 사진·영상 업로드(FEAT-02·04·15, storefront-1.5) | [app/media/spec.md](./app/media/spec.md) |
| ai | FEAT-03, 13 (호출 어댑터, FEAT-17은 I2) | [app/ai/spec.md](./app/ai/spec.md) |
| analytics | PRD 4장 지표 서버 이벤트 | [app/analytics/spec.md](./app/analytics/spec.md) |
| source_analysis | FEAT-03/04/07 확장, AC-SRC-1~8 | [app/source_analysis/spec.md](./app/source_analysis/spec.md) |
| admin | DEV-35 운영자 감사·예외 복구 | [app/admin/spec.md](./app/admin/spec.md) |

## 계약

**앱 구조**
- 앱용 API는 `/api` 아래, 모듈 라우터의 prefix로 나눈다(`/api/auth`, `/api/home`·`/api/farms`(farms), `/api/products`, `/api/orders`, `/api/messaging`). 엔드포인트 목록은 screens.md 7.2가 원본이다. 운영자 관리 API는 `/admin/...`(ADR 0008), 공유 링크는 `/s/farms/<id>`(ADR 0006). `/health`는 루트.
- 모듈 사이 호출은 상대 모듈의 `service.py` 함수로만 한다. 다른 모듈의 `models.py`를 직접 쿼리하지 않는다(같은 트랜잭션이 필요하면 세션을 인자로 넘긴다).
- CORS는 `CONSUMER_APP_URL`, `PRODUCER_APP_URL` 두 주소만 허용한다(두 웹 앱과 API의 주소가 다름, ADR 0003). 사전 확인 답은 `max_age=7200`(2시간, 크롬 상한)으로 브라우저가 기억한다(DEV-578, `main.py` `install_cors`).
- Swagger UI는 `/docs`, 스키마는 `/openapi.json`. packages/api가 이 스키마로 클라이언트를 생성한다.

**core**
- `config.py`: `pydantic-settings`로 환경 변수를 읽는다. 이름은 `.env.example`이 원본이다. 빈 값은 기본값으로 본다.
- `db.py`: SQLAlchemy 2.0 엔진·세션(`get_db` 의존성), 모든 모델의 `Base`. 엔진은 처음 쓸 때 만든다.
- `security.py`: `get_current_user`, `require_roles(...)`, `require_approved_producer` 자리. JWT(PyJWT)는 DEV-4. I1 로그인은 Mock(시드 테스트 계정, `MOCK_LOGIN_ENABLED` 플래그, ADR 0009), 카카오 로그인은 I2(ADR 0003).
- 권한은 서버에서 검사한다(N-06). 역할: `CONSUMER`, `PRODUCER`, `ADMIN` 중 계정마다 하나(tech-design/README.md `User.role`, ADR 0010). 소비자 API는 `CONSUMER`, 생산자 API는 `PRODUCER` + `Farm.approvalStatus = APPROVED`를 확인한다. 다른 앱 계정의 토큰은 403 `FORBIDDEN`(`details.reason: WRONG_APP`).
- 시간은 DB에 UTC(timezone-aware)로 저장하고, 화면 표시는 KST(N-03). 금액은 원 단위 정수(N-03).

**관리 API (ADR 0008)**
- 생산자 승인·반려(accounts), 상품 승인·반려(catalog), 배송 완료·환불(orders), 예외 조회·복구(admin), 농가 정지(farms, R-24), 메시지 삭제(messaging).
- 각 모듈이 `/admin/<자원>` 라우터를 갖고, 모든 경로에 `require_roles(ADMIN)`을 건다. 운영 환경 `/docs`는 공개하지 않는다.

**공유 링크 (ADR 0006)**
- `/s/farms/<id>`는 farms 모듈이 Jinja2 템플릿으로 OG 태그 HTML을 주고 소비자 앱 `/farms/<id>`로 보낸다.

**에러 형식** (screens.md 7.1, 구현은 DEV-4)
- 본문: `{"code": "...", "message": "<사용자 문구>", "details": {}}`. FastAPI 기본 형식(`detail`)과 검증 오류(422)는 예외 처리기에서 이 형식으로 바꾼다.
- 상태·code: 400 `VALIDATION_ERROR`(`details.fields`), 401 `UNAUTHENTICATED`, 403 `FORBIDDEN`, 404 `NOT_FOUND`, 409 `CONFLICT`(`details.reason`: `STAGE_CHANGED`, `SOLD_OUT`, `QUANTITY_LIMIT`, `INVALID_TRANSITION`, `IDEMPOTENCY_MISMATCH`, `SALES_PAUSED`, `TOTAL_LIMIT_REACHED` 외 contracts-1.2 1장. `STAGE_CHANGED`는 `previous`·`current`·`nextStageStartsAt`을 싣는다, DEV-216), 413 `PAYLOAD_TOO_LARGE`, 5xx `INTERNAL_ERROR`. AI 실패·시간 초과는 오류로 돌려주지 않고 각 FEAT의 대체 동작(전달, 빈 초안)으로 처리.
- 응답·로그에 개인정보를 넣지 않는다(N-05).

**페이지네이션·멱등 키** (screens.md 7.1)
- 목록은 `limit`(기본 20, 최대 50)과 `cursor`, 응답 `{"items": [...], "nextCursor": ... | null}`.
- `POST /api/orders`, `POST /api/orders/{orderId}/pay`와 운영자 생산자 결정·배송 완료·환불은 `Idempotency-Key` 헤더 필수. (사용자, 범위, 키)로 처음 결과를 24시간 저장하고 같은 키면 그대로 돌려준다. 본문이 다르면 409 `IDEMPOTENCY_MISMATCH`.

**테스트 방법**
- `uv run pytest`(테스트), `uv run ruff check .`(린트). CI는 DEV-9.
- 테스트 이름에 AC ID를 넣는다: `test_AC_09_1_last_item_concurrent_payment`.
- DB가 필요한 테스트는 docker compose의 PostgreSQL을 쓴다. `SELECT … FOR UPDATE`(R-06)를 확인해야 하므로 SQLite로 대신하지 않는다.
- 외부 서비스(Claude, Langfuse, PostHog, R2, I2의 카카오)는 테스트에서 가짜로 바꾼다. Mock 로그인 플래그가 켜진 경우와 꺼진 경우를 모두 테스트한다(AC-01-4·5).

## 구현 결정
| 날짜 | 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-10-07 | 패키지 관리는 uv(`pyproject.toml` + `uv.lock`) | stack.md 2장 "uv 또는 pip" 중 잠금 파일·속도 | — |
| 2026-10-07 | 의존성은 fastapi, uvicorn[standard], sqlalchemy 2, alembic, psycopg[binary], pydantic-settings, pyjwt, httpx, jinja2만. anthropic·boto3·posthog·sentry는 각 기능 이슈에서 추가 | 쓰지 않는 의존성을 미리 넣지 않음 | — |
| 2026-10-07 | DB 드라이버는 psycopg 3, URL은 `postgresql+psycopg://` | SQLAlchemy 2.0 권장 드라이버 | — |
| 2026-10-07 | 앱 API는 `/api/<모듈 prefix>`, 관리 API는 `/admin/...`, 공유 링크 `/s/...`, `/health`는 루트 | stack.md 5장, ADR 0006·0008 | — |
| 2026-10-07 | 저장 배송지는 accounts `ShippingAddress`, 주문은 주문 시점 주소를 `Order`에 복사(참조하지 않음). `ProductDraft`는 catalog | 팀 결정. 배송지를 바꿔도 지난 주문이 바뀌지 않게 | AC-08-5 |
| 2026-10-07 | 모듈 간에는 service 함수로만 호출 | 모듈 경계 유지, 동시 작업 충돌 감소 | — |
| 2026-10-07 | 오류 형식은 `{code, message, details}`, cursor 페이지네이션, 주문·결제 `Idempotency-Key` | P22 결정(screens.md 7.1) | AC-09-3 |
| 2026-10-07 | I1 로그인은 Mock(시드 테스트 계정만, 설정 플래그), 카카오는 I2 | P22 결정, ADR 0009 | AC-01-4, AC-01-5 |
| 2026-10-07 | 계정 하나는 역할 하나(`User.role`), 다른 앱 토큰은 403 `WRONG_APP`, Mock 로그인에 `app` | SWPP-81, ADR 0010 | AC-01-6 |
| 2026-10-08 | ID는 문자열(시드는 Mock과 같은 `u-minji`·`f-kang`·`p-house`, 새 행은 접두어 + 랜덤), JSON은 camelCase(`core/schemas.CamelModel`) | 앱·Mock과 그대로 맞춤 | — |
| 2026-10-08 | `core`: `errors.py`(오류 형식), `security.py`(JWT·WRONG_APP·승인 생산자), `pagination.py`, `idempotency.py`(`IdempotencyRecord`), `clock.py`(`FIXED_NOW`), `seed.py` | 공통 계약을 한 곳에 | AC-01-6, AC-09-3 |
| 2026-10-08 | `JWT_SECRET`이 비면 local이 아닌 환경에서 시작 실패 | 이슈 #5(#19 리뷰) | — |
| 2026-10-08 | 테스트는 `<DB>_test` DB에서 매 테스트 시드를 다시 넣고 돈다 | CI의 alembic 검사 DB와 분리 | — |
| 2026-10-08 | 연락처 가림은 `core/masking.py` 하나(전화번호, 숫자 10자리 이상 계좌). 날짜는 가리지 않는다 | M-16, M-18 | AC-12-2 |
| 2026-10-16 | 운영자 작업은 기존 멱등 레코드와 별도 `ManagerEvent`에 정제된 감사 요약·실패 복구 상태를 저장한다 | DEV-35, 원문 비노출과 재시도 책임 분리 | M01~M03 |
| 2026-10-21 | 공개 사진·영상은 `POST /api/media`로 받아 R2에 두고 주소만 저장한다. 사진 필드는 HTTPS·서비스 경로 500자까지만 받아 data URL은 400. local이 아니면 저장소가 R2여야 한다는 검사를 자료 분석 설정과 무관하게 한다(DEV-102) | 공개 사진 업로드 API가 없어 앱이 base64를 URL 자리에 보내 농가 사진 저장이 500으로 실패했다 | AC-02-3, AC-12-10 |
| 2026-11-04 | 상품 카드 `sold_out`은 `availability != "AVAILABLE"`(PAUSED·TOTAL_SOLD_OUT·PERIOD_SOLD_OUT·NOT_OPEN·ENDED 모두 true, Mock과 같음). `next_stage_starts_at`은 NOT_OPEN·PERIOD_SOLD_OUT일 때만 | DEV-215. 중지·총 한도 소진 상품이 홈 추천·농가 대표에 남고 상세가 예약 가능처럼 보였다. 기다려도 열리지 않는 상태엔 다음 기간 날짜를 약속하지 않는다 | AC-07-1, AC-07-3, R-27 |
| 2026-11-05 | 소식방 `_room_rows`는 팔로우하지 않은 소비자에게도 본인 답장(`consumer_id == user.id`)을 준다. 공개 방송만 함께 주고 `canReply`는 거짓, 비로그인은 답장 없음. `rooms()`는 팔로우한 농가만(변경 없음) | 팔로우를 끊어도 내 글이 사라지지 않게(DEV-230, PM 결정). 더 보이는 것은 본인 글뿐(M-02) | AC-15-8, AC-06-8 |
| 2026-11-15 | 홈 추천·농가 대표 후보는 `farms.service.listed_cards`: `availability`가 `AVAILABLE`·`TOTAL_SOLD_OUT`·`PERIOD_SOLD_OUT`인 카드만 `catalog.by_deadline` 순(예약 가능 먼저, 품절 뒤)으로. 히어로는 `AVAILABLE`만. `FeaturedProduct.availability`를 싣고, 농가 정렬 키는 `(대표 없음, 대표 품절, d_day)` | DEV-327, 생산자 피드백 11/15·PM: 품절 상품이 홈·농가 목록에서 사라지지 않게. 중지·시작 전·종료는 계속 뺀다 | AC-07-3, AC-06-1, R-27 |
| 2026-12-02 | 홈 ‘제철 상품’은 `farms.service.home_cards`: `PAUSED`만 빼고 `HOME_GROUPS` 순(판매 중 `d_day` → 예약 시작 전 `next_stage_starts_at` 이른 순 → 품절 `d_day` → 판매 완료 `sales_ended_at` 늦은 순), 자르지 않는다(`home_recommend_limit`은 농가 둘러보기에만). 농가 대표는 `listed_cards` 그대로. `ProductCard.sales_ended_at`은 `ENDED`일 때 마지막 기간 `ends_at`, 그 밖은 None | DEV-541, 대표 12/02: 홈이 비어 보이지 않게 예약 시작 전·판매 완료도 모두 보인다. 판매 중지는 계속 뺀다(DEV-215) | AC-07-3, AC-06-5, R-27 |
| 2026-11-23 | DEV-439 기존 seed producer credentials는 `POST /admin/users/{userId}/id-credentials`로 해당 `User` 행만 수정한다. 계정·farm link 보존, one-time secret 감사, 멱등 저장 없음. credentialed seed producer는 password-change·producer-consent gate를 적용한다. Farm approval/status와 product/order 데이터는 이 경로에서 수정하지 않는다 | UAT producer가 기존 농가를 운영해야 하지만 DEV-363은 새 ID account만 만들 수 있다 | FEAT-01 AC-01-37 |

- DEV-58: see docs/spec/source-editor.md for the approved two-box input, description-only placement, and in-page editor contract. Source assets retain their existing role flag; description revisions are independent of image revisions.

- DEV-58 / AC-SRC-11: 큰 섹션 숨김은 `hiddenSectionIds` JSON 목록으로 저장하고 하위 항목의 `enabled`와 분리한다. 미리보기/공개 및 활성 근거 검증은 두 상태를 함께 적용한다. 기존 저장본은 빈 목록 기본값. UI는 큰 제목 줄 오른쪽 눈, 항목/사진 우측 상단 ×와 제자리 편집 복원, 연한 placeholder. 상세 계약은 docs/spec/source-editor.md.

- DEV-58 / AC-SRC-11: 빈 항목은 연한 동일 placeholder로 항상 편집 가능하며 입력/사진 추가 시 활성화한다. 항목 추가 메뉴 제거, 공백을 포함한 빈 내용은 공개에서 제외. 빈 섹션 제목 흐림, 눈은 수동 숨김 상태 유지.

- DEV-58 / AC-SRC-11 기본 정보: 대상별 basicInfo(variety/size/expectedBrix)를 JSON에 보관하며 PUT /source-analysis/batches/:bid/basic-info로 버전 검사 후 저장한다. 기존 상품은 품종·info.size·예상 당도만 초기값으로 복사한다. 새 분석에는 품종 필수, 나머지는 선택. 직접 확정한 상세 문구/삭제 > 기본 정보 > 추출 제안 우선순위. 기존 작업 열람과 직접 편집은 허용하고 공개 상품은 명시적 반영 전 변경하지 않는다. 입력 blur 및 분석 전 flush, 실패 시 입력 보존. 편집에 빈 내용 구매자 비노출 안내를 표시한다.

- DEV-58 / AC-SRC-11: 자료 텍스트는 첨부 카드 안에서 생성·수정하고 blur/분석 전 저장한다. 대표사진은 대상별 representativeAssetId와 비공개 스냅샷에 저장하며 첫 성공 상품사진 자동 선택/별 지정/삭제 시 다음 사진 대체를 지원한다. 분석 및 공개 반영 시 유효한 상품사진 필수. product workspace는 representativeUri를 저장하며 기존 상품 대표를 초기값으로 사용한다. 대표 커버는 숨긴 섹션과 독립적이며 공개 반영 시 product.photos 첫 사진과 동기화한다. 공용 Photo는 /api/source-media 상대 경로를 API 주소로 해석한다.

DEV-58 PR113 최종 리뷰: PageSnapshot 대표 URI는 필수 키/nullable이고 누락 요청은 검증 오류다. 작업 생성에서만 현재 상품 대표사진을 초기화한다. 비공개 null 저장은 허용하되 공개 적용은 대표사진을 요구한다.

## DEV-465 Customer engagement
- AC-ENG-1~5 구현은 app/engagement가 담당한다. Farm 팔로우 행 잠금·Order 검증 행 잠금을 재사용하며 기존 주문 상태 전이를 바꾸지 않는다.
- models/migration 0042: 실제 Follow 기반 번호 backfill, 주문당별점, 농가 신고. seed는 장식 follower_count 대신 실제 Follow 쌍만 receipt로 만든다.

## 상품 정보 v1 (AC-04-10~15)
승인 기준과 동작은 docs/spec/product-information.md를 따른다. publicationInformation JSON·서버 소유 policy/verified version·현재 사실 hash 확인을 사용한다. 기본 정보·private 초안·source apply·직접 fallback의 같은 검사를 유지한다. private 원문 날짜·미완성 입력을 보존하고 공개 실패는 원자적으로 거절한다. 설명/모듈에서 새 사실을 자동 추론하거나 기존 상품/주문을 보정하지 않는다. 구체 구현/검증 기록: tasks/DEV-620.md.

- AC-04-11/13: catalog/publication_information.py의 snapshot/validate를 공개 mutation의 시작/끝에 연결한다. 직접 PATCH의 선택 stages는 기존 apply_stages를 같은 transaction에서 호출한다.
- AC-04-11/14: 확인 원본·hash·actor·시각·기준 Product.version을 JSON에 보존하고 ProductChangeEvent를 남긴다. 운임만의 직접 입력은 기존 확인이 유효하고 다른 사실이 같을 때만 별도 source로 기록한다.
- AC-04-15: 기존 ADMIN 공급 신청 DTO에서 새 사실을 읽게 하며 private DRAFT 감사는 공개 수정 횟수에서 제외한다. 보고 CLI는 PostgreSQL READ ONLY transaction을 연다.
