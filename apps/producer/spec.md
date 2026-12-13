# apps/producer spec

## DEV-473 화면 오류 경계
`lib/ScreenBoundary.tsx`. 화면 한 장 경계는 레이아웃 prop `unstable_screenErrorBoundary`(루트 Stack = 탭 밖 화면 `StackScreenBoundary`, `(tabs)/_layout`의 Tabs와 탭 폴더 Stack = `TabScreenBoundary`). Tabs prop이 레이아웃 없는 탭 화면과 앞으로 `(tabs)` 바로 아래에 더할 화면을 받으므로 화면 파일에 경계를 따로 내보내지 않는다(배치는 `scripts/test-screen-error.mjs`가 검사). 받는 것은 그리기·effect 중 예외뿐이고 이벤트 핸들러·비동기 콜백 예외는 못 받는다. expo-router가 죽은 화면만 장면 안에서 감싸 스택·탭 바가 남고 ‘다시 시도’는 그 화면만 다시 그린다. 탭 폴더 `_layout`의 `export ErrorBoundary`는 Stack째 갈려 하위 상태가 지워지므로 쓰지 않는다. 루트 `_layout`의 `export ErrorBoundary`(`RootBoundary`)는 세션·탭 레이아웃이 죽을 때의 마지막 그물이라 세션·내비게이터 없이 움직인다(웹은 `location.replace`). ‘홈으로’는 죽은 화면이 든 스택을 첫 화면으로 되돌리고, 웹은 그 주소 변화를 본 다음(최대 1초) `router.replace`(뒤로 가기로 돌아오지 않음). 죽은 화면이 운영팀 방이면 ‘운영팀에 알리기’를 숨긴다. 홈은 관문의 상태별 첫 화면, 운영팀은 승인 농가 `/chats/u-farmclub`·정지·반려 `/support`, 로그인 전·심사 중은 링크 없음. `scripts/e2e/screen-error-boundary.spec.ts`.

## DEV-578 다시 열 때 바로 그리기·현황 요청 줄이기
- `lib/lastUser.ts`(순수, `scripts/test-producer-last-user.mjs`): 마지막으로 확인한 사용자를 토큰과 같은 저장소 `last-user`에 토큰 지문과 함께 둔다. 탭을 여는 사용자(`homeFor(u).home === "/"`)만 두고, 연락처·정지 사유는 뺀다. 다른 토큰·탭을 열지 않는 상태·깨진 값은 null.
- `lib/session.tsx`: 시작할 때 저장값이 있으면 `user`·`ready`를 그 값으로 시작한다(탭 바로 그림). `auth.me()`는 뒤에서 확인하고 답을 저장(탭을 열지 않는 상태면 지움). 토큰 없음·확인 실패면 지운다. `checked`(확인 한 번 끝남) 전에는 관문이 옮기지 않고 PostHog identify도 기다린다. 저장값이 없으면 예전처럼 `(tabs)/_layout.tsx`가 확인까지 로딩 표시.
- 현황(`(tabs)/index.tsx`): 첫 포커스는 다시 읽지 않고(마운트 때 읽음) 돌아올 때만 다시 읽는다. 주문 목록 `useLiveList` 8000ms. 채팅 탭 배지는 경로가 바뀔 때 다시 읽지 않는다(8초 간격·앱 복귀만).
- e2e `scripts/e2e/producer-first-load.spec.ts`. 작업 기록 `tasks/DEV-578.md`.

## DEV-588 화면 사용 기록(앱 세션 리플레이) 동의
- 앱(iOS·Android)만. 녹화 자체는 `packages/analytics`(`useSessionReplay`·`ReplayMask`, 그 폴더 spec.md). 이 앱은 켤지만 정한다: 확인한 로그인 사용자(`checked`)가 동의했을 때만(`lib/session.tsx`). 미응답·거절·철회·로그아웃이면 끈다.
- 동의 규칙·저장(`replay-consent.<userId>`, `granted`·`denied`, 깨진 값은 미응답)은 `@farmclub/analytics`(`replayConsent.ts`·`useReplayConsent`·`useReplayConsentPrompt`, `scripts/test-replay-consent.mjs`), 시트·설정 줄 모양은 `@farmclub/ui` `ReplayConsentSheet`. DEV-590에서 소비자 앱과 함께 쓰려고 이 앱 `lib/`에서 옮겼다.
- 탭 레이아웃(`(tabs)/_layout.tsx`)이 `useReplayConsentPrompt("producer", uid)`로 미응답이면 한 번 묻는다. 답 없이 닫으면 이번 실행에는 다시 묻지 않고 다음 실행에 묻는다. 설정 ‘계정’의 ‘화면 사용 기록 수집’(켜짐/꺼짐) 줄을 누르면 같은 시트로 바꾼다(철회). `replayAvailable("producer")`가 false인 빌드(웹, PostHog 키 없음)는 둘 다 그리지 않는다.
- 루트 `_layout.tsx`는 화면을 `ReplayMask`로 감싸 개인정보 화면(채팅·출하·승인 대기·가입 신청·입금 계좌·로그인·비밀번호·소식방·운영팀 채팅)을 녹화에서 화면째 가린다.
- 작업 기록 `tasks/DEV-588.md`, 주 기록 `packages/analytics/tasks/DEV-588.md`.

## DEV-589 등록 화면 입력 보존·필수 칸 이동
- `lib/formDraft.ts`(저장 규칙은 순수, `scripts/test-producer-form-draft.mjs`): 나갈 때 묻지 않는 등록 화면(`/product-setup`, `/products/[id]/sell`, `/products/manual`)의 저장하지 않은 입력을 `lib/draftStore`(웹 localStorage, 앱 문서 폴더 `form-drafts/` 파일, SecureStore 2KB 한도를 피함)에 `form-draft.<화면>.<상품 id>`로 둔다(입력이 멈추고 0.4초 뒤, 화면이 사라질 때). 다시 열 때 서버 버전이 같으면 되살리고 토스트 ‘저장하지 않은 입력을 되살렸어요.’, 다르면 지운다. 서버에 저장·생성하면 지운다. 판매·가격은 판매 조건만(총 물량은 요청 때만 보내는 지금 동작 그대로). composer는 `beforeRemove`(판매 전 나가며 임시 저장, 판매 중 확인 시트)를 그대로 쓴다. 로그아웃·탈퇴는 `lib/logout.ts` `logOut`으로 초안을 모두 지운다(401은 지우지 않음). composer 나가기 감시는 토큰이 없으면 붙잡지 않는다(`lib/leaveGuard.ts`, 로그인 만료 때 갇힘 방지).
- `lib/FieldFeedback.tsx`: 문맥의 선택 값 `scrollRef`(ScrollView)로 앱(iOS·Android)에서도 첫 오류 칸까지 `measureLayout` → `scrollTo`. 웹은 `scrollIntoView`. 자료·판매 설정·판매·가격·composer가 넘긴다. 작업 기록 `tasks/DEV-589.md`.

## DEV-594 못 읽은 자료 안내
- `lib/sourceBatch.ts` `unreadableMaterials(issues, retryIds, sources)`(순수, `scripts/test-source-processing.mjs`): `processingIssues`를 자료마다 한 줄 `{ source, reason }`(파일, 쉬운 사유)로 묶는다. 다시 읽기 버튼은 줄이 아니라 `readingRetries`(이 실행에서 다시 읽을 항목)가 있을 때만 그린다. 사유는 오류 코드를 크기·분량 / 열 수 없음 / 자료가 바뀜 / 운영팀 확인 / 다시 읽기로 묶고, 한 자료에 여럿이면 농가가 할 일이 있는 사유를 보인다. 목록에 없는 자료(이미 지움)는 뺀다.
- `lib/UnreadableThumb.tsx`: 줄 앞 48px 썸네일. `unreadableThumbSource`(순수) = 쪽이 있거나 옮겨 온 사진이면 작은 사본, 준비 전에 실패한 사진이면 올린 파일(`sourceOriginalImage`, `/content`를 자료 mime으로 다시 감싼 blob), 그 밖은 종류 칸. 작은 사본 실패 → 올린 파일 → 종류 칸.
- composer `reading-blocked` 카드: 줄마다 썸네일·'이 자료 빼기'(`removeUnreadable`: 편집 저장 → 첨부 flush → `api.get`으로 최신 revision → `removeSource` → `load`). '다 못 읽은 부분 다시 읽기'는 `readingRetries`가 있을 때만 그린다. 판매 시작 요청 안내 문구도 같은 갈래. e2e `scripts/e2e/source-unreadable-material.spec.ts`, 전·후 캡처 `docs/design/proposals/DEV-594/`. 작업 기록 `tasks/DEV-594.md`.

## DEV-367 평가 진입 폐기
- FEAT-01 AC-01-34: release 실서버는 시드 계정을 요청·표시하지 않는다. 개발 빌드 또는 명시적 앱 Mock만 목록을 쓴다. 개발 실서버는 카카오 비활성·오류 시, 앱 Mock은 카카오와 함께 보인다.
- 평가 query/storage/buildflag 로직을 제거한다. 저장된 표시를 읽거나 새로 저장하지 않는다. 카카오·아이디 인증과 기존 세션/복귀는 유지한다.

> 구현하는 기능: FEAT-01, FEAT-02, FEAT-03, FEAT-04, FEAT-05, FEAT-12, FEAT-13, FEAT-14, FEAT-15, FEAT-17, FEAT-19 · 지키는 규칙: R-05, R-06, R-15, R-17, R-18, R-19, R-20, R-21, R-22, R-23, R-25, M-01, M-09, M-11, M-12, M-13, M-14, N-01, N-02, N-04, N-06
> 동작·규칙·인수 조건 원본: docs/spec/functional/ (여기에 다시 쓰지 않는다)
> 화면·경로·레이블 원본: docs/spec/ia.md 2장·4장·6장, 화면별 명세·API: docs/spec/screens.md 6장·7장, FEAT ↔ 폴더: docs/spec/tech-design/stack.md 4장

## 역할
생산자 앱(모바일 웹). Expo + Expo Router 웹 출력으로 만들고 Vercel에 정적 배포한다(ADR 0001). 로그인 SCR-19, 가입·대기 SCR-20·21, 정지 안내, 승인 후 화면 SCR-22~30을 맡는다.

## 구조
- `src/app/` — Expo Router 라우트. 파일 하나가 화면 하나다.
- 하단 탭 4개(ia.md 4장): 현황(SCR-22) · 상품(SCR-23) · 채팅(SCR-28) · 설정(SCR-33, DEV-294에서 ‘환경설정’ → ‘설정’). `src/app/(tabs)/_layout.tsx`
- 탭 밖 화면은 루트 Stack에 둔다: 로그인, 가입 신청, 승인 대기, 정지 안내, 소식 올리기, 출하 처리.
- 승인 전 생산자는 SCR-21(승인 대기)만, 정지된 생산자는 정지 안내만, 농가 없는 생산자 계정은 SCR-20만 열린다(ia.md 6장, AC-01-3). 탭 그룹 진입 시 막는 처리는 DEV-3, 서버 검사는 DEV-4(N-06).

| SCR | 화면 | 경로 | 파일 | FEAT |
| --- | --- | --- | --- | --- |
| SCR-19 | 로그인(생산자 테스트 계정만) | `/login` | `src/app/login.tsx` | FEAT-01 |
| SCR-19 하위 | 정지 안내 | `/suspended` | `src/app/suspended.tsx` | FEAT-01 |
| SCR-20 | 가입 신청 | `/apply` | `src/app/apply.tsx` | FEAT-01 |
| SCR-21 | 승인 대기 | `/pending` | `src/app/pending.tsx` | FEAT-01 |
| SCR-22 | 현황(홈) | `/` | `src/app/(tabs)/index.tsx` | FEAT-14 |
| SCR-22a | 원산지 표시제도 안내 | `/origin-notice` | `src/app/origin-notice.tsx` (원산지 칸 도움말 `src/lib/OriginFieldHint.tsx`) | 원산지표시법 제6조 ⑥, DEV-121 |
| SCR-23 | 상품 목록 | `/products` | `src/app/(tabs)/products/index.tsx` | FEAT-04 |
| SCR-24 | AI 상품 초안 | `/products/new` | `src/app/(tabs)/products/new.tsx` | FEAT-03 |
| SCR-23 하위 | 상품 수정(composer) | `/products/:id/detail` | `src/app/(tabs)/products/[id]/detail.tsx` → `src/lib/NewProductComposer.tsx` | FEAT-04, 05 |
| 상품 수정 하위 | 상품 상세 편집(상품만 여는 composer의 ‘상세 고치기’) | `/products/:id/story` | `src/app/(tabs)/products/[id]/story.tsx`(`lib/DetailEditor.tsx`) | FEAT-04 |
| SCR-25 | (없앰) 상품 편집 → redirect | `/products/:id/edit` | `src/app/(tabs)/products/[id]/edit.tsx`(→ `/detail`) | FEAT-04 |
| SCR-26 | (없앰) 예약 기간·가격 → redirect | `/products/:id/stages` | `src/app/(tabs)/products/[id]/stages.tsx`(→ `/detail?terms=1`) | FEAT-05 |
| SCR-27 | 소식 올리기 | `/broadcast/new` | `src/app/broadcast/new.tsx` | FEAT-12, 15 |
| SCR-28 | 채팅 목록 | `/chats` | `src/app/(tabs)/chats/index.tsx` | FEAT-12, 13 |
| SCR-28 하위 | 소비자별 채팅 | `/chats/:consumerId` | `src/app/(tabs)/chats/[consumerId].tsx` | FEAT-13 |
| SCR-29 | 출하 처리 | `/ship` | `src/app/ship.tsx` | FEAT-17 |
| SCR-30 | 농가 프로필·링크 | `/farm` | `src/app/(tabs)/farm/index.tsx` | FEAT-02, 19 |
| SCR-30 하위 | 프로필 항목 고치기 | `/farm/edit/:field` | `src/app/(tabs)/farm/edit/[field].tsx` | FEAT-02 |

| SCR-33 | 설정 | `/settings` | `src/app/(tabs)/settings.tsx` | FEAT-02, 13 |
| SCR-28 하위 | 농가 소식방 | `/news/:farmId` | `src/app/news/[farmId].tsx` | FEAT-12 |

## 계약
- 공용 컴포넌트·토큰은 `@farmclub/ui`(packages/ui), 서버 호출은 `@farmclub/api`(packages/api)만 쓴다.
- 서버 주소는 `EXPO_PUBLIC_API_URL`(packages/api spec).
- 환경설정 → 농가 프로필에서 복사하는 링크는 서버의 `/s/farms/<id>`다(ADR 0006). 소비자 앱 주소를 직접 복사하지 않는다.
- 설정과 농가 프로필의 소비자 화면 버튼은 같은 링크 도우미로 `EXPO_PUBLIC_CONSUMER_URL`의 `/farms/<id>`를 연다(DEV-370, AC-02-3).
- I1 로그인은 생산자 테스트 계정 선택(`GET /api/auth/test-accounts?app=producer`, `POST /api/auth/test-login`의 `app: producer`, ADR 0009·0010). 시드 생산자는 승인·확인 중·반려·정지·농가 없음 5명(tech-design 시드 데이터). 소비자 계정은 이 앱에 로그인하지 않고, 403 `WRONG_APP`이면 토큰을 지우고 로그인으로. 가입 신청(SCR-20)이 생산자 계정 만들기를 겸한다. 카카오 리다이렉트 `/auth/kakao`는 I2.
- 출하 처리(SCR-29)는 주문을 여러 건 골라 ‘n건 선택 · 출하 처리’(DEV-294) → 주문마다 `POST /api/orders/{orderId}/ship`(`carrier`, `trackingNumber`)을 반복한다(새 일괄 API 없음). 생산자는 배송 완료로 바꾸지 못한다(R-19). 자연어 입력은 I2.
- 화면 모양·크기·문구는 Figma v6/UI 1.6이 기준이다(목록 줄 최소 56). DEV-294부터 현황·배송 현황과 생산자 문구는 Figma 검토본 `TEN0IqovZJenoRqSIma3wL`(기준표, 1:62, 1:74, 11:133)을 따르고, 크기는 숫자 대신 `tokens.*`를 써서 토큰 개편(DEV-293)을 따라간다.
- 쓰는 API는 screens.md 7.2.

## 구현 결정 이력 (현재 화면은 DEV-51 절 우선)
| 날짜 | 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-10-07 | 라우트는 `src/app/`, 탭 화면은 `(tabs)` 그룹(상품 탭은 Stack). 로그인·가입·대기·소식 올리기·출하 처리는 탭 밖 루트 Stack | ia.md 2장 경로와 4장 탭 구성을 함께 지킴 | — |
| 2026-10-07 | 웹 출력은 `web.output: "single"`(SPA). Vercel rewrite는 DEV-8 | 정적 호스팅, 동적 경로 | — |
| 2026-10-07 | Expo는 SDK마다 바뀌므로 docs.expo.dev의 버전별 문서를 확인하고, 패키지는 반드시 `npx expo install`로 추가한다 | create-expo-app이 만든 AGENTS.md 규칙을 루트 AGENTS.md 하나로 합치며 옮김 | — |
| 2026-10-07 | DEV-12의 화면은 `Placeholder`로 "SCR-xx 화면 이름 · FEAT-xx"만 보여준다. 승인 전 잠금은 아직 없음 | 뼈대 이슈, 기능은 DEV-3·DEV-4 | AC-01-3 |
| 2026-10-07 | SCR-27 레이블을 ‘소식 올리기’로, SCR-29는 상태 변경 + 송장(자연어 I2), 로그인은 테스트 계정 | P22 결정(SWPP-26) | AC-17-2, AC-17-4 |
| 2026-10-07 | 로그인을 SCR-19(생산자 계정만)로, `/suspended`·`/questions/:escalationId`·`/farm/edit/:field` 하위 화면, 현황의 출하 처리 버튼 대신 할 일, 여러 건 출하와 택배사 | SWPP-81(screens.md 1.1, ADR 0010) | AC-01-3, AC-01-6, AC-17-2 |
| 2026-11-17 | 가입 신청(SCR-20) 연락처 칸은 처음 신청일 때 계정 `phone`(카카오 동의 전화번호, 서버가 010-0000-0000 꼴로 저장)으로 미리 채운다. 칸이 비어 있을 때만 채우고 반려 뒤 재신청은 이전 신청 값을 쓴다. 대표자 이름은 카카오에서 받지 않으므로 채우지 않는다 | FEAT-01 I2, DEV-78 | AC-01-16 |


## DEV-3 로컬 이식 결정 (2026-10-07)

ZIP의 SCR-19~30과 상태별 진입 제어, 질문함·농가 하위 경로를 이식했다. 루트 npm run dev로 Mock 로컬 실행하며 소비자 링크는 로컬 주소를 따른다.

기존 구현 결정 표의 DEV-12 뼈대 설명은 과거 기록이며 현재 구현은 이 절을 따른다.


DEV-3: 현황·농가 소식 FAB은 /broadcast를 연다. 본인 farmId의 NewsRoom에 모든 답장을 표시하며 입력은 전체 방송이다. /broadcast/new는 첨부·공개 범위 작성용으로 유지한다.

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
OwnNewsRoom을 채팅 탭 본문에 유지하고 비활성 때 polling을 끈다. 기본 news, 품목 접힘. 현황은 전체 cursor 주문 건수 및 대표 상품 판매량(DEV-300부터 옵션별 박스, kg은 보조)을 분리한다. ship의 RESERVED 탭은 PREPARING 탭과 같은 체크 고르기로 수확 시작(`lib/HarvestStart.tsx` 확인 시트 → `orders.harvestOrders`)을 하고, PREPARING은 송장/출하를 한다(DEV-361). 예약 탭 고르기는 뺀 주문 id(`unpicked`)만 들고 있어 기본이 전체 선택이고 새로 승인된 예약도 골라진 채로 보인다. 시트 멱등 키는 시트를 열 때 새로 만들고 같은 시트의 재시도는 같은 키. 예약 기간 화면(`stages.tsx`)에는 수확 칸이 없다(DEV-231의 기간 단위 수확·`?stage=` 스크롤 삭제). DEV-361 PR C부터 `stages.tsx`는 redirect 파일이다.


## I2 생산자 오류 복구 (DEV-29/34/38)

SCR-24는 초안·상품 생성 요청을 하나씩 수행하고 빈 문자열·빈 배열을 확인 필요로 취급한다. SCR-25는 원산지·보관 필수값도 현재 폼에서 검사했다(DEV-361 PR C부터는 상품 수정 composer의 ‘상품에 반영’이 누를 때 상품명·원산지·품종명·보관 방법을 검사하고, 판매 전 상품은 SCR-24b가 서버 `missing_fields`로 안내한다). SCR-30은 Web Share 취소와 실패를 구분하고 실패 시 기존 복사 경로를 사용한다. SCR-29는 출하 중 확인/선택을 잠그고 기존 데이터가 있어도 갱신 오류와 재시도를 표시한다. 농가 조회/수정 응답의 shareUrl은 실제 서버 공유 페이지의 절대 주소다. 나머지 서버 계약 변경 없음.

## DEV-56/57/58 integration

Current contract: docs/spec/source-integration.md, AC-SRC-1~10. SourceWorkspace used the sourceAnalysis client and shared ModuleStory renderer (deleted in DEV-361 PR C; the composer `NewProductComposer` is the only source screen, and the helpers it used moved to `lib/sourceBatch.ts`). Product moduleDetail is separate from legacy detailContent. OpenRouter Gemini and persistent budget accounting are source-analysis-only.

## DEV-58 초기 입력 보존

세션 확인이 완료된 뒤에 Tabs를 표시한다(DEV-578부터: 이 토큰으로 마지막에 확인한 사용자가 있으면 그 값으로 바로 표시, 아래 DEV-578 절). 사용자 식별 전 입력 화면을 열면 userId key 변경으로 화면이 다시 만들어져 초기 문구가 사라질 수 있다. 기존 사용자 변경 시 상태 초기화는 유지한다(AC-03-3, AC-SRC-5).

DEV-58 현재 계약: 개인정보는 업로드 전에 직접 제거한다. 새 자료는 가림 승인 대기 없이 기본 OCR/Gemini 문자 인식으로 분석하며, 비공개 원본/버전과 기존 가림본 보존을 유지한다. 상품사진 원본은 분석하지 않고 설명만 분류한다. 저장·상품 적용·공개 계약은 유지한다.

DEV-58 자료 작업 UI: 공용 토큰의 20px 좌우 여백·16px 카드·64px 썸네일·최소48px 터치를 따른다. 작업 중 탭 위 스피너와 “분석 중이에요”를 표시하고 과거 개인정보 승인 대기 작업은 취소 후 재분석을 안내한다. 업로드 직후 이미지는 로컬 object URL, 전처리 후 이미지/PDF는 인증된 가림 첫 쪽으로 표시한다. TXT·준비 전 PDF·미리보기 실패는 파일 형식 타일을 사용한다. 로컬 URL은 삭제/작업 전환/화면 종료 시 해제한다. 연결·삭제·추가 시각 설정과 문구 입력은 펼쳐보기에 보존하며 기존 저장/적용 계약은 유지한다.

DEV-58 새 상품 진입: /products/new에서 새 비공개 상품과 연결된 자료 작업을 만들고 업로드 화면으로 바로 이동한다. 이전 문구/직접 입력은 /products/manual에 유지한다. 상품 생성 응답이 확인된 경우 같은 상품·작업 멱등 키로 재시도하며 불확실하면 상품 목록 확인을 안내한다. (DEV-184부터) 새 상품은 두 장이다. ① `composer=1` 채우기(`NewProductComposer`: 구매자 상품 페이지 모양, 빈 칸만 점선, 하단 AI 시트) → '다음: 판매·가격'에서 판매 전(DRAFT/REJECTED) 상품은 확인 없이 상세 반영 → ② `/products/:id/sell`(옵션·받는 시기·가격·배송비·물량 → 구매자 화면 미리보기 → 판매 시작 요청, 운영자 승인 대기). 그 밖의 상태는 확인 후 상품 편집(SCR-25)이었다(DEV-361 PR C부터 아래 ‘상품 수정 = composer 한 화면’ 절). 그 밖의 자료 작업은 기존 `SourceWorkspace`였고 DEV-361 PR C에서 지웠다(`/products/source-analysis`는 늘 composer). Mock 전용 환경은 자료 API가 없어 새 상품은 manual을 사용한다.
DEV-84 자료 분석이 꺼진 환경의 복구 경로(운영은 DEV-90에서 활성화): 진입 시 `GET /api/source-analysis/config`의 `enabled`를 먼저 본다. false면 `/products/new` → `/products/manual`, 판매페이지 수정(`ProductPageEditor`) → 기존 `DetailEditor`. DEV-361 PR C부터 `ProductPageEditor`는 지웠고, 상품 수정은 상품만 여는 composer, 상세는 그 화면의 ‘상세 고치기’ → `/products/:id/story`(`DetailEditor`)다. 조회 실패는 오류와 다시 시도로 두고 다른 경로로 추측해 보내지 않는다(404는 상품 없음과 구분되지 않아 신호로 쓰지 않음).
상품 목록의 별도 자료로 상세 만들기 버튼은 제거하며 새 상품 버튼을 단일 신규 진입으로 사용한다. 기존 상품의 저장 작업 편집 진입은 DEV-361 PR C에서 2탭 화면과 함께 없앴다(상품 하나에 묶이지 않은 작업은 composer가 상품 목록으로 안내).

### 상품별 판매페이지 수정 (DEV-58, 2026-10-17)
- (DEV-361 PR C에서 이 편집기(`ProductPageEditor`)를 지웠다. 이 절은 기록이다.) (DEV-346부터 `판매페이지 수정`은 composer로 연다. 이 절의 비공개 수정본 편집기는 composer로 옮기지 못한 페이지·예전 앱·자료 분석이 꺼진 서버의 대체 경로였다. 동작은 `docs/spec/source-integration.md` 'DEV-346' 절.)
- 상품 목록의 `판매페이지 수정`은 해당 상품의 비공개 수정본을 연다. 없으면 현재 `moduleDetail` 또는 `detailContent`를 사진 URI/문구 그대로 보존하여 시작한다. 원본 자료가 없어도 수정할 수 있다.
- `수정본 저장`은 공개 내용을 변경하지 않는다. `상품에 반영` 확인 후에만 상품 상세가 변경된다. 판매 중인 상품은 구매자 페이지에 즉시 반영되며, 초안/심사 상태는 바꾸지 않는다.
- 상품 버전이 바뀌면 적용을 거절한다. 수정본을 자동 폐기하지 않고, 사용자가 명시적으로 현재 상품 불러오기를 선택해야 폐기한다. 저장하지 않은 입력에는 이탈 확인을 표시한다.
- 새 상품은 상품+연결 자료 작업을 한 트랜잭션으로 생성한다. 멱등 키 재시도로 응답 유실 시 중복 생성하지 않는다.
- API: POST `/api/source-analysis/product-workspaces` (선택 productId), PUT `/{productId}` (version/snapshot), POST `/{productId}/apply` (version). 초기화는 POST의 discardChanges/version으로 명시한다. 승인 농가 소유권·상품/수정본 버전·사진 소유 참조를 검증한다.
- 생산자 4탭은 유지한다. 공통 좌우20px/카드16px/카드반경16px/터치48px 규격을 사용한다. AI 채팅 기능은 이번 변경 범위에서 제외한다.


### 판매페이지 수정 = composer (DEV-346, 구현 결정)
- `/products/:id/detail`은 `productWorkspace.open(..., composer: true)` 응답이 `composer: true`일 때 `/products/source-analysis?batchId=…&composer=1`로 바꿔 연다(`notice=replaced|replaced-ai`는 한 번 보이고 지움, `terms=1`은 넘김). `composer: false`·예전 서버(400)·자료 분석 꺼짐·Mock은 DEV-361 PR C부터 상품만 여는 composer(`<NewProductComposer productId>`, 예전 `ProductPageEditor`). `composerBlocked: LEGACY_REVISION`이면 '그 수정 버리고 열기'(새 멱등 키로 `open(discardChanges, version)`)·'상품만 열기'. 서버 오류(`ApiError`)면 '다시 열기'·'상품만 열기', 연결 실패면 '다시 열기'만.
- (DEV-361 PR C에서 바뀜) 판매 중·승인 대기·종료 상품의 칸 잠금·상품 편집으로 가는 시트·상세만 반영 뒤 SCR-25는 지웠다. 아래 ‘상품 수정 = composer 한 화면’ 절.
- 사진 주소: `sourcePhotoUrl`/`productPhotoUrl`(`lib/sourcePhoto.ts`) — 올린 사진은 `sourcePageImage`, 옮겨 온 사진은 주소 그대로(`/api/source-media/`는 생산자 인증 주소). 카드 썸네일(`CardPhoto`)도 같은 규칙.
- 409 `PAGE_CHANGED`면 오류 줄에 '다시 열기'. '이미 반영한 초안' 세션 기억(DEV-184)은 그대로 둔다.

### 상품 수정 = composer 한 화면 (DEV-361 PR C, 구현 결정)
화면 서술·문구는 `docs/spec/screens.md` ‘상품 수정’ 절, 결정 C-1~C-19는 `tasks/DEV-361.md` PR C 절.

- ‘내용 추가’ 칩의 스크롤과 강조는 `PageCanvas`가 실제 입력 칸의 ref를 기준으로 처리한다. 선택과 임시 강조는 편집기 로컬 상태다(DEV-372, AC-SRC-11).
- `NewProductComposer`는 두 방식이다. batch composer(`/products/source-analysis?batchId&composer=1`)와 상품만 여는 composer(`productId` prop, `detail.tsx`가 Mock·자료 분석 꺼짐·`composer: false`·예전 서버 400·사용자가 고른 ‘상품만 열기’에서 렌더). 상품만 여는 composer는 batch가 없어 AI 버튼·사진·자료 시트를 숨기고, 상세는 `ModuleStory`/`DetailStory`로 읽기 전용 + ‘상세 고치기’ → `/products/:id/story`, 대표사진은 `pickMedia`로 상품 `photos` 맨 앞(잘라 내지 않음. 대표사진 포함 10장을 넘으면 사진 줄 안내와 ‘상품에 반영’·‘다음’ 강조로 생산자가 뺄 사진을 고른다, 서버도 400). 사진 상한 셈(`photoOver`)은 서버 `apply_draft`와 같다: batch는 처음 연 뒤 새로 고른 대표사진이 지금 사진에 없을 때만 한 장 더(이미 반영한 올린 대표사진은 판매 전·판매 중 모두 서버가 다시 넣지 않음, `cover_applied`), 넘는 장수만큼 ‘N장을 빼 주세요’.
- 판매 전 판단은 `lib/productGroups.ts` `isPreSale` 하나(composer 자체 판정 삭제). 구매자에게 보이는 상품은 composer 안 `isLive`(판매 중·승인 대기), 그 밖(CLOSED)은 읽기 전용.
- 구매자에게 보이는 상품의 상품 칸·판매 조건은 서버 상품 초안(PR B)에 둔다. `draftMode`: `draft`(초안 API 있음, Mock 포함) / `direct`(`productDraft` 조회가 404이거나 400 `fields.productId` — 초안 API가 없는 서버). `direct`는 ‘임시 저장’을 숨기고 ‘상품에 반영’이 `catalog.update`(바뀐 칸만) → `catalog.putStages`(기간이 바뀐 경우)를 차례로 부른다. 서버는 바꾸지 않았다.
- 초안 본문(`draftBody`)은 상품과 다른 칸만 보내고, ‘상품에 반영 (N)’의 N은 `changedKeys`(상품 칸·판매 조건 칸) + 판매페이지 1(저장 안 한 상세 수정, 처음 연 뒤 새로 저장한 판매페이지 초안, 바꾼 대표사진). 다시 열면 `withDraft`로 초안 값을 상품 값에 덮어 화면 값으로 쓴다. 반영 확인 시트 표는 앱이 `diffRows`(화면 값 ↔ 지금 상품, 바뀐 칸 하나에 한 줄)로 만들고 못 만든 묶음만 서버 `changes`로 채운다(PM 11/18, 예전: `draft`면 서버 `changes`, `direct`면 화면에서 만든 `localChanges`.
- `apply-all`의 `page`는 이 화면이 아직 반영하지 않은 최신 판매페이지 초안(`pendingPage`)이 있을 때만. 반영 뒤 ‘이미 반영한 초안’ 세션 기억(DEV-184)에 그 초안을 적는다.
- 상품 다시 읽기(`reloadProduct`)는 합친 편집기면 workspace를 먼저 열고(`productWorkspace.open`) 상품 초안을 그 뒤에 읽는다. 여는 요청이 workspace 버전을 올릴 수 있어서다(판매 시작 요청·승인·칸만 반영 뒤 상품 버전이 기준과 다름, 카드는 `/detail`을 거치지 않고 composer를 바로 연다). 고친 칸이 있으면(`force` 아님) 화면 값은 두고 `draftView`·`conflicts`만 바꾼다. 409 `VERSION_MISMATCH`도 같은 방식으로 한 번 다시 읽어 다음 저장·반영이 지금 버전을 보낸다. 서버 `base_product_version`은 칸만 반영할 때 맞추지 않는다(다음 open이 버전을 올려도 앱이 그 뒤에 읽음). DEV-576.
- 판매 조건 편집부는 `lib/SalesTermsEditor.tsx`(`Terms` 모델, `termsFrom`·`termsKey`·`termsStages`·`checkTerms`, `SalesTermsEditor` `mode="new"|"live"`, 읽기 요약 `TermsSummary`, 단계 표시 `PreSaleSteps`)로 빼서 `/sell`과 composer 판매 조건 시트가 같이 쓴다. `mode="live"`는 예약 있는 기간의 날짜 고정·삭제 불가·확보 박스(예전 `stages.tsx`), 받는 시기 변경 R-21 안내. 총 물량·한 주문 최대는 `/sell`에만 둔다.
- 위쪽 줄(판매 전 단계 표시, 판매 종료 안내)은 공용 `lib/CollapsingTop.tsx`(`useCollapsingTop`·`CollapsingTop`·`CollapsingFrame`·`CollapsingSpacer`)로 composer와 `/sell`에 같은 동작을 준다: `packages/ui` `Scroll`의 `onScroll(y)`로 방향을 보고 아래로 6px 넘게 움직이면 숨김, 위로 6px 넘게 또는 맨 위(4px 이하)면 보임. 180ms 투명도·위로 밀기(동작 줄이기면 0ms, `reduceMotionChanged` 구독), 내용이 지나가면 아래쪽 그림자, 숨었을 때만 눌림을 뒤로 넘김. 틀(`CollapsingFrame`)이 `overflow: hidden`이라 줄이 머리 위로 겹쳐 올라가지 않는다. 내용 맨 위에 줄 높이만큼 자리(`CollapsingSpacer`). PM 11/18, DEV-361 C-32.
- 예전 `SourceWorkspace`에서 composer가 쓰던 도우미(`panel`·`ACTIVE`·`states`·`canEditBatch`)는 `lib/sourceBatch.ts`로 옮겼다. `PageCanvas`·`SourceDetailsEditor`·`DetailEditor`는 남긴다.
- `edit.tsx`·`stages.tsx`는 `<Redirect>`만 남긴다(`/edit` → `/detail`, `/stages` → `/detail?terms=1`). composer는 `terms=1`을 한 번만 처리하고 `setParams`로 지운다(판매 전이면 `/sell?from=composer`로 push). 몇 주 뒤 지울지는 후속.
- 필수 칸(PM 11/18): 버튼은 저장 중·상태 때문일 때만 끈다. 누르면 `ApiError(400, fields)` 모양으로 오류를 만들어 `FieldFeedbackContext`가 첫 칸으로 스크롤·강조한다. `FieldFeedback`에 `outline`(기본 true)을 더해 글 칸(`FillInput`)은 바깥 상자 없이 자기 빨간 테두리만 쓴다.
- 진입 링크를 `/detail`로 바꿨다: 상품 카드(탭·‘상품 수정’), `manual.tsx`(만든 뒤 replace), `OwnNewsRoom` 상품 줄, `DetailEditor` 뒤로 대체 경로·‘판매페이지 화면에서 상세 편집’.

### DEV-58 통합 편집
AC-SRC-11: review.editorFields 자동 채움 제안, PUT /batches/:bid/editor 원자 저장. 자동 제안은 UNREVIEWED/EXTRACTED로 보존하며 개별 확정 없이 유효한 ON 항목만 previewModules에 포함한다. 기존 API와 저장 데이터는 유지한다. OFF 내용은 복원 가능하며 오래된 OFF 근거는 공개 검증에서 제외한다. UI는 자료/상세 편집 2탭, 카드별 스위치/직접 편집/접히는 원문(2탭 화면은 DEV-184에서 새 상품 composer로 대체되고 DEV-361 PR C에서 지움).

- DEV-58 상세 편집 스위치: 공통 SectionSwitch의 눈/눈 감김 아이콘, 44px 터치 영역. switch 역할과 checked/disabled 상태, 웹 Space/Enter 조작을 유지한다.

- DEV-58: see docs/spec/source-editor.md for the approved two-box input, description-only placement, and in-page editor contract. Source assets retain their existing role flag; description revisions are independent of image revisions.

- DEV-58 편집 조작: 텍스트 카드 본문 클릭 편집/×·설명 inline 저장, 점선 사진 추가 칸, 눈 아이콘만 제공(별도 접기 제거). 설명 저장 완료 후 최신 batch 버전으로 분석을 시작한다. 별도 접힘 상태 없이 섹션 hiddenSectionIds와 항목 enabled를 사용한다. 상세 계약은 docs/spec/source-editor.md.

- DEV-58 / AC-SRC-11: 큰 섹션 숨김은 `hiddenSectionIds` JSON 목록으로 저장하고 하위 항목의 `enabled`와 분리한다. 미리보기/공개 및 활성 근거 검증은 두 상태를 함께 적용한다. 기존 저장본은 빈 목록 기본값. UI는 큰 제목 줄 오른쪽 눈, 항목/사진 우측 상단 ×와 제자리 편집 복원, 연한 placeholder. 상세 계약은 docs/spec/source-editor.md.

- DEV-58 / AC-SRC-11: 빈 항목은 연한 동일 placeholder로 항상 편집 가능하며 입력/사진 추가 시 활성화한다. 항목 추가 메뉴 제거, 공백을 포함한 빈 내용은 공개에서 제외. 빈 섹션 제목 흐림, 눈은 수동 숨김 상태 유지.

- DEV-58: 상품명/소개 문구는 편집·미리보기·공개에서 같은 중앙 정렬/글꼴 스타일을 사용하며 오른쪽 조작부에 의해 중심이 이동하지 않는다. 나머지 본문 정렬은 기존 디자인 유지. 사진 추가 제안 버튼/목록 제거; 수동 사진 추가는 유지.

- DEV-58 / AC-SRC-11 기본 정보: 대상별 basicInfo(variety/size/expectedBrix)를 JSON에 보관하며 PUT /source-analysis/batches/:bid/basic-info로 버전 검사 후 저장한다. 기존 상품은 품종·info.size·예상 당도만 초기값으로 복사한다. 새 분석에는 품종 필수, 나머지는 선택. 직접 확정한 상세 문구/삭제 > 기본 정보 > 추출 제안 우선순위. 기존 작업 열람과 직접 편집은 허용하고 공개 상품은 명시적 반영 전 변경하지 않는다. 입력 blur 및 분석 전 flush, 실패 시 입력 보존. 편집에 빈 내용 구매자 비노출 안내를 표시한다.

- DEV-58 / AC-SRC-11: 자료 텍스트는 첨부 카드 안에서 생성·수정하고 blur/분석 전 저장한다. 대표사진은 대상별 representativeAssetId와 비공개 스냅샷에 저장하며 첫 성공 상품사진 자동 선택/별 지정/삭제 시 다음 사진 대체를 지원한다. 분석 및 공개 반영 시 유효한 상품사진 필수. product workspace는 representativeUri를 저장하며 기존 상품 대표를 초기값으로 사용한다. 대표 커버는 숨긴 섹션과 독립적이며 공개 반영 시 product.photos 첫 사진과 동기화한다. 공용 Photo는 /api/source-media 상대 경로를 API 주소로 해석한다.

DEV-58 PR113 최종 리뷰: 상품 편집 snapshot은 대표 URI/null을 명시하며 연속 대표 지정·사진 배치는 함수형 상태 갱신으로 모두 유지한다. 중간 PageSnapshot 형태의 런타임 호환 분기는 제공하지 않는다.

## DEV-74 카카오 로그인 (SCR-19 · `/auth/kakao`)

카카오 설정(`enabled`, `clientId`, `redirectPath`)은 서버 `GET /api/auth/kakao/config`에서 받는다. 카카오 버튼 → `lib/kakao.ts`가 `state` 일회용 값을 sessionStorage(`farmclub-producer:kakao-return`)에 두고 인가 화면으로 보낸다 → `/auth/kakao`가 `state`를 대조해 `POST /api/auth/kakao`(`app: producer`) → `refresh()`. 갈 화면은 세션 관문(`homeFor`)이 농가 상태로 정한다(없음 → `/apply`, 확인 중·반려 → `/pending`, 승인 → `/`, 정지 → `/suspended`). 비로그인 관문은 `/login`과 `/auth/kakao`만 연다. 실서버에서 카카오가 켜져 있으면 테스트 계정 목록을 숨기고, Mock은 상태별 시연 계정 때문에 함께 둔다. 생산자는 소비자 온보딩을 거치지 않는다(가입 신청이 대표자 이름·연락처를 받음).

DEV-108: 관문은 `lib/gate.ts`의 `homeFor`. 로그인된 사용자는 농가 상태와 상관없이 `/login`·`/auth/kakao`에 머물지 않는다. `/auth/kakao`는 로그인 뒤 `homeFor(user).home`으로 직접 `router.replace`하고(관문과 같은 목적지), `state`가 없거나 달라도 토큰이 있으면(새로고침) `refresh()` 뒤 같은 곳으로 간다. 로그인+사용자 조회는 15초 제한, 넘으면 오류와 ‘다시 로그인’. 화면은 가운데 `ActivityIndicator` + ‘카카오 로그인 중이에요’ 한 줄.


## DEV-92 첨부 전 수동 입력 저장 순서

(DEV-361 PR C에서 SourceWorkspace를 지웠다. 이 문단은 기록이다.) SourceWorkspace가 SourceBasicInfo의 flush를 SourceAttachments에 주입한다. 새 파일 및 새 텍스트 업로드는 기본 정보 저장(진행 중 blur 및 마지막 입력 포함)을 기다린 뒤 최신 batch.version을 조회한다. 저장 실패 시 업로드를 보내지 않고 파일/텍스트와 수동 입력을 보존해 명시적 재시도를 허용한다. 직접 편집 > 기본 정보 > AI 제안 우선순위와 다른 편집자 충돌 보호는 유지한다(AC-SRC-1/5/11).


## DEV-179 구현 결정 (2026-11-02)
FEAT-04/07/08/09/17 · AC-SRC-2/3/5/9/11 · AC-09-8. 제품 계약은 source-editor.md DEV-179 참조.
- Composer의 단일 basicInfo 훅을 화면과 AI 시트 footer가 공유한다. 품종은 footer에서 입력하며 저장/flush 구현을 중복하지 않는다. 시작 오류는 별도 상태로 footer/시작 버튼 옆에 둔다.
- PageCanvas의 preview는 같은 현재 modules/hiddenSectionIds를 공용 ModuleStory에 전달한다. 상단 고정 토글은 탐색이나 저장을 발생시키지 않는다. SourceDetailsEditor의 상태를 유지한다.
- SourceRunProgress는 현재 run item의 단계/상태와 가용 페이지 수만 사용한다. OCR 실패는 ocrFailedPageNumbers, 청크 실패는 chunkFailedPageNumbers를 별도 안내하며 재시도 확인은 새 작업 성공 후 초기화한다.
- 제외 모달 확인은 userId·batchId·targetId·refinementVersion으로 localStorage에 보존하며 저장소 불가 시 모듈 메모리로 대체한다. 확인 버튼을 눌러야 기록한다.
- 입금 확인은 기존 Sheet/서버 API를 사용하며 주문 총액은 기존 ProducerOrder.totalAmount를 표시한다. SHIPPED 송장 수정은 기존 시트에 현재 값을 불러와 orders.updateTracking으로 저장한다. trackingVersion과 동일 본문 재시도의 멱등 키를 유지하고 서버 감사 이력은 UI에서 표시하지 않는다(AC-17-9). Figma DEV-185.

- DEV-179 리뷰 보완: AI 시작은 자료 0개일 때만 자료 부족 사유로 비활성화한다(기존 busy/active 보호 유지). 구매자 preview subName/brix 슬롯은 undefined로 넘겨 ProductPageBody/BrixReading을 사용하고, run 진행은 시트 또는 본문 한 곳에만 렌더한다. 제외 확인은 사용자·batch·target별 마지막 버전을 덮어쓰고 커밋된 구 sessionStorage `farmclub-producer:excluded-seen:${batchId}:${version}`만 로그인 사용자 확인 후 한 번 읽고 제거한다. 사용자 정보가 없으면 이관하지 않는다.

- DEV-179 최종 리뷰 보완: Composer의 BasicInfo 래퍼는 batch 로딩 전후 유지하고 key는 URL batchId를 사용한다. 공용 기본 정보 훅은 null batch에서 빈 입력/저장 없음으로 시작해 로드 후 입력을 동기화한다. 로드로 Screen 하위 트리를 remount하지 않는다(AC-SRC-11).

- DEV-179 데모 후속: `sourceFeedback.ts`가 Composer의 representativePhoto 사유 매핑과 재조회 가능 여부(입력 검증 400만 숨김, 409·네트워크·서버 오류는 유지)를 공용으로 처리한다. Workspace 적용 거절 사유는 별도 applyError로 적용 확인 패널에만 한 번 표시한다. DEV-287부터 재시도 확인 UI는 단일 버튼으로 대체한다. 분석 중 상세 영역은 실제 진행 패널만 사용하고 중복 Skeleton은 두지 않는다(최초 상품 로딩 Skeleton은 유지).

## DEV-33 EAS 네이티브 빌드 (ADR 0013)

- 식별자 `kr.farmclub.producer`, 스킴 `farmclub-producer`, 설치 이름(`expo.name`) `farmclub 농가`(DEV-377), 복귀 주소 `https://farm.farmclub.kr/auth/kakao`(서버 값 그대로). 설정·흐름은 소비자 앱과 같다(`apps/consumer/spec.md` DEV-33 절). `lib/kakao.ts`(웹)는 state만 sessionStorage, `lib/kakao.native.ts`는 메모리. 복귀 화면은 농가 상태별 첫 화면으로 간다(DEV-108과 같음).
- DEV-435: iPad 미지원, 막은 Android 권한·iOS 아이콘 규칙은 소비자 앱과 같다(`apps/consumer/spec.md` DEV-33 절).
- DEV-497: Sentry 플러그인·`SENTRY_DISABLE_AUTO_UPLOAD`·`startCrashReporting("producer")`도 소비자 앱과 같다(`apps/consumer/spec.md` DEV-33 절).
- 사진·영상: 웹 `lib/pick.ts`(`<input type="file">`, 600px 축소), 앱 `lib/pick.native.ts`(`expo-image-picker`, quality 0.8, `{uri,name,type}` 업로드). 원본 자료 첨부 `lib/sourceFiles.native.ts`는 사진만(PDF·텍스트는 웹 전용).
- `beforeunload` 경고(상세 편집·상품 페이지·원본 작업실)는 웹에서만 건다. 복사는 `expo-clipboard`.

## DEV-237 HE source recovery
SourceAttachments reports whether a new text card contains non-whitespace input separately from general unsaved edits. Composer/workspace start eligibility includes this signal and keeps the existing flush-before-start transaction order. Composer renders action errors beside the collapsed footer and inside the expanded sheet; initial load errors without a batch remain in the page. No API or persistence change.

## 도움말 투어 앱 표시 (DEV-206, 2026-11-05)
- `Tour.tsx`의 겹치기 레이어는 웹 `position: fixed`, 앱 `position: absolute`(앱 루트 기준). 앱에는 fixed가 없어 relative로 처리되면 본문을 민다.
- 앱 카드 위치는 `useSafeAreaInsets` 위·아래 인셋 안쪽. 웹은 인셋 0.
- 대상 위치 측정은 웹 DOM 전용이다. 앱은 대상 단계를 곧바로 가운데 카드 + '다음'으로 보여 주고, 단계 설명을 그대로 쓴다(`docs/spec/screens.md` "공통: 도움말" 앱 줄).

DEV-287: 상품 편집은 최종 구매자 배치에서 제자리 수정하며, 입력 영역은 항상 주황색 면/테두리로 표시한다. 미리보기·AI 초안·가이드 아이콘에 문구를 표시한다. summary 저장 필드는 상품 소개에 묶어 표시하고 별도 추가 버튼을 두지 않는다. 대표사진 버튼은 사진 선택기를 열고 준비된 사진 없이는 다음으로 이동하지 않는다. 분석하지 않은 사진도 수동 초안을 반영한다. 측정 당도 한 칸으로 입력하고 기존 두 API 값은 수정/삭제 시 동기화한다. 품종은 AI 초안과 같은 상태를 쓴다. 앱 내 뒤로 가기는 저장 성공 후 토스트와 함께 이동하고 실패하면 입력을 유지한다. 재시도 비용 체크박스는 제거하고 3초 클릭 제한과 서버 실행/멱등성 보호를 유지한다.


### DEV-289
인용 답장과 서버 기준 10분 직접 응대 계약은 FEAT-12·13 DEV-289 절을 따른다. 전체 AI 설정의 다른 정책 필드는 보존하고 폴링은 설정 버전을 역행시키지 않는다. 주문 문의 접수의 별도 직접 응대는 일반 타이머와 구분한다.

## DEV-294 생산자 화면 개편 (2026-11-09)

Figma 검토본(PM 11/09 승인)대로 현황·배송 현황·투어·문구를 고쳤다. 동작·API 계약은 바꾸지 않았다. 화면 서술은 screens.md SCR-22·29·도움말 절.
- 크기는 `tokens.*`(gutter·listRowProducer·touchTarget·heading 등)로 쓴다. 토큰에 아직 없는 기준표 값(작은 버튼 32, 썸네일 48, 진행 막대 6, accent 옅은 배경 `#FDECE2`)만 숫자로 둔다. 작은 버튼·칩은 hitSlop으로 누르는 영역 48.
- 현황(`(tabs)/index.tsx`): 화면 안 머리(기존 `BrandLogo` 아이콘형 + 제목 ‘현황’(title) + `HelpButton`, 높이 56·세로 가운데, 아래 ‘농가명 · 날짜’). 로고는 PM 11/09 결정으로 유지한다. 할 일 줄은 화면 안 `TodoRow`(56, 오른쪽 accent 건수·‘필수’ 태그·chevron). ‘답하지 않은 문의’는 대시보드 `todo.openQuestions` → `/chats?view=private`. 물량 줄은 DEV-300부터 옵션별 박스(아래 DEV-300 절)이고 kg 합계는 보조 글자, 썸네일은 `catalog.mine`의 대표 사진.
- 배송 현황(`ship.tsx`): 공용 `Segmented` 대신 화면 안 밑줄 탭(ScrollView). 상품 줄은 `lib/orderWho.ts` `orderItem`이 상품명 끝 옵션 목록 중 이 주문 옵션이 든 목록만 뗀다(`scripts/test-producer-order-rows.mjs`). 시트·읽기 라벨은 `orderWho` 전체 글자 그대로(AC-17-10). 전체 탭 상태 칩은 `ORDER_STATUS`.
- 투어(`lib/Tour.tsx`): `HelpButton`은 props 없이 버튼으로만 시작한다. 본 적 있음 기록(`help-guide-seen`)은 더 쓰지 않는다. 마지막 단계는 AC-34-5 때문에 farmclub 대화방 안내 한 문장을 남긴다.
- Mock 전용 문구는 `isMock`일 때만 보인다(로그인 카카오 설명 등).

## DEV-296 AI 답변 확인 요청 깃발
- 현황 할 일 ‘AI 답변 확인 요청 n건’은 대시보드 `todo.aiCheckRequests` → `/chats?view=private&checks=1`. ‘필수’ 줄 아래, ‘답하지 않은 문의’ 바로 위.
- 1:1 목록(`(tabs)/chats/index.tsx`): 요약 `aiCheckRequests` 합이 있으면 맨 위 띠(`aiCheckBanner`), 누르면 `checks=1` 파라미터로 확인 요청 대화만. 줄 태그는 `ConversationRow` `tag`. 거른 채 확인 요청이 0이 되면(있다가 없어지면) `checks`를 지워 새 요청이 와도 저절로 다시 걸러지지 않는다.
- 대화방(`[consumerId].tsx`)은 `ChatThread` `confirmCheck`로 `messaging.confirmAiAnswer`를 넘긴다(farmclub 문의 방 제외).
- 채팅 탭 배지(`(tabs)/_layout.tsx`)는 안 읽음 + 확인 요청 수. DEV-579부터 목록 대신 합계 `messaging.producerChatsSummary()`를 읽고 `lib/chatBadge.ts` `chatBadgeCount`(= `unreadCount + aiCheckRequests`)로 센다. 값은 목록 모든 페이지 합과 같다(`scripts/test-producer-chat-badge.mjs`).

## DEV-300 옵션별 가격·박스 판매 현황 (2026-11-10)

농가 피드백(11/10)으로 현황·상품 목록·물량·판매 설정(DEV-487로 화면 없앰)의 판매량을 중량 옵션마다 박스로 보이고, 11/10 생산자 인터뷰: 옵션별 가격·박스가 주, kg 총량은 보조다. 옵션 줄은 `lib/OptionBoxRow.tsx` 하나(‘5kg  32,000원   24박스 예약’, DEV-487 전에는 ‘24박스 / 72박스’)를 세 화면이 같이 쓴다. 화면 서술은 screens.md SCR-22·23·물량·판매 설정, AC-14-3.
- 계산은 `lib/optionBoxes.ts` 순수 함수(`scripts/test-producer-option-boxes.mjs`). 옵션마다 모든 기간의 `reservedCount`(대시보드는 `reserved`)와 `quantity`를 더한다. 옵션끼리는 더하지 않는다(공유 물량 이중 계산, DEV-292). 박스 수는 예약+출하 한 숫자(출하해도 줄지 않는 값)라 예약 중/출하 완료로 나누지 않는다. 가격은 지금 판매 기간의 박스당 가격이고 없으면 null(줄에서 비움).
- 출처별 함수: 상품 화면 `optionBoxesFromProduct(options, stages, p.currentStageId)`(서버가 고른 지금 판매 기간. 브라우저 Mock은 `X-Server-Time`이 없어 기기 날짜를 쓰면 Mock 기준일과 어긋나므로 앱에서 날짜로 고르지 않는다), 목록 카드 `optionBoxesFromCard(card.options)`(서버가 합·가격을 계산), 현황 `optionBoxesFromDashboard(stages)`(`current` 기간의 `price`, 서버 orders 변경 없음).
- 순서: 상품 화면·카드는 상품 옵션 순서(값 없는 옵션은 0박스), 현황은 대시보드 기간을 앞에서부터 읽어 처음 나온 순서(서버가 값 없는 옵션은 빼고 준다).
- 현황: 상품 줄 오른쪽 kg은 caption(12) 회색 ‘총 Nkg / Mkg’(두 숫자 모두 단위, 11/10 DEV-296), 옵션 줄(sub 14, 가격·박스 semibold)마다 4px 막대. 대시보드 `stages`가 비면 예전 kg 줄과 6px 막대.
- 상품 목록: `GET /api/products/mine` 카드의 `options`를 바로 쓴다(카드마다 상세를 읽던 N+1 제거). 옵션이 없으면 예전 kg 줄. ‘승인 · 추가 예약 가능 kg’ 줄은 caption(12) 회색 보조.
- (DEV-487로 화면 없앰) 물량·판매 설정: 요약 상자 안 옵션 표(body 16, ‘옵션 · 박스당 가격’ / ‘예약+출하 / 판매’, 줄마다 role group 읽기 라벨) 아래 kg 항목을 sub(14) 보조로. kg 항목은 판매 한도 입력과 짝이라 유지.

## DEV-312 PostHog 생산자 이벤트 (2026-11-12)
이벤트 이름·속성·파일럿 지표 원본은 트래킹 플랜(`docs/spec/tech-design/README.md` "트래킹 플랜"·"파일럿 지표"), 허용 목록·enum은 `packages/analytics/src/privacy.ts`. 기록은 `tasks/DEV-312.md`.
- 화면은 `track`만 부른다. 연결·서버·409 실패(`isServerTrouble`)는 오류 안내로 세지 않는다. 단 생산자가 고칠 409(판매 한도 거절 APPROVED_CAP_EXCEEDED·CAP_BELOW_COMMITTED → quantity_invalid, 입금 계좌 없음 NO_FARM_ACCOUNT → deposit_account_required)는 센다. 속성은 ID·enum·불리언·ms만이고, 오류 코드·초안 결과·답장 종류는 `src/lib/producerEvents.ts` 순수 함수가 만든다(메시지·사유·송장 번호를 받지 않음). 판매·가격 서버 칸 별칭 표(`SELL_FIELD_GROUPS`)도 여기 한 곳에 두고 `sell.tsx` 칸 강조가 같이 쓴다.
- 새 상품: `NewProductComposer`(flow source)는 상품마다 열림 한 번, 이 화면에서 받아들여진 run(`api.start`·`api.retry` 응답 id)이 끝난 상태로 바뀔 때만 `draft_created`. 처음 불러온 이미 끝난 run은 보내지 않는다. `manual.tsx`(flow text)는 `createDraft` 응답 뒤 입력 검증 오류가 아니면 요청·끝을 함께 보낸다.
- 행동 이벤트는 서버 성공 응답 뒤(출하 전 송장은 화면 저장 뒤). `ship.tsx`의 `act`는 성공 콜백(`onDone`)으로 입금 승인·미승인만 보내고 환불 분기는 보내지 않는다. 출하는 성공한 주문마다 `order_shipped`.
- 채팅: 불러온 메시지의 보낸 쪽·확인 요청 상태·시각만 기억해(본문 없음) 보내기 전 `replyKind`를 정한다. 서버가 인용한 메시지로만 전달을 닫으므로 인용 대상으로 나눈다(인용한 소비자 질문과 같은 시각의 열린 전달이 있으면 forwarded, 서버가 질문과 전달을 같은 시각으로 저장). farmclub 문의방, 답장 수정은 보내지 않는다.

## DEV-326 현황 소비자 페이지 안내 카드 (2026-11-15, DEV-331에서 고정 막대로 바뀜)

아래는 DEV-331 이전 구현 기록이다.

- 현황 맨 위 `lib/ConsumerPageCard.tsx`(승인 농가만, `farms.mine().status === "APPROVED"`). 공용 `Notice`는 `accessibilityRole="alert"`라 상시 안내에 맞지 않아 앱 안 컴포넌트로 둔다.
- 오른쪽 'farmclub.kr' 버튼은 페이지를 열지 않고 설정 화면 '복사'와 같은 `shareUrl`을 `copyText`로 복사한다. 누르는 영역은 `tokens.touchTarget.min`(48).
- 닫기는 공용 `readStore`/`writeStore`(웹 localStorage, 앱 SecureStore, 앱 이름공간) 키 `consumer-page-card-closed:<farmId>`(농가별)로 기억한다.
- 연주황 면은 기준표 accent 옅은 배경 `#FDECE2`, 테두리 `#F6D9C4`(Figma C3).

## DEV-331 현황 고정 공유 막대 (2026-11-15)

- DEV-326 카드(`ConsumerPageCard`)를 `lib/ConsumerShareBar.tsx`로 바꿨다. 스크롤 밖 머리(현황·농가명·날짜) 안에 두어 고정한다. 승인 농가만, 공유 링크(`shareUrl`)가 없으면 띄우지 않는다.
- 닫기와 그 기억(`consumer-page-card-closed:<farmId>`)은 없앴다. 예전에 닫은 기기에도 막대는 보인다(PM 11/15: 실수로 닫아 링크를 잃지 않게).
- 막대 전체가 복사 버튼(높이 48, 접근성 이름 ‘소비자에게 우리 농가 공유하기, farmclub.kr 링크 복사’ — 보이는 문구를 이름에 넣는다). 오른쪽 알약은 눈에 보이는 버튼 모양이다.

## DEV-345 품절 안내·저장 결과 위치 (2026-11-17)

화면 서술·문구는 screens.md 판매 설정·SCR-26, 기록은 `tasks/DEV-345.md`.
- (DEV-487로 지움) 품절 안내는 `lib/soldOutGuide.ts` 순수 함수(`scripts/test-sold-out-guide.mjs`)였다. 판정은 서버 `availability`를 그대로 쓰고 `PUBLISHED`만 안내한다(승인 전은 한도 0이라 서버가 `TOTAL_SOLD_OUT`을 줌). 박스 소진은 `currentStageId` 기간의 모든 옵션이 `quantity ≤ reservedCount`, 그 기간에 박스를 정한 옵션이 하나도 없으면(옵션 교체) kg 대신 이번 기간 안내.
- 물량·판매 설정의 오류·성공 안내는 상태 `at`(save·pause·request·page) 한 자리에만 보인다: 누른 버튼 바로 아래, 신청·철회는 ‘물량 추가 신청’ 영역 끝, 불러오기 실패만 맨 아래. 기간·가격도 저장 오류·저장 뒤 안내를 저장 버튼 아래에 뒀다(불러오기 실패는 위, DEV-361 PR C에서 화면과 함께 없어짐).
- 화면 밖이면 웹에서만 `scrollIntoView({ block: "nearest" })`(View ref의 DOM 노드, 네이티브에는 함수가 없어 아무 일도 안 함 — `lib/FieldFeedback.tsx`와 같은 방식). ‘물량 추가 신청하기’는 신청 영역을 `block: "center"`로 옮기고 `Input.inputRef`로 초점.
- 판매 설정 → ‘기간·가격에서 박스 늘리기’는 `/products/:id/stages?from=sales`로 열고, 기간·가격의 ‘판매 한도 늘리기’는 `from=sales`이고 `router.canGoBack()`이면 `router.back()`(판매 설정→기간→판매 설정으로 스택이 쌓여 뒤로가 맴도는 것을 막음), 아니면 push. DEV-361 PR C부터 버튼은 ‘판매 조건에서 박스 늘리기’ → `/products/:id/detail?terms=1`(push)이고 기간·가격의 ‘판매 한도 늘리기’는 없다.
- 판매 설정은 `useFocusEffect`로 읽는다(처음 열 때·돌아올 때). 다시 들어올 때는 지난 결과 안내(`error`·`note`·`at`·`capExceeded`)를 지우고, 판매 한도·한 주문 최대 칸은 마지막으로 불러온 값과 같을 때만 새 값으로 바꾼다(고친 입력 보존). 저장·중지 등 성공 뒤와 ‘최신 상태 확인’은 예전처럼 서버 값으로 덮는다.
- 기간·가격 저장 뒤 상품을 다시 읽어 `PUBLISHED`이고 `TOTAL_SOLD_OUT`이면 머물렀다. 다시 고치거나 기간을 추가·삭제하면 그 안내를 지웠다(DEV-361 PR C에서 화면과 함께 없어짐).

## DEV-455 생산자 마지막 작업 실행 취소
주문 처리 결과에 마지막 실행 취소 토큰을 제공하고, 같은 농가의 해당 작업만 현재 주문·결제·환불 스냅샷이 같을 때 복구한다. 감사 기록과 역전 기록을 보존한다. 상세 동작은 FEAT-09/17 DEV-455 절을 따른다.

## DEV-466 SCR-29 주문 카드
- 카드 표시는 `src/lib/OrderCard.tsx`(표시 전용), 상태 변경·API 호출·시트는 `src/app/ship.tsx`가 맡는다. 동작·규칙은 FEAT-17 DEV-466 절.
- 상품 사진은 `catalog.mine` 목록의 대표 사진을 `productId`로 맞춘다(홈 화면과 같은 방식). 주문 응답에 사진 필드를 더하지 않았고, 받지 못하면 기본 사진이다.
- 상태 칩 선택지는 화면이 정한 다음 처리 API(`confirmDeposit`·`rejectDeposit`·`ship`·`refundSettled`·`refundIssue`)와 응답의 `undoAction`만 쓴다. 실행 취소 요청 키는 처리(`actionId`)마다 하나를 연결이 끊긴 재시도에 다시 쓴다.
- 읽기 라벨은 기존 e2e가 쓰는 것을 유지한다(`<주문 번호> 입금 승인`, `<주문 번호> 송장 수정`, `<주문 번호> <누구> 송장 입력`, `<주문 번호> 채팅하기`, `<주문 번호> <누구> 고르기`). 새 라벨: `<주문 번호> 상태 <상태>, 변경`, 머리 `실행 취소`, 목록 `<주문 번호> <처리> 되돌리기`.


## DEV-452 원문 보존 확인
새 composer 작업은 sourceCopyEnabled를 명시한다. 기존 작업은 명시 전환 전 정책을 유지한다. 문장 점검/현재 정보 확인과 배치·사용 제한을 구분하고, 기존 수동 입력 저장이 성공한 뒤에만 확인을 저장한다. 최초 선택 시 서버 결정과 저장 직전 결정을 비교하여 다른 세션의 변경을 덮어쓰지 않는다. 실패/재조회/폴링 중 입력을 보존한다. 공개 변경은 기존 상품 반영 확인을 따른다. FEAT-03/04/07 · AC-SRC-2/3/5/6/7/11.

2026-11-25 DEV-452: 사용자 지시로 검토 대기 문구도 비공개 초안에 보존한다. 포함 상태와 확인 상태를 분리하고 설명을 표시하며 공개 반영 전에 확인한다. source-preserving-drafts.md와 DEV-452 최신 결정이 종전 보류 정책을 대체한다.

DEV-452 원문 조립 metadata를 표시하고 확인 기본 모듈은 실제 조립 위치를 따른다. 명시적 owner 위치 선택은 옵션 조립이 덮어쓰지 않는다. 날짜/가격 확인과 비공개 저장/명시 공개 경계는 유지한다.


DEV-452 선택된 표현 정리 통합: source-copy plan.presentation은 선택 상태 metadata이며 PENDING/APPLIED/FALLBACK/STALE만 한국어로 안내하고 DISABLED/누락은 표시하지 않는다. 내부 reason·모델명은 제품 화면에 노출하지 않는다. 표현 정리 완료도 기존 원문과 owner 확인 대기 상태를 해제하지 않는다. 확인 기본 위치는 plan.modules[].texts[].passageIds로 찾은 실제 위치를 먼저 쓰고, 구버전 응답은 기존 optionAssembly/autoRepair/module 위치로 돌아간다. 저장 전 직접 고른 위치·문구와 최초 서버 결정 비교는 유지한다. FEAT-03/04/07 · AC-SRC-2/3/5/11.

- DEV-452 미완료 읽기: 서버 processingIssues로 현재 상품의 미완료 자료를 안내하고 이전 실패 run의 미완료 작업도 재시도 대상으로 유지한다. 비공개 보기/저장은 허용, 재시도 전 입력 flush 실패 시 중단. 읽기 미완료 공개 차단은 서버가 강제한다. 설정/예산/파일 문제는 원인 해결 안내. 명시 제외는 기존 자료 삭제만 사용한다.

## DEV-485 사유별 생산자 확인
FEAT-03/04/07 및 AC-SRC-2/3/5/9/10/11: reviewPrompts는 사유별 질문·설명·심각도·확인 기록 문구를 제공한다. 기존 reviewExplanations 호환을 유지한다. 확인 버튼은 기존 검토 저장 경로를 사용하고 성공 뒤 완료 표시하며, 연결 문단의 모든 KEEP 결정이 같은 배치를 승인하면 연결을 유지한다. 사용 제한은 단순 확인으로 통과시키지 않는다. UI는 일반 황색/중요 산호색과 기호·문구를 함께 사용한다.
## DEV-477 앱에서 막히는 작은 곳 (2026-11-24)
- 자료 칸(`lib/SourceAttachments.tsx`)은 썸네일 상태를 받는 중·받음·없음·실패로 나눈다. 받는 중은 면색 칸, 없음(쪽이 아직 없거나 404)은 아이콘 + 'PDF · n쪽'/'PDF'/'사진', 실패는 '미리보기를 불러오지 못했어요'. '준비 중' 문구는 쓰지 않는다. 앱에서 썸네일이 늘 실패하던 원인은 `packages/api/src/privatePhoto.ts`(React Native Blob, `packages/api/tasks/DEV-477.md`).
- '소비자 앱에서 내 농가 보기'(SCR-30·SCR-33)는 `shareUrl`이 있을 때만 둔다. 승인 전·숨긴 농가(DEV-472)는 소비자 앱에서 404라서. 두 화면 모두 `lib/consumerFarmLink.ts`의 `consumerFarmTarget`으로 정하고, 농가 정보를 받기 전·조회 실패면 줄이 없다(눌러도 반응 없는 줄을 두지 않음).
- 운영팀 대화방 `/support`도 다른 대화방처럼 `ChatThread`에 `copy={copyText}`(expo-clipboard)를 넘긴다. 앱에는 웹 클립보드가 없어 넘기지 않으면 '복사'가 아무 일도 하지 않는다.

## DEV-486 예약 기간 블록 정리
- `SalesTermsEditor` 기간 카드: 제목 = ‘N기간’(기간이 둘 이상일 때) + 날짜 칸(`Pressable`, 살구색 칸·달력 아이콘, 라벨 ‘… 예약 날짜 고치기’). 누르면 같은 파일의 `DateSheet`(range, `min` 오늘·그 기간 시작일 중 이른 날, 다른 기간은 `blocks`)를 행 key로 새로 그려 연다. 예전 `DateInput` 두 칸은 이 화면에서 쓰지 않는다(`fields.tsx`의 `DateInput`은 남김).
- 예약이 있는 기간(`locked`)은 휴지통이 없다. 날짜 칸은 DEV-489부터 다른 기간처럼 고친다(서버는 지우기만 PERIOD_LOCKED로 막음). DEV-486에서 둔 ‘예약 이력이 있어 날짜는 유지해요…’ 줄은 뺐다.
- 날짜 칸은 판매·가격(SCR-24b, `mode="new"`)에서도 고친다(예전엔 live만 날짜 칸이 있었음). 기간이 하나일 때 받는 시기를 바꾸면 끝날이 받는 시기 전날로 다시 맞춰지는 기존 규칙은 그대로다. 달력의 `min`은 오늘과 그 기간 시작일 중 이른 날이라 이미 시작한 기간도 시작일을 둔 채 끝날만 고를 수 있다.
- 판매 조건 시트 토스트는 시트를 열고 닫을 때 지우고, iOS에서만 같은 문구를 `AccessibilityInfo.announceForAccessibility`로 읽어 준다(overlay는 시트 상자 밖이라 iOS 화면 읽기가 건너뛸 수 있고, Android·웹은 Toast의 alert·live region이 읽음). 기간 날짜를 저장하면 rows를 시작일 순으로 다시 놓는다.
- 문구는 줄였다: ‘추가할 수 있는 날짜가 없어요…’·‘기간 사이를 비워 두면…’ 삭제, 기간 카드 안 ‘이 기간: …’ 오류 줄 삭제. 오류 문구는 부르는 쪽이 한 번 보인다(composer 시트는 시트 위 `Toast`, 판매·가격은 `BottomBar` 오류 줄). 편집부의 알림은 `notify` prop(없으면 앱 `toast` 오류 톤).
- ‘＋ 예약 기간 추가’·‘＋ 얼리버드 기간 추가’는 줄 전체 테두리 버튼 대신 ‘직접 입력’과 같은 작은 글자 버튼. 더 넣을 날이 없어도 막지 않고 누르면 토스트로 이유를 알린다.
- 기간 삭제는 휴지통 아이콘(라벨 ‘기간 삭제’ 유지). 뒤에 기간이 있는 카드에는 얼리버드 도움말 한 줄.

## DEV-487 (1/2) 판매 조건에서 박스 수 칸 없애기
- 물량은 상품 총량(판매 한도 kg)으로만 판단한다(진우 11/25). `SalesTermsEditor`는 기간×옵션 박스 수를 묻지 않고 `UNLIMITED_BOXES`(99,999)를 보낸다. 서버 계약(`StageOptionInput.quantity` 필수, 예약 박스 이상)은 그대로라 큰 값으로 채운다.
- `termsFrom`은 불러온 박스 수를 `max(UNLIMITED_BOXES, 기존 값)`으로 맞추고 `termsKey`·`checkTerms`는 박스 수를 보지 않는다. 그래서 박스 수만 다른 것은 ‘수정됨’이 아니고, 다른 판매 조건을 반영할 때 함께 제한 없음으로 저장된다.
- 반영 확인표(composer)·`TermsSummary`·판매·가격 안내에서 박스 줄과 문구를 뺐다. 가격 칸은 옵션마다 두 칸씩 나란히.
- 이미 있는 상품의 작은 박스 수는 운영 DB를 한 번 정리해 푼다(사람이 실행, 이슈 파일 ‘운영 데이터 정리’ SQL). 물량·판매 설정 화면·판매 한도 편집 숨김은 DEV-487 (2/2).

## DEV-487 (2/2) 판매 관리 시트 — 물량·판매 설정 화면 없앰
- 상품 목록 카드 둘째 버튼: 판매 전 ‘판매·가격’, 판매 중(`PUBLISHED`)·첫 판매 요청 심사 중(`PENDING_APPROVAL` + `INITIAL`) ‘판매 관리’. 그 밖(종료 등)은 없음. `SalesManageSheet`(같은 파일) 한 시트가 단계(`menu`·`total`·`pause`·`withdraw`)를 바꿔 그린다(주문 관리 시트처럼 확인 단계도 같은 시트).
- 모양은 주문 관리 시트(`ship.tsx`)를 따른다: 제목, `ProductIdentity`(OrderIdentity 꼴 면색 상자), 확인 단계 아래 [이전 | 확인] 1:2. 심사 중 칩(`PendingChip`)은 OrderCard 상태 칩 모양(높이 28, radius sm, accentSoft)이고 ‘철회’를 칩 안에 둔다. ‘판매 중지’는 상자 오른쪽 위 작은 빨간 글자, ‘바꾸기’는 총 물량 바로 옆 칩 버튼(진우 화면 검토 11/26).
- 총 물량 = `salesLimitGrams`. 저장: `< 예약+출하` 거절(요청 없음), `≤ approvedSupplyGrams` `catalog.salesSettings`(한도만, `salesPaused` 그대로), 그보다 크면 `catalog.requestCapacity`(증액). 증액 승인은 서버가 한도도 같이 올린다(`catalog/service.py` `decide_capacity_request`, Mock `capacity.ts`). 카드 정보는 목록 응답(`MyProductCard`의 SalesState·`pendingCapacityRequest`)만 쓰고 상세를 읽지 않는다.
- 시트 안 실패는 시트 안 빨간 줄(앱 토스트는 Modal 뒤), 성공은 시트를 닫고 앱 토스트 후 목록 다시 읽기. 멱등 키는 동작·값이 같으면 재사용.
- `products/[id]/sales.tsx`는 `/products`로 Redirect(예전 링크). 현황 상품 줄은 상품 수정으로. 상품 수정의 반영 뒤 전체 품절 Notice는 버튼 없이 ‘총 물량(○kg)을 모두 팔았어요. 상품 목록의 판매 관리에서 늘릴 수 있어요.’. 증액이 반려되면(상품은 판매 중, `rejectReason`) 카드와 시트에 빨간 ‘늘리기 반려: {사유}’. 시트는 연 카드 id로 목록의 최신 카드를 쓰고, 실패하면 목록을 다시 읽는다(버전 충돌 회복). `lib/soldOutGuide.ts`·`scripts/test-sold-out-guide.mjs` 삭제.

### DEV-464 saved source layout integration (local r006 recovery)
Preserve the validated source-guided renderer as an optional page design. Store its bounded sections, source media and caption/text links with the existing private page snapshot JSON (no migration). Workspace validation rejects dangling text/photo references and media outside the product's allowed photos. Publication retains design metadata and resolves only publicly referenced photos; authenticated private previews resolve the same owned media. Legacy pages without design keep the existing rendering. A saved-layout page uses a versioned workspace reference at final initial-sale submission; rebase sales-term version changes only when the underlying page still exactly matches its published baseline. Source-copy workspaces retain their existing source-completeness and owner-review gates.

Local recovery editor uses the actual private workspace endpoints and inline editing in the same source-guided layout, with photo replace/remove and explicit private save; it is not an arbitrary-upload generation implementation. User-confirmed r006 fixture and source bytes remain local/ignored. No static fixture is presented as a fresh generation result.

### DEV-452 unified setup, user-directed local candidate
New source-enabled products enter `/product-setup`: sources/pasted text and SalesTermsEditor with total quantity on one screen. Partial private save is explicit; generate flushes pasted material and posts current workspace/batch versions with all entered inputs. Generated composer receives `from=setup`, shows the saved sale summary, supports review/edit, then final preview/request without the old separate sale step. Product detail reopening restores this route mode from saved setupInputs. Existing live-product and disabled-source flows remain. Figma follow-up DEV-430.

## DEV-364 ★ 우리 팬·농부님의 쪽지 (2026-12-01)
배송 현황 `OrderCard`에 ★ 우리 팬 · N번째 칩, 배송 대기 ★ 카드에 `FarmerNoteRow`·`FarmerNoteSheet`(1~200자, 저장 뒤 목록 다시 읽기). 출하 뒤에는 '쪽지 담김'만.

## DEV-257 토스트 닫기는 자기 알림만 (2026-12-02)
`session.toast()`는 알림마다 새 id(`src/lib/toastIdentity.ts` `withToastId`)를 붙이고, `Toast`의 타이머·버튼이 부르는 `onHide`는 그 id일 때만 닫는다(`dismissToast`). 예전 알림의 이미 줄 선 콜백이 새 알림을 지우지 않고, 같은 문구를 다시 띄우면 타이머가 처음부터 돈다. 공개 `session.hideToast()`는 명시적 닫기라 떠 있는 알림을 닫는다.

## DEV-543 상품 수정은 합친 편집기 하나 (2026-12-02)
`products/[id]/detail.tsx`는 자료 분석이 켜진 서버에서 모든 상품을 `from=setup`으로 합친 편집기에 보낸다(설정 답 없는 직접 입력·예전 상품도). '상품만 열기'는 없다. 서버가 composer로 열지 못하면 오류와 '다시 열기'만 보인다. `NewProductComposer`의 `combinedSetup`은 batch composer 전부(`!fixedProductId`)이고, 상품만 여는 composer는 Mock·자료 분석이 꺼진 서버(로컬·CI)에서만 쓴다. 합친 편집기는 예전 'AI 시트'를 저절로 열지 않고 자료는 설정 화면에서 넣는다. 판매 종료 상품은 사진·섹션·내용 추가 버튼을 숨기고 '✎ 정보 보기'(읽기 전용 시트)만 둔다(C-11). 판매 중·승인 대기 상품의 다 마친 안내는 '상품에 반영', 판매 전은 '판매 시작 요청'.

## DEV-604 정지 안내 문장·운영팀이 숨긴 상품 (2026-12-10)
- `lib/suspendReason.ts`(순수): `farmerSuspendReason`가 서버의 테스트 숨김 고정 사유(`TEST_HIDDEN_REASON`, 서버 `retire_test_farm.RETIRE_REASON`과 같은 값)만 ‘운영팀이 확인 중이라 잠시 숨겼어요’로 바꾸고 나머지는 그대로 둔다. 서버 문구는 종류 구분에 쓰여 바꾸지 않는다. 두 값이 같은지는 `scripts/test-producer-suspended.mjs`가 서버 파일을 읽어 검사한다.
- `suspended.tsx` 본문·문의 안내는 보드 6 문장(AC-23-24).
- 상품 탭 카드: `operatorHidden`이면 상태 글자 옆 ‘운영팀이 숨김’ 라벨, 카드 상품 줄 아래 사유 줄(누르면 `supportPathFor(user)`). 예전 서버(칸 없음)는 표시 없음. 작업 기록 `tasks/DEV-604.md`.

## AC-SRC-11 비활성 목록 상태 조회
상품 목록의 페이지 상태 polling은 매번 `/api/source-analysis/config`를 먼저 읽는다. enabled가 true일 때만 workspace page-status를 조회한다. 비활성은 빈 상태 목록으로 기존 표식을 지우고 수동 경로를 유지한다. config 확인 실패 시 workspace를 호출하지 않고 기존 polling으로 재시도하며 상품 목록 자체는 계속 사용할 수 있다. 화면/계정 변경 중 늦은 응답은 적용하지 않고 config 대기 뒤 취소되면 workspace 요청도 보내지 않는다. Mock은 workspace 상태 조회를 생략한다.

## 상품 정보 v1 (AC-04-10~15)
승인 기준과 동작은 docs/spec/product-information.md를 따른다. publicationInformation JSON·서버 소유 policy/verified version·현재 사실 hash 확인을 사용한다. 기본 정보·private 초안·source apply·직접 fallback의 같은 검사를 유지한다. private 원문 날짜·미완성 입력을 보존하고 공개 실패는 원자적으로 거절한다. 설명/모듈에서 새 사실을 자동 추론하거나 기존 상품/주문을 보정하지 않는다. 구체 구현/검증 기록: tasks/DEV-620.md.

- AC-04-10/11: PublicationInformationEditor를 기존 정보 Sheet와 수동 composer에 재사용한다. API의 공통 필드 경로는 기존 오류 별칭에 연결하고 새 검증 attempt가 생겼을 때만 첫 오류 focus/scroll을 실행한다.
- AC-04-12/13: 명시적으로 편집한 실측값만 별도 ref로 구분해 저장하며, 예상값 표시만으로 측정값을 만들지 않는다. 부분 측정일 원문과 PI 입력은 기존 private 초안·화면 복구 경로로 보존한다.
- AC-04-11: 서버 운임 오류 시 수정 카드가 있는 정보 Sheet를 열고, 수동 공개 반영은 상품/기간을 한 PATCH로 보낸다.
