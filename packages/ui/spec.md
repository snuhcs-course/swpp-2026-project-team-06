# packages/ui spec

## DEV-590 화면 사용 기록 동의 시트(두 앱 공용)
- `ReplayConsentSheet({visible, onAnswer, onClose})`: 제목 ‘화면 사용 기록을 수집해도 될까요?’, 본문 ‘문제가 생겼을 때 원인을 찾는 데만 써요. 입력한 내용과 사진은 가려져요.’, 버튼 ‘동의 안 함’(secondary)·‘동의’를 한 줄에 반씩(DEV-588 승인 문구). `ReplayConsentRow({consent, onAnswer, last})`: ‘화면 사용 기록 수집’ 켜짐/꺼짐 `ListRow`, 누르면 같은 시트.
- 모양만 둔다. 언제 묻고 무엇을 저장할지는 `@farmclub/analytics`(`useReplayConsentPrompt`·`useReplayConsent`)가 정하고 앱이 잇는다. `@farmclub/ui`가 `@farmclub/analytics`를 부르지 않게 하려는 것.

## DEV-549 입력줄 Enter 전송 (FEAT-12 AC-12-25)
- `Composer`의 `sendOnEnter`는 1:1 채팅(`ChatThread`)과 소식방(`NewsRoom`, 웹에서만 켬)이 같이 쓴다. 웹 Enter 전송은 마우스·실물 키보드가 있는 기기에서만 한다: `matchMedia("(hover: hover) and (pointer: fine)")`를 키를 누를 때마다 다시 본다(PM 12/2). 폰·태블릿 브라우저는 리턴 키가 줄바꿈, 보내기 버튼이 전송이고 `enterKeyHint`도 `enter`다. matchMedia가 없으면 데스크톱으로 본다. 앱(네이티브)은 그대로다(1:1은 보내기 키, 소식방은 줄바꿈).
- 데스크톱에서 Shift+Enter는 브라우저 줄바꿈, Cmd/Ctrl+Enter는 keydown을 막고 `execCommand("insertText", "\n")`로 커서 자리에 넣는다(되돌리기·maxLength를 브라우저가 처리, 실패하면 값을 이어 붙이고 커서를 옮김). Safari는 이 삽입을 `insertParagraph` beforeinput으로 알리므로 넣는 동안 `allowNewline`을 켜 전송을 건너뛴다.
- 빈 입력칸 안내 `· Enter로 전송`은 Enter가 보낼 때만 붙는다(데스크톱 1:1 채팅, 앱 1:1). 소식방은 `enterHint={false}`로 정해진 안내 문구를 그대로 둔다.
- 생산자 소식방의 Enter는 보내기 버튼과 같은 `submit`이라 확인 시트를 연다.
- 테스트: `scripts/e2e/chat-keyboard.spec.ts`(데스크톱·터치 컨텍스트, Chromium·WebKit).

## DEV-473 화면 오류 안내
`ScreenError({error, retry, home, support, aboveTabs})`는 expo-router 오류 경계가 그리는 화면이다(screens.md 3장 ‘화면 오류’). 모양은 `EmptyState`·`LoadError`와 같은 결(아이콘 `alert` 32, 제목 18 굵게, 보조 14)이고 하단에 ‘다시 시도’(주요, 강조색 하나)·‘홈으로’(테두리 48), 본문 아래 글자 링크 ‘운영팀에 알리기’(`support`가 없으면 숨김). 문구와 개발 한 줄은 순수 모듈 `screenErrorText.ts`(`ScreenError.tsx`와 대소문자만 달라 이름을 달리함): `__DEV__`에서만 `error.message` 첫 줄 120자, 이름·스택은 그리지 않는다. `aboveTabs`면 하단 여백을 탭 바 높이만큼 올린다. 안내 묶음은 `accessibilityRole="alert"`·live region, 앱은 처음 그릴 때 `announceForAccessibility`로 제목을 읽히고, 본문은 ScrollView라 큰 글자에서도 버튼과 겹치지 않는다. 경로를 모르는 부품이라 이동은 앱의 `lib/ScreenBoundary.tsx`가 넘긴다. `scripts/test-screen-error.mjs`.

## DEV-379 알아 둘 세 줄 '이미 예약했어요'
`ProductPageBody`의 선택 값 `myReservation`(`MyReservation`)이 `TrustRows` 첫 줄 보조 줄을 바꾼다. 없으면 'n번째'(생산자 미리보기 그대로), `checking`이면 글 없이 보조 줄 높이만, `reserved`면 '이미 예약했어요 · 내 예약 보기' + › 로 줄 전체가 링크(FEAT-07 AC-07-10). 품절이면 보조 줄 없음은 그대로.

## DEV-348 가격 계단
`PriceStair`(상품 상세, `ProductPageBody`의 `SaleRows` 안)는 계산을 `stairSteps.ts`의 순수 함수 `priceStair`에 맡긴다(대소문자만 다른 `priceStair.ts`는 macOS에서 `PriceStair.tsx`와 겹쳐 이름을 달리함, node 테스트가 바로 불러오도록 import 없이 `md`·`won`을 인자로 받음). 지금 기간부터 마지막 기간까지, 첫 옵션 가격이 같은 기간은 한 칸으로 합치고, 높이는 칸 순서 20→44 선형, 칸마다 날짜와 가격(옵션 이름은 제목 줄 ‘· 5kg 기준’), 4칸 이상이면 ‘지금’을 칸 위로, 예약 불가·지금 기간 없음·합친 뒤 칸 하나·앞 칸보다 싼 칸·빈 가격이면 null(11/17 PM 결정)(FEAT-07 AC-07-9, `scripts/test-price-stair.mjs`). 알아 둘 세 줄은 같은 파일의 `TrustRows`(AC-07-10). `Price`는 `label`(‘지금 예약가’)을 받아 취소선 비교 가격과 같은 줄 왼쪽에 둔다. `ProductPageBody`의 `reference`(취소선)는 main 그대로 필수(11/17 PM 결정으로 유지). `StairMark`는 정적 장식 표식(홈 개념 상자, 알약 기둥 셋: 첫 기둥 100%·나머지 28%, 단계 수와 무관).

## DEV-251 메시지 anchor 복원
- 소비자 route가 방의 권한을 새로 확인한 뒤 `initialPage`와 선택 `viewState`(농가·실제 thread ID·metadata snapshot·save callback)를 전달한다. 이를 쓰지 않는 생산자/운영 문의 호출자는 기존 계약을 유지한다.
- 복원은 locating → layout → restored로 진행하고, 실패/사용자 중단을 구별한다. 저장된 anchor와 가장 오래 불러온 ID까지 fresh cursor를 따라가며 순번 병합한다. 반복 cursor/중복만 반환하는 중간 페이지는 오류와 재시도로 끝낸다.
- 실제 행 높이 + content padding/gap 20 + 이전 페이지 버튼 높이의 prefix sum으로 top을 계산한다. RN-web ResizeObserver의 오래된 y를 쓰지 않는다. signed offset으로 복원하고, 삭제된 anchor는 저장된 visible neighbor → 같은 허가된 window의 clamped offset 순으로 대체한다.
- 역사 위치 복원이 끝나기 전 최신 자동 스크롤·읽음을 막는다. 사진/문구 높이 변화는 restore anchor를 유지하고 wheel/touch/drag/key/최신 이동이 이를 중단한다. RN-web의 같은 offset scroll-end tick은 새 사용자 제스처로 취급하지 않는다.
- snapshot은 행 ID·geometry·loaded boundary·unseen 상태만 내보낸다. 메시지/URL/입력/첨부/전송 key는 store에 쓰지 않는다. 활성 세대와 방 identity가 바뀌면 늦은 요청을 버린다. 401/403/404는 보호된 메시지를 지우고 route에 알린다.
- polling 성공은 미해결 전송의 오류/다시 보내기/멱등 key를 지우지 않는다. DEV-248 전송 문맥 분리와 DEV-205 앱 키보드 여백을 유지한다.

## DEV-248 대화 초기 페이지와 재시도
ChatThread는 선택 initialPage로 권한 확인한 첫 페이지를 받고 sendScope(농가/주문/상품)를 멱등 본문 식별에 포함한다. 문맥 변경 때 이전 사진/요청 callback을 버린다. composerEnabled가 거짓이면 전송/사진을 막고, 401/403/404 조회 실패는 polling을 멈춰 onAccessDenied에 알린다. 전송 재시도와 조회 재시도를 구별한다. 미사용 호출자의 기본 계약과 DEV-205 키보드 여백을 유지한다.

## DEV-250 비공개 읽기 위치
- chatViewState.ts는 React/API/인증 부작용 없는 geometry/ID 전용 계약과 bounded store를 제공한다. 메시지 본문·사진 URL·토큰은 보관하지 않는다.
- 세션 generation과 대화별 lease로 늦은 callback을 무효화한다. 최대 20개, idle 30분, LRU. signed anchor offset은 부분 노출 메시지에 필요하다.
- 실제 권한 확인과 화면 연결은 DEV-252, pagination/layout 복원은 DEV-251에서 수행한다(AC-12-9, N-05).

> 구현하는 기능: 공용(두 앱의 모든 SCR) · 지키는 규칙: N-01, N-02
> 레이블 원본: docs/spec/ia.md 4장 "레이블", 문구 원본: docs/spec/policy.md (여기에 다시 쓰지 않는다)

## 역할
소비자 앱·생산자 앱이 함께 쓰는 컴포넌트와 디자인 토큰. 패키지 이름은 `@farmclub/ui`.

## 구조
- `src/tokens.ts` — 글자 크기·누르는 영역·간격·색. 값의 원본은 `docs/design/README.md` 토큰 표다. N-02 하한(본문 16px 이상, 누르는 영역 48px 이상)을 지킨다.
- `src/Button.tsx` — 기본 버튼. 높이·너비 최소 48px.
- `src/Placeholder.tsx` — 뼈대 화면용. "SCR-xx 화면 이름 · FEAT-xx"를 보여준다. 기능 화면이 생기면 쓰지 않는다.
- `src/index.ts` — 공개 export.

## 계약
- 앱은 `import { Button, Placeholder, tokens } from "@farmclub/ui"`로만 쓴다. 내부 파일 경로를 직접 import하지 않는다.
- 글자 단계는 화면 제목·상품명 22(`title`), 섹션·하위 화면 머리·시트 제목 18(`heading`), 본문·채팅 16, 입력 16, 보조 14, 메타(날짜·칩·탭·시각) 12, 숫자 강조 22(`display`)다(DEV-293 기준표, 이전 1.6은 17·15·13). 누를 수 있는 요소는 `tokens.touchTarget.min`(48) 이상이고, 보이는 크기가 작으면 여백·hitSlop으로 넓힌다(N-02).
- 좌우 여백은 `tokens.space.gutter`(16) 하나로 쓰고 숫자 20을 직접 쓰지 않는다(DEV-293). 간격은 4 단위(4·8·12·16·20·24·32·40) 토큰만 쓴다. 썸네일은 104·64·40, 메신저 원형 프로필은 목록 48·헤더 40·설정 64를 쓴다(디자인 1.3). 사진이 없거나 로딩에 실패하면 이니셜을 표시한다.
- 글꼴은 Pretendard 가변 웹폰트(한글 서브셋)를 첫 순위로, `color-scheme: light`, PC는 최대 폭 480 가운데 정렬, 위·아래는 안전 영역을 더한다.
- 부품 상태: 버튼 눌림·로딩·비활성, 입력 포커스·비활성·오류, 키보드 포커스 링, 팔로우 토글, 토스트(성공·공통 오류). 현재 규격은 UI 1.6과 `tokens.ts`; `docs/design/screens/ds.html`은 이전 기록이다.
- 탭·버튼·상태 이름은 ia.md 4장 레이블을 쓴다(예: ‘예약하기’, ‘품절’, ‘받는 시기’). 쓰지 않는 말(구매하기, 매진 등)은 쓰지 않는다.
- `react`, `react-native`는 peerDependencies. 앱이 가진 버전을 쓴다.

## 구현 결정 이력 (현재 화면은 DEV-51 절 우선)
| 날짜 | 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-10-07 | 빌드 없이 TS 소스(`src/index.ts`)를 `main`으로 둔다 | Metro가 워크스페이스 TS를 바로 번들, 설정 최소 | — |
| 2026-10-07 | 나머지 수치(색·간격·제목 크기)는 화면 명세(P21)가 정하면 `tokens.ts`만 고친다 | N-02는 하한만 정함 | — |
| 2026-10-07 | 토큰을 확정 디자인(`docs/design/README.md`)에 맞춘다: 메타 15, 누르는 영역 48, 4 단위 간격, 썸네일 3종, Pretendard, 부품 상태 | SWPP-81(screens.md 1.1 결정 35, 디자인 평가) | — |


## DEV-3 로컬 이식 결정 (2026-10-07)

ZIP 공통 UI(텍스트·아이콘·입력·바·시트·카드·말풍선·포맷)를 공개 export로 제공한다. react-native-svg는 peer dependency이며 단독 typecheck를 제공한다.

기존 구현 결정 표의 DEV-12 뼈대 설명은 과거 기록이며 현재 구현은 이 절을 따른다.


NewsRoom은 API 주입형 공용 UI다. 최신 페이지 polling과 과거 페이지를 messageId로 합치고, 스크롤 하단 여부에 따라 자동 이동/새 소식 버튼을 선택한다. 작성 실패 시 멱등 키와 글을 유지한다. 미디어는 웹 video controls 또는 Photo로 렌더링한다.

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
Storefront의 Price/ProductShelf/NewsCard/FeedCarousel/ChatChoices/BrandHeader는 API 없는 표현 컴포넌트다. 제목 28/36, 메타 13/18, 탭 72, 터치 48. ProductShelf의 local state로 전송/접기에서 대화를 재마운트하지 않는다. NewsRoom은 producer 시스템 안내를 본문에 두고 소비자 안내를 제거한다.

## DEV-56/57/58 integration

Current contract: docs/spec/source-integration.md, AC-SRC-1~10. SourceWorkspace uses the sourceAnalysis client and shared ModuleStory renderer. Product moduleDetail is separate from legacy detailContent. OpenRouter Gemini and persistent budget accounting are source-analysis-only.

## DEV-57 단일 상세 템플릿 시각 통합

`ModuleStory`는 DEV-52 최종 `docs/design/sales-templates/all-sections.*`의 상품 표지, 구역 묶음, 제목·본문 크기와 손 위 일러스트를 사용한다. 후속 사용자 결정으로 농가 소식을 포함한36px 제목 아이콘8종과 이미지 배경을 적용한다. 작은 제목은 텍스트로 유지한다. 18개 모듈의 저장 계약은 유지하고 구매자 순서의9개 구역으로 표시한다. 빈 구역·공백뿐인 문구는 숨긴다. 생산자 PageCanvas의 구매자 화면 미리보기와 소비자 moduleDetail은 같은 ModuleStory 컴포넌트를 사용한다.

원문 텍스트는 줄바꿈·숫자·기호를 보존한다. 작업실의 예시/자리 표시·원산지/품종 기본값·공정 순서를 추가하지 않는다. 설명 없는 공정 장식3종은 표시하지 않는다. 공개 사진은 SourcePhoto/StoryImage로 원본 비율을 유지하며 웹에서는 기존 종이 프레임(9% 분할/14px border-image)을 사진 밖에 표시한다. 네이티브는 기존 사진 렌더러를 유지한다. 크림색 사진 배경은 제거한다. 손 크기 비교는 섹션 여백 밖까지 확장한 전체 폭에 버튼과 같은 accent #C94F0C 및 ImageGen 벡터형 주황 배경을 적용한다. 안쪽24px/상하64px 여백에 그림과 기준 손 길이를 함께 배치하고 글자는 흰색으로 표시한다. 실제 상품 사진과 설명용 일러스트를 구분하며 후자에만 기준 손18cm/비교용 가정을 표시한다.


## DEV-57 당도계 일러스트
`brix-meter.png`는 사용자 지정 당도계 형태에 기존 귤·냉장고·선별 아이콘의 채색 종이 질감을 적용한 일러스트다. 크림·세이지·귤색을 공유한다. 최종 생성 프롬프트와 참조 경로는 자산 옆에 기록한다.
`BrixReading`은 API 실측값이 null이 아닐 때 당도계 장식을280×280 영역 중앙에 크게 표시하고 실제 값/측정일을 아래 중앙에 배치한다. 그림·값·날짜 전체에 버튼 accent #C94F0C/상하96px의 전체 폭 배경과 ImageGen 벡터형 주황 배경을 적용한다. 글자는 흰색이다. 공통 IllustrationBackdrop은 흰 바탕에 생성 원본100%를 stretch로 표시해 위아래 경계를 보존하며 접근성 트리/터치를 방해하지 않는다. 0을 예상값으로 대체하지 않으며 날짜 미등록은 명시한다. 실측값이 없으면 배경과 그림 없이 기존 예상값/대기 안내 행을 유지한다. 그림 자체에는 숫자나 인증 표시가 없다.

손·실측 당도 강조 영역은 이미지 자체의 매끈한 주황 곡선·투명 경계로 본문 배경과 연결한다. 손3종 내부는 흰색이고 바깥 알파는 유지한다. 하단 일러스트 설명은 제거하며 손 옆 비교용 가정은 유지한다. 선택한 과일 사이즈(소과/중과/대과) 및 실측 당도 숫자는40px/48px bold이다. 기준 손 길이18cm와 비교용 가정은13px/20px, 당도 제목·날짜는17px/26px 흰색이다. 실측은 제목/값/날짜로 분리하고 미측정 안내는 유지한다.

실측 당도 영역은 투명 곡선과 그림·날짜가 겹치지 않도록 상하96px 여백을 확보한다. 손 비교 영역은64px를 유지한다.

- DEV-58 / AC-SRC-11: 자료 텍스트는 첨부 카드 안에서 생성·수정하고 blur/분석 전 저장한다. 대표사진은 대상별 representativeAssetId와 비공개 스냅샷에 저장하며 첫 성공 상품사진 자동 선택/별 지정/삭제 시 다음 사진 대체를 지원한다. 분석 및 공개 반영 시 유효한 상품사진 필수. product workspace는 representativeUri를 저장하며 기존 상품 대표를 초기값으로 사용한다. 대표 커버는 숨긴 섹션과 독립적이며 공개 반영 시 product.photos 첫 사진과 동기화한다. 공용 Photo는 /api/source-media 상대 경로를 API 주소로 해석한다.
- DEV-322: 공용 `Photo`의 상품 자리 표시는 높이 64 이하면 작은 그레이스케일 로고, 그보다 크면 기본 사진 `assets/brand/product-fallback.webp`(면색 + 그레이스케일 로고, 브랜드 원본과 별도 파일)다. 주소가 있어도 `onError`가 나면 마지막으로 실패한 주소를 기억하고 같은 자리 표시를 그린다(다른 주소로 바뀌면 그 주소를 불러 본다). 상품 사진이 아닌 자리(생산자 농가 대표 사진, 소식 사진)는 `productFallback={false}`로 예전처럼 작은 로고를 쓴다. 실제 상품 사진과 구분되도록 로고만 쓰고 감귤 사진은 쓰지 않는다.


## DEV-85 승인 로고 배치 (2026-10-19)

원본 PNG 4종은 `assets/brand/`에 보존하며 실제 렌더링은 `BrandLogo`의 wordmark/icon/full 세 형태를 사용한다. 소비자 홈은 글자형, 생산자 현황은 아이콘형(36×40, 좌우 12, 제목 간격 12), 생산자 로그인은 상단 글자형 없이 안내 제목 오른쪽 조합형이다. 로그인 제목은 사용자 승인 예외 30/32px semibold, 조합형은 172×129px와 x=-16/y=-10px의 광학 정렬을 쓴다. 320px 등 더 좁은 화면에서는 로고를 비율대로 축소해 제목 공간을 확보한다. 원본을 자르거나 변형하지 않는다.

`BrandHeader.logo`는 홈에서 wordmark/icon을 명시한다. DEV-287부터 다른 헤더와 사진 빈 상태도 승인된 로고를 사용한다. 흑백은 두 줄 조합형의 grayscale(1) 파생 PNG로 표시한다. 카카오/테스트 로그인 선택·계정 상태·버튼·라우팅 계약은 변경하지 않는다. 승인된 정적 검토 페이지는 `docs/design/brand-review/`에 보존한다.

## DEV-113 약관·처리방침·사업자 정보 (2026-10-22)

| 결정 | 이유 |
| --- | --- |
| 문안은 `src/legalContent.ts` 한 곳(지울 수 있는 타입만, import 없음). `LegalFooter`·`LegalDocument`(`src/Legal.tsx`)와 `scripts/legal-pages.mjs`(Node type stripping으로 직접 import)가 같이 쓴다 | SPA라 JS 없이 읽히는 정적 HTML이 따로 필요하고, 두 벌로 쓰면 문안이 어긋난다 |
| 사업자 정보는 `EXPO_PUBLIC_BUSINESS_{NAME,OWNER,REGISTRATION_NO,MAIL_ORDER_NO,ADDRESS,PHONE,EMAIL}`·`EXPO_PUBLIC_PRIVACY_OFFICER`에서 읽고, 값 있는 항목만 그린다. 하나도 없으면 ‘farmclub · 테스트 서비스’(로컬·Mock·값 없는 웹 배포만. 스토어용 EAS 빌드는 필수 값이 비면 `app.config.js`가 빌드를 멈춘다, DEV-476) | 값은 레포에 쓰지 않는다(AGENTS.md). policy.md 6장. 웹은 GitHub Actions 변수, 네이티브는 두 EAS 프로젝트의 `preview`·`production` 환경 변수에서 온다(DEV-131) |
| `LegalFooter`는 링크를 직접 열지 않고 `onOpen(path)`로 앱 라우터에 맡긴다 | ui 패키지는 expo-router에 의존하지 않는다 |
| 파일 이름은 `Legal.tsx`와 `legalContent.ts`. `legal.ts`는 macOS(대소문자 무시)에서 `Legal.tsx`와 충돌한다 | TS1149 |
| (DEV-116) 푸터는 `<Scroll footer={<LegalFooter … />}>` 슬롯으로 둔다. footer가 있으면 내용 컨테이너를 `flexGrow: 1`로 늘리고 footer를 `marginTop: 'auto'` + 위 여백 section(40)으로 붙인다 | 내용 바로 뒤에 두면 짧은 화면(카카오 운영 로그인)에서 푸터가 화면 중간에 뜬다. flexGrow는 footer가 있을 때만 켜 다른 화면에 영향이 없다 |
| (DEV-116) 고정 하단 바가 있는 로그인은 바 높이를 `onLayout`으로 재서 `Scroll bottom`으로 쓴다 | 바 높이가 상태(카카오 버튼만·테스트 계정 버튼·오류 문구)마다 달라 고정값이면 푸터와 바 사이가 빈다 |
| (DEV-372) `Scroll`은 선택적 `scrollRef`를 전달한다. `ModuleStory`는 편집기에서 일시적으로 펼칠 모듈을 받을 수 있다 | 편집 조작으로 특정 입력 칸에 이동하되 저장된 공개 여부는 건드리지 않는다 |
| (DEV-122) `LEGAL_VERSION`(동의 버전)과 `PRIVACY_EFFECTIVE`(시행일)를 따로 둔다. 동의를 받아 처리하는 항목이 바뀔 때만 버전을 올리고, 근거·고지 문구만 바뀌면 시행일과 변경 기록만 고친다. `test-legal.mjs`는 버전 날짜가 변경 기록에 있고 시행일보다 늦지 않은지, 시행일이 더 늦으면 마지막 변경 기록이 ‘다시 동의를 받지 않습니다’를 적는지 본다 | 버전을 올리면 생산자 앱 전체가 재동의 전까지 막힌다(#251/DEV-124). 법상 재동의는 동의 근거 항목이 바뀔 때만 필요하다(개인정보 보호법 제15조 제2항 후단, 제28조의8 제3항) |
| (DEV-423) 계정 삭제 안내 문안은 `accountDeletionPage(role)`(앱별), 정적 HTML만 `scripts/legal-pages.mjs`가 만든다. 탈퇴 뒤 남는 행 `RETAINED_AFTER_WITHDRAW`는 처리방침 제3조 표에 펼쳐 넣어 같은 배열을 쓰고, 다른 조문을 가리키는 칸(PostHog·오류 기록)만 안내에서 짧게 옮긴다. 탈퇴 시트의 지우는 줄·남는 줄(`WITHDRAW_REMOVED`·`WITHDRAW_KEPT`)도 여기 둔다. 남는 줄은 앱별이고, 남은 기록이 상대에게 보이는 문장(`WITHDRAWN_SEEN_AS`)을 시트와 안내가 같이 쓴다(DEV-434) | 처리방침·시트·안내가 따로 쓰이면 보관 기간·지우는 항목이 어긋난다. 처리방침 본문은 한 글자도 바뀌지 않게 표 행만 상수로 뺐다 |
## DEV-33 네이티브 분기 (ADR 0013)

- 화면 숨김 판단은 `src/foreground.ts`의 `inBackground()`(`AppState`; 웹에서는 `document.visibilityState`를 비춘다). `ChatThread`·`NewsRoom`·`useLiveList`가 쓴다.
- 비공개 사진 첨부(`PrivatePhotos`)는 웹 `<input type="file">`, 앱은 `src/pickPhoto.native.ts`(`expo-image-picker`)의 ‘사진 첨부’ 버튼. `upload`는 `File | PickedPhoto({uri, name, type, size})`.

## 팔로우 해제 뒤 소식방 (DEV-230, 2026-11-05)
- `Toast`에 `action`(라벨·동작)을 더했다. 행동 버튼이 있으면 오류 토스트처럼 4초. `onRetry`는 ‘다시 시도’ action과 같다.
- `FollowButton`의 `quiet`: 팔로우를 끊은 예전 팔로워의 소식방 헤더에서 강조색 대신 검정 테두리.
- `NewsRoom`은 `canReply=false`인데 본인 답장이 보이면 예전 팔로워로 본다(서버 새 필드 없음, AC-15-8). 이때 띠(`room-lapsed-banner`, `onRefollow`), 본인 답장 45%(`room-dimmed-reply`), 잠긴 입력(`room-locked-input`)을 그리고 `onLapsedChange`로 알린다(불러온 뒤에만).

## DEV-235/213 채팅 표시
모든 메시지에 sequence가 있으면 저장 순서로 정렬한다. 구 API 응답이 섞여 순번이 빠진 경우 전체를 시각순으로 정렬하고 동시각은 입력 순서를 유지한다. 무작위 messageId로 순서를 정하지 않는다. 전달 메시지는 내부 근거 요약을 표시하지 않는다.

## Android 앱 키보드·하단 인셋 (DEV-205, 2026-11-05)
- 두 앱 루트는 `KeyboardRoot`(`src/keyboard.tsx`)로 Stack을 감싼다. Android만 `KeyboardAvoidingView behavior="padding"`, 웹·iOS는 children 그대로(감싸는 View 없음). app.json `softwareKeyboardLayoutMode`는 쓰지 않는다: Android 15+ edge-to-edge에서 adjustResize가 창을 줄이지 않고, 네이티브 설정은 새 빌드가 필요하다.
- Android에서 키보드가 떠 있는 동안 `TabBar`·`BottomBar`는 그리지 않는다(`useKeyboardShown`). 루트가 올라가면 absolute 하단 바가 키보드 위에 떠 입력칸을 가린다.
- `ChatThread` 입력창 아래 여백은 앱에서만 하단 안전 영역을 더한다(키보드가 떠 있으면 뺀다). 웹은 20 그대로.
- `Sheet`(RN Modal)는 루트와 다른 창이라 루트 `KeyboardRoot`가 닿지 않는다. 그래서 `Sheet`가 Modal 안을 `KeyboardRoot`로 한 번 더 감싸고, 앱에서만 시트가 남은 높이에 맞춰 줄며(`flexShrink`, 위 여백 안전 영역+16) 안이 스크롤된다. 시트 ScrollView는 `keyboardShouldPersistTaps="handled"`라 키보드가 떠 있어도 저장 버튼이 첫 탭에 눌린다. 키보드가 떠 있는 동안 시트 아래 여백은 하단 안전 영역 없이 16이다(키보드가 그 자리를 덮음). 웹은 감싸지 않아 그대로(DEV-477). 앱에서 유리 면(`glass`: `BottomBar`, `sheetGlass`: `Sheet`·`PeekSheet`)은 흰 불투명(`tokens.color.background`)이다. `backdropFilter`가 웹에만 있어 앱에서 반투명이면 뒤 글자가 비쳤다. 웹은 반투명+blur 그대로. `Checkbox`의 `inline`은 가로로 늘어놓는 줄(flexWrap)용으로 글자 칸을 `flexShrink: 1`로 둔다(기본 `flex: 1`은 폭이 글자에 맞춰지는 줄에서 앱이 글자 칸을 0으로 계산함). Modal을 직접 쓰는 다른 부품(`MessageMenu`, `PhotoViewer`, 생산자 `SourceExclusions`, 소비자 `CheckoutChangeModal`·우편번호 찾기)은 입력칸이 없거나 화면 전체라 손대지 않았다.


### DEV-289
인용 답장과 서버 기준 10분 직접 응대 계약은 FEAT-12·13 DEV-289 절을 따른다. 전체 AI 설정의 다른 정책 필드는 보존하고 폴링은 설정 버전을 역행시키지 않는다. 주문 문의 접수의 별도 직접 응대는 일반 타이머와 구분한다.

DEV-289 사용자 후속: 답장은 말풍선 옆 20px 인용 답장 아이콘(44px 터치 영역), 답장 취소는 × 아이콘으로 표시한다. 전체 AI 전환은 생산자 채팅 헤더의 24px 반짝이 아이콘으로 옮기고 ON은 주황색·상태점, OFF는 회색·사선으로 구분한다. 접근성 이름·동작은 유지한다. 대기 상태는 활성화된 경우에만 별도 짧은 문구로 표시한다.

DEV-289 최종 사용자 지시: 헤더 AI 아이콘+하단 AI 답변 ON/OFF, 메시지 답장·수정은 우클릭/길게 누르기 메뉴로만 제공. 본인 메시지 텍스트 수정, 하단 이탤릭 수정됨. Modal 키보드·외부 클릭은 web.ts 플랫폼 도우미로 처리한다.

DEV-568(AC-12-26, 12/04 승인 안 C): 소비자 `ChatThread`(producer=false, replies)는 메뉴에 더해 농가·AI 글 말풍선 한 번 누르기로 `QuickReplyBar`(‘답장 | 복사’)를 연다. 대상·토글은 `chatReplyBar.ts`(canQuickReply·nextQuickReply). 웹 답장 아이콘(`ReplyHoverButton`)은 DOM mouseenter/leave·포커스로만 띄우고 `desktopPointer()`(composer, DEV-549 기준)일 때만 쓴다(RN Pressable hover는 안쪽 아이콘에 들어가면 바깥 hover를 끝내고, 휴대폰은 누르면 포커스가 남는다). 말풍선에 상시 노출하지 않는다.

소식방 생산자 메뉴 답장은 익명 인용 방송 composer를 열고, 1:1 채팅은 별도 private route를 연다. 인용 대상+본문이 같은 실패 재시도는 같은 idempotency key를 쓴다. 전송 확인에서 인용과 전체 팔로워 범위를 함께 보여주며 취소 시 발송하지 않는다.

## 기준표 토큰·공통 머리 (DEV-293, 2026-11-09)
- 기준: Figma 검토본 `TEN0IqovZJenoRqSIma3wL` '기준표'(당근 SEED 수치, DEV-292). 토큰 값은 `tokens.ts`가 원본이고 화면 명세 3장(screens.md)에 같은 숫자를 적는다.
- `HeaderBar`는 하위 화면 머리: 높이 56, ‹ + 왼쪽 18 굵은 제목. 가운데 제목은 없앴다. 뒤로가 없으면 제목이 시작선 16에서 시작한다.
- `LargeTitle`은 탭 첫 화면 머리: 높이 56, 왼쪽 22 굵은 제목. 예전 위 여백 56은 없앴다. `subtitle`은 생산자 화면(DEV-294)이 아직 넘겨서 남겼고 새 화면은 쓰지 않는다.
- `BrandHeader`는 높이 56, 왼쪽 16·오른쪽 아이콘 버튼 기준 16. 로고는 `BrandLogo` 애셋 그대로. 제목형은 22 굵게.
- `Button`의 `accessibilityHint`는 화면 읽기 전용 설명: 앱은 RN `accessibilityHint`, 웹은 눈에 안 보이는 글 + `aria-describedby`(react-native-web가 `accessibilityHint`를 내보내지 않아서).
- `tokens.color.photoOverlay`(검정 45%)는 상품 사진 위 원 버튼·1/N 표시 전용. `photoButton`(32%)은 생산자 사진 위 버튼이 계속 쓴다.
- `Button`은 두 앱 모두 52(`buttonProducer`는 예전 이름, 값 52). `compact`는 칩 32 + hitSlop 8.
- `Section divided`는 면색 8 띠 + 위 여백 24(주문서처럼 섹션이 이어지는 화면). 섹션 제목과 오른쪽 링크는 세로 가운데.
- `EmptyState`는 위 여백 24, 아이콘 32, 좌우 16. `big` prop은 지웠다(쓰는 곳 없음).
- `Price`는 검정 굵게(강조색은 CTA 하나만). `inline`(가격 옆 취소선, 홈 카드), `align="right"`(옵션 줄).
- `ProductPageBody`: 사진 300(`PRODUCT_PHOTO_HEIGHT`, 여러 장이면 넘겨 보기 1/N), `onBack`·`onShare`가 있으면 사진 위 원형 버튼, 판매자 줄(아바타·지역), 상품명·원산지 22+22, 받는 시기 줄(배송비·마감 보조), 옵션 줄마다 남은 박스(합치지 않음), 취소 규정 한 줄 + 펼치기. 남은 박스는 PR #542(DEV-291)의 `optionLeft`와 같은 식을 안에서 계산한다(머지 뒤 `optionLeft`로 바꾼다).
- `ModuleStory`·`DetailStory`: 본문 16, 섹션 제목 22, 히어로 이름 28, 일러스트 숫자 28·여백 32, 좌우 16.

## DEV-295 버블 채팅 구현 결정

화면 기준은 `docs/spec/conversation-ui-1.6.md` ‘버블 채팅 모양’. 숫자는 토큰을 쓰고, 새 고정값은 Figma의 아바타 36·입력줄 40뿐이다.
- 채팅 목록 탭은 `Messenger.tsx`의 `ChatTabs`(밑줄 탭 + 건수, 접근성 이름은 탭 이름만). DEV-518 뒤로는 생산자 채팅 탭만 쓴다(소비자 채팅 탭은 1:1만). `Storefront.tsx`의 `ChatChoices`·`ProductShelf`는 다른 화면이 쓸 수 있어 지우지 않고, 채팅·소식방은 `ChatTabs`·`NewsRoom.tsx`의 `RoomShelf`(한 줄 접힘, local state)를 쓴다.
- 묶음 계산은 순수 함수 `chatGroups.ts`(같은 보낸 사람·한국 날짜·분). `ChatBubble`은 `first`/`last`/`avatar`/`side`/`footer`로 아바타·이름·시각·읽음·하트·확인 요청을 그린다.
- 1:1 행은 위 간격(4/16)을 자기 높이에 담고 `chatRowGeometry(..., gap = 0)`로 보기 상태 복원 계산을 맞춘다. 시스템 문구도 첫 행 안에 둔다.
- `composer.tsx`: 1:1·소식방 공용 입력줄(40/40/40, 터치 48), 떠 있는 알약, 도구 칩, `copyToClipboard`(앱이 넘긴 expo-clipboard 도우미 우선, 없으면 웹 클립보드). ui 패키지에 의존성을 더하지 않는다.
- 사진 전체 화면은 `ViewablePhoto`/`PhotoViewer`(RN Modal). 누르는 칸을 사진 위 형제로 겹쳐 사진의 img 역할을 보조기술에 남긴다.
- `KeyboardRoot`·`useKeyboardShown`은 iOS·Android 공통(iOS는 will 이벤트). 웹은 그대로.

## DEV-296 AI 답변 확인 요청 깃발

화면 기준은 `docs/spec/conversation-ui-1.6.md` ‘AI 답변 확인 요청 깃발’.
- 상태·문구 계산은 순수 함수 `aiCheck.ts`(`aiCheckState`: `checkState`가 없는 옛 서버는 `reported`면 REQUESTED, `aiCheckLabel`, 확인 카드 인용 `aiCheckFollowUp`, 인용 머리글 `correctionQuoteLabel`, 목록 띠 `aiCheckBanner`). 테스트 `scripts/test-ai-check.mjs`.
- 칩·확인 카드는 `AiCheckCard.tsx`(`AiCheckChip`, `AiCheckCard`, 색 `AI_CHECK_COLOR`: 요청 = `error` 글자 + #FEF3F2 면, 확인·바로잡음 = #1B7F3B + #ECF7EF). 파일 이름을 `aiCheck.ts`와 다르게 둔 것은 대소문자를 가리지 않는 파일 시스템 때문이다.
- `ChatBubble`의 `check`(flagged = 빨간 테두리 1.5, struck = 회색 글자 + 취소선·근거 숨김)와 `labelSide`(‘AI 안내’ 옆 칩). `ChatThread`는 `confirmCheck`가 있으면(생산자) 깃발 답변 행 아래 확인 카드를 두고, 바로잡기는 기존 답장 인용(`replyTo`)을 쓴다. 입력칸 머리글은 확인 요청 중(REQUESTED)인 AI 답변을 인용할 때만 ‘AI 안내를 바로잡아요’(보내면 바로잡기). 상태는 불러온 목록의 최신 값으로 본다(다른 기기에서 ‘답이 맞아요’를 누르면 폴링 뒤 일반 머리글). ‘답이 맞아요’로 닫힌 답변을 인용하면 ‘선택한 메시지에 답장’(평범한 답장). 말풍선 인용 머리글 ‘AI 안내를 바로잡아요’는 불러온 목록에서 그 AI 답변을 인용한 첫 농가 답장에만(`correctionQuoteLabel(replyTo, messages, index)`). 깃발 답변은 묶음에서 빼서 라벨이 늘 보인다.
- `ConversationRow`의 `tag`/`tagLabel`(이름 옆 칩, 접근성 이름에 덧붙임). `Icon`에 `flag`.

## 소식별 읽음 수·팬 답장 시트 (DEV-297, 2026-11-10)
- `NewsRoom` 생산자 반응 줄은 `BroadcastStats`(‘읽음 N · ♥ N · 답장 N ›’, 문구 계산은 순수 함수 `fanReplies.ts`의 `broadcastStats`). DEV-467부터 카드 반응 줄 `ProducerReactions`가 대신한다(아래 절). ‘답장 N ›’은 `fanReplies` prop이 있을 때만 버튼이 되고 `FanReplySheet`를 연다.
- `FanReplySheet`는 API 주입형(`load`·`markRead`)이다. 열면 끝까지(최대 10쪽) 불러오고 `readThrough`까지 곧바로 읽음 처리한다. 점·칩은 처음 받은 목록을 쓰고 ‘안 읽음’은 `visibleReplies`로 거른다. ‘모두에게 답장’은 길게 누르기 ‘답장’과 같은 `replyTarget`(DEV-289 인용)으로, ‘1:1 채팅’은 `onPrivateReply`로 넘긴다.
- 소비자 `NewsRoom`은 `markRead` prop이 있고 답장할 수 있는 방(팔로우 중)일 때, 맨 아래에 있으면 가장 최근 방송 id로 한 번씩 부른다(같은 id는 다시 부르지 않고 실패하면 다음 기회에). 화면은 바뀌지 않는다.

## 표시용 WebP 사본 (DEV-325, 2026-11-15)
- 앱 코드가 `require`하는 장식·로고 PNG는 원본 대신 옆의 `<원본 이름>.display.webp`를 쓴다. 크기 = 코드에서 가장 크게 그리는 크기 × 3(소제목 아이콘 8종은 36px 표시라 ×4인 144px로 둔다), 원본보다 크면 원본 크기. `cwebp -q 82 -alpha_q 90 -m 6`(알파 유지). 원본 PNG는 출처 보존으로 그대로 둔다(로고 원본은 위 DEV-85 절대로 자르거나 변형하지 않고 사본만 더한다).
- 새 장식·로고를 더하거나 표시 크기를 키우면 사본도 다시 만든다. 크기 표와 명령은 `assets/source/README.md`·`assets/brand/README.md`.

## 사진 위 상태 표시 (DEV-327, 2026-11-15 → DEV-541, 2026-12-02)
- `SoldOutOverlay`(`SoldOutOverlay.tsx`)는 `Photo`를 감싸는 View다. `status`(`photoStatus(availability, soldOut)`로 고름)가 `soldOut`·`ended`면 같은 모서리 반경의 `#111111` 60% 막과 가운데 흰 굵은 ‘품절’·‘판매 완료’(글자 `soldOutFontSize(height)` = clamp(16, round(height × 0.116), 20), 줄 높이 ×1.3)를 얹는다. 60%는 보드 (가)의 55%를 올린 값이다: 흰 글자와 막 아래가 순백일 때 대비 4.94:1(55%는 4.17:1). `notOpen`이면 막 없이 왼쪽 위 8에 흰 92% 알약 ‘예약 시작 전’(#111 13/18 굵게)이다. `testID`는 `sold-out-overlay`·`ended-overlay`·`not-open-badge`, `pointerEvents="none"`, 바깥 여백은 감싼 View의 `style`로. `Photo`는 바꾸지 않는다.
- 판매 완료(`availability === "ENDED"`) 상세(`SaleRows`)는 받는 시기 `Fold`, `TrustRows`의 입금·최종 출하일 줄, 취소 규정 한 줄을 그리지 않는다. `TrustRows`는 줄이 없으면 `null`이라 부모 간격이 비지 않는다(FEAT-07 AC-07-3, DEV-541 12/03). 예약 시작 전은 그대로.
- 쓰는 곳은 소비자 홈 ‘제철 상품’ 카드와 농가 목록 줄뿐이다(AC-07-3, PM 11/15). 상품 상세·판매 품목·소식 선반에는 넣지 않는다.

## DEV-378 아이디 로그인 접기
`IdLoginSection`(`AuthForms.tsx`)은 `PasswordLoginForm`을 고치지 않고 감싼다. `collapsible`(카카오 켜짐)이면 '아이디로 로그인' 글자 링크(누르는 영역 48, `aria-expanded`, 꺾쇠는 `chevronDown`을 펼치면 180° 회전)로 접고 펼친다. 접힘은 `display: none`이라 적은 아이디가 남는다. `PasswordLoginForm`의 선택 콜백 `onErrorChange`로 실패 문구가 보이는 동안 접기를 막고 링크를 disabled·투명도 0.4로 둔다(오류 줄이 숨지 않게). 펼칠 때 웹에서만 누른 순간 아이디 칸에 포커스(iOS Safari 키보드), 스크롤은 다음 프레임. 로그인 화면의 카카오 설정 조회는 `withTimeout`(`timeout.ts`, 5초)으로 감싸 넘으면 설정 못 읽음으로 본다. `placement="footer"`는 사업자 정보 칸 바로 위(아래 간격 접힘 8·펼침 24)이고, 앱은 `Scroll`의 `footerGap`(기본 40)을 16으로 줄여 링크를 footer 안에 넣는다(FEAT-01 AC-01-35).

## DEV-454 UAT cycle 2
자동 전달 질문의 replyRequested는 생산자 1:1에서 원래 소비자 질문 말풍선 하단의 답장 요청 글자 액션으로 표시하고, 누르면 그 질문을 인용·포커스한다. 성공/실패 처리와 메시지 메뉴는 기존 인용 작성 흐름을 따른다(FEAT-13 DEV-454).

## 소식 카드 (DEV-467, 2026-11-24)
- `NewsRoom`은 방송(`broadcastId` 있는 메시지)만 `NewsCard`로 그리고, 소비자 답장은 `ChatBubble` 그대로 둔다(비공개 답장이 카드 밑 공개 댓글처럼 보이지 않게). 카드도 바깥 `Pressable`의 길게 누르기·우클릭 메뉴를 그대로 쓴다.
- 카드 폭·사진 배치는 순수 함수 `newsCard.ts`(`newsCardWidth` = min(창, 480) − 16×2, `newsPhotoRows`: 1장 4:3, 두 장씩 정사각형 줄(사이 2px), 홀수로 남은 마지막 한 장은 4:3, 2장 이상 ‘i/N’). 테스트 `scripts/test-news-cards.mjs`.
- 반응 줄: 소비자 `ReactionHalf` 두 칸(‘좋아요’ 접근성 이름·`aria-pressed`는 예전 하트와 같음, ‘농가에 답장’은 입력칸 포커스 · 비로그인 `onLogin` · 답장할 수 없는 방은 비활성). 서버가 소비자 인용 답장을 막아 고른 소식을 인용하지 않는다. 생산자 `ProducerReactions`는 접근성 이름 ‘읽음 N, 좋아요 N’·‘답장 N 모아 보기’를 유지한다.
- 그림자는 웹 `boxShadow`, 앱 `shadow*`·`elevation 1`. 아이콘은 새로 더하지 않았다(‘농가에 답장’은 `chat`).
- (2단계) 소비자 ‘농가에 답장’은 `replyPost`로 그 소식을 고르고 입력칸 위 ‘소식에 답장’ 줄(DEV-518에서 ‘농가만 봐요’를 뗌)(testID `room-reply-post`, 취소 48)을 보인다. 보낼 때 `send`의 다섯째 인자 `{broadcastId, attachmentIds}`. 소비자 사진은 `Composer` `tool` ‘+’가 `usePhotoAttach`의 숨긴 파일 칸을 바로 열고 `AttachedPhotoRow`(72×72 한 줄, ×·‘1/3’)로 보인다(1:1 `PrivatePhotos`는 그대로), 말풍선·`FanReplySheet`은 `PrivatePhoto`(눌러 크게). 멱등 키는 글·고른 소식·사진 id가 같을 때만 다시 쓴다.


## DEV-468 이모티콘

AC-12-21·22 / AC-15-14. optional emoticonId와 고정 캡션을 저장·전달한다. 공통 카탈로그 ID 외 값과 혼합 메시지는 거부한다. UI는 공통 + 도구·160px 투명 그림·독립 전송 초안 보존을 사용한다. 이모티콘만 보낸 소비자 메시지는 AI를 호출하지 않고, 기존 권한·멱등성·비공개 답장을 유지한다. 상세는 tasks/DEV-468.md.

## DEV-475 채팅방 주의·제재 안내 (원스토어 공지 29889)
- `ChatNotice`(`ChatNotice.tsx`)는 띠 + ‘채팅 이용 안내’ 시트(기존 `Sheet`). 문구·접기 조건은 순수 함수 파일 `chatNoticeCopy.ts`(대소문자만 다른 이름은 macOS에서 부딪혀 `Copy`를 붙임). 테스트 `scripts/test-chat-notice.mjs`(react-native-web + react-dom/server로 실제로 그리고, 띠가 루트의 조건 없는 직접 자식인지 TypeScript AST로 본다). 시트 안쪽은 `ChatNoticeSheetBody`로 따로 둬 Modal 없이 그려 본다.
- `ChatThread`·`NewsRoom`은 필수 prop `notice: { onSupport: (() => void) | null }`를 받아 루트 맨 위(스크롤 밖)에 띠를 그린다. 시트 셋째 줄은 `producer`로 고르고, `onSupport`가 null(운영팀 방)이면 넷째 줄과 ‘운영팀에 알리기’를 뺀다.
- 띠는 `surface` 면 + 아래 테두리, 14/20 두 줄(높이 57, `minHeight` 48). 운영팀 방(`onSupport` null)은 늘, 다른 방은 키보드가 뜬 높이 720 미만 창이나 높이 500 미만 창에서 12/16 한 줄로 그린다(앱 높이 33 + hitSlop 8로 터치 48, 웹은 hitSlop이 없어 `minHeight` 48). 화면 읽기 이름은 늘 전체 문구 + ‘채팅 이용 안내 보기’.
- `RoomMedia`의 앱 영상 포스터는 열 수 없는 주소(`https?:` 아님 — `data:` 영상)에 글자 띠 없이 흐린 재생 원만 두고 ‘영상을 열 수 없어요’로 읽힌다.
## DEV-478 카톡 방식 작성창 도구
`ComposerTools.useComposerTools`는 `tool`(‘+’ = 사진 고르기 바로 열기, `onPhoto` 없으면 없음), `trailing`(입력칸 안 웃는 얼굴), `above`(고른 이모티콘 큰 미리보기, 입력줄 바로 위 높이 176. Android 터치 때문에 절대 위치로 띄우지 않는다), `below`(키보드 자리 패널)를 돌려준다. `Composer`의 새 `trailing`이 있을 때만 입력칸과 버튼을 한 알약으로 감싸고, 없으면 예전 구조 그대로다. 이모티콘이 켜진 1:1(`ChatThread emoticons`)은 `usePhotoAttach`·`AttachedPhotoRow`로 사진을 바로 고르고, 이모티콘이 없는 대화(운영팀 문의 등)는 기존 `PrivatePhotos`를 유지한다. 테스트 라벨: ‘사진’(+), ‘이모티콘’(웃는 얼굴), ‘○○ 선택’, ‘○○ 보내기’, ‘이모티콘 선택 취소’, testID `emoticon-selection`.

## DEV-486 Sheet 위 겹침 자리·휴지통 아이콘
- `Sheet`의 `overlay`는 시트 상자 밖, Modal 안 바탕 위에 그린다. 앱 루트 `Toast`는 Modal 뒤에 그려져 시트를 연 동안 보이지 않으므로 시트 안 알림은 부르는 쪽이 `overlay={<Toast …/>}`로 넘긴다(생산자 판매 조건 시트).
- `Icon`에 `trash`(뚜껑·몸통·세로 두 줄, 24px 선 1.75) 추가.

### DEV-464 saved source layout integration (local r006 recovery)
Preserve the validated source-guided renderer as an optional page design. Store its bounded sections, source media and caption/text links with the existing private page snapshot JSON (no migration). Workspace validation rejects dangling text/photo references and media outside the product's allowed photos. Publication retains design metadata and resolves only publicly referenced photos; authenticated private previews resolve the same owned media. Legacy pages without design keep the existing rendering. A saved-layout page uses a versioned workspace reference at final initial-sale submission; rebase sales-term version changes only when the underlying page still exactly matches its published baseline. Source-copy workspaces retain their existing source-completeness and owner-review gates.

Local recovery editor uses the actual private workspace endpoints and inline editing in the same source-guided layout, with photo replace/remove and explicit private save; it is not an arbitrary-upload generation implementation. User-confirmed r006 fixture and source bytes remain local/ignored. No static fixture is presented as a fresh generation result.

## DEV-518 이름표·아이콘 (2026-12-02)
- `ConversationHeader` `badge`: 이름 옆 칩(testID `header-badge`, 높이 20, surface 바탕·테두리, 접근성 이름에 붙임). 소비자 AI 1:1 방의 ‘24시간 상담’.
- `composer.tsx` `AudienceLine`·`AUDIENCE_FARM`(‘농가 운영자만 봐요’, 자물쇠 14 + 굵은 caption, testID `composer-audience`): 소비자 소식방 입력칸 위에만. 1:1·운영팀 방은 두지 않는다.
- `NewsRoom` 소비자 반응은 `ReactionIcon`(48 터치, 아이콘 24, 빈/찬 하트·말풍선). 생산자 반응 줄은 그대로. `RoomShelf` `accent`(DEV-523): accentSoft 바탕 + accentPressed 굵은 머리. `accent`이고 상품이 있으면 화살표 대신 글자 알약 ‘상품 보기’/‘접기’(DEV-519, PM 승인 12/03). 판매 중 0개·품목만 있을 때도 같은 알약, 상품 0개·생산자 줄은 화살표. 접근성 이름 ‘판매 품목’ + `aria-expanded`는 그대로.
- `ChatNotice`: 정보 아이콘 16 + 보조색 caption(DEV-523). `Icon`: `info`, `chatPlus`.

## DEV-565 하단 고지의 한글 서비스명 (2026-12-03)
- 사이트 하단·정적 HTML의 통신판매중개자 고지 `BROKER_NOTICE`는 ‘팜클럽(farmclub)은 …’으로 쓴다(카카오 채널명 확인). 이용약관 머리글의 같은 고지는 약관 본문이라 `TERMS_BROKER_INTRO`로 떼어 두고, 바꿀 때는 약관 제4조 고지·부칙 절차를 따른다.


## 예약가 명확성 · DEV-624
- FEAT-07 AC-07-9: 유효한 취소선 비교 가격 옆에는 '마지막 기간 예약가'를 표시한다. 동일 옵션의 마지막 예약 기간 가격이며 과거 정상가·할인액을 뜻하지 않는다. 홈·상품 카드·상품 선반·상세·구매자 미리보기는 공용 Price를 쓴다.
- 날짜가 확인된 기간의 끝과 다음 시작이 정확히 하루 차이일 때만 같은 가격 구간을 연결한다. 기간 사이 공백·겹침은 별도 구간으로 남긴다. 잘못된 날짜는 표시·계산에 쓰지 않고, 유효하지 않은 금액(양의 안전한 정수 원 단위가 아님)은 비교·계단에서 제외한다. 날짜가 빠진 기존 생산자 미리보기의 시작일 유도 계약은 유지한다.
- 소비자 상세는 서버 시계로 현재 예약 기간의 다음 날 00:00 KST에 상품을 다시 읽는다. 같은 가격이 이어져도 매 기간 경계를 확인한다. 기간 사이에는 다음 실제 시작 시각을 사용한다.
- 갱신 중·실패한 만료 응답으로 새 예약을 진행하지 않는다. 오래된 가격·기한·계단을 숨기고, 옵션 시트를 닫되 고른 옵션·수량 상태는 유지한다. 기존 오류 재시도와 10초 후 자동 재확인을 제공한다. 화면을 벗어나면 타이머를 해제하고 foreground 복귀 때 확인한다.
- 홈의 일 단위 카운트다운은 한국 날짜가 바뀌면 다시 읽는다. 만료 후 실패하면 가격 카드는 로딩 상태로 숨기고 '예약가 다시 확인'을 제공한다. 새 홈 응답에 이전 가격 비교 보강 데이터를 섞지 않는다.
- FEAT-08 AC-08-8의 서버 가격 재확인·명시적 재동의, R-25의 이미 결제한 주문 가격 스냅샷은 그대로다. 차액·절약 문구는 추가하지 않는다.

- DEV-624 호환성: 브라우저·공유 Mock은 고정된 데모 기준일을 쓰므로 기기 날짜에 따른 자동 만료를 적용하지 않는다. 화면 복귀 재조회는 유지하고 실 API 모드에만 서버 시각 경계 갱신을 적용한다.
