# 0005 지표: PostHog, I1부터

- 상태: 결정 (2026-10-07)
- 관련: PRD 4장, N-05

## 결정
PostHog Cloud(무료)를 I1부터 쓴다. 화면 이벤트는 앱에서, 결제·취소·구매 확정 같은 확정 사실은 서버에서 보낸다. 이벤트에 개인정보와 메시지 본문을 넣지 않고 내부 사용자 ID만 쓴다.

## 결과
- 주문 전환율, 이른 단계 주문 비중, 팔로우 → 주문, 답장률, AI 자체 해결률, AI 초안 게시율, 출하 전 취소율을 대시보드로 본다.
- 리전은 US Cloud(`https://us.i.posthog.com`)로 정했다(2026-10-18, TQ-01, DEV-71).
- 앱은 `packages/analytics`가 키가 있을 때만 켠다. 세션 녹화는 입력칸과 개인정보가 보이는 화면·메시지 영역의 글자를 가린다(트래킹 플랜).
- 2026-11-26 갱신(DEV-436): iOS·Android 앱도 보낸다. 키는 EAS `production` 환경에만 넣어 스토어 배포 앱만 켜지고 `internal`·`preview` 빌드는 꺼진다.
- 2026-11-27 고침(DEV-436): 원스토어에 올린 앱이 `internal` 프로필 APK(preview 채널, 소비자 v12·농가 v9)여서 키를 `preview` 환경에도 넣고 `eas update --channel preview`로 켠다. 같은 채널의 팀 테스트 APK도 보내므로 분석에서는 `isTestAccount`로 뺀다. 스토어 앱을 production 프로필 빌드로 바꾸면 `preview` 키를 지운다. 앱은 세션 녹화를 하지 않는다. 처리방침은 2026-11-27 고지·바로 시행(PM 결정: 사업 운영 전 테스트 단계).
- 2026-11-28 갱신(DEV-498): 서버의 예상 못 한 오류(500)도 `$exception`으로 보낸다(`server/app/analytics`, 응답 뒤 백그라운드, 실패해도 응답 불변, 키가 없으면 꺼짐, 메시지는 첫 줄만, SQL·쿼리 값 앞까지 자른 뒤 앱과 같은 규칙으로 정리).
- 2026-11-28 갱신(DEV-496): 오류 추적도 PostHog로 한다(Sentry를 따로 두지 않음). 웹·앱의 잡히지 않은 JS 예외·Promise 거부를 `$exception`으로, 앱 JS 스레드 5초 이상 멈춤을 `app_not_responding`으로 보낸다. `before_send`가 오류 메시지의 이메일·4자리 이상 숫자·URL 쿼리를 지운다. 이유: 이미 수탁자인 PostHog로 새 의존성·새 수탁자 없이, 네이티브 모듈 없이(JS만) 원스토어 앱에 `eas update`로 내보낼 수 있다. 네이티브 크래시는 다음 스토어 빌드 때 `@posthog/react-native-plugin`으로 검토한다.
- 2026-11-29 갱신(DEV-497): 앱(iOS·Android)의 Android ANR과 네이티브(Java/Kotlin·NDK) 크래시는 **Sentry**(`@sentry/react-native`)로 모은다(팀 결정 11/29, Zahra·박현). 이유: PostHog는 Android ANR을 Google Play Console에서만 가져오는데 앱은 원스토어에 있고, 모바일 SDK(posthog-react-native 4.87.3, @posthog/react-native-plugin 2.13.3, posthog-android 3.74.2, 11/29 확인)에 ANR 감지가 없다. 역할 분담: Sentry는 ANR(UI 스레드 5초, Android SDK)·네이티브 크래시·앱 JS 예외, PostHog는 화면 이벤트·웹 오류·서버 500 오류와 JS 멈춤 `app_not_responding`(Sentry가 원스토어 심사를 못 넘으면 베타의 백업, 12/5 판단). DSN은 EAS 환경 변수 `EXPO_PUBLIC_SENTRY_DSN`에만 두고 없으면 초기화하지 않는다(웹·로컬·Mock·CI는 꺼짐, 웹 빌드에는 SDK를 넣지 않음). 개인정보 기본 전송 끔(`sendDefaultPii: false`), 사용자는 내부 ID만, 화면 캡처·뷰 계층·세션 리플레이·성능 트레이싱 끔, JS 이벤트 메시지와 브레드크럼은 DEV-496과 같은 규칙으로 정리한다. 처리방침에 Sentry를 넣는 일은 #890(Zahra)이 새 빌드가 나가기 전에 한다.
- 2026-12-01 갱신(DEV-503): 처리방침 제5·6·10·14조에 Sentry(Functional Software, Inc., 미국, 90일 보관)를 넣었다(2026-12-01 바로 시행). Sentry 조직 `snu-nemo`의 두 프로젝트(`farmclub-consumer`·`farmclub-producer`)는 미국 리전이고, 12/1 'Prevent Storing of IP Addresses'를 켜 IP를 저장하지 않는다. EAS `EXPO_PUBLIC_SENTRY_DSN`은 `preview`·`production` 둘 다에 있다.
- 2026-12-08 갱신(DEV-588): 생산자 앱(iOS·Android)만 PostHog 세션 리플레이를 켠다. 생산자 앱에 `@posthog/react-native-plugin`(~2.13.3, `posthog-react-native` 4.81.10에 맞는 2.x 마지막 판; 3.0은 4.88.4 이상 필요)을 넣고, 소비자 앱은 Metro에서 이 플러그인을 막아 그대로 둔다. 생성자 `enableSessionReplay`는 false로 두고 이용자가 앱 안에서 동의한 경우에만 `startSessionRecording()`, 철회·로그아웃하면 `stopSessionRecording()`. 입력칸·글자·이미지 전부를 가리고(`maskAllTextInputs`·`maskAllImages`), 채팅·출하·입금 계좌·가입 등 개인정보 화면은 `ph-no-capture`로 화면째 가리며, Android 로그·iOS 네트워크 기록은 보내지 않는다. 네이티브 모듈이라 OTA(`eas update`)로는 못 나가고 새 빌드·스토어 심사가 필요하다(fingerprint runtime version이 바뀜). PostHog 프로젝트에서 Session replay 수신이 켜져 있어야 실제로 받는다. 처리방침은 2026-12-08 고지·바로 시행.
- 2026-12-10 갱신(DEV-590): 소비자 앱도 같은 방식으로 세션 리플레이를 켠다. 소비자 앱에 같은 플러그인을 넣고 DEV-588의 소비자 Metro 막기(`apps/consumer/metro.config.js`)를 지웠다. 동의 규칙·저장(`@farmclub/analytics` `replayConsent`·`useReplayConsent`)과 시트·설정 줄(`@farmclub/ui` `ReplayConsentSheet`)은 두 앱 공용으로 옮겼다. 소비자 앱은 로그인 없이 둘러볼 수 있어 로그아웃 중에는 묻지도 녹화하지도 않고, 웹 `PRIVATE_PATHS.consumer`에 내 정보·내 주문·주문서·소식방(농가 페이지)·로그인 화면을 더해 화면째 가린다. 소비자 앱도 새 빌드·스토어 심사가 필요하고(fingerprint가 바뀌어 그 뒤 OTA는 새 빌드에만 닿는다) 처리방침은 2026-12-08 고지·바로 시행.
