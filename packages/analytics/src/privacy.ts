// 개인정보 보호 규칙(N-05, ADR 0005). posthog-js·Sentry에 의존하지 않는 순수 함수만 둔다(scripts/test-analytics.mjs가 직접 읽음).
// - 녹화: 입력칸은 전부 가리고, 개인정보가 보이는 경로는 글자 전부, 그 밖의 경로는 data-ph-private 영역만 가린다.
// - 이벤트: 트래킹 플랜에 있는 속성만 보내고, URL 쿼리는 지운다.

export type AppName = "consumer" | "producer";

/**
 * 화면 글자를 통째로 가리는 경로. 화면 대부분이 개인정보(이름·연락처·주소·계좌·메시지 본문)이거나 입력 화면인 곳만 둔다.
 * `*`는 경로 한 칸(예: 상품 ID). 그 밖의 화면(내 정보·주문·주문서·입금 안내 등)은 개인정보 글자만
 * `T masked`·`data-ph-private`로 가린다(DEV-104). 시트(모달)는 화면 밖 portal이라 시트 안 글자에도 직접 표시한다.
 */
export const PRIVATE_PATHS: Record<AppName, readonly string[]> = {
  consumer: [
    "/chats",
    "/me/profile",
    "/me/addresses",
    "/checkout/*/address",
    "/orders/*/inquiry",
    "/onboarding",
    "/auth",
    // 비밀번호 변경(DEV-363). 입력칸은 원래 다 가리고, 아이디 글자도 가린다
    "/password",
  ],
  producer: ["/chats", "/ship", "/pending", "/apply", "/farm/account", "/auth", "/password"],
};

/** 화면 일부만 가릴 때 붙이는 속성. react-native-web은 className을 받지 않아 dataSet(data-*)을 쓴다 */
export const PRIVATE_ATTR = "data-ph-private";
/** View에 펼쳐 넣는다: <View {...privateArea}>. RN 타입에는 dataSet이 없어 넓은 타입으로 둔다 */
export const privateArea = { dataSet: { phPrivate: "1" } } as Record<
  string,
  unknown
>;

/** 패턴의 칸 수만큼 앞에서부터 맞으면(그 아래 경로 포함) 가린다 */
export function isPrivatePath(app: AppName, pathname: string): boolean {
  return matchesPaths(PRIVATE_PATHS[app], pathname);
}

function matchesPaths(patterns: readonly string[], pathname: string): boolean {
  const parts = pathname.split("/").filter(Boolean);
  return patterns.some((pattern) => {
    const want = pattern.split("/").filter(Boolean);
    return (
      parts.length >= want.length &&
      want.every((seg, i) => seg === "*" || seg === parts[i])
    );
  });
}

type MaskTarget =
  { closest?: (selector: string) => unknown } | null | undefined;

/**
 * 앱(iOS·Android) 세션 리플레이(DEV-588 생산자 앱, DEV-590 소비자 앱). 두 앱 모두 사용자가 동의한 경우에만 녹화한다.
 * 생성자의 `enableSessionReplay`는 두 앱 모두 false(시작 때 한 번만 읽음)로 두고, 동의하면
 * `startSessionRecording()`, 철회·로그아웃하면 `stopSessionRecording()`으로 켜고 끈다(client.native.ts).
 */
export const REPLAY_APPS: readonly AppName[] = ["consumer", "producer"];

/**
 * 앱 리플레이 설정(두 앱 같음). 입력칸과 글자 전부(`maskAllTextInputs`), 이미지 전부, iOS 시스템 화면(사진 고르기 등)을 가리고,
 * Android 로그(Logcat)·iOS 네트워크 기록은 보내지 않는다(N-05).
 */
export const REPLAY_CONFIG = {
  maskAllTextInputs: true,
  maskAllImages: true,
  maskAllSandboxedViews: true,
  captureLog: false,
  captureNetworkTelemetry: false,
} as const;

/** PostHog 생성자에 펼쳐 넣는 리플레이 옵션. 녹화 대상 앱이 아니면 설정도 넘기지 않는다 */
export function sessionReplayOptions(app: AppName): {
  enableSessionReplay: false;
  sessionReplayConfig?: typeof REPLAY_CONFIG;
} {
  return REPLAY_APPS.includes(app)
    ? { enableSessionReplay: false, sessionReplayConfig: REPLAY_CONFIG }
    : { enableSessionReplay: false };
}

/**
 * 녹화 중 앱 화면 전체를 가리는 경로. 웹과 같은 `PRIVATE_PATHS`에 앱에서만 통째로 가릴 화면을 더한다
 * (웹은 그 화면의 개인정보 글자만 `T masked`·data-ph-private로 가림).
 */
export const REPLAY_EXTRA_PRIVATE_PATHS: Record<AppName, readonly string[]> = {
  // DEV-590 소비자 앱: 내 정보 전체(닉네임·아이디·배송지·내 정보 고치기), 내 주문 전체(목록·상세·주문 완료의 받는 사람·
  // 주소·입금 계좌·입금자명), 주문서 전체(받는 사람·입금자명·입금 안내), 소식 목록과 농가 소식방(다른 소비자 닉네임·댓글,
  // 농가 페이지 `/farms/<id>`가 소식방이라 그 아래 정보·이야기도 함께), 로그인(아이디)
  consumer: ["/me", "/orders", "/checkout", "/news", "/farms/*", "/login"],
  // 농가 소식방(소비자 닉네임·댓글), 운영팀 채팅
  producer: ["/news", "/support"],
};

export function isReplayMaskedPath(app: AppName, pathname: string): boolean {
  return isPrivatePath(app, pathname) || matchesPaths(REPLAY_EXTRA_PRIVATE_PATHS[app], pathname);
}

/**
 * 앱 리플레이에서 View와 그 아래를 통째로 가리는 속성. posthog-react-native의 `PostHogMaskView`와 같은 값이다:
 * 라벨 `ph-no-capture`로 가리고, Android에서 감싼 View가 낭독기 대상이 되지 않게 하고, 레이아웃 정리로 View가 빠지지 않게 한다.
 * Text에는 쓰지 않는다(낭독기가 라벨을 읽는다).
 */
export const NO_CAPTURE_PROPS = {
  accessibilityLabel: "ph-no-capture",
  importantForAccessibility: "no",
  collapsable: false,
} as const;

/**
 * 가림을 푼 상태의 속성(DEV-599). 라벨을 떼지 않고 다른 값으로 덮어쓴다: React Native Android는 라벨이 비면
 * `setContentDescription`을 부르지 않아 예전 `ph-no-capture`가 View에 남고, 그 뒤 모든 화면이 가려진다.
 * 낭독기가 이 라벨을 읽지 않게 `importantForAccessibility`는 가린 상태와 같이 둔다.
 */
export const REPLAY_OPEN_PROPS = {
  accessibilityLabel: "ph-capture",
  importantForAccessibility: "no",
  collapsable: false,
} as const;

/** `ReplayMask`가 루트 View에 줄 속성. 개인정보 화면이면 가리고, 아니면 가림을 푼다 */
export function replayMaskProps(app: AppName, pathname: string) {
  if (!REPLAY_APPS.includes(app)) return { collapsable: false } as const;
  return isReplayMaskedPath(app, pathname) ? NO_CAPTURE_PROPS : REPLAY_OPEN_PROPS;
}

/** rrweb maskTextFn. 가릴 글자는 길이만 남기고 *로 바꾼다 */
export function maskText(
  app: AppName,
  pathname: string,
  text: string,
  element: MaskTarget,
): string {
  const inPrivateArea = !!element?.closest?.(`[${PRIVATE_ATTR}]`);
  if (!inPrivateArea && !isPrivatePath(app, pathname)) return text;
  return text.replace(/\S/g, "*");
}

/**
 * PostHog를 켜는 접속 호스트(DEV-125). 운영 도메인(ADR 0012)만 두고, Vercel 기본 주소(`*.vercel.app`)·
 * 워킹 데모(`demo.farmclub.kr`)·localhost에서는 끈다. `www.farmclub.kr`은 308로 `farmclub.kr`에 넘어가므로 넣지 않는다.
 */
export const PRODUCTION_HOSTS: readonly string[] = ["farmclub.kr", "farm.farmclub.kr"];

/** 빌드 변수(쉼표 구분)를 호스트 목록으로. 비면 기본 목록 */
export function parseHosts(value: string | undefined): readonly string[] {
  const hosts = (value || "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return hosts.length ? hosts : PRODUCTION_HOSTS;
}

/** 접속 호스트가 허용 목록에 정확히 있을 때만 true(부분 일치·와일드카드 없음) */
export function isAllowedHost(hostname: string, allowed: readonly string[] = PRODUCTION_HOSTS): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  return allowed.includes(host);
}

/** URL에서 쿼리·해시를 지운다(검색어·로그인 복귀 경로 등이 섞이지 않게) */
export function stripQuery(url: string): string {
  const cut = url.search(/[?#]/);
  return cut < 0 ? url : url.slice(0, cut);
}

/**
 * enum 속성의 허용 값(DEV-312). 타입과 런타임 검사(cleanProps)가 같은 배열을 쓴다.
 * 정해진 값이 아니면 cleanProps가 버려서, 사유·메시지 글자가 enum 자리로 새지 않는다.
 * 검사는 속성 이름 기준이라, 키 이름은 모든 이벤트에서 같은 뜻·같은 값으로 쓴다(새 값이 필요하면 새 키).
 */
export const ENUM_VALUES = {
  /** 새 상품 경로: 자료 분석(NewProductComposer) · 글로 초안(manual) */
  flow: ["source", "text"],
  /** AI 채우기 요청: 처음·다시 채우기 · 실패 항목 재시도 */
  trigger: ["start", "retry"],
  result: ["success", "partial", "failed", "canceled"],
  decision: ["approved", "rejected"],
  /** 미승인 사유를 고른 방식(사유 글자는 보내지 않는다) */
  reasonKind: ["preset", "custom"],
  /** 물량 신청: 첫 신청(승인 물량 0) · 증액. 서버 CapacityRequest.kind와 같은 기준 */
  requestKind: ["initial", "increase"],
  kind: ["forwarded", "check_confirmed", "check_corrected", "plain"],
  screen: ["product_new", "product_edit", "product_sell", "product_sales", "ship"],
  code: [
    "variety_required",
    "photo_required",
    "options_invalid",
    "delivery_invalid",
    "prices_invalid",
    "shipping_invalid",
    "quantity_invalid",
    "deposit_account_required",
    "carrier_required",
    "tracking_too_long",
    "reason_required",
    "other",
  ],
  /** 소비자가 농가 방에 들어온 경로·팔로우한 곳(DEV-492). 같은 방이 두 주소로 열린다 */
  via: ["farm_page", "news_room", "order_done"],
  /** 소비자가 보낸 메시지 종류(DEV-492). 글자는 보내지 않는다 */
  contentKind: ["text", "photo", "sticker"],
  /** 메시지를 보낸 방: 농가 1:1 대화 · 농가 소식방(DEV-492) */
  room: ["direct", "news"],
  /** 오류 안내가 뜬 화면 묶음(DEV-492). 주소의 첫 칸만, 목록에 없으면 other */
  area: [
    "home",
    "farms",
    "news",
    "products",
    "chats",
    "orders",
    "me",
    "checkout",
    "login",
    "onboarding",
    "ship",
    "settings",
    "support",
    "other",
  ],
  /** 어느 경계가 받았는지: 화면 한 장 · 앱 전체(DEV-492) */
  boundary: ["screen", "root"],
} as const;
type Enum<K extends keyof typeof ENUM_VALUES> = (typeof ENUM_VALUES)[K][number];
export type ProductFlow = Enum<"flow">;
export type DraftTrigger = Enum<"trigger">;
export type DraftResult = Enum<"result">;
export type DepositDecision = Enum<"decision">;
export type ReasonKind = Enum<"reasonKind">;
export type RequestKind = Enum<"requestKind">;
export type ReplyKind = Enum<"kind">;
export type ProducerScreen = Enum<"screen">;
export type FormErrorCode = Enum<"code">;
export type FarmVia = Enum<"via">;
export type ContentKind = Enum<"contentKind">;
export type MessageRoom = Enum<"room">;
export type ErrorArea = Enum<"area">;
export type ErrorBoundaryKind = Enum<"boundary">;

/** 주소(쿼리 없는 경로)의 첫 칸을 오류 화면 묶음으로 바꾼다. `/`는 home, 목록에 없으면 other(DEV-492) */
export function errorArea(pathname: string): ErrorArea {
  const first = stripQuery(pathname).split("/").filter(Boolean)[0] ?? "home";
  return (ENUM_VALUES.area as readonly string[]).includes(first)
    ? (first as ErrorArea)
    : "other";
}

/** 앱이 직접 보내는 화면 이벤트(트래킹 플랜). 값은 내부 ID·수량·결과·enum·불리언·ms만(N-05) */
export type AppEvents = {
  product_viewed: { productId: string; farmId: string };
  checkout_started: { productId: string };
  checkout_submitted: { productId: string; orderId: string; quantity: number };
  deposit_reported: { orderId: string };
  // 생산자 앱(DEV-312). 이름·연락처·메시지 본문·송장 번호·사유 글자는 넣지 않는다
  product_editor_opened: { flow: ProductFlow; productId?: string };
  draft_requested: { flow: ProductFlow; trigger: DraftTrigger; productId?: string };
  draft_created: {
    flow: ProductFlow;
    result: DraftResult;
    durationMs: number;
    productId?: string;
  };
  sale_start_requested: {
    productId: string;
    screen: ProducerScreen;
    requestKind: RequestKind;
  };
  deposit_decided: {
    orderId: string;
    decision: DepositDecision;
    reasonKind?: ReasonKind;
    cancelOrder?: boolean;
  };
  invoice_saved: { orderId: string; hasCarrier: boolean; afterShipped: boolean };
  order_shipped: { orderId: string; hasCarrier: boolean };
  producer_reply_sent: { kind: ReplyKind };
  form_error_shown: { screen: ProducerScreen; code: FormErrorCode };
  // 앱 멈춤(ANR, DEV-496): JS 스레드가 멈춰 있던 시간(ms)만. 두 앱 공통
  app_not_responding: { blockedMs: number };
  // 소비자 팬 행동(DEV-492). 내부 ID·enum·숫자만, 메시지 글자·이름은 넣지 않는다
  farm_viewed: { farmId: string; via: FarmVia };
  farm_followed: { farmId: string; via: FarmVia; followerCount?: number };
  farm_unfollowed: { farmId: string; via: FarmVia };
  // 농부님의 쪽지(DEV-364). 쪽지 글자는 넣지 않는다(길이만)
  farmer_note_saved: { orderId: string; length: number };
  farmer_note_deleted: { orderId: string };
  farmer_note_opened: { orderId: string; farmId: string };
  consumer_message_sent: {
    farmId: string;
    room: MessageRoom;
    contentKind: ContentKind;
    aboutOrder: boolean;
  };
  post_reacted: { farmId: string };
  // 화면 오류 안내(ScreenError)가 뜸(DEV-492). 두 앱 공통. 오류 내용은 $exception(DEV-496)이 따로 보낸다
  app_error_shown: { area: ErrorArea; boundary: ErrorBoundaryKind };
};
export type AppEventName = keyof AppEvents;

const ALLOWED_PROPS: { [E in AppEventName]: readonly (keyof AppEvents[E])[] } = {
  product_viewed: ["productId", "farmId"],
  checkout_started: ["productId"],
  checkout_submitted: ["productId", "orderId", "quantity"],
  deposit_reported: ["orderId"],
  product_editor_opened: ["flow", "productId"],
  draft_requested: ["flow", "trigger", "productId"],
  draft_created: ["flow", "result", "durationMs", "productId"],
  sale_start_requested: ["productId", "screen", "requestKind"],
  deposit_decided: ["orderId", "decision", "reasonKind", "cancelOrder"],
  invoice_saved: ["orderId", "hasCarrier", "afterShipped"],
  order_shipped: ["orderId", "hasCarrier"],
  producer_reply_sent: ["kind"],
  form_error_shown: ["screen", "code"],
  app_not_responding: ["blockedMs"],
  farm_viewed: ["farmId", "via"],
  farm_followed: ["farmId", "via", "followerCount"],
  farm_unfollowed: ["farmId", "via"],
  farmer_note_saved: ["orderId", "length"],
  farmer_note_deleted: ["orderId"],
  farmer_note_opened: ["orderId", "farmId"],
  consumer_message_sent: ["farmId", "room", "contentKind", "aboutOrder"],
  post_reacted: ["farmId"],
  app_error_shown: ["area", "boundary"],
};

/** 이벤트 이름 목록(테스트·문서 대조용) */
export const APP_EVENT_NAMES = Object.keys(ALLOWED_PROPS) as AppEventName[];

/** 이벤트가 보낼 수 있는 속성 키(테스트·문서 대조용) */
export function allowedProps(event: AppEventName): readonly string[] {
  return ALLOWED_PROPS[event] as readonly string[];
}

const ENUMS = ENUM_VALUES as Record<string, readonly string[]>;

/**
 * 타입을 우회해 들어온 속성(이름·주소 등)도 런타임에 한 번 더 걸러 낸다.
 * enum 속성은 정해진 값만, ms·수량은 유한한 0 이상 숫자만 남긴다(DEV-312).
 */
export function cleanProps<E extends AppEventName>(
  event: E,
  props: AppEvents[E],
): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const key of ALLOWED_PROPS[event] as readonly string[]) {
    const v = (props as Record<string, unknown>)[key];
    if (Object.hasOwn(ENUMS, key)) {
      if (typeof v === "string" && ENUMS[key].includes(v)) out[key] = v;
      continue;
    }
    if (typeof v === "number") {
      if (Number.isFinite(v) && v >= 0) out[key] = v;
    } else if (
      typeof v === "boolean" ||
      (typeof v === "string" && v.length <= 64)
    )
      out[key] = v;
  }
  return out;
}

type Props = Record<string, unknown> | undefined;

/** before_send: 이벤트·사람 속성 가운데 URL 값의 쿼리를 지운다 */
export function scrubUrls(props: Props): void {
  if (!props) return;
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === "string" && /url|referrer/i.test(k))
      props[k] = stripQuery(v);
  }
  // 히트맵은 페이지 URL을 키로 모은다({ [url]: 클릭[] }). 쿼리를 지우고 같은 경로끼리 합친다
  const heat = props.$heatmap_data;
  if (heat && typeof heat === "object") {
    const merged: Record<string, unknown[]> = {};
    for (const [url, items] of Object.entries(heat as Record<string, unknown>))
      merged[stripQuery(url)] = [
        ...(merged[stripQuery(url)] ?? []),
        ...(Array.isArray(items) ? items : []),
      ];
    props.$heatmap_data = merged;
  }
}

/** 오류 메시지를 이만큼만 남긴다(DEV-496) */
export const EXCEPTION_MESSAGE_MAX = 200;

/**
 * 오류 메시지에 섞일 수 있는 개인정보를 가린다(DEV-496, N-05).
 * URL은 쿼리를 지우고, 이메일과 4자리 이상 숫자(전화·계좌·송장 번호 등)는 가리고, 길이를 자른다.
 */
export function scrubErrorText(text: string): string {
  return Array.from(
    text
      .replace(/https?:\/\/[^\s"'<>]+/g, (url) => stripQuery(url))
      .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")
      .replace(/\d[\d -]{2,}\d/g, (run) =>
        run.replace(/\D/g, "").length >= 4 ? "[number]" : run,
      ),
  )
    .slice(0, EXCEPTION_MESSAGE_MAX)
    .join("");
}

/**
 * before_send: `$exception`(오류 추적) 이벤트의 메시지·파일 주소를 정리한다(DEV-496).
 * 오류 종류와 코드 위치(파일·함수·줄)는 남기고, 메시지는 scrubErrorText, 파일 주소는 쿼리를 지운다.
 */
export function scrubException(event: string, props: Props): void {
  if (event !== "$exception" || !props) return;
  for (const key of ["$exception_message", "$exception_values"]) {
    const v = props[key];
    if (typeof v === "string") props[key] = scrubErrorText(v);
    else if (Array.isArray(v))
      props[key] = v.map((x) => (typeof x === "string" ? scrubErrorText(x) : x));
  }
  const list = props.$exception_list;
  if (!Array.isArray(list)) return;
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const ex = item as Record<string, unknown>;
    if (typeof ex.value === "string") ex.value = scrubErrorText(ex.value);
    const frames = (ex.stacktrace as { frames?: unknown } | undefined)?.frames;
    if (!Array.isArray(frames)) continue;
    for (const frame of frames) {
      if (!frame || typeof frame !== "object") continue;
      const f = frame as Record<string, unknown>;
      for (const k of ["filename", "abs_path"])
        if (typeof f[k] === "string") f[k] = stripQuery(f[k] as string);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Sentry 오류·ANR 수집 규칙(DEV-497). SDK를 부르는 곳은 crash.native.ts 하나이고, 옵션과 정리 규칙은 여기 둔다.
// - DSN이 비면 옵션을 만들지 않는다(null) → 초기화하지 않는다. 로컬·Mock·웹·CI·테스트에서 외부 전송 없음.
// - 개인정보 기본 전송 끔, 화면 캡처·뷰 계층·세션 리플레이·성능 트레이싱 없음.
// - JS에서 만든 이벤트와 브레드크럼은 PostHog `$exception`(DEV-496)과 같은 규칙(scrubErrorText·stripQuery)으로 정리한다.
//   네이티브(ANR·Java/NDK 크래시) 이벤트는 SDK가 네이티브에서 바로 보내 beforeSend를 거치지 않는다. 그 이벤트에 붙는
//   브레드크럼·사용자는 JS에서 넣을 때(beforeBreadcrumb·setUser) 이미 정리된 것이 네이티브로 복사된다.

/** Sentry 환경 이름. 개발 빌드는 development, 그 밖에는 EAS Update 채널(preview·production), 채널이 없으면 local */
export function crashEnvironment(dev: boolean, channel: string | null | undefined): string {
  if (dev) return "development";
  const c = (channel || "").trim();
  return c || "local";
}

type Breadcrumb = {
  category?: string;
  type?: string;
  message?: string;
  data?: Record<string, unknown>;
};

/** 브레드크럼 data에서 남기는 키. 주소는 쿼리를 지운다 */
const BREADCRUMB_DATA_KEYS = ["url", "method", "status_code", "from", "to"] as const;
const URL_KEYS = new Set(["url", "from", "to"]);

/**
 * beforeBreadcrumb(DEV-497). 콘솔 글(입력값이 섞일 수 있음)과 터치·UI 기록(화면 글자·라벨)은 버리고,
 * 나머지는 메시지를 정리하고 data를 허용 키만 남긴다(주소는 쿼리 없이).
 */
export function scrubCrashBreadcrumb<B extends Breadcrumb>(crumb: B | null | undefined): B | null {
  if (!crumb) return null;
  const category = String(crumb.category || "");
  if (category === "console" || category === "touch" || category.startsWith("ui.")) return null;
  if (typeof crumb.message === "string") crumb.message = scrubErrorText(crumb.message);
  if (crumb.data && typeof crumb.data === "object") {
    const kept: Record<string, unknown> = {};
    for (const key of BREADCRUMB_DATA_KEYS) {
      const v = crumb.data[key];
      if (v === undefined) continue;
      if (typeof v === "string") kept[key] = URL_KEYS.has(key) ? stripQuery(v) : v.slice(0, 16);
      else if (typeof v === "number" && Number.isFinite(v)) kept[key] = v;
    }
    crumb.data = kept;
  }
  return crumb;
}

type Frame = { filename?: string; abs_path?: string };
type CrashEvent = {
  message?: string;
  logentry?: { message?: string; params?: unknown[] };
  exception?: { values?: { value?: string; stacktrace?: { frames?: Frame[] } }[] };
  request?: { url?: string };
  user?: { id?: string | number } | null;
  breadcrumbs?: Breadcrumb[];
};

/**
 * beforeSend(DEV-497). JS에서 만든 오류 이벤트의 메시지·주소를 PostHog `$exception`(DEV-496)과 같은 규칙으로 정리한다.
 * 오류 종류와 코드 위치(파일·함수·줄)는 남기고, 사용자는 내부 ID만, 요청은 쿼리 없는 주소만 남긴다.
 */
export function scrubCrashEvent<E extends CrashEvent>(event: E | null | undefined): E | null {
  if (!event) return null;
  if (typeof event.message === "string") event.message = scrubErrorText(event.message);
  if (event.logentry) {
    if (typeof event.logentry.message === "string") event.logentry.message = scrubErrorText(event.logentry.message);
    delete event.logentry.params;
  }
  for (const ex of event.exception?.values ?? []) {
    if (typeof ex.value === "string") ex.value = scrubErrorText(ex.value);
    for (const f of ex.stacktrace?.frames ?? []) {
      if (typeof f.filename === "string") f.filename = stripQuery(f.filename);
      if (typeof f.abs_path === "string") f.abs_path = stripQuery(f.abs_path);
    }
  }
  if (event.request) {
    event.request = typeof event.request.url === "string" ? { url: stripQuery(event.request.url) } : {};
  }
  if (event.user) {
    const id = event.user.id;
    event.user = id === undefined || id === null || id === "" ? {} : { id: String(id) };
  }
  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs
      .map((b) => scrubCrashBreadcrumb(b))
      .filter((b): b is Breadcrumb => b !== null);
  }
  return event;
}

export type CrashOptionsInput = {
  /** 빌드 변수 EXPO_PUBLIC_SENTRY_DSN. 비면 null을 돌려준다 */
  dsn: string | undefined;
  app: AppName;
  dev: boolean;
  /** expo-updates의 채널(preview·production). 개발 빌드·채널 없는 빌드는 null */
  channel: string | null | undefined;
};

/**
 * Sentry.init 옵션(DEV-497). DSN이 없으면 null(초기화하지 않음).
 * release·dist는 넣지 않는다: SDK가 네이티브 값으로 `<패키지>@<versionName>+<versionCode>`, dist `<versionCode>`를 채운다.
 * 트레이싱 키(tracesSampleRate·tracesSampler)는 값이 undefined여도 넣으면 켜지므로 아예 두지 않는다.
 */
export function crashReportingOptions(input: CrashOptionsInput) {
  const dsn = (input.dsn || "").trim();
  if (!dsn) return null;
  return {
    dsn,
    environment: crashEnvironment(input.dev, input.channel),
    initialScope: { tags: { app: input.app } },
    // N-05: IP·쿠키·기기 이름 등 기본 개인정보를 보내지 않는다. 사용자는 setCrashUser가 내부 ID만 넣는다
    sendDefaultPii: false,
    // 네이티브 SDK: Java/Kotlin 크래시·Android ANR(5초, AnrIntegration)·NDK 크래시. ANR 감지는 이 값이 false면 빠진다
    enableNative: true,
    enableNativeCrashHandling: true,
    enableNdk: true,
    // 릴리스 상태(세션): ANR rate·crash-free rate의 분모
    enableAutoSessionTracking: true,
    // 화면이 담기는 첨부는 끈다(세션 리플레이는 mobileReplayIntegration·replays* 옵션을 넣지 않아 꺼져 있다)
    attachScreenshot: false,
    attachViewHierarchy: false,
    // 실패한 HTTP 요청을 오류로 보내지 않는다(주소·헤더가 섞일 수 있음)
    enableCaptureFailedRequests: false,
    // 성능 트레이싱 끔: 오류·ANR 수집에는 필요 없고 화면 경로·요청 주소가 span으로 나간다
    enableAutoPerformanceTracing: false,
    enableAppStartTracking: false,
    enableNativeFramesTracking: false,
    enableStallTracking: false,
    enableUserInteractionTracing: false,
    beforeSend: scrubCrashEvent,
    beforeBreadcrumb: scrubCrashBreadcrumb,
  };
}

/**
 * identify 때 보내는 사람 속성(N-05: 이것만). `isTester`는 시드 테스트 계정이거나
 * 운영자가 「테스트로 표시」한 계정(opsTester)이다. PostHog 내부 사용자 필터와
 * 베타 지표는 `isTester`가 true가 아닌 사람만 센다(DEV-504).
 */
export function personProps(
  app: AppName,
  user: { role?: string; isTestAccount?: boolean; opsTester?: boolean },
): { app: AppName; role: string; isTestAccount: boolean; isTester: boolean } {
  const isTestAccount = user.isTestAccount ?? false;
  return {
    app,
    role: user.role ?? "",
    isTestAccount,
    isTester: isTestAccount || (user.opsTester ?? false),
  };
}
