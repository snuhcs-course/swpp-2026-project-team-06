# 기술 스택 (I1-P19)

> 상태: 결정(팀 확인 대기) · 담당: 박현(PM) · Linear: SWPP-23
> 참조: [PRD](../prd.md) 7.3 비기능 요구사항, [기능 명세](../functional/README.md), [서비스 정책](../policy.md), [데이터 모델](./README.md)
> 결정 근거는 [adr/](./adr/)에 하나씩 남긴다.

## 1. 결정 기준

1. I1 일정: 구현(P23·P24) 마감 10/7. 직접 만들 코드가 적어야 한다.
2. 소비자 앱과 생산자 앱은 별도 모바일 웹이다(N-01). I2 이후 앱 출시 가능성을 열어 둔다.
3. 첫 진입은 농가가 카톡으로 보낸 링크다(FEAT-19). 링크 미리보기(농가 이름·사진)가 떠야 한다.
4. 운영자 업무(생산자·상품 승인, 배송 완료, 환불)를 화면 없이 스크립트로만 하기엔 부담이 크다.
5. AI는 상품 초안(FEAT-03), 문의 응답(FEAT-13)에 쓴다. 출하 문장 해석(FEAT-17)은 I2다. 개인정보는 보내지 않는다(M-18).
6. I1부터 지표를 측정한다(PRD 4장).
7. 팀 전원이 AI 코딩 에이전트로 개발한다 → 자료가 많은 주류 스택.
8. 비용은 무료~월 $20 안.

## 2. 스택

| 영역 | 결정 | 이유 | ADR |
| --- | --- | --- | --- |
| 프론트엔드 | Expo(React Native, TypeScript) + Expo Router, **웹 출력**으로 소비자 앱·생산자 앱 2개 | 한 코드로 웹을 먼저 내고 I2에 Android·iOS로 넓힐 수 있음 | [0001](./adr/0001-frontend-expo-web.md) |
| 웹 호스팅 | Vercel(정적 웹 출력), 앱마다 프로젝트 1개 | 무료, 브랜치 미리보기 | 0001 |
| 도메인 | `farmclub.kr`(소비자 앱), `farm.farmclub.kr`(생산자 앱), `api.farmclub.kr`(서버). 호스팅케이알(KISA 인증 등록대행자)에서 사고 DNS는 Cloudflare. 공유 링크는 소비자 앱이 `/s/*`를 서버로 프록시해 `farmclub.kr/s/farms/<id>` | `.kr`은 Cloudflare Registrar가 팔지 않음. 대상 없는 서브도메인(`admin`·`dev`·`staging`)은 레코드를 만들지 않음. 워킹 데모 `demo.farmclub.kr`은 Vercel `farmclub-demo`(원본 `demo/`, DEV-133) | [0012](./adr/0012-domains-cloudflare.md) |
| 앱 빌드 | 같은 Expo 코드로 iOS·Android 네이티브 앱(EAS Build), JS는 EAS Update(채널 `preview`·`production`, 런타임 버전 `fingerprint`). 식별자 `kr.farmclub.consumer`·`kr.farmclub.producer`, 설치 이름 `farmclub`·`farmclub 농가`(DEV-377). iPad 미지원, 쓰지 않는 Android 권한(다른 앱 위 그리기·진동·생체 인증·Play 설치 경로)은 `blockedPermissions`로 막음(DEV-435). 웹 전용 코드는 `*.native.ts` 쌍이나 `Platform.OS` 분기, 카카오 복귀는 웹 복귀 화면이 앱 스킴으로 넘김 | iOS까지 스토어에 내야 해서 TWA·WebView 셸 대신 네이티브. 화면·로직 변경은 심사 없이 반영 | [0013](./adr/0013-eas-native-builds.md) |
| 백엔드 | FastAPI + Pydantic v2 + SQLAlchemy 2.0 + Alembic, Railway | 타입 기반 API 정의, 코드에서 나온 OpenAPI 스키마로 `packages/api` 클라이언트 생성, 트랜잭션과 `SELECT … FOR UPDATE`로 물량 차감(R-06) | [0007](./adr/0007-backend-fastapi.md) |
| 운영자 화면 | 관리 API(`/admin/...`). I1은 화면 없이 Swagger UI였지만 관리자 UI(`scripts/admin-web`, `admin.farmclub.kr`, Vercel 함수 중계)를 만들어 바꿈 | 승인·배송 완료·환불을 I1부터 화면 없이 처리, 모든 관리 API에서 `ADMIN` 역할 검사(N-06) | [0008](./adr/0008-operator-admin-api.md) |
| 인증 | I1: Mock 로그인(시드 테스트 계정 선택, 설정 플래그) → 서버가 JWT 발급(PyJWT). I2: 카카오 로그인(OAuth 인가 코드) | 데모를 외부 계정 없이 재현. 두 웹 앱과 API가 다른 도메인이어도 동작 | [0009](./adr/0009-mock-login.md), [0003](./adr/0003-auth-kakao.md) |
| DB | PostgreSQL(Railway). 로컬은 Docker Postgres | 백엔드와 같은 프로젝트 | 0007 |
| 파일 | Cloudflare R2 + boto3 | 송신 무료, S3 호환 | 0007 |
| 링크 미리보기 | 서버가(FastAPI + Jinja2 템플릿) 공유 주소 `/s/farms/<id>`에서 OG 태그 HTML을 주고 소비자 앱으로 이동 | 웹 출력 앱만으로는 카톡 미리보기를 만들기 어려움 | [0006](./adr/0006-share-link-og.md) |
| AI | Claude API, **Claude Haiku 4.5**(`claude-haiku-4-5`), 구조화 출력. 백엔드의 어댑터 한 곳에서만 호출 | 빠르고 저렴. 이후 자체 모델 서빙으로 바꿀 수 있게 어댑터로 감쌈 | [0004](./adr/0004-ai-claude-haiku-adapter.md) |
| AI 관측 | Langfuse Cloud(무료) | AI 입력·출력·근거 기록(M-08), 정확도 평가(N-08) | 0004 |
| 지표 | PostHog Cloud(무료), I1부터 | PRD 4장 지표, 개인정보 없이 | [0005](./adr/0005-analytics-posthog.md) |
| 에러 | 앱(iOS·Android): Sentry(`@sentry/react-native`, DEV-497)가 Android ANR·네이티브 크래시·JS 예외를 모음. DSN은 EAS 환경 변수 `EXPO_PUBLIC_SENTRY_DSN`(없으면 꺼짐), 소스맵 업로드는 끔(`SENTRY_DISABLE_AUTO_UPLOAD`). PostHog 오류 추적(웹·앱 JS 예외, 앱 JS 멈춤 `app_not_responding`, DEV-496)은 웹 오류와 베타 백업으로 남음. 서버 500 오류는 서버가 PostHog `$exception`으로 보냄(`POSTHOG_PROJECT_API_KEY`, DEV-498) | 원스토어 앱의 Android ANR은 PostHog로 잴 수 없음(Play Console에서만 가져옴) | [0005](./adr/0005-analytics-posthog.md) |
| 알림 | 농가 주문 알림은 카카오 알림톡, 실패하면 업체 대체 문자(같은 내용, LMS). 발송 업체 네이버 클라우드 SENS(REST, `x-ncp-apigw-signature-v2` HMAC-SHA256 Base64 서명, API 접근 IP 제한 선택이라 Railway의 고정 아닌 IP에서도 보낼 수 있음. 11/29 솔라피에서 바꿈). SENS는 템플릿과 같은 완성된 본문을 받아 서버가 `notifications/templates.py` 원문을 채워 보낸다. 서버 `notifications` 모듈이 주문 트랜잭션에 알림 행(outbox)을 넣고, API 프로세스 안 발송 루프(5초, `FOR UPDATE SKIP LOCKED` 임대)가 보낸다. `NOTIFY_PROVIDER` 기본 `none`(보내지 않음), 켤 때 `sens` | 새 서비스·비용 없이 주문과 외부 호출을 뗀다. 앱 푸시는 새 네이티브 빌드가 필요해 범위 밖(DEV-495) | — |
| 결제 | I1 Mock. I2부터 PortOne(NHN KCP) | 주문·결제 모델은 PortOne 연동을 가정 | — |
| CI/CD | GitHub Actions CI(ci.yml): 첫 job `changes`가 바뀐 경로(`scripts/ci/integration-map.json`)로 server(ruff·pytest·alembic)·apps(타입체크·Mock·웹 export)·admin-web·integration(실제 스택 + Playwright, 영향받는 spec만, 시간 기준 최대 3샤드)을 골라 돌리고 `ci-ok`가 모은다. 문서만 바뀌면 다 건너뛴다. 머지 큐(`merge_group`)는 integration 전체, 큐에서 통과한 커밋의 main push는 다시 돌리지 않는다. nightly·`hotfix` 머지 뒤 전체 검사는 ci-full.yml(DEV-234, `.github/CI.md`). 서버 배포는 main CI 성공 뒤, 마지막 배포 커밋(이동 태그 `deploy/railway-api`)과 그 커밋 사이에 `server/**` 변경이 있으면 Actions가 Railway CLI `railway up`으로 올림(deploy-railway.yml, DEV-65·66·139; GitHub App은 조직 승인 문제로 미연결). 앱은 main CI 성공 뒤 마지막 배포(`deploy/vercel-<app>`) 이후 앱 관련 변경이 있으면 Actions가 `expo export` → `vercel deploy --prod`(deploy-vercel.yml, DEV-67; `VERCEL_TOKEN` 등록 시에만 동작, 레포 변수 `APP_API_URL`이 비면 Mock 빌드). 관리자 페이지(`scripts/admin-web`)는 CI job `admin-web`에서 테스트하고, main CI 성공 뒤 마지막 배포(`deploy/vercel-admin`) 이후 `scripts/admin-web/` 변경이 있으면 빌드 없이 `vercel deploy scripts/admin-web --prod`(같은 workflow의 `deploy-admin`, DEV-114) | | — |
| 패키지 | npm workspaces(앱), uv 또는 pip(서버) | 설정 최소 | — |

[0002](./adr/0002-backend-django-admin.md)(Django + DRF, Django Admin)는 [0007](./adr/0007-backend-fastapi.md)·[0008](./adr/0008-operator-admin-api.md)로 대체됐다.

## 3. 레포 구조

```
apps/
  consumer/        소비자 앱 (Expo Router, 웹 출력)
  producer/        생산자 앱 (Expo Router, 웹 출력)
packages/
  ui/              공통 컴포넌트·디자인 토큰 (N-02 크기 기준 포함)
  api/             API 클라이언트·타입
server/            FastAPI 서버
  app/
    main.py        앱 생성, 라우터 등록
    core/          설정, DB 세션, 인증·권한, 공통
    accounts/      사용자, 역할, Mock 로그인(I2 카카오), 생산자 신청·승인, 저장 배송지(ShippingAddress)
    farms/         홈, 농가, 팔로우, 검색, 공유 링크(OG)
    catalog/       상품, 중량 옵션, 단계·가격·물량, 상품 승인
    orders/        주문, Mock 결제, 취소·환불, 수확 시작·출하, 구매 확정, 주문 시점 배송지 사본
    messaging/     소식, 좋아요, 채팅, 질문함, 연락처 가림
    ai/            Claude 어댑터, 상품 초안, 문의 응답, 개인정보 제거(출하 문장 해석은 I2)
    analytics/     PostHog 서버 이벤트
    notifications/ 농가 주문 알림톡 outbox·발송 루프·템플릿 원문·SENS 클라이언트(DEV-495)
  migrations/      Alembic 마이그레이션
docs/              스펙(docs/spec)·위키(docs/wiki)
demo/              워킹 데모 사이트(demo.farmclub.kr)·녹화 스크립트. 영상은 GitHub Release(DEV-133)
```

도메인 모듈마다 `router.py`(API 경로), `models.py`(SQLAlchemy 모델), `schemas.py`(Pydantic 입출력), `service.py`(업무 로직)를 둔다.

코드 폴더마다 `spec.md`(구현 결정)와 `tasks/<이슈 키>.md`(이슈별 작업 기록, ADR 0014)를 둔다([docs/spec/README.md](../README.md) 두 층 스펙).

## 4. FEAT ↔ 코드 폴더

| FEAT | 소비자 앱 | 생산자 앱 | 서버 |
| --- | --- | --- | --- |
| FEAT-01 회원가입·로그인 | `apps/consumer` 로그인 | `apps/producer` 로그인·신청·대기 | `accounts` |
| FEAT-02 농가 프로필 | 농가 페이지 | 농가 탭 | `farms` |
| FEAT-03 AI 상품 초안 | — | 새 상품 | `catalog`, `ai` |
| FEAT-04 상품 편집·게시 요청 | — | 상품 편집 | `catalog` |
| FEAT-05 단계·가격·물량 | — | 단계 설정 | `catalog` |
| FEAT-06 농가 탐색·팔로우 | 홈·발견, 농가 목록·내 정보 | — | `farms`, `catalog` |
| FEAT-07 상품 상세 | 상품 상세 | — | `catalog` |
| FEAT-08 예약 주문 | 주문서·배송지 | — | `orders`, `accounts`(저장 배송지 `ShippingAddress`. 주문은 주문 시점 주소를 복사) |
| FEAT-09 Mock 결제 | 결제·완료 | — | `orders` |
| FEAT-10 주문 내역·상세 | 내 정보 > 주문 내역 | — | `orders` |
| FEAT-11 출하 전 취소 | 주문 상세 | — | `orders` |
| FEAT-12 소식·채팅 | 소식 탭, 채팅 탭·농가 채팅 | 소식 올리기 | `messaging`, `farms`(자동 팔로우) |
| FEAT-13 AI 응답·전달 | 농가 채팅 | 질문함 | `messaging`, `ai` |
| FEAT-14 생산자 현황 | — | 현황 | `orders`, `catalog` |
| FEAT-15 농가 소식·반응 | 농가 페이지 소식 탭, 소식 탭(좋아요) | — | `messaging` |
| FEAT-17 출하 처리 | (주문 상세에 송장 번호) | 출하 처리 | `orders`(I2 자연어는 `ai`) |
| FEAT-19 농가 링크 공유 | (도착: 농가 페이지) | 농가 탭 | `farms` |

## 5. 핵심 흐름

**Mock 로그인 (FEAT-01, ADR 0009) — I1**
1. 앱이 `GET /api/auth/test-accounts?app=consumer|producer`로 그 앱의 시드 테스트 계정 목록을 받아 보여준다(계정 분리, ADR 0010).
2. 사용자가 고르면 `POST /api/auth/test-login`(`userId`, `app`)으로 보낸다.
3. 서버는 설정 플래그(`MOCK_LOGIN_ENABLED`)가 켜져 있고 그 사용자가 시드 테스트 계정(`User.isTestAccount`)일 때만 JWT를 돌려준다. 새 계정은 만들지 않는다.
4. 소비자 API는 `CONSUMER`, 생산자 앱 API는 `PRODUCER` 역할과 농가 승인 상태를 서버에서 검사한다(N-06). 다른 앱 계정의 토큰은 403 `WRONG_APP`.

**카카오 로그인 (ADR 0003) — I2**
1. 앱이 카카오 인가 화면으로 보낸다(리다이렉트 주소는 각 앱의 `/auth/kakao`).
2. 앱이 받은 인가 코드를 `POST /api/auth/kakao`로 서버에 보낸다.
3. 서버가 카카오에서 토큰·사용자 정보(카카오 식별자, 이름)를 받아 사용자를 찾거나 만들고 JWT(액세스·리프레시)를 돌려준다.
4. 전환할 때 Mock 로그인 플래그를 끈다. I2 테스트 기간에는 둘 다 켜 두고(DEV-32), 리프레시 토큰은 아직 없다.

**공유 링크 (FEAT-19, ADR 0006)**
1. 생산자 앱이 복사하는 링크는 서버의 `/s/farms/<id>`다.
2. 이 주소는 FastAPI가 Jinja2 템플릿으로 농가 이름·소개·대표 사진을 OG 태그에 채운 HTML을 주고, 사람에게는 바로 소비자 앱 농가 페이지로 이동시킨다.
3. 승인 취소된 농가는 OG 없이 ‘찾을 수 없는 농가’로 보낸다.

**AI 호출 (FEAT-03·13, I2에 FEAT-17, ADR 0004)**
1. 모든 호출은 `server/app/ai`의 어댑터를 거친다. 다른 모듈은 모델 이름을 모른다.
2. 보내기 전에 연락처·주소·계좌를 지운다(M-18).
3. 출력은 정해진 JSON 형식으로만 받고, 형식이 틀리면 실패로 처리한다.
4. 시간 제한: 상품 초안 20초(N-04), 문의 응답은 넘기면 ‘농가에 전달’(N-04).
5. 입력·출력·근거·모델·지연 시간을 Langfuse에 남긴다.

**지표 (PRD 4장, ADR 0005)**
- 화면 이벤트는 앱에서, 결제·취소·구매 확정처럼 확정된 사실은 서버에서 보낸다.
- 이벤트에 이름·연락처·주소·메시지 본문을 넣지 않는다(N-05). 사용자 구분은 내부 ID만 쓴다.
- 이벤트 이름과 속성은 [트래킹 플랜](./README.md)을 따른다.
- 앱은 `packages/analytics`(posthog-js)로 보낸다. 빌드 때 `EXPO_PUBLIC_POSTHOG_KEY`가 비면 꺼진다(로컬·Mock·CI). 배포 빌드는 레포 변수 `APP_POSTHOG_KEY`·`APP_POSTHOG_HOST`로 넣는다(DEV-71). 키가 있어도 접속 호스트가 운영 도메인(`farmclub.kr`·`farm.farmclub.kr`)이 아니면 켜지 않는다 — Vercel 기본 주소(`*.vercel.app`)·워킹 데모(`demo.farmclub.kr`)·localhost 접속은 지표에 넣지 않는다(DEV-125, 목록은 `EXPO_PUBLIC_POSTHOG_HOSTS`로 덮어씀). 그래서 운영 화면 테스트·캡처는 Vercel 기본 주소에서 한다. 기본 주소는 공식 도메인으로 넘기지 않고(검색엔진에는 `X-Robots-Tag: noindex`), 서버가 `CONSUMER_APP_ALT_URLS`·`PRODUCER_APP_ALT_URLS`로 그 주소의 CORS·카카오 복귀를 받는다(DEV-236, ADR 0012 갱신). iOS·Android 앱은 `posthog-react-native`로 보내고, 키는 EAS 환경 변수 `EXPO_PUBLIC_POSTHOG_KEY`(`production`·`preview`)로 넣는다. 원스토어 앱이 preview 채널 `internal` APK라 `preview`에도 넣었고, 같은 채널의 팀 테스트 APK 기록은 `isTestAccount`로 분석에서 뺀다(세션 녹화 없음, DEV-436).

## 6. 이번에 정한 값

| 열린 질문 | 값 |
| --- | --- |
| FQ-05 첨부 개수·용량 | 생산자 소식: 사진 최대 5장(장당 10MB), 영상 1개(60초, 100MB). 소비자 채팅: 사진 최대 3장(장당 10MB). 서버에서 다시 검사 |
| FQ-08 AI 초안 문구 길이 | 최대 3,000자 |
| Q-19 AI 모델·비용·로그 | Claude Haiku 4.5, Langfuse. 월 비용 한도는 Claude Console에서 설정 |
| PQ-08 외부 AI 고지 | 처리방침에 ‘AI 응답·상품 초안을 위해 메시지 본문 등을 Anthropic(미국)의 Claude API로 보낸다. 연락처·주소는 보내지 않는다’를 고지. 국외 이전 고지 요건은 법률 검토 |

## 7. I2 이후

- 결제: PortOne(NHN KCP) 실결제.
- 앱: 같은 Expo 코드로 Android·iOS 빌드(EAS) → I2에 결정·전환(ADR 0013, DEV-33). 남은 것: 계정·인증서(DEV-128), `eas update`·`eas build` CI(DEV-129), 스토어 심사 요건(Sign in with Apple DEV-130, 회원 탈퇴 DEV-75·94, 심사 제출 정보 DEV-131), 푸시(FEAT-18, expo-notifications).
- AI: 비용·품질을 보고 자체 모델 서빙을 검토. 어댑터만 바꾼다.
- 알림(FEAT-18), 택배 조회(FEAT-22), 신고(FEAT-31).
- 로그인: 카카오(ADR 0003)로 바꾸고 Mock 로그인을 끈다(ADR 0009).
- AI: 자연어 출하 처리(FEAT-17), ‘틀렸어요’(M-17).

## 8. 열린 질문

- [ ] TQ-01. PostHog·Langfuse 리전(미국/EU) → PostHog는 US Cloud(`https://us.i.posthog.com`, DEV-71). Langfuse는 미정
  - 11/06 DEV-122(안 A, 담당 박현 결정): 세션 녹화·히트맵·identify는 그대로 두고, 미국 이전을 처리위탁(개인정보 보호법 제28조의8 ① 3호 가목, 처리방침 공개)으로 처리방침 제6조에 제28조의8 ② 다섯 항목(항목, 국가·시기·방법, 이전받는 자·연락처, 목적·보유 기간, 거부 방법·효과)을 적는다. 수집 근거는 정당한 이익(제15조 ① 6호)에서 계약 이행(4호)으로 고친다. EU로 옮겨도 국외 이전이라 근거는 같다. 3호 해석·DPA 체결·보관 기간 설정은 사람 확인(SWPP-124)
- [x] TQ-02. 도메인(I1은 Railway·Vercel 기본 도메인) → `farmclub.kr`, DNS는 Cloudflare([ADR 0012](./adr/0012-domains-cloudflare.md))

## 9. 변경 이력

| 날짜 | 버전 | 내용 |
| --- | --- | --- |
| 2026-10-07 | 0.1 | 9/30 추천안(docs/specs/i1/P19-tech-stack.md)을 현재 스펙에 맞게 다시 씀: 웹 출력 2개, 카카오 로그인, Django Admin, 공유 링크 OG, Claude Haiku 4.5, PostHog I1 |
| 2026-10-07 | 0.2 | 백엔드 Django → FastAPI, 운영자 처리 Django Admin → 관리 API + Swagger UI(ADR 0007·0008) |
| 2026-10-07 | 0.3 | P22(SWPP-26): 인증 I1 Mock 로그인(ADR 0009), 카카오는 I2. FEAT ↔ 코드 폴더표(홈, 소식·채팅, 반응, 출하 처리의 `ai`는 I2) |
| 2026-10-18 | 0.4 | DEV-69: 도메인 `farmclub.kr`과 서브도메인, Cloudflare DNS, 공유 링크 경로(ADR 0012). TQ-02 닫음 |
| 2026-10-18 | 0.5 | DEV-71: 앱 PostHog 연결(`packages/analytics`), PostHog 리전 US Cloud |
| 2026-10-23 | 0.6 | DEV-125: PostHog는 운영 도메인에서만 켠다(Vercel 기본 주소·데모·localhost 제외) |
| 2026-10-23 | 0.7 | DEV-133: 워킹 데모 원본을 `demo/`로, main 머지 시 `farmclub-demo` 자동 배포, 영상은 GitHub Release |
| 2026-10-23 | 0.8 | DEV-33: 소비자·생산자 앱을 EAS 네이티브 빌드로(ADR 0013). 2장 ‘앱 빌드’ 줄, 7장 남은 일 |
| 2026-11-06 | 0.10 | DEV-122: TQ-01에 PostHog 국외 이전 근거(제28조의8 ① 3호 가목, 처리방침 공개) 결정 기록. 코드 동작은 그대로 |
| 2026-11-05 | 0.9 | DEV-236: Vercel 기본 주소를 공식 도메인으로 넘기지 않고(DEV-127 리다이렉트 제거, noindex 헤더) 서버 보조 주소로 CORS·카카오 복귀를 받는다. 운영 화면 테스트는 기본 주소에서(PostHog 꺼짐) |
| 2026-11-21 | 0.11 | DEV-377: 2장 ‘앱 빌드’ 줄에 설치 이름(`farmclub`·`farmclub 농가`). 식별자·웹 제목은 그대로 |
| 2026-11-22 | 0.12 | DEV-435: 2장 ‘앱 빌드’ 줄에 iPad 미지원·막은 Android 권한 |
| 2026-11-28 | 0.13 | DEV-495: 2장 ‘알림’ 줄(카카오 알림톡 + 대체 문자, 솔라피, 프로세스 안 발송 루프), 3장 `notifications/` |
| 2026-11-29 | 0.14 | DEV-495: 2장 ‘알림’ 줄과 3장 `notifications/`의 발송 업체를 솔라피 → 네이버 클라우드 SENS(솔라피 대체 문자의 고정 IP 필수, PM 11/29) |
