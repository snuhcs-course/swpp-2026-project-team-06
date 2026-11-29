// Sentry 오류·ANR 수집(DEV-497) — 웹. 웹 빌드에는 Sentry를 넣지 않으므로 아무것도 하지 않는다.
// iOS·Android 구현은 crash.native.ts(@sentry/react-native). 웹 오류는 PostHog 오류 추적(DEV-496)이 보낸다.
import type { AppName } from "./privacy";

/** 웹에서는 켜지 않는다. 항상 false */
export function startCrashReporting(_app: AppName): boolean {
  return false;
}

/** 웹에서는 아무것도 하지 않는다 */
export function setCrashUser(_userId: string | null): void {}
