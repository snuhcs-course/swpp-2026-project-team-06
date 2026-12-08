// 로그인 상태, 승인 상태에 따른 화면 관문(AC-01-3), 탭 바 숨김, 공통 토스트.
// DEV-578: 마지막으로 확인한 사용자(lastUser.ts)가 있으면 탭을 바로 그리고 auth.me()는 뒤에서 다시 확인한다. 관문은 확인이 끝난 뒤에만 옮긴다.
// 403 WRONG_APP(다른 앱 계정의 토큰)은 client가 토큰을 지우고 onAuthChange → refresh → user null → 관문이 /login(SCR-19)으로 보낸다(screens.md 7.1). 화면은 @farmclub/api 클라이언트만 쓴다.
import {
  ApiError,
  auth,
  configureApi,
  getToken,
  keepUser,
  onAccountGate,
  onAuthChange,
  onConsentRequired,
  readStore,
  writeStore,
  type User,
} from "@farmclub/api";
import { useAnalytics, useSessionReplay } from "@farmclub/analytics";
import { Toast } from "@farmclub/ui";
import { useFocusEffect, usePathname, useRouter } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { PUBLIC_PATHS, homeFor } from "./gate";
import { forgetUser, lastUserFor, rememberUser, type UserStore } from "./lastUser";
import { replayOn } from "./replayConsent";
import { useReplayConsent } from "./replayConsentStore";
import { dismissToast, withToastId, type Identified } from "./toastIdentity";

configureApi({ namespace: "producer" });

type Session = {
  user: User | null;
  ready: boolean;
  refresh: () => Promise<User | null>;
  tabBarHidden: boolean;
  setTabBarHidden: (v: boolean) => void;
  /** 화면을 옮겨도 남는 토스트(결정 37, D-19). 성공은 2초, 오류는 4초 + 다시 시도, 동작 버튼(action)이 있으면 4초 */
  toast: (
    message: string,
    opts?: {
      tone?: "success" | "error";
      onRetry?: () => void;
      /** 토스트 안 동작 버튼(예: 저장 뒤 '지금 반영', DEV-324) */
      action?: { label: string; onPress: () => void };
    },
  ) => void;
  /** 쓰기 실패 공통 처리: 연결 문제(네트워크·5xx)면 '연결이 불안정해요' + 다시 시도 토스트를 띄우고 true */
  failToast: (e: unknown, retry: () => void) => boolean;
  /** 떠 있는 토스트를 닫는다(예: 저장 토스트의 '지금 반영'이 더는 맞지 않을 때, DEV-324) */
  hideToast: () => void;
};

/** 알림마다 새 id(DEV-257): Toast 타이머는 자기 알림만 닫는다 */
type ToastState = Identified<{
  message: string;
  tone: "success" | "error";
  onRetry?: () => void;
  action?: { label: string; onPress: () => void };
}> | null;

/** 연결 문제(네트워크 끊김·서버 오류)인지. 검증·409 같은 오류는 화면 안에서 보여 준다 */
export const isConnectionError = (e: unknown) =>
  !(e instanceof ApiError) || e.status === 0 || e.status >= 500;

const Ctx = createContext<Session | null>(null);

const userStore: UserStore = { read: readStore, write: writeStore };
/** 탭(현황)을 여는 사용자만 마지막 사용자로 두고 바로 그린다(DEV-578). 승인 전·정지·관문은 예전처럼 확인을 기다린다 */
const opensTabs = (u: User) => homeFor(u).home === "/";

export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  // DEV-578: 이 토큰으로 마지막에 확인한 사용자가 있으면 그 값으로 시작해 탭을 바로 그린다(ready). 없으면(첫 실행) 예전처럼 확인을 기다린다
  const [cached] = useState(() => lastUserFor(userStore, getToken(), opensTabs));
  const [user, setUser] = useState<User | null>(cached);
  const [ready, setReady] = useState(cached !== null);
  // 서버 확인(auth.me)이 한 번이라도 끝났는가. 관문·분석 identify는 확인한 값으로만 움직인다(낡은 저장값으로 다른 화면에 보내지 않게)
  const [checked, setChecked] = useState(false);
  const [tabBarHidden, setTabBarHidden] = useState(false);
  const [toastState, setToastState] = useState<ToastState>(null);

  const toast = useCallback<Session["toast"]>(
    (message, opts) =>
      setToastState(
        withToastId({
          message,
          tone: opts?.tone ?? "success",
          onRetry: opts?.onRetry,
          action: opts?.action,
        }),
      ),
    [],
  );
  const failToast = useCallback<Session["failToast"]>(
    (e, retry) => {
      if (!isConnectionError(e)) return false;
      toast("연결이 불안정해요", { tone: "error", onRetry: retry });
      return true;
    },
    [toast],
  );
  const hideToast = useCallback(() => setToastState(null), []);
  // Toast의 타이머·버튼이 부르는 닫기는 만들 때의 알림 id만 닫는다(DEV-257). 이미 줄 선 예전 콜백이
  // 새 알림을 지우지 않는다. id마다 새 함수라 같은 문구를 다시 띄워도 타이머가 처음부터 돌고,
  // 같은 알림 동안은 같은 함수라 관계없는 렌더가 타이머를 다시 시작하지 않는다.
  const toastId = toastState?.id;
  const hideThisToast = useMemo(
    () => () => setToastState((current) => dismissToast(current, toastId)),
    [toastId],
  );

  const refresh = useCallback(async () => {
    const token = getToken();
    if (!token) {
      forgetUser(userStore);
      setUser(null);
      setReady(true);
      setChecked(true);
      return null;
    }
    try {
      const u = await auth.me();
      if (getToken() !== token) return null;
      // 승인·관문 상태가 바뀌어 탭을 열지 않는 사용자가 되면 rememberUser가 지운다
      rememberUser(userStore, token, u, opensTabs);
      // 내용이 같으면 같은 객체(DEV-494: 403마다 다시 읽어도 [user] effect가 요청을 되풀이하지 않게)
      setUser((old) => keepUser(old, u));
      return u;
    } catch {
      if (getToken() === token) {
        forgetUser(userStore);
        setUser(null);
      }
      return null;
    } finally {
      if (getToken() === token) {
        setReady(true);
        setChecked(true);
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
    const offAuth = onAuthChange(() => void refresh());
    // 쓰는 중에 약관 버전이 바뀌어 403 CONSENT_REQUIRED를 받으면 다시 읽어 관문이 동의 화면으로 보낸다
    const offConsent = onConsentRequired(() => void refresh());
    // 임시 비밀번호로 들어와 403 PASSWORD_CHANGE_REQUIRED를 받으면 다시 읽어 관문이 비밀번호 변경으로 보낸다(DEV-363)
    const offGate = onAccountGate(() => void refresh());
    return () => {
      offAuth();
      offConsent();
      offGate();
    };
  }, [refresh]);

  // 관문: 승인 전에는 다른 생산자 화면 주소로 가도 대기 화면으로(AC-01-3)
  // 약관·처리방침(DEV-113)은 로그인·승인 상태와 상관없이 열린다
  useEffect(() => {
    // DEV-578: 저장값으로 먼저 그린 동안에는 옮기지 않는다. 확인한 답이 오면 그 상태로 옮긴다
    if (!ready || !checked || PUBLIC_PATHS.includes(pathname)) return;
    // 카카오 새 사용자(가입 토큰만, DEV-132)는 계정 없이 약관 동의 화면에 머문다
    if (!user && pathname === "/consent" && auth.pendingSignup()) return;
    const g = homeFor(user);
    if (!g.allowed(pathname)) router.replace(g.home as never);
  }, [ready, checked, user, pathname, router]);

  // 화면 전환 pageview, 로그인 identify(내부 userId만), 로그아웃 reset (DEV-71)
  // identify는 확인한 사용자로만(DEV-578: 저장값으로 먼저 그린 동안은 기다린다)
  useAnalytics("producer", user, checked);
  // 화면 사용 기록(앱 세션 리플레이, DEV-588): 확인한 로그인 사용자가 동의했을 때만 켠다. 미응답·거절·철회·로그아웃이면 끈다
  const replayUserId = checked ? (user?.userId ?? null) : null;
  const { consent: replayConsent } = useReplayConsent(replayUserId);
  useSessionReplay("producer", replayOn(replayUserId, replayConsent));

  const value = useMemo<Session>(
    () => ({
      user,
      ready,
      refresh,
      tabBarHidden,
      setTabBarHidden,
      toast,
      failToast,
      hideToast,
    }),
    [user, ready, refresh, tabBarHidden, toast, failToast, hideToast],
  );
  return (
    <Ctx.Provider value={value}>
      {children}
      <Toast
        message={toastState?.message ?? null}
        tone={toastState?.tone}
        onRetry={toastState?.onRetry}
        action={toastState?.action}
        onHide={hideThisToast}
      />
    </Ctx.Provider>
  );
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error("SessionProvider 밖");
  return s;
}

/** 하단 고정 바에 주 행동이 있는 작업 화면은 탭 바를 숨긴다(docs/design 레이아웃 규칙) */
export function useHideTabBar() {
  const { setTabBarHidden } = useSession();
  useFocusEffect(
    useCallback(() => {
      setTabBarHidden(true);
      return () => setTabBarHidden(false);
    }, [setTabBarHidden]),
  );
}
