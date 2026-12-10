// 로그인 상태, 비로그인 관문 시트(design: s-05-gate), 탭 바 숨김. 화면은 @farmclub/api 클라이언트만 쓴다.
import {
  auth,
  configureApi,
  keepUser,
  onAccountGate,
  onAuthChange,
  onOnboardingRequired,
  getToken,
  type Recipient,
  type User,
} from "@farmclub/api";
import { replayOn, useAnalytics, useReplayConsent, useSessionReplay } from "@farmclub/analytics";
import { Button, Sheet, T, tokens, useAsync, useSheetLeave, withTimeout, type ChatViewScope } from "@farmclub/ui";
import { useFocusEffect, usePathname, useRouter } from "expo-router";
import { Pressable } from "react-native";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { chatViewState } from "./chatViewState";
import { GateSummary } from "./GateSummary";
import { startKakaoLogin } from "./kakaoStart";
import { ChatSessionController } from "./chatSession";
import { TabsKey } from "./tabsKey";
import { clearBrowsed, needsWelcome } from "./welcome";

configureApi({ namespace: "consumer" });

export type GateAction = "follow" | "reserve" | "chat" | "like" | "tab" | "report";
const GATE_TITLE: Record<GateAction, string> = {
  follow: "로그인하고 팔로우해요",
  reserve: "로그인하고 예약해요",
  chat: "로그인하고 물어봐요",
  like: "로그인하고 좋아요를 눌러요",
  tab: "로그인이 필요해요",
  report: "로그인하고 신고해요",
};
/** 관문 시트 본문. 예약만 ‘고른 것이 그대로 이어진다’는 문장(DEV-268 UX ⑤, DEV-356), 나머지는 지금 문장 그대로 */
const GATE_BODY_DEFAULT =
  "팔로우·예약·채팅은 로그인이 필요해요. 로그인하면 지금 보던 화면으로 돌아와요.";
const gateBody = (action: GateAction) =>
  action === "reserve"
    ? "로그인하면 고른 옵션 그대로 주문서로 가요."
    : GATE_BODY_DEFAULT;

/** 로그인 뒤 이어서 할 행동(screens.md 결정 25, D-17). next 화면이 다시 보이면 그 화면이 꺼내 쓴다 */
export type Resume = {
  action: GateAction;
  next: string;
  data?: Record<string, string>;
};

type Session = {
  user: User | null;
  ready: boolean;
  refresh: () => Promise<void>;
  /** 탭 레이아웃 key. 계정이 바뀔 때(로그인·로그아웃·토큰 교체, 확인된 사용자가 달라짐)만 바뀌고 같은 사용자의 auth/me 답으로는 안 바뀐다(DEV-481, tabsKey.ts) */
  tabsKey: number;
  /** Verified consumer/auth generation. Private chat routes must also check its active lease. */
  chatViewScope: ChatViewScope | null;
  /**
   * 로그인 필요 행동. 로그인돼 있으면 run을 바로 실행하고,
   * 아니면 관문 시트 → 로그인 → next 화면으로 돌아와 그 화면이 resume을 보고 행동을 잇는다.
   */
  requireLogin: (
    action: GateAction,
    next: string,
    run?: () => void,
    data?: Record<string, string>,
  ) => void;
  /** 로그인 뒤 이어서 할 행동(없으면 null). 가입 온보딩이 남은 동안에는 null */
  resume: Resume | null;
  /** 숨겨 둔 것까지 포함해 이어서 할 행동이 있는가(온보딩 끝 화면이 돌아갈 곳을 고를 때) */
  hasResume: boolean;
  clearResume: () => void;
  /** 카카오 리다이렉트처럼 페이지가 새로 뜬 뒤 저장해 둔 행동을 되살린다(/auth/kakao) */
  restoreResume: (r: Resume) => void;
  /** 사용자가 직접 로그아웃(토큰 삭제 후 환영 화면, DEV-525). before는 토큰을 지우기 전에 실행(데모 초기화 등) */
  logout: (before?: () => void) => void;
  tabBarHidden: boolean;
  setTabBarHidden: (v: boolean) => void;
  /** 배송지 입력 → 주문서로 넘기는 값 */
  pendingRecipient: (Recipient & { saveAddress?: boolean }) | null;
  setPendingRecipient: (
    r: (Recipient & { saveAddress?: boolean }) | null,
  ) => void;
};

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [chatViewScope, setChatViewScope] = useState<ChatViewScope | null>(null);
  const chatSession = useRef<ChatSessionController | null>(null);
  const tabs = useRef<TabsKey | null>(null);
  if (!tabs.current) tabs.current = new TabsKey();
  const [tabsKey, setTabsKey] = useState(() => tabs.current!.key);
  if (!chatSession.current) chatSession.current = new ChatSessionController(chatViewState);
  const [gate, setGate] = useState<Resume | null>(null);
  // 시트가 닫히는 동안에도 본문·요약이 비지 않게 마지막 관문을 기억한다(본문은 원래 고정 문장이었다)
  const lastGate = useRef<Resume | null>(null);
  if (gate) lastGate.current = gate;
  const shownGate = gate ?? lastGate.current;
  // 관문 시트의 ‘로그인’은 시트를 바로 닫고 로그인 화면으로 간다(DEV-225)
  const gateLeave = useSheetLeave();
  const [resume, setResume] = useState<Resume | null>(null);
  const [tabBarHidden, setTabBarHidden] = useState(false);
  const [pendingRecipient, setPendingRecipient] =
    useState<Session["pendingRecipient"]>(null);
  const hadUser = useRef(false);
  const userRef = useRef<User | null>(null);
  userRef.current = user;
  const here = useRef(pathname);
  here.current = pathname;

  const invalidateSession = useCallback(() => {
    // Run before any awaited refresh/logout work; old UI callbacks lose authority now.
    chatSession.current!.invalidate();
    setChatViewScope(null);
    userRef.current = null;
    setUser(null);
    setPendingRecipient(null);
    setReady(false);
  }, []);

  const refresh = useCallback(async () => {
    const token = getToken();
    const controller = chatSession.current!;
    const ticket = controller.beginRefresh(token);
    if (!token) {
      setChatViewScope(null);
      setUser(null);
      setPendingRecipient(null);
      setReady(true);
      return;
    }
    try {
      const u = await auth.me();
      const scope = controller.authorize(ticket, getToken(), u.userId);
      if (scope) {
        setTabsKey(tabs.current!.confirm(u.userId));
        setChatViewScope(scope);
        // 내용이 같으면 같은 객체(DEV-494: 403마다 다시 읽어도 [user] effect가 요청을 되풀이하지 않게)
        setUser((old) => keepUser(old, u));
      }
    } catch {
      // A transient same-session failure hides private UI without erasing safe geometry.
      if (controller.isCurrent(ticket, getToken())) setUser(null);
    } finally {
      if (controller.isCurrent(ticket, getToken())) setReady(true);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthChange(() => {
      invalidateSession();
      setTabsKey(tabs.current!.authChanged(getToken()));
      // 401·403 WRONG_APP이면 클라이언트가 토큰을 지운다(screens.md 7.1) → 소비자 로그인(SCR-05)으로
      if (!getToken() && hadUser.current && here.current !== "/login") {
        hadUser.current = false;
        router.push({
          pathname: "/login",
          params: { next: here.current, reason: "signedout" },
        });
      } else if (!getToken() && here.current === "/" && needsWelcome()) {
        // 저장된 토큰이 앱을 열 때부터 만료돼 있었다(확인 전 401): 홈에 있으면 새로 연 것과 같게 환영 화면(DEV-525)
        router.replace("/welcome");
      }
      void refresh();
    });
    void refresh();
    return () => {
      unsubscribe();
      chatSession.current!.invalidate();
    };
  }, [refresh, router, invalidateSession]);

  useEffect(() => {
    hadUser.current = !!user;
  }, [user]);

  // 관문을 거치지 않는 행동(소식 좋아요·답장, 채팅 보내기 등)이 403 ONBOARDING_REQUIRED를 받으면
  // 온보딩을 연다. 끝나면 보던 화면으로 돌아온다(AC-01-12)
  useEffect(
    () =>
      onOnboardingRequired(() => {
        void refresh();
        if (here.current.startsWith("/onboarding")) return;
        router.push({ pathname: "/onboarding", params: { next: here.current } });
      }),
    [refresh, router],
  );

  // 아이디 계정 관문(DEV-363): 임시 비밀번호로 들어왔으면 비밀번호 변경만, 그다음 약관 동의 전이면 온보딩(SCR-06)만 연다.
  // 다른 API가 403 PASSWORD_CHANGE_REQUIRED를 주면 내 정보를 다시 읽어 여기로 온다(동의 전 403은 ONBOARDING_REQUIRED로 온보딩)
  useEffect(() => onAccountGate(() => void refresh()), [refresh]);
  // 로그인 직후 내 정보를 두 번 읽으면(로그인 화면 + 토큰 변경 알림) 같은 주소에서 두 번 옮겨 화면이 겹친다.
  // 한 주소에서는 한 번만 옮긴다
  const gatedFrom = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !user) return;
    const gated = accountGatePath(user);
    if (!gated || gateAllows(gated, pathname)) {
      gatedFrom.current = null;
      return;
    }
    if (gatedFrom.current === pathname) return;
    gatedFrom.current = pathname;
    router.replace(gated as never);
  }, [ready, user, pathname, router]);

  // 약관·처리방침 버전이 바뀌었거나 필수 동의가 없으면(DEV-113) 앱을 열 때 한 번 동의 화면을 띄운다.
  // 닫아도 주문·팔로우·채팅은 서버가 403 ONBOARDING_REQUIRED로 막고 그때 다시 이 화면이 열린다
  const askedConsent = useRef(false);
  useEffect(() => {
    if (!ready || !user?.consentRequired || askedConsent.current) return;
    // 아이디 계정(DEV-363)은 위 관문이 비밀번호 변경 → 온보딩 순서로 옮긴다(여기서 또 열면 화면이 겹친다)
    if (user.username) return;
    if (/^\/(onboarding|login|auth|privacy|terms)(\/|$)/.test(pathname)) return;
    askedConsent.current = true;
    router.push({ pathname: "/onboarding", params: { next: pathname } });
  }, [ready, user, pathname, router]);

  const requireLogin = useCallback(
    (
      action: GateAction,
      next: string,
      run?: () => void,
      data?: Record<string, string>,
    ) => {
      if (getToken()) {
        // 카카오로 가입만 하고 온보딩을 안 마쳤으면 온보딩(SCR-06)부터. 끝나면 이 화면으로 돌아와 행동을 잇는다
        // 탭 열기(소식·채팅·내 정보 둘러보기)는 그대로 둔다
        if (userRef.current?.needsOnboarding && action !== "tab") {
          setResume({ action, next, data });
          router.push({ pathname: "/onboarding", params: { next } });
          return;
        }
        run?.();
        return;
      }
      setGate({ action, next, data });
    },
    [router],
  );

  const clearResume = useCallback(() => setResume(null), []);

  // DEV-531: 관문 시트 안에서 바로 로그인한다(환영 화면은 소개만). 카카오가 켜졌으면 ‘카카오로 시작하기’가 주 버튼,
  // 아이디는 그 아래. 꺼졌거나 설정을 못 읽으면(개발·테스트) ‘로그인’ 한 버튼이 로그인 화면을 연다
  const kakao = useAsync(() => withTimeout(auth.kakaoConfig()), []);
  const kakaoOn = !!kakao.data?.enabled;
  const gateKakao = () => {
    const g = gate;
    const config = kakao.data;
    if (!g || !config?.enabled) return setGate(null);
    const r = g.action === "tab" ? null : g;
    gateLeave.leave(
      () => setGate(null),
      () => {
        setResume(r);
        // 관문에서 고른 행동은 보던 화면이 잇는다(stay). 탭이면 그 탭으로
        startKakaoLogin({ config, target: g.next, resume: r, refresh, router, stay: !!r })
          .then((started) => {
            if (started === "unsupported")
              router.push({ pathname: "/login", params: { next: g.next, from: g.action, id: "1" } });
          })
          .catch(() =>
            router.push({ pathname: "/login", params: { next: g.next, from: g.action, id: "1" } }),
          );
      },
    );
  };
  const gateIdLogin = () => {
    const g = gate;
    if (!g) return setGate(null);
    gateLeave.leave(
      () => setGate(null),
      () => {
        setResume(g.action === "tab" ? null : g);
        router.push({
          pathname: "/login",
          // 카카오가 켜졌으면 아이디 칸을 펼친 채로(이 버튼이 ‘아이디로 로그인’이다)
          params: { next: g.next, from: g.action, ...(kakaoOn ? { id: "1" } : {}) },
        });
      },
    );
  };

  const logout = useCallback(
    (before?: () => void) => {
      hadUser.current = false;
      invalidateSession();
      before?.();
      auth.logout();
      setResume(null);
      // 로그아웃·탈퇴 뒤에는 환영 화면(DEV-525). 이번 방문의 둘러보기 기억도 지운다
      clearBrowsed();
      // 아래에 남은 화면(탭·비밀번호 변경·온보딩)을 걷어 낸다. 남기면 뒤로가 로그인 화면으로 돌아간다(DEV-222와 같은 방식)
      if (router.canDismiss()) router.dismissAll();
      router.replace("/welcome");
    },
    [router, invalidateSession],
  );

  // 화면 전환 pageview, 로그인 identify(내부 userId만), 로그아웃 reset (DEV-71)
  useAnalytics("consumer", user, ready);
  // 화면 사용 기록(앱 세션 리플레이, DEV-590): 확인한 로그인 사용자가 동의했을 때만 켠다. 둘러보기(로그아웃)·미응답·거절·철회면 끈다
  const replayUserId = ready ? (user?.userId ?? null) : null;
  const { consent: replayConsent } = useReplayConsent(replayUserId);
  useSessionReplay("consumer", replayOn(replayUserId, replayConsent));

  // 가입 온보딩이 남았거나 온보딩 화면(1/2, 2/2)에 있는 동안에는 이어서 할 행동을 숨긴다.
  // 스택 아래의 원래 화면이 먼저 행동을 실행하지 않게 하고, 온보딩을 마치고 돌아가면 보인다
  const onboarding = pathname.startsWith("/onboarding");
  const visibleResume = user?.needsOnboarding || onboarding ? null : resume;
  const value = useMemo<Session>(
    () => ({
      user,
      ready,
      refresh,
      tabsKey,
      chatViewScope,
      requireLogin,
      resume: visibleResume,
      hasResume: !!resume,
      clearResume,
      restoreResume: setResume,
      logout,
      tabBarHidden,
      setTabBarHidden,
      pendingRecipient,
      setPendingRecipient,
    }),
    [
      user,
      ready,
      refresh,
      tabsKey,
      chatViewScope,
      requireLogin,
      visibleResume,
      resume,
      clearResume,
      logout,
      tabBarHidden,
      pendingRecipient,
    ],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <Sheet
        visible={!!gate}
        onClose={() => setGate(null)}
        instant={gateLeave.instant}
      >
        <T variant="heading">{gate ? GATE_TITLE[gate.action] : ""}</T>
        {/* 예약이면 고른 옵션·수량 요약(UX ⑤). 닫히는 동안에는 마지막 관문 문구를 그대로 둔다 */}
        {shownGate?.action === "reserve" && shownGate.data?.optionId ? (
          <GateSummary
            next={shownGate.next}
            optionId={shownGate.data.optionId}
            quantity={shownGate.data.quantity}
          />
        ) : null}
        <T variant="body">{gateBody(shownGate?.action ?? "tab")}</T>
        {kakaoOn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="카카오로 시작하기"
            onPress={gateKakao}
            style={({ pressed }) => ({
              marginTop: 8,
              minHeight: tokens.height.button,
              borderRadius: 12,
              backgroundColor: pressed ? "#F2D900" : "#FEE500",
              alignItems: "center",
              justifyContent: "center",
            })}
          >
            <T variant="body" weight="semibold" color="#191919">
              카카오로 시작하기
            </T>
          </Pressable>
        ) : null}
        <Button
          label={kakaoOn ? "아이디로 로그인" : "로그인"}
          variant={kakaoOn ? "outline" : undefined}
          onPress={gateIdLogin}
          style={kakaoOn ? undefined : { marginTop: 8 }}
        />
        <Button
          label="나중에"
          variant="text"
          onPress={() => setGate(null)}
          style={{ alignSelf: "center" }}
        />
      </Sheet>
    </Ctx.Provider>
  );
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error("SessionProvider 밖");
  return s;
}

/**
 * 운영자가 만든 아이디 계정이 머물러야 하는 화면(DEV-363). 관문이 없으면 null.
 * 임시 비밀번호면 비밀번호 변경, 그다음 필수 약관 동의 전이면 온보딩(SCR-06, 카카오 가입과 같은 동의)
 */
export function accountGatePath(user: User | null): "/password" | "/onboarding" | null {
  if (!user) return null;
  if (user.mustChangePassword) return "/password";
  if (user.username && user.consentRequired) return "/onboarding";
  return null;
}
/** 관문에 걸린 동안에도 열리는 화면: 그 화면(하위 포함)과 약관·처리방침 */
export function gateAllows(gated: string, pathname: string): boolean {
  return pathname === gated || pathname.startsWith(`${gated}/`) || /^\/(privacy|terms)(\/|$)/.test(pathname);
}

/** 하단 고정 바에 주 행동이 있는 작업 화면은 탭 바를 숨긴다(docs/design 레이아웃 규칙) */
/** 이 화면에서 하단 탭 바를 숨긴다. hidden=false면 숨기지 않는다(예: 없는 농가 안내, DEV-224). */
export function useHideTabBar(hidden = true) {
  const { setTabBarHidden } = useSession();
  useFocusEffect(
    useCallback(() => {
      if (!hidden) return;
      setTabBarHidden(true);
      return () => setTabBarHidden(false);
    }, [setTabBarHidden, hidden]),
  );
}

/** 현재 경로(쿼리 포함 안 함) */
export function useHere() {
  return usePathname();
}
