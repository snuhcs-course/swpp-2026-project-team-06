// PostHog 화면 이벤트(ADR 0005) — iOS·Android(posthog-react-native, DEV-33). 웹은 client.ts(posthog-js).
// - EXPO_PUBLIC_POSTHOG_KEY가 비면 아무것도 하지 않는다. 키는 EAS 환경 변수로 빌드 때 넣는다.
// - 세션 리플레이(DEV-588 생산자, DEV-590 소비자): 두 앱 모두 사용자가 동의한 경우에만 `useSessionReplay`가 켠다. 입력칸·글자·이미지를 가리고
//   개인정보 화면은 `ReplayMask`가 화면째 가린다. 히트맵은 없다. 허용 호스트 검사(DEV-125)는 웹 전용이라 여기엔 없다.
// - 사용자 구분은 내부 userId만(N-05). 이름·연락처·주소·메시지 본문은 보내지 않는다.
// - 오류 추적(DEV-496): 잡히지 않은 JS 예외·Promise 거부를 `$exception`으로 보낸다. 메시지의 개인정보는 before_send가 지운다.
// - 앱 멈춤(DEV-496): JS 스레드가 5초 이상 멈추면 `app_not_responding`(anr.ts).
// - Sentry(DEV-497): 로그인한 내부 userId를 오류·ANR 보고에도 넣는다(crash.native.ts). PostHog 키가 없어도 따로 돈다.
declare const process: {
  env: {
    EXPO_PUBLIC_POSTHOG_KEY?: string;
    EXPO_PUBLIC_POSTHOG_HOST?: string;
  };
};

import { usePathname } from "expo-router";
import { PostHog } from "posthog-react-native";
import { createElement, useEffect, type ReactNode } from "react";
import { AppState, View } from "react-native";

import { ANR_TICK_MS, createStallDetector } from "./anr";
import { setCrashUser } from "./crash";
import {
  NO_CAPTURE_PROPS,
  REPLAY_APPS,
  cleanProps,
  isReplayMaskedPath,
  personProps,
  scrubException,
  scrubUrls,
  sessionReplayOptions,
  type AppEventName,
  type AppEvents,
  type AppName,
} from "./privacy";

const KEY = (process.env.EXPO_PUBLIC_POSTHOG_KEY || "").trim();
const HOST = (
  process.env.EXPO_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com"
).replace(/\/+$/, "");

let client: PostHog | null = null;
/** identify한 userId. reset하면 null */
let identifiedAs: string | null = null;

/** 키가 있으면 한 번 초기화한다. 꺼져 있으면 null */
function start(app: AppName): PostHog | null {
  if (client) return client;
  if (!KEY) return null;
  client = new PostHog(KEY, {
    host: HOST,
    // 앱 설치·열기·백그라운드 이벤트. 화면 전환은 Expo Router 경로로 직접 보낸다(useAnalytics)
    captureAppLifecycleEvents: true,
    // 시작 때는 녹화하지 않는다. 가림 설정을 넘기고, 동의하면 useSessionReplay가 켠다(DEV-588, DEV-590)
    ...sessionReplayOptions(app),
    disableSurveys: true,
    // 오류 추적(DEV-496). 콘솔 오류는 보내지 않는다. PostHog 프로젝트 설정에서 Exception autocapture가 켜져 있어야 실제로 보낸다
    errorTracking: {
      autocapture: {
        uncaughtExceptions: true,
        unhandledRejections: true,
        console: false,
      },
    },
    before_send: (event) => {
      if (!event) return event;
      scrubUrls(event.properties as Record<string, unknown> | undefined);
      scrubException(event.event, event.properties as Record<string, unknown> | undefined);
      return event;
    },
  });
  void client.register({ app });
  watchForStalls();
  return client;
}

let watchingStalls = false;

/** 앱이 앞에 있는 동안 JS 스레드 멈춤을 잰다(DEV-496). 한 번만 건다 */
function watchForStalls() {
  if (watchingStalls) return;
  watchingStalls = true;
  const detector = createStallDetector(Date.now());
  let active = AppState.currentState === "active";
  AppState.addEventListener("change", (state) => {
    const nowActive = state === "active";
    // 백그라운드에서는 타이머가 멈추므로, 앞으로 돌아온 시점부터 다시 잰다
    if (nowActive && !active) detector.reset(Date.now());
    active = nowActive;
  });
  setInterval(() => {
    const blockedMs = detector.tick(Date.now());
    if (blockedMs !== null && active && AppState.currentState === "active")
      track("app_not_responding", { blockedMs });
  }, ANR_TICK_MS);
}

/** 새 익명 사용자로 다시 시작한다. reset은 공통 속성(app)도 지우므로 다시 넣는다 */
function restart(ph: PostHog, app: AppName) {
  ph.reset();
  identifiedAs = null;
  void ph.register({ app });
}

/** 화면 이벤트(트래킹 플랜). 꺼져 있으면 아무것도 하지 않는다 */
export function track<E extends AppEventName>(event: E, props: AppEvents[E]) {
  if (!client) return;
  // 분석 전송 실패가 업무 흐름(전송 성공 뒤 화면 처리)을 바꾸지 않게 삼킨다(DEV-312)
  try {
    client.capture(event, cleanProps(event, props));
  } catch {
    /* 무시 */
  }
}

type AnalyticsUser = {
  userId: string;
  role: string;
  isTestAccount: boolean;
  /** 관리자 「테스트로 표시」(DEV-504). 없으면 false */
  opsTester?: boolean;
} | null;

/**
 * SessionProvider 안에서 한 번 부른다.
 * 화면 전환마다 screen, 로그인하면 내부 userId로 identify, 로그아웃(토큰 만료 포함)하면 reset.
 */
export function useAnalytics(
  app: AppName,
  user: AnalyticsUser,
  ready: boolean,
) {
  const pathname = usePathname();

  useEffect(() => {
    const ph = start(app);
    if (!ph) return;
    void ph.screen(pathname);
  }, [app, pathname]);

  const userId = user?.userId ?? null;
  const role = user?.role;
  const isTestAccount = user?.isTestAccount;
  const opsTester = user?.opsTester;
  // Sentry 사용자: 내부 userId만(DEV-497, N-05). 로그아웃하면 지운다
  useEffect(() => {
    if (!ready) return;
    setCrashUser(userId);
  }, [ready, userId]);

  useEffect(() => {
    if (!ready) return;
    const ph = start(app);
    if (!ph) return;
    if (userId) {
      // 다른 계정으로 바뀌었으면 이전 사람과 섞이지 않게 먼저 끊는다
      if (identifiedAs && identifiedAs !== userId) restart(ph, app);
      ph.identify(userId, personProps(app, { role, isTestAccount, opsTester }));
      identifiedAs = userId;
    } else if (identifiedAs) {
      restart(ph, app);
    }
  }, [app, ready, userId, role, isTestAccount, opsTester]);
}

/** 생산자 앱처럼 리플레이를 켤 수 있는 빌드인가(앱 + PostHog 키 + 대상 앱). 아니면 동의를 묻지 않는다(DEV-588) */
export function replayAvailable(app: AppName): boolean {
  return !!KEY && REPLAY_APPS.includes(app);
}

/** 지금 녹화를 켜 두었는가. 켠 적이 없으면 멈춤도 부르지 않는다 */
let recording = false;

/**
 * 세션 리플레이를 켜고 끈다(DEV-588). `on`은 앱이 정한다: 확인한 로그인 사용자가 동의했을 때만 true.
 * 대상 앱이 아니거나 키가 없으면 아무것도 하지 않는다. 실패해도 화면 흐름을 바꾸지 않게 삼킨다.
 */
export function useSessionReplay(app: AppName, on: boolean) {
  useEffect(() => {
    if (!REPLAY_APPS.includes(app)) return;
    const ph = start(app);
    if (!ph) return;
    if (on && !recording) {
      recording = true;
      ph.startSessionRecording().catch(() => undefined);
    } else if (!on && recording) {
      recording = false;
      ph.stopSessionRecording().catch(() => undefined);
    }
  }, [app, on]);
}

/**
 * 앱 화면 전체를 감싼다. 개인정보 화면(`isReplayMaskedPath`)이면 리플레이에서 화면째 가린다(DEV-588).
 * 녹화하지 않을 때는 아무 효과가 없다. 시트(Modal)는 다른 창이라 여기에 닿지 않는다(시트 글자는 maskAllTextInputs가 가림).
 */
export function ReplayMask({ app, children }: { app: AppName; children: ReactNode }) {
  const pathname = usePathname();
  const masked = REPLAY_APPS.includes(app) && isReplayMaskedPath(app, pathname);
  return createElement(
    View,
    { style: { flex: 1 }, collapsable: false, ...(masked ? NO_CAPTURE_PROPS : null) },
    children,
  );
}

/** 화면 일부를 녹화에서 가린다: <View {...privateArea}>. 앱은 ph-no-capture(DEV-588), 웹은 client.ts가 data-ph-private */
export const privateArea = NO_CAPTURE_PROPS as Record<string, unknown>;
