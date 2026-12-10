# packages/analytics spec

> 지키는 규칙: N-05 · 결정: ADR 0005(PostHog), stack.md TQ-01(US Cloud)
> 이벤트 이름·속성 원본: docs/spec/tech-design/README.md "트래킹 플랜" (여기에 다시 쓰지 않는다)

## 역할
두 웹앱(소비자·생산자)이 PostHog로 화면 이벤트·세션 녹화·히트맵을 보내는 공용 패키지. 확정 사실(결제·취소 등)은 서버(`server/app/analytics`)가 보낸다.

## 구조
- `src/index.ts`: 공개 API. `src/client.ts`(웹, posthog-js 초기화·pageview·identify·reset·`track`) / `src/client.native.ts`(iOS·Android, posthog-react-native: `screen`·identify·reset·`track`, 두 앱 모두 동의하면 세션 리플레이(`useSessionReplay`·`ReplayMask`, DEV-588 생산자·DEV-590 소비자), 허용 호스트 검사 없음, DEV-33)
- `src/privacy.ts`: posthog-js 없이 도는 개인정보 규칙(가릴 경로, 녹화 글자 가리기, 속성 허용 목록, URL 쿼리 지우기, Sentry 옵션·이벤트 정리). `scripts/test-analytics.mjs`가 검사한다
- `src/replayConsent.ts`(순수, `scripts/test-replay-consent.mjs`)·`src/replayConsentStore.ts`(`useReplayConsent`·`useReplayConsentPrompt`): 화면 사용 기록 동의 규칙과 저장(두 앱 공용, DEV-590에서 생산자 앱 `lib/`에서 옮김). 시트·설정 줄 모양은 `@farmclub/ui` `ReplayConsentSheet`
- `src/crash.ts`(웹, 아무것도 안 함) / `src/crash.native.ts`(iOS·Android, `@sentry/react-native`: `startCrashReporting`·`setCrashUser`, DEV-497)

## 계약
- 빌드 변수 `EXPO_PUBLIC_POSTHOG_KEY`(없으면 꺼짐), `EXPO_PUBLIC_POSTHOG_HOST`(기본 `https://us.i.posthog.com`), `EXPO_PUBLIC_POSTHOG_HOSTS`(쉼표 구분 허용 호스트, 기본 `farmclub.kr,farm.farmclub.kr`). 배포는 레포 변수 `APP_POSTHOG_KEY`·`APP_POSTHOG_HOST`
- 접속 호스트가 허용 목록에 정확히 일치할 때만 켠다(`isAllowedHost`). `*.vercel.app`·`demo.farmclub.kr`·localhost에서는 키가 있어도 꺼진다(DEV-125)
- 앱은 `SessionProvider`에서 `useAnalytics`를 한 번 부르고, 화면은 `track`만 쓴다
- Sentry(DEV-497): 빌드 변수 `EXPO_PUBLIC_SENTRY_DSN`(EAS 환경 변수, 없으면 꺼짐). 앱 루트 `_layout.tsx`가 모듈을 읽을 때 `startCrashReporting(app)`을 한 번 부르고, 사용자는 `useAnalytics`가 `setCrashUser(userId)`로 넣는다
- 화면 일부만 녹화에서 가릴 때는 글자에 `<T masked>`(packages/ui), 영역에 `data-ph-private` 속성(`privateArea`를 View에 펼침). `privateArea`는 플랫폼별이라 앱에서는 `ph-no-capture`가 된다(DEV-588)
- 앱 세션 리플레이(DEV-588): 앱은 루트 레이아웃을 `ReplayMask`로 감싸고(개인정보 화면을 화면째 가림), 녹화를 켤지는 앱이 정해 `useSessionReplay(app, on)`에 넘긴다(두 앱 모두 확인한 로그인 사용자가 동의했을 때만. 소비자 앱 둘러보기(로그아웃)는 꺼짐). `replayAvailable(app)`이 false면(웹, 키 없음, 대상 앱 아님) 동의를 묻지 않는다. 녹화 대상 앱·설정·가림 경로는 `privacy.ts`(`REPLAY_APPS`·`REPLAY_CONFIG`·`isReplayMaskedPath`) 가림을 풀 때는 라벨을 떼지 않고 `REPLAY_OPEN_PROPS`로 바꿔 끼운다(`replayMaskProps`): Android는 뗀 라벨을 View에서 지우지 않아 가림이 남는다(DEV-599).

## 구현 결정
| 날짜 | 결정 | 이유 | 관련 |
| --- | --- | --- | --- |
| 2026-10-18 | 키가 없거나 웹이 아니면 초기화하지 않는다 | 로컬·Mock·CI·Playwright에서 외부 전송 없음 | DEV-71 |
| 2026-10-18 | 화면 전환 pageview는 Expo Router `usePathname`으로 직접 보낸다(`capture_pageview: false`) | 앱 경로 단위로 퍼널을 만든다 | DEV-71 |
| 2026-10-18 | identify는 내부 `userId`만, 사람 속성은 `app`·`role`·`isTestAccount`만 | N-05 | DEV-71 |
| 2026-10-18 | 녹화는 입력칸 전부, 개인정보 경로(`PRIVATE_PATHS`)의 글자 전부, `data-ph-private` 영역의 글자를 가린다. 네트워크·콘솔 녹화 끔 | N-05. RNW는 `className`을 받지 않아 `ph-no-capture` 대신 속성을 쓰고, Sheet는 portal이라 경로 기준을 함께 쓴다 | DEV-71 |
| 2026-10-18 | 자동 수집은 요소 글자·속성을 보내지 않는다(`mask_all_text`·`mask_all_element_attributes`), URL 쿼리는 `before_send`에서 지운다(히트맵 `$heatmap_data`의 URL 키 포함) | 클릭한 카드의 주소·이름, 검색어·복귀 경로가 섞이지 않게 | DEV-71 |
| 2026-10-18 | 소비자 앱 퍼널 끝은 ‘입금을 마쳤어요’(`deposit_reported`). 입금 확인(`order_paid`)은 서버가 보낸다 | DEV-68 무통장 입금 | DEV-71 |
| 2026-10-18 | `track` 속성은 트래킹 플랜 키만 남긴다(`cleanProps`) | 타입을 우회한 개인정보 차단 | DEV-71 |
| 2026-10-21 | 내 정보·주문·주문서·입금 안내는 경로째 가리지 않고 법적으로 개인정보인 글자만(판매자 공개 표시 항목·사유는 열어 둠) `T masked`(packages/ui)·`privateArea`로 가린다. 경로 패턴은 `*`로 한 칸을 맞춘다 | 경로째 가리면 메뉴·버튼까지 `***`가 돼 test2 녹화를 읽을 수 없었다 | DEV-104 |
| 2026-10-23 | 키·웹 검사 다음에 접속 호스트를 허용 목록(`PRODUCTION_HOSTS`, 정확히 일치)과 비교해 아니면 초기화하지 않는다. 목록은 빌드 변수 `EXPO_PUBLIC_POSTHOG_HOSTS`로만 바꾸고 배포 워크플로 변수는 늘리지 않는다 | 같은 운영 빌드가 `*.vercel.app`·`demo.farmclub.kr`에서도 열려 팀원·평가자 접속이 실사용자 지표에 섞였다. 운영 도메인은 ADR 0012에 고정돼 있어 레포 변수로 둘 이유가 없고, 필요하면 빌드 변수로 덮어쓴다. `www.farmclub.kr`은 308 리다이렉트라 뺀다 | DEV-125 |
| 2026-10-23 | 네이티브는 `client.native.ts`(posthog-react-native). 화면 전환은 `screen(pathname)`, 앱 수명 이벤트는 SDK가 보내고 세션 녹화는 끈다. 허용 호스트 검사(DEV-125)는 웹에만 둔다 | 네이티브 빌드는 운영 서버에만 붙고 호스트가 없다. 키는 EAS 환경 변수 `EXPO_PUBLIC_POSTHOG_KEY` | DEV-33 |
| 2026-11-12 | 생산자 앱 이벤트 8개(`product_editor_opened`·`draft_requested`·`sale_start_requested`·`deposit_decided`·`invoice_saved`·`order_shipped`·`producer_reply_sent`·`form_error_shown`)와 기존 이름 `draft_created`를 `AppEvents`에 더한다. enum 속성 값은 `ENUM_VALUES` 한 곳에서 타입과 `cleanProps` 런타임 검사를 함께 만들고, 정해진 값이 아니면 버린다. 숫자는 유한한 0 이상만 남긴다 | enum 자리로 사유·메시지 글자가 새지 않게(N-05). 파일럿 지표(트래킹 플랜 "파일럿 지표") | DEV-312 |
| 2026-11-28 | 오류 추적은 PostHog SDK의 자동 수집(잡히지 않은 예외·Promise 거부, 콘솔 제외)을 웹·앱에서 켜고, `before_send`의 `scrubException`이 오류 메시지의 이메일·4자리 이상 숫자·URL 쿼리를 지우고 200자로 자른다. 파일·함수·줄 위치는 남긴다 | TA 필수 telemetry(Crash report). 새 의존성·수탁자 없이 JS만 바꿔 원스토어 앱에 `eas update`로 보낸다. 오류 메시지에 입력값이 섞일 수 있다(N-05) | DEV-496 |
| 2026-11-28 | 앱 멈춤은 `anr.ts`가 1초 타이머의 늦음으로 잰다. 앱이 앞에 있는 동안 5초 이상 늦으면 `app_not_responding`(blockedMs)을 한 번 보내고, 백그라운드에서 돌아오면 다시 잰다. 네이티브(UI 스레드) 멈춤은 잡지 않는다 | TA 필수 telemetry(ANR rate < 1%). Android ANR 기준 5초 | DEV-496 |
| 2026-11-29 | 앱 ANR·네이티브 크래시는 Sentry(`@sentry/react-native` ~7.11.0, Expo SDK 57 권장 버전)로 모은다. DSN이 없으면 초기화하지 않고, 웹은 `crash.ts`(빈 함수)라 웹 번들에 SDK가 없다. 옵션은 `privacy.ts` `crashReportingOptions` 한곳: `sendDefaultPii: false`, 화면 캡처·뷰 계층 끔, 리플레이·트레이싱·프로파일링 키 없음, 네이티브 크래시·ANR·NDK 켬, 세션 켬. release·dist는 SDK의 네이티브 값, environment는 EAS Update 채널 | TA 필수 telemetry(ANR rate). 원스토어 앱이라 PostHog로는 Android ANR을 못 잰다. N-05 | DEV-497 |
| 2026-11-29 | JS 이벤트는 `beforeSend`(`scrubCrashEvent`)가 메시지·예외 값을 `scrubErrorText`로, 파일·요청 주소의 쿼리를 지우고, 요청은 주소만·사용자는 ID만 남긴다. 브레드크럼은 `beforeBreadcrumb`(`scrubCrashBreadcrumb`)가 콘솔·터치·UI 기록을 버리고 data는 url·method·status_code·from·to만 남긴다. 네이티브 ANR·크래시 이벤트는 `beforeSend`를 거치지 않지만 거기 붙는 브레드크럼·사용자는 JS에서 정리된 것이 복사된다 | PostHog `$exception`(DEV-496)과 같은 규칙. 오류 메시지·콘솔에 입력값이 섞일 수 있다 | DEV-497 |
| 2026-11-29 | PostHog 오류 추적과 `app_not_responding`(DEV-496)은 그대로 둔다 | 베타 백업(새 빌드 심사가 12/5까지 안 끝나면 이 값으로 보고), 웹 오류는 PostHog만 | DEV-497 |
| 2026-12-02 | identify 사람 속성에 `isTester`(`isTestAccount` 또는 `opsTester`)를 더한다. 계산은 `privacy.ts` `personProps` 한곳이고 `isTestAccount`는 그대로 보낸다. 서버 사용자 응답에 `opsTester`가 생겼다 | 팀원은 일반 카카오·아이디 계정이라 시드 테스트 표시로는 빠지지 않는다. 손으로 넣던 ID 목록 대신 관리자 표시 하나로 뺀다. 기존 필터를 베타 직전에 끊지 않는다 | DEV-504 |
| 2026-12-08 | 앱 세션 리플레이는 생산자 앱만, 이용자가 동의한 경우에만 켠다. 생성자 `enableSessionReplay`는 두 앱 모두 false, 생산자만 `sessionReplayConfig`(`maskAllTextInputs`·`maskAllImages`·`maskAllSandboxedViews` true, `captureLog`·`captureNetworkTelemetry` false)를 넘기고 `startSessionRecording`/`stopSessionRecording`으로 켜고 끈다. 네이티브 플러그인 `@posthog/react-native-plugin` ~2.13.3은 생산자 앱 의존성(소비자는 Metro에서 막음). 개인정보 화면(`PRIVATE_PATHS.producer` + `/news`·`/support`)은 `ReplayMask`가 `ph-no-capture`로 화면째 가리고, `privateArea`는 앱에서 `ph-no-capture`. Text에는 라벨을 넣지 않는다 | 화면 흐름으로 생산자 앱 문제 원인을 찾는다. 동의 없이 녹화하지 않는다(N-05, 애플 심사 지침 2.5.14). `enableSessionReplay`는 시작 때 한 번만 읽혀 동의 뒤 켜는 데 못 쓴다. 3.0 플러그인은 posthog-react-native 4.88.4 이상 필요. 라벨은 낭독기가 읽어 Text 대신 감싼 View에만 | DEV-588 |
| 2026-12-08 | 소비자 앱도 세션 리플레이를 켠다(`REPLAY_APPS` 두 앱, 같은 `REPLAY_CONFIG`). 소비자 앱에 `@posthog/react-native-plugin` ~2.13.3을 넣고 소비자 Metro 막기를 지운다. 동의 규칙·저장·묻기 상태는 이 패키지(`replayConsent.ts`·`replayConsentStore.ts`), 시트·설정 줄은 `@farmclub/ui`로 옮겨 두 앱이 같이 쓴다(앱은 잇기만). 소비자 가림 경로는 웹 `PRIVATE_PATHS.consumer` + `/me`·`/orders`·`/checkout`·`/news`·`/farms/*`·`/login`. 묻기는 탭 레이아웃이 로그인·관문 없음·탭 포커스일 때만 | 같은 문구·동작을 두 벌로 두지 않는다. `@farmclub/ui`가 `@farmclub/analytics`를 부르지 않게(새 패키지 의존 없음) 시트는 모양만 받는다. 앱에서는 웹처럼 글자만 가리는 대신 개인정보가 섞인 화면을 통째로 가리는 편이 빠뜨림이 적다. 농가 페이지 `/farms/<id>`가 소식방이라 그 아래 정보·이야기까지 함께 가린다 | DEV-590 |
