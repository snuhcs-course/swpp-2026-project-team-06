// 공개 API. 전송 구현은 플랫폼별 파일: client.ts(웹, posthog-js) · client.native.ts(iOS·Android, posthog-react-native, DEV-33)
// 오류·ANR 수집: crash.ts(웹, 아무것도 안 함) · crash.native.ts(iOS·Android, @sentry/react-native, DEV-497)
// 앱 세션 리플레이(DEV-588): replayAvailable·useSessionReplay·ReplayMask, privateArea는 플랫폼별(앱 ph-no-capture, 웹 data-ph-private)
export { ReplayMask, privateArea, replayAvailable, track, useAnalytics, useSessionReplay } from "./client";
export { startCrashReporting } from "./crash";
// 화면 사용 기록 동의(DEV-588 생산자, DEV-590 소비자): 저장·묻는 때. 시트 모양은 @farmclub/ui ReplayConsentSheet
export { replayOn, type ReplayConsent } from "./replayConsent";
export { useReplayConsent, useReplayConsentPrompt } from "./replayConsentStore";
export {
  PRIVATE_PATHS,
  PRODUCTION_HOSTS,
  isAllowedHost,
  isPrivatePath,
  parseHosts,
  errorArea,
  type AppEventName,
  type AppEvents,
  type AppName,
  type DepositDecision,
  type DraftResult,
  type DraftTrigger,
  type FormErrorCode,
  type ProducerScreen,
  type ProductFlow,
  type ReasonKind,
  type ReplyKind,
  type RequestKind,
  type FarmVia,
  type ContentKind,
  type MessageRoom,
  type ErrorArea,
  type ErrorBoundaryKind,
} from "./privacy";
