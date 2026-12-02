// 뒤로 규칙(ia.md 4장, DEV-224). 다른 파일을 import하지 않는 순수 모듈이라 Mock 테스트가 node로 바로 읽는다.
// - 앱 안 이전 화면이 있으면 그리로(goBackOr). 없으면(주소로 바로 열기·새로고침) 아래 표의 부모 화면.
// - 상품·농가 정보·주문 상세에서 연 1:1 방은 연 화면으로 간다(roomBackTarget, PM 결정 a1).

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const enc = encodeURIComponent;

/** 탭 첫 화면(ia.md 2장): 발견 `/`, 내 주문 `/orders`, 채팅 `/chats`, 내 정보 `/me`. */
export const TAB_ROOTS = ["/", "/orders", "/chats", "/me"] as const;

const RULES: [RegExp, (m: RegExpMatchArray, p: Params) => string][] = [
  [/^\/farms\/([^/]+)\/info$/, (m) => `/farms/${m[1]}`],
  [/^\/farms\/[^/]+$/, () => "/"], // 소식방 직접 링크는 홈(storefront 1.5)
  [/^\/farms$/, () => "/"],
  [/^\/news\/[^/]+$/, () => "/"], // 소식방 직접 진입은 홈(conversation-ui 1.6). 로그인 전에도 열려서 로그인이 필요한 소식 목록이 아니라 홈
  [/^\/news$/, () => "/"], // 소식 목록은 홈 탭 안 화면(DEV-518)
  [/^\/products\/[^/]+$/, () => "/"], // 상품 화면은 농가를 알면 그 농가를 넘긴다
  [/^\/checkout\/([^/]+)\/pay$/, (m, p) => {
    const orderId = one(p.orderId);
    return orderId ? `/orders/${enc(orderId)}` : `/products/${m[1]}`;
  }],
  [/^\/checkout\/([^/]+)\/address$/, (m) => `/checkout/${m[1]}`],
  [/^\/checkout\/([^/]+)$/, (m) => `/products/${m[1]}`],
  [/^\/orders\/([^/]+)\/inquiry$/, (m) => `/orders/${m[1]}`],
  [/^\/orders\/[^/]+\/done$/, () => "/orders"],
  [/^\/orders\/[^/]+$/, () => "/orders"],
  [/^\/chats\/[^/]+$/, () => "/chats"], // 1:1·farmclub 방(채팅 탭은 1:1만, DEV-518)
  [/^\/me\/addresses\/edit$/, () => "/me/addresses"],
  [/^\/me\/[^/]+$/, () => "/me"],
  [/^\/(privacy|terms)$/, () => "/"],
];

/** 앱 안 이전 화면이 없을 때 헤더 뒤로가 여는 화면. 표에 없으면 그 탭의 첫 화면. */
export function parentOf(pathname: string, params: Params = {}): string {
  const path = pathname.replace(/\/+$/, "") || "/";
  for (const [re, to] of RULES) {
    const m = path.match(re);
    if (m) return to(m, params);
  }
  const root = `/${path.split("/")[1] ?? ""}`;
  return (TAB_ROOTS as readonly string[]).includes(root) ? root : "/";
}

/** 1:1 방을 연 화면(a1). null이면 보통 규칙(채팅 목록에서 열었거나 주소로 열었음). */
export function roomBackTarget(p: Params): string | null {
  const farmId = one(p.farmId);
  const productId = one(p.productId);
  const from = one(p.from);
  const fromOrder = one(p.fromOrder);
  if (productId) return `/products/${enc(productId)}`;
  if (from === "info" && farmId) return `/farms/${enc(farmId)}/info`;
  if (from === "order" && fromOrder) return `/orders/${enc(fromOrder)}`;
  return null;
}

/** router 중 뒤로에 쓰는 부분. 순수 모듈이라 expo-router 타입(Href)을 가져오지 않고 H로 받는다. */
type BackNav<H> = { canGoBack(): boolean; back(): void; replace(href: H): void };

/**
 * Android 하드웨어 뒤로(DEV-513, AC-10-10): 헤더 뒤로(goBackOr)와 같다. 앱 안 이전 화면이 있으면 그리로,
 * 없으면 앱을 닫는 대신 fallback을 바꿔 연다. 언제나 true를 돌려 기본 동작(앱 종료)을 막는다.
 */
export function handleHardwareBack<H>(nav: BackNav<H>, fallback: H, beforeReplace?: () => void): true {
  if (nav.canGoBack()) nav.back();
  else {
    beforeReplace?.();
    nav.replace(fallback);
  }
  return true;
}

/** 주소가 열리는 하단 탭 route 이름(`(tabs)/_layout`의 Tabs.Screen). 탭 밖 주소(주문서 등)는 null. */
const TAB_ROUTES = ["index", "orders", "news", "chats", "me", "farms", "products"];
export function tabOf(path: string): string | null {
  const first = path.split(/[?#]/)[0].split("/")[1] ?? "";
  const name = first === "" ? "index" : first;
  return TAB_ROUTES.includes(name) ? name : null;
}

type TabHistoryState = { index: number; routes: { key: string; name: string }[]; history?: { key: string }[] };

/**
 * 다른 탭으로 fallback하기 전에 지금 탭을 탭 기록에서 뺀 상태(DEV-513). expo-router의 replace는 탭 사이에서 JUMP_TO라
 * 탭 기록이 [지금, 목적지]로 남고, 목적지의 뒤로가 다시 이 화면으로 와 둘 사이를 돈다(에뮬레이터: 상품 ↔ 농가).
 * 같은 탭 안 fallback이거나 탭 밖 주소면 null(그대로 둔다).
 */
export function withoutCurrentTab<S extends TabHistoryState>(state: S, fallback: string): S | null {
  const here = state.routes[state.index];
  const to = tabOf(fallback);
  if (!here || !to || to === here.name || !state.history) return null;
  return { ...state, history: state.history.filter((h) => h.key !== here.key) };
}

/** 내비게이션 컨테이너 ref 중 쓰는 부분. */
export type NavRefLike = { getRootState(): unknown; dispatch(action: object): void };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/**
 * 루트 상태에서 보이는 길을 따라 내려가 처음 만나는 탭 navigator 상태. expo-router 내부 모양(type "tab", key, index,
 * routes[{key,name}], history[{key}])이 하나라도 다르면 null.
 */
export function focusedTabState(root: unknown): (TabHistoryState & { key: string }) | null {
  let s: unknown = root;
  for (let depth = 0; depth < 8 && isObj(s); depth++) {
    const { type, key, index, routes, history } = s;
    if (!Array.isArray(routes) || typeof index !== "number" || !Number.isInteger(index)) return null;
    if (type === "tab") {
      const ok =
        typeof key === "string" &&
        Array.isArray(history) &&
        routes.every((r) => isObj(r) && typeof r.key === "string" && typeof r.name === "string") &&
        history.every((h) => isObj(h) && typeof h.key === "string");
      return ok ? (s as unknown as TabHistoryState & { key: string }) : null;
    }
    const focused = routes[index];
    s = isObj(focused) ? focused.state : undefined;
  }
  return null;
}

/**
 * 다른 탭으로 fallback하기 전 탭 기록 정리(DEV-513). 기록을 못 읽거나 모양이 다르거나 dispatch가 던지면 아무것도 하지 않아
 * 호출한 쪽은 그냥 replace한다(예전 동작). 같은 탭 안 fallback·탭 밖 주소도 그대로.
 */
export function leaveTabSafely(ref: NavRefLike | null | undefined, fallback: string, reset: (state: object) => object): void {
  try {
    if (!ref) return;
    const tabs = focusedTabState(ref.getRootState());
    const next = tabs && withoutCurrentTab(tabs, fallback);
    if (tabs && next) ref.dispatch({ ...reset(next), target: tabs.key });
  } catch {
    // expo-router 내부가 바뀌었다: 정리 없이 replace만(상품 ↔ 농가 고리는 다시 생길 수 있지만 뒤로는 멈추지 않는다)
  }
}
