# packages/api spec

## DEV-465 고객 참여 계약
- R-29 운영 공개 범위는 실제 서버가 판정한다. Mock은 로컬 fixture용이며, 실제 서버의 APP_ENV=local·MOCK_LOGIN_ENABLED=true와 같이 승인 농가를 숨기지 않는다. 운영/일반·테스트 계정 공개 조건은 실제 서버 HTTP 회귀로 검증한다.
- 제품 기준은 `docs/spec/customer-engagement.md` AC-ENG-1~5. `farms.temperature`, `engagement.achievements/getReview/review/report/reports/moderateReport`가 서버 경로를 그대로 호출한다. `FollowState`는 `firstFollow`·`fanNumber`를 함께 받는다. 신고 이유와 판정 대기열은 ADMIN만 읽으며 공개 응답에는 넣지 않는다.
- Mock도 실제 `follows`·`news`·`reactions`·`threads`·`orders`를 읽어 온도·도전과제를 재계산한다. 프런트가 점수나 완료 상태를 쓰는 API는 없다. `verifiedReviews`는 실제 구매 확정된 본인 주문만 저장하고, 환불 시 기여와 완료 상태가 사라진다. 신고는 PENDING 저장 후 ADMIN 판정으로만 반영한다.
- 추가 저장 필드는 선택 필드로 기존 schema-10 DB를 보존한다. `followReceipts`가 없는 기존 DB만 확인 가능한 활성 follows에서 번호를 만든다. 기존 화면용 followerCount·baseReactions로 기록이나 번호를 만들지 않는다. 언팔 뒤에도 receipt는 유지한다. 자동 채팅 팔로우도 같은 저장 helper를 사용한다.
- 새 좋아요는 저장 시각을 기록한다. 과거 Mock 좋아요에 시각이 없으면 최근28일 온도 점수에 추정 시각을 넣지 않는다(기록 자체가 있는 첫 공감 도전과제는 유효). 구매 확정 액션은 `completedAt`을 실제 저장한다. 정수 점수·KST 일/주 cap·최종 합계 clamp는 서버와 같다.
- `scripts/test-engagement.mjs`는 `test:mock` 자동 탐색으로 실행한다. 중복/동시/재팔로우·저장소 재로드·실패 불변, 실제 과제 달성/취소·계정 격리, 구매확정·별점 경계/수정/환불, 신고 경계/권한/중복사건/판정반전,28일 양끝·KST 날짜/주 cap·온도 상하한을 검사한다.

## DEV-367 평가 빌드 플래그 폐기
- evaluatorBuild export와 EXPO_PUBLIC_EVALUATOR_LOGIN 해석을 제거한다. 시드 로그인 API 계약은 로컬 개발/Mock용으로 유지하며 앱의 AC-01-34 경계에서 목록 요청을 제한한다.

## DEV-254 생산자 배송 완료 가림
- Mock 생산자 주문 응답도 서버와 같이 DELIVERED·COMPLETED 또는 `deliveredAt`이 있으면 수령인 `○○○`, 전화·우편번호·주소·상세주소 빈 문자열, 배송 메모 null로 만든다(R-15, AC-17-13). 입금 전 계약·소비자 응답·원본 저장은 유지한다.
- 송장 수정은 멱등 결과의 비개인정보를 유지하고 현재 농가 소유 확인·배송 정보 가림을 마지막에 적용한다(AC-17-9 개인정보 예외).

## DEV-252 세션 응답 격리
- setToken 이벤트 serial/namespace/token을 요청 시작 때 붙잡고, 응답의 401/WRONG_APP·온보딩/동의 side effect는 같은 세션에만 적용한다. 동일 JWT로 다시 로그인해도 이전 응답은 새 세션을 지우지 않는다.
- 비공개 사진 GET/multipart upload도 같은 auth 응답 처리를 쓴다. 권한 없는 사진/주문 404는 세션 로그아웃으로 바꾸지 않는다. 토큰·사진 URL은 읽기 위치 메타데이터에 저장하지 않는다.

## DEV-247 결제 주문 시작
- startChat(farmId,key?,{orderId}?)는 선택 세 번째 인자로 문맥을 보낸다. 기존 1/2인자 호출은 같은 본문을 유지한다. 빈 문자열을 일반 시작으로 바꾸지 않는다.
- Mock threadOrderContexts는 문의/메시지와 별도다. 기존 schema-9 state에 없는 선택 필드는 빈 연결로 읽고 명시적 POST에서만 추가한다. 기존 대화 데이터를 자동 초기화하지 않는다.
- 시작과 cached replay 이전에 현재 결제·소유·농가를 확인하고 목록/읽음/사진도 같은 유효 연결 규칙을 쓴다. 일반 자동 팔로우와 문제 문의 HUMAN 전환은 기존 계약이다.

> 구현하는 기능: 공용(두 앱의 서버 호출) · 지키는 규칙: N-05, N-06
> API 원본: docs/spec/screens.md 7장(엔드포인트·오류 형식·페이지네이션·멱등 키), 구현 후에는 서버 코드에서 나온 OpenAPI 스키마(ADR 0007). 서버 계약: server/spec.md

## 역할
두 앱이 서버를 부르는 클라이언트와 타입. 패키지 이름은 `@farmclub/api`.

## 구조
- `src/client.ts` — `EXPO_PUBLIC_API_URL`을 기준 주소로 쓰는 `fetch` 래퍼.
- `src/index.ts` — 공개 export. DEV-12에는 `health()` 하나.
- 이후: 서버 OpenAPI(`/openapi.json`)에서 타입·함수를 생성해 `src/generated/`에 둔다(도구는 생성 도입 이슈에서 정한다).

## 계약
- 기준 주소: `process.env.EXPO_PUBLIC_API_URL` (예: 로컬 `http://localhost:8000`). 없으면 `http://localhost:8000`.
- `health(): Promise<{ status: "ok" }>` → `GET /health`.
- 인증 헤더(`Authorization: Bearer <JWT>`)는 DEV-3·DEV-4에서 이 패키지에 넣는다. I1 토큰은 Mock 로그인(`POST /api/auth/test-login`, `app` 필수, ADR 0009)으로 받고, 카카오 로그인은 `auth.kakaoConfig()`·`auth.kakaoLogin(code, redirectUri)`(DEV-32, ADR 0003)로 받고, 첫 가입 온보딩은 `auth.updateMe()`·`auth.saveConsents()`와 `User.needsOnboarding`으로 다루며, 토큰 갱신은 아직 없다. 앱은 토큰을 직접 헤더에 붙이지 않는다.
- 계정은 앱별이다(ADR 0010). 앱이 시작할 때 자기 앱 이름(`consumer`·`producer`)을 설정하고, 이 패키지는 그 이름으로 테스트 계정 목록(`?app=`)과 로그인(`app`)을 부르며 토큰을 앱별 키로 따로 보관한다. 403 `WRONG_APP`이면 토큰을 지우고 로그아웃 이벤트를 낸다.
- 1.1 응답 필드: 상품 `reservedCount`(예약한 사람 수), 상품 상세 농가 요약 `brixRecordCount`, 주문 `carrier`(택배사 코드 `CJ`·`EPOST`·`HANJIN`·`LOTTE`·`LOGEN`·`ETC`)·`trackingNumber`. 상품 상세에 최신 소식은 없다. 택배사별 배송 조회 주소 표는 이 패키지에 둔다.
- 오류 응답은 `{code, message, details}`(screens.md 7.1). `ApiError`는 `status`와 함께 `code`·`message`·`details`를 꺼내 준다. 화면은 `message`를 그대로 보여주고 409는 `details`의 최신 값으로 다시 그린다.
- 목록 함수는 `{ items, nextCursor }`를 돌려주고 `cursor`·`limit`을 받는다.
- `POST /api/orders`, `POST /api/orders/{orderId}/pay`는 이 패키지가 `Idempotency-Key`(UUID)를 만들어 붙이고, 재시도할 때 같은 키를 다시 쓴다.
- 이 패키지는 분석 이벤트에 개인정보를 넣지 않는다(N-05). 지표 SDK는 여기 두지 않는다.

## 구현 결정 이력 (현재 화면은 DEV-51 절 우선)
| 날짜 | 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-10-07 | 빌드 없이 TS 소스(`src/index.ts`)를 `main`으로 둔다 | packages/ui와 같은 방식 | — |
| 2026-10-07 | 손으로 쓴 함수는 `health()`만 두고, 나머지는 OpenAPI 생성으로 채운다 | 서버 스키마와 어긋나지 않게(ADR 0007) | — |
| 2026-10-07 | 오류 `{code, message, details}`, cursor 목록, 주문·결제 멱등 키를 이 패키지가 처리 | P22 결정(screens.md 7.1). 현재 `ApiError(status, body)`를 바꾸는 일은 DEV-3 | AC-09-3 |
| 2026-10-07 | 앱별 계정·토큰(`app`), `WRONG_APP` 처리, `reservedCount`·`brixRecordCount`·`carrier` 타입, 택배 조회 주소 | SWPP-81(screens.md 1.1, ADR 0010) | AC-01-6 |


## DEV-3 로컬 이식 결정 (2026-10-07)

로컬 프로토타입은 ZIP의 수기 타입·엔드포인트 및 도메인별 Mock 전송을 사용한다. OpenAPI 생성은 후속 서버 연동 작업이며 이번에 도입하지 않는다. Mock 공유 URL은 EXPO_PUBLIC_CONSUMER_URL을 따른다. Mock DB는 앱별 localStorage로 분리되어 앱 간 데이터 동기화는 없다.

기존 구현 결정 표의 DEV-12 뼈대 설명은 과거 기록이며 현재 구현은 이 절을 따른다.


소식방 계약은 docs/spec/screens.md의 DEV-3 추가 항목을 따른다. rooms.ts가 권한 필터를 요약·cursor보다 먼저 적용하며 방송은 기존 news, 개인 답장은 roomReplies로 저장한다. 공유 HTTP Mock은 scripts/mock-server.mjs에서 같은 핸들러를 실행하고 .expo 아래 상태·미디어를 유지한다.

## DEV-3 스펙 1.2 구현 기준

PR #38의 contracts-1.2.md와 디자인 README를 따른다. 판매 설정/날짜 기간의 버전·멱등 키와 권한을 공유 Mock까지 구현한다. 공용 대화 UI에 API 함수를 주입하고 활성 화면만 polling한다. 구형 로컬 중간 구조의 호환 API는 남기지 않는다.


## DEV-3 화면 구조 1.3 (변경 이력)

이전 탭/로컬 이식 기록은 변경 이력이다. PR #39의 navigation-1.3.md를 따른다. 소비자 발견/내 주문/채팅/내 정보, 생산자 현황/상품/채팅/환경설정. 주문은 `/orders`, 채팅 목록은 소식방/1:1 선택을 유지하며 활성 화면만 갱신한다. 앱 공통 메신저 행/헤더는 API를 직접 호출하지 않는다. 전체 cursor 수집은 취소·실패·반복 cursor를 처리한다. 새 API/DB 계약은 없다.


## DEV-3 공급 물량 승인 1.4 (현재 구현 기준)

제품·API 기준은 main에 먼저 머지한 PR #40의 `docs/spec/capacity-1.4.md`이며 위 1.2/1.3 기록에서 충돌하는 결정은 대체한다. 상품별 kg 입력을 정수 g로 전달하고 승인량과 판매 한도를 구분한다. 최초 승인만 상품을 공개하고 증액 심사 중에는 기존 판매를 유지한다. 가격은 신규 주문부터 즉시 반영하며 기존 결제 중량·가격 스냅샷은 보존한다(AC-04-8/9, AC-05-6, AC-09-6). 요청 버전과 멱등 키는 동일 본문 재시도에서 유지한다.

Mock 스키마 7은 단일 판매값·capacityRequests·주문 unitWeightGrams/releasedQuantity를 사용한다. 예전 승인 복제값·publish-request·박스 총 한도·런타임 마이그레이션은 제거한다. 로컬 공유 서버와 독립 브라우저 저장소를 지원하며 실제 서버는 DEV-4 범위다. 로그인 변경 시 탭 상태를 새로 만들고 비동기 이전 응답을 폐기한다.

소비자 주문 문구는 미확정 주문, 생산자 상품 그룹은 판매 중/심사 중/작성 중/판매 중지/판매 종료다. 배송 기간 변경은 미출하 결제 주문의 동의·환불 선택을 보존한다(R-21). 일반 상품 변경·가격 변경에 재승인을 요구하지 않는다.

## DEV-3 상세·공개 소식방 구현 (1.5)
명세 PR #44의 storefront-1.5.md를 따른다. 상세는 text/image 블록과 공유 DetailStory 렌더러를 사용하며 생성은 저장 전 편집안이다. 기존 intro/description은 실제 기존 데이터의 기본 소개로 유지한다. 소식방 공개 읽기와 답장 권한을 분리하고 권한 변경 후 이전 비동기 메시지를 폐기한다. 실제 AI 호출은 구현하지 않으며 Mock임을 명시한다.

## DEV-51 현재 프론트 구현 기준 (1.6)

제품 동작은 `docs/spec/conversation-ui-1.6.md` 및 관련 FEAT를 따른다. 이전 DEV-3/1.3/1.5 화면 배치는 변경 이력이며 API 계약만 유지한다. Figma 현재 시안 v6가 시각 기준이다.
productPresentation은 동일 옵션 마지막 기간 비교 가격을 계산하고 목록 상세 조회를 최대 4개 동시 요청으로 제한한다. API 필드/엔드포인트는 바꾸지 않는다. p-house 신규 Mock seed만 승인된 단일 농가 이야기 이미지가 있다.

## DEV-56/57/58 integration

Current contract: docs/spec/source-integration.md, AC-SRC-1~10. SourceWorkspace uses the sourceAnalysis client and shared ModuleStory renderer. Product moduleDetail is separate from legacy detailContent. OpenRouter Gemini and persistent budget accounting are source-analysis-only.

### 상품별 판매페이지 수정 (DEV-58, 2026-10-17)
- (DEV-346부터 `판매페이지 수정`은 composer로 연다. 이 절의 비공개 수정본 편집기는 composer로 옮기지 못한 페이지·예전 앱·자료 분석이 꺼진 서버의 대체 경로다. 동작은 `docs/spec/source-integration.md` 'DEV-346' 절.)
- 상품 목록의 `판매페이지 수정`은 해당 상품의 비공개 수정본을 연다. 없으면 현재 `moduleDetail` 또는 `detailContent`를 사진 URI/문구 그대로 보존하여 시작한다. 원본 자료가 없어도 수정할 수 있다.
- `수정본 저장`은 공개 내용을 변경하지 않는다. `상품에 반영` 확인 후에만 상품 상세가 변경된다. 판매 중인 상품은 구매자 페이지에 즉시 반영되며, 초안/심사 상태는 바꾸지 않는다.
- 상품 버전이 바뀌면 적용을 거절한다. 수정본을 자동 폐기하지 않고, 사용자가 명시적으로 현재 상품 불러오기를 선택해야 폐기한다. 저장하지 않은 입력에는 이탈 확인을 표시한다.
- 새 상품은 상품+연결 자료 작업을 한 트랜잭션으로 생성한다. 멱등 키 재시도로 응답 유실 시 중복 생성하지 않는다.
- API: POST `/api/source-analysis/product-workspaces` (선택 productId), PUT `/{productId}` (version/snapshot), POST `/{productId}/apply` (version). 초기화는 POST의 discardChanges/version으로 명시한다. 승인 농가 소유권·상품/수정본 버전·사진 소유 참조를 검증한다.
- 생산자 4탭은 유지한다. 공통 좌우20px/카드16px/카드반경16px/터치48px 규격을 사용한다. AI 채팅 기능은 이번 변경 범위에서 제외한다.


### 판매페이지 수정 = composer (DEV-346)
- `productWorkspace.open(productId, key, discardChanges, version, composer)`: `composer: true`일 때만 요청에 넣는다(예전 서버는 400 `fields.composer`). 응답 `composer?`, `composerBlocked?: "LEGACY_REVISION"`, `composerNotice?: "PAGE_REPLACED" | "PAGE_AND_AI_REPLACED"`.
- `SourceAsset.productPhoto?: {uri, alt}`: 상품 페이지에서 옮겨 온 바이트 없는 사진. 이미지 받기 함수(`sourcePageImage`)는 바꾸지 않았다(앱의 `sourcePhotoUrl`이 고름).

### DEV-58 통합 편집
AC-SRC-11: review.editorFields 자동 채움 제안, PUT /batches/:bid/editor 원자 저장. 자동 제안은 UNREVIEWED/EXTRACTED로 보존하며 개별 확정 없이 유효한 ON 항목만 previewModules에 포함한다. 기존 API와 저장 데이터는 유지한다. OFF 내용은 복원 가능하며 오래된 OFF 근거는 공개 검증에서 제외한다. UI는 자료/상세 편집 2탭, 카드별 스위치/직접 편집/접히는 원문.

## DEV-138 주문 동의 항목 단일 목록 (2026-10-23)

| 결정 | 이유 |
| --- | --- |
| 주문서 예약 전 동의 키는 `src/orderConsents.ts`의 `ORDER_CONSENT_KEYS` 하나가 원본이다. `OrderInput["consents"]` 타입, Mock 검사, 주문서 초기값·‘모두 동의해요’·개수·문구가 이 목록에서 계산한다. 파일은 import 없이 지울 수 있는 타입만 쓴다 | DEV-120에서 항목을 늘릴 때 화면 문구의 숫자(‘4개 중’)를 놓쳤다. 계약 테스트가 Node로 바로 import한다 |
| 서버(`server/app/orders/schemas.py` `Consents`, `service.py` 검사·오류 문구)와 같은지는 `scripts/test-order-consents.mjs`(`test:mock`)가 본다 | 서버는 Python이라 목록을 공유할 수 없다. 한쪽만 바뀌면 CI가 실패한다 |

## DEV-33 네이티브 저장소·업로드 (ADR 0013)

- 저장소는 `src/storage.ts`(웹·Node: localStorage) / `src/storage.native.ts`(`expo-secure-store` 동기 API, 키의 `:`는 `.`로, 2KB 넘는 값은 메모리). `readStore`·`writeStore`·토큰 계약은 그대로다.
- 업로드 함수(`uploadMedia`·`uploadAttachment`·`uploadSource`·`productWorkspace.uploadPhoto`)는 `UploadFile = Blob | {uri, name, type}`을 받는다(`appendFile`). 서버에서 받은 비공개 사진은 `blobUrl`(웹 blob URL / 네이티브 data URL)로 돌려준다. Mock(브라우저 저장)은 웹 전용이다.

## DEV-235 메시지 순서
ChatMessage.sequence는 서버 삽입 순서다. 기존 API와 앱의 순차 배포를 위해 클라이언트 타입은 선택 필드로 받는다. Mock 1:1·지원 대화는 저장 배열 순번을 반환하며 페이지 경계에서도 안정적이다. 소식방의 시각/ID 페이지 계약은 유지한다.

## DEV-296 AI 답변 확인 요청 깃발
`ChatMessage.checkState`, `ProducerChatSummary.aiCheckRequests`, `Dashboard.todo.aiCheckRequests`, `Escalation.resolution`은 선택 필드다(옛 서버와 순차 배포). `messaging.confirmAiAnswer`. Mock은 서버와 같은 규칙(`mock/conversations.ts`의 `checkState`·`withCheckState`·`closeByReply`·`aiCheckRequests`, 질문함 답의 AI 답변 자동 인용, 현황 `openQuestions`는 `needsReply(…, false)`). 테스트 `scripts/test-ai-answer-flag.mjs`.

## DEV-454 자동 전달 답장 요청
ChatMessage.replyRequested는 원래 소비자 질문의 OPEN 자동 전달 요청 여부이며 기본 false다. Mock도 기존 escalation 연결로 계산하고 인용 답장의 기존 종료 규칙을 따른다.


## DEV-468 이모티콘

AC-12-21·22 / AC-15-14. optional emoticonId와 고정 캡션을 저장·전달한다. 공통 카탈로그 ID 외 값과 혼합 메시지는 거부한다. UI는 공통 + 도구·160px 투명 그림·독립 전송 초안 보존을 사용한다. 이모티콘만 보낸 소비자 메시지는 AI를 호출하지 않고, 기존 권한·멱등성·비공개 답장을 유지한다. 상세는 tasks/DEV-468.md.

## DEV-455 생산자 마지막 작업 실행 취소
주문 처리 결과에 마지막 실행 취소 토큰을 제공하고, 같은 농가의 해당 작업만 현재 주문·결제·환불 스냅샷이 같을 때 복구한다. 감사 기록과 역전 기록을 보존한다. 목록의 `undoAction`은 실제 실행 취소와 같은 사전 조건(입금 기한·입금자명 겹침·미승인 취소의 판매 중 여부)을 통과할 때만 준다. Mock `orderRestoreBlocker`가 서버 `_restore_blocker`와 같은 규칙이다. 상세 동작은 FEAT-09/17 DEV-455 절을 따른다.


## DEV-452 원문 보존 검토 계약
sourceCopyEnabled가 있는 서버에만 검토 UI를 노출한다. 새 composer workspace 생성에만 명시 opt-in을 전달한다. source-copy GET은 {plan,reviewVersion,enabled}, 결정 PUT은 현재 planHash/reviewVersion 및 항목 bindingHash를 보내며, 기존 batch 전환은 enable POST다. 수동 편집 flush와 별도로 결정의 최초 서버값을 비교해 폴링을 통한 동시 쓰기 우회를 막는다. FEAT-03/04/07 · AC-SRC-2/3/5/7/11.

2026-11-25 DEV-452: 사용자 지시로 검토 대기 문구도 비공개 초안에 보존한다. 포함 상태와 확인 상태를 분리하고 설명을 표시하며 공개 반영 전에 확인한다. source-preserving-drafts.md와 DEV-452 최신 결정이 종전 보류 정책을 대체한다.

DEV-452 원문 조립 metadata를 표시하고 확인 기본 모듈은 실제 조립 위치를 따른다. 명시적 owner 위치 선택은 옵션 조립이 덮어쓰지 않는다. 날짜/가격 확인과 비공개 저장/명시 공개 경계는 유지한다.


DEV-452 선택된 표현 정리 통합: source-copy plan.presentation은 선택 상태 metadata이며 PENDING/APPLIED/FALLBACK/STALE만 한국어로 안내하고 DISABLED/누락은 표시하지 않는다. 내부 reason·모델명은 제품 화면에 노출하지 않는다. 표현 정리 완료도 기존 원문과 owner 확인 대기 상태를 해제하지 않는다. 확인 기본 위치는 plan.modules[].texts[].passageIds로 찾은 실제 위치를 먼저 쓰고, 구버전 응답은 기존 optionAssembly/autoRepair/module 위치로 돌아간다. 저장 전 직접 고른 위치·문구와 최초 서버 결정 비교는 유지한다. FEAT-03/04/07 · AC-SRC-2/3/5/11.

- DEV-452 SourceReview.processingIssues: additive current source/work-scope diagnostics (sourceId/itemId/runId/phase/status/error/pagesSkipped/targetIds/common); no private OCR text or provider error body. Optional for compatibility; server publication guard is authoritative.

## DEV-485 사유별 생산자 확인
FEAT-03/04/07 및 AC-SRC-2/3/5/9/10/11: reviewPrompts는 사유별 질문·설명·심각도·확인 기록 문구를 제공한다. 기존 reviewExplanations 호환을 유지한다. 확인 버튼은 기존 검토 저장 경로를 사용하고 성공 뒤 완료 표시하며, 연결 문단의 모든 KEEP 결정이 같은 배치를 승인하면 연결을 유지한다. 사용 제한은 단순 확인으로 통과시키지 않는다. UI는 일반 황색/중요 산호색과 기호·문구를 함께 사용한다.
## DEV-493 앱 파일 업로드
- 파일 업로드(FormData POST)는 `postForm`(`src/formPost.ts`·`src/formPost.native.ts`)으로만 보낸다. 웹은 fetch 그대로, 앱은 React Native `XMLHttpRequest`다. Expo SDK 57은 앱의 전역 fetch를 expo/fetch로 바꾸는데, expo/fetch는 RN 방식 `{uri, name, type}` 파트를 "Unsupported FormDataPart implementation"으로 거절한다. RN 네트워킹은 그 파트를 파일에서 바로 읽어 보내므로 영상(100MB)도 JS 메모리에 올리지 않는다.
- 앱에서 응답을 못 받으면 `ApiError(0, "인터넷 연결을 확인하고 다시 시도해 주세요.")`(`request()`와 같은 문구)로 던지고, 원인은 `cause`와 경고 로그에 남긴다. JSON이 아닌 오류 응답(프록시 413·502)은 두 플랫폼 모두 본문 `{}`의 ApiError다.
- 고른 사진의 형식·이름은 `pickedImage`로 다시 압축한 파일(uri 확장자) 기준으로 정한다. quality < 1이면 PNG 밖은 JPEG 바이트인데 picker의 mimeType·fileName은 원본(HEIC·WebP)이라 서버가 400을 줬다.
- `scripts/test-native-upload.mjs`가 fetch로 FormData 보내기, `{uri}` 파트 직접 붙이기, 허용 목록 밖 직접 fetch, picker 원본 형식 직접 쓰기를 막는다. 상세는 tasks/DEV-493.md.

### DEV-464 saved source layout integration (local r006 recovery)
Preserve the validated source-guided renderer as an optional page design. Store its bounded sections, source media and caption/text links with the existing private page snapshot JSON (no migration). Workspace validation rejects dangling text/photo references and media outside the product's allowed photos. Publication retains design metadata and resolves only publicly referenced photos; authenticated private previews resolve the same owned media. Legacy pages without design keep the existing rendering. A saved-layout page uses a versioned workspace reference at final initial-sale submission; rebase sales-term version changes only when the underlying page still exactly matches its published baseline. Source-copy workspaces retain their existing source-completeness and owner-review gates.

Local recovery editor uses the actual private workspace endpoints and inline editing in the same source-guided layout, with photo replace/remove and explicit private save; it is not an arbitrary-upload generation implementation. User-confirmed r006 fixture and source bytes remain local/ignored. No static fixture is presented as a fresh generation result.

DEV-452 local candidate adds versioned productWorkspace.saveSetup/generate (workspace plus batch version) and reviewPassage (passage binding, full pending snapshot and explicit action). Read-only private review/context/setup metadata cannot be replaced by page PUT. Generation run targets freeze current producer settings separately from document evidence.
## DEV-494 관문 중 내 정보·배지
- `keepUser`(`src/userState.ts`): 다시 읽은 내 정보가 이전과 같으면 이전 객체를 그대로 둔다. 두 앱 세션이 refresh에서 쓴다. 403 관문 응답마다 내 정보를 다시 읽어도 `[user]` effect가 요청을 되풀이하지 않는다.
- `accountGated`: 비밀번호 변경·가입 온보딩·약관 재동의 관문이 남았는가. 탭 배지 같은 주기 요청은 이때 쉰다. 상세는 `apps/consumer/tasks/DEV-494.md`.


## 예약가 명확성 · DEV-624
- FEAT-07 AC-07-9: 유효한 취소선 비교 가격 옆에는 '마지막 기간 예약가'를 표시한다. 동일 옵션의 마지막 예약 기간 가격이며 과거 정상가·할인액을 뜻하지 않는다. 홈·상품 카드·상품 선반·상세·구매자 미리보기는 공용 Price를 쓴다.
- 날짜가 확인된 기간의 끝과 다음 시작이 정확히 하루 차이일 때만 같은 가격 구간을 연결한다. 기간 사이 공백·겹침은 별도 구간으로 남긴다. 잘못된 날짜는 표시·계산에 쓰지 않고, 유효하지 않은 금액(양의 안전한 정수 원 단위가 아님)은 비교·계단에서 제외한다. 날짜가 빠진 기존 생산자 미리보기의 시작일 유도 계약은 유지한다.
- 소비자 상세는 서버 시계로 현재 예약 기간의 다음 날 00:00 KST에 상품을 다시 읽는다. 같은 가격이 이어져도 매 기간 경계를 확인한다. 기간 사이에는 다음 실제 시작 시각을 사용한다.
- 갱신 중·실패한 만료 응답으로 새 예약을 진행하지 않는다. 오래된 가격·기한·계단을 숨기고, 옵션 시트를 닫되 고른 옵션·수량 상태는 유지한다. 기존 오류 재시도와 10초 후 자동 재확인을 제공한다. 화면을 벗어나면 타이머를 해제하고 foreground 복귀 때 확인한다.
- 홈의 일 단위 카운트다운은 한국 날짜가 바뀌면 다시 읽는다. 만료 후 실패하면 가격 카드는 로딩 상태로 숨기고 '예약가 다시 확인'을 제공한다. 새 홈 응답에 이전 가격 비교 보강 데이터를 섞지 않는다.
- FEAT-08 AC-08-8의 서버 가격 재확인·명시적 재동의, R-25의 이미 결제한 주문 가격 스냅샷은 그대로다. 차액·절약 문구는 추가하지 않는다.

- DEV-624 호환성: 브라우저·공유 Mock은 고정된 데모 기준일을 쓰므로 기기 날짜에 따른 자동 만료를 적용하지 않는다. 화면 복귀 재조회는 유지하고 실 API 모드에만 서버 시각 경계 갱신을 적용한다.

## 상품 정보 v1 (AC-04-10~15)
승인 기준과 동작은 docs/spec/product-information.md를 따른다. publicationInformation JSON·서버 소유 policy/verified version·현재 사실 hash 확인을 사용한다. 기본 정보·private 초안·source apply·직접 fallback의 같은 검사를 유지한다. private 원문 날짜·미완성 입력을 보존하고 공개 실패는 원자적으로 거절한다. 설명/모듈에서 새 사실을 자동 추론하거나 기존 상품/주문을 보정하지 않는다. 구체 구현/검증 기록: tasks/DEV-620.md.

- AC-04-10/11: 편집용 PublicationInformationInput과 읽기용 policy/verified/confirmed 메타데이터를 분리한다. Mock confirmationKey는 내부에만 두고 public/producer DTO에서는 제외한다.
- AC-04-12/14: publicationInformation.ts의 순수 검사와 server가 scripts/fixtures/publication-information.json 경계 사례를 공유한다. Unicode code point·실제 달력 날짜·legacy 신규 오류 경로를 맞춘다.
- AC-04-13: ProductPatch만 선택 stages를 받으며 ProductDraftFields에서는 이를 제외해 기존 별도 stages 초안 경로와 중복되지 않게 한다.
