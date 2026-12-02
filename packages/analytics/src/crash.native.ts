// Sentry 오류·ANR 수집(DEV-497, ADR 0005) — iOS·Android(@sentry/react-native). 웹은 crash.ts(아무것도 하지 않음).
// - EXPO_PUBLIC_SENTRY_DSN이 비면 초기화하지 않는다. DSN은 EAS 환경 변수로 빌드 때 넣고 레포에 쓰지 않는다.
// - Android ANR(UI 스레드 5초)과 Java/Kotlin·NDK 크래시는 네이티브 SDK가 잡는다. JS 예외도 함께 잡는다.
// - PostHog 오류 추적·JS 멈춤(`app_not_responding`, DEV-496)은 그대로 둔다(베타 백업).
// - 옵션·정리 규칙은 privacy.ts의 crashReportingOptions·scrubCrashEvent·scrubCrashBreadcrumb(순수 함수, 테스트 대상). 사용자 구분은 내부 userId만(N-05).
declare const process: {
  env: {
    EXPO_PUBLIC_SENTRY_DSN?: string;
  };
};
declare const __DEV__: boolean | undefined;

import * as Sentry from "@sentry/react-native";
import * as Updates from "expo-updates";

import { crashReportingOptions, type AppName } from "./privacy";

const DSN = process.env.EXPO_PUBLIC_SENTRY_DSN;

let started = false;

/** 앱 루트(_layout)에서 모듈을 읽을 때 한 번 부른다. DSN이 없으면 아무것도 하지 않는다. 켜졌는지 돌려준다 */
export function startCrashReporting(app: AppName): boolean {
  if (started) return true;
  const options = crashReportingOptions({
    dsn: DSN,
    app,
    dev: typeof __DEV__ !== "undefined" && !!__DEV__,
    channel: Updates.channel,
  });
  if (!options) return false;
  try {
    Sentry.init(options);
    started = true;
  } catch {
    /* 오류 수집이 앱 시작을 막지 않게 삼킨다 */
  }
  return started;
}

/** 로그인하면 내부 userId만, 로그아웃하면 지운다. 꺼져 있으면 아무것도 하지 않는다 */
export function setCrashUser(userId: string | null): void {
  if (!started) return;
  try {
    Sentry.setUser(userId ? { id: userId } : null);
  } catch {
    /* 무시 */
  }
}
