// DEV-71 PostHog 개인정보 규칙(N-05, ADR 0005). posthog-js 없이 packages/analytics/src/privacy.ts만 검사한다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  APP_EVENT_NAMES,
  ENUM_VALUES,
  PRODUCTION_HOSTS,
  allowedProps,
  cleanProps,
  crashEnvironment,
  crashReportingOptions,
  errorArea,
  isAllowedHost,
  isPrivatePath,
  parseHosts,
  personProps,
  maskText,
  NO_CAPTURE_PROPS,
  REPLAY_APPS,
  REPLAY_CONFIG,
  isReplayMaskedPath,
  replayMaskProps,
  sessionReplayOptions,
  scrubCrashBreadcrumb,
  scrubCrashEvent,
  scrubErrorText,
  scrubException,
  scrubUrls,
  stripQuery,
} from "../packages/analytics/src/privacy.ts";
import { ANR_THRESHOLD_MS, ANR_TICK_MS, createStallDetector } from "../packages/analytics/src/anr.ts";

const inArea = { closest: (sel) => (sel === "[data-ph-private]" ? {} : null) };
const outside = { closest: () => null };

test("N-05: only screens that are mostly personal data are masked whole", () => {
  for (const path of [
    "/chats",
    "/chats/f1",
    "/me/profile",
    "/me/addresses",
    "/me/addresses/edit",
    "/checkout/p1/address",
    "/orders/o1/inquiry",
    "/onboarding",
    "/onboarding/address",
    "/auth/kakao",
    // DEV-363 비밀번호 변경
    "/password",
  ])
    assert.equal(isPrivatePath("consumer", path), true, path);
  for (const path of [
    "/chats",
    "/chats/c1",
    "/ship",
    "/pending",
    "/apply",
    "/farm/account",
    "/auth/kakao",
    "/password",
  ])
    assert.equal(isPrivatePath("producer", path), true, path);
  // DEV-104: 내 정보·주문·주문서·입금 안내는 개인정보 글자만 가린다(화면 전체 X)
  for (const path of [
    "/",
    "/me",
    "/orders",
    "/orders/o1",
    "/orders/o1/done",
    "/checkout/p1",
    "/checkout/p1/pay",
    "/products/p1",
    "/farms/f1",
    "/meet",
    "/chatsx",
  ])
    assert.equal(isPrivatePath("consumer", path), false, path);
  assert.equal(isPrivatePath("producer", "/products/p1/edit"), false);
  assert.equal(isPrivatePath("producer", "/farm"), false);
});

test("N-05: replay text is masked on private paths and inside data-ph-private", () => {
  assert.equal(
    maskText("consumer", "/orders/o1/inquiry", "김귤 010-1234-5678", outside),
    "** *************",
  );
  assert.equal(
    maskText("consumer", "/farms/f1", "귤 맛있나요?", inArea),
    "* *****",
  );
  assert.equal(maskText("consumer", "/farms/f1", "한라봉", outside), "한라봉");
  assert.equal(maskText("consumer", "/", "한라봉", null), "한라봉");
  // 주문 상세의 받는 사람 값은 T masked(data-ph-private)라 가리고, 라벨은 남긴다
  assert.equal(maskText("consumer", "/orders/o1", "김귤", inArea), "**");
  assert.equal(
    maskText("consumer", "/orders/o1", "받는 사람", outside),
    "받는 사람",
  );
});

test("N-05: event properties keep only tracking-plan keys", () => {
  assert.deepEqual(
    cleanProps("checkout_submitted", {
      productId: "p1",
      orderId: "o1",
      quantity: 2,
      recipientName: "김귤",
      address: "제주시 1",
    }),
    { productId: "p1", orderId: "o1", quantity: 2 },
  );
  assert.deepEqual(
    cleanProps("deposit_reported", {
      orderId: "o1",
      depositorName: "김귤",
      accountNumber: "123-456",
    }),
    { orderId: "o1" },
  );
  assert.deepEqual(
    cleanProps("product_viewed", { productId: { nested: 1 }, farmId: "f1" }),
    { farmId: "f1" },
  );
});

test("N-05: URL properties lose their query and hash", () => {
  assert.equal(
    stripQuery("https://farmclub.kr/login?next=%2Forders&reason=x"),
    "https://farmclub.kr/login",
  );
  assert.equal(
    stripQuery("https://farmclub.kr/farms#top"),
    "https://farmclub.kr/farms",
  );
  const props = {
    $current_url: "https://farmclub.kr/farms?q=김귤",
    $referrer: "https://farmclub.kr/?utm=a",
    $initial_current_url: "https://farm.farmclub.kr/ship?x=1",
    $pathname: "/farms",
    productId: "p1",
  };
  scrubUrls(props);
  assert.deepEqual(props, {
    $current_url: "https://farmclub.kr/farms",
    $referrer: "https://farmclub.kr/",
    $initial_current_url: "https://farm.farmclub.kr/ship",
    $pathname: "/farms",
    productId: "p1",
  });
  const heat = {
    $heatmap_data: {
      "https://farmclub.kr/login?next=%2Forders": [{ x: 1 }],
      "https://farmclub.kr/login": [{ x: 2 }],
    },
  };
  scrubUrls(heat);
  assert.deepEqual(heat.$heatmap_data, {
    "https://farmclub.kr/login": [{ x: 1 }, { x: 2 }],
  });
});

test("DEV-125: PostHog turns on only for the production hosts", () => {
  assert.deepEqual([...PRODUCTION_HOSTS], ["farmclub.kr", "farm.farmclub.kr"]);
  for (const host of ["farmclub.kr", "farm.farmclub.kr", "FARMCLUB.KR", "farmclub.kr."])
    assert.equal(isAllowedHost(host), true, host);
  for (const host of [
    "farmclub-consumer.vercel.app",
    "farmclub-demo.vercel.app",
    "farmclub-consumer-git-main-nemodleo-4232s-projects.vercel.app",
    "demo.farmclub.kr",
    "www.farmclub.kr",
    "localhost",
    "127.0.0.1",
    "notfarmclub.kr",
    "farmclub.kr.evil.example",
    "",
  ])
    assert.equal(isAllowedHost(host), false, host || "(empty)");
});

test("DEV-125: EXPO_PUBLIC_POSTHOG_HOSTS overrides the allow list, empty keeps the default", () => {
  assert.deepEqual([...parseHosts(undefined)], [...PRODUCTION_HOSTS]);
  assert.deepEqual([...parseHosts("  ")], [...PRODUCTION_HOSTS]);
  const hosts = parseHosts(" demo.farmclub.kr, Farmclub.kr ,,");
  assert.deepEqual([...hosts], ["demo.farmclub.kr", "farmclub.kr"]);
  assert.equal(isAllowedHost("demo.farmclub.kr", hosts), true);
  assert.equal(isAllowedHost("farm.farmclub.kr", hosts), false);
});

// DEV-312 생산자 앱 이벤트: 이름·속성 허용 목록은 트래킹 플랜과 같고, 글자·송장 번호·사유는 나가지 않는다
const PRODUCER_EVENTS = {
  product_editor_opened: ["flow", "productId"],
  draft_requested: ["flow", "trigger", "productId"],
  draft_created: ["flow", "result", "durationMs", "productId"],
  sale_start_requested: ["productId", "screen", "requestKind"],
  deposit_decided: ["orderId", "decision", "reasonKind", "cancelOrder"],
  invoice_saved: ["orderId", "hasCarrier", "afterShipped"],
  order_shipped: ["orderId", "hasCarrier"],
  producer_reply_sent: ["kind"],
  form_error_shown: ["screen", "code"],
};

// DEV-492 소비자 팬 행동·오류 안내 이벤트: ID·enum·숫자만
const FAN_EVENTS = {
  farm_viewed: ["farmId", "via"],
  farm_followed: ["farmId", "via", "followerCount"],
  farm_unfollowed: ["farmId", "via"],
  consumer_message_sent: ["farmId", "room", "contentKind", "aboutOrder"],
  post_reacted: ["farmId"],
  app_error_shown: ["area", "boundary"],
  // DEV-364 농부님의 쪽지: 글자 없이 길이·ID만
  farmer_note_saved: ["orderId", "length"],
  farmer_note_deleted: ["orderId"],
  farmer_note_opened: ["orderId", "farmId"],
};

test("DEV-312: app event names and allowed keys match the tracking plan", () => {
  assert.deepEqual(
    [...APP_EVENT_NAMES].sort(),
    [
      "checkout_started",
      "checkout_submitted",
      "deposit_reported",
      "product_viewed",
      "app_not_responding",
      ...Object.keys(FAN_EVENTS),
      ...Object.keys(PRODUCER_EVENTS),
    ].sort(),
  );
  assert.deepEqual([...allowedProps("app_not_responding")], ["blockedMs"]);
  for (const [event, keys] of Object.entries({ ...PRODUCER_EVENTS, ...FAN_EVENTS }))
    assert.deepEqual([...allowedProps(event)], keys, event);
  // 개인정보·글자를 담을 만한 키 이름은 어디에도 없다
  for (const event of APP_EVENT_NAMES)
    for (const key of allowedProps(event))
      assert.doesNotMatch(key, /name|phone|address|text|body|message|reason$|tracking|number|account/i, `${event}.${key}`);
});

test("DEV-312: the tracking plan table lists every app event", () => {
  const plan = readFileSync(new URL("../docs/spec/tech-design/README.md", import.meta.url), "utf8");
  for (const event of APP_EVENT_NAMES) assert.match(plan, new RegExp("\\| `" + event + "` \\|"), event);
});

test("DEV-312 AC-09-8 AC-09-9: deposit decisions never carry the reason text, only how it was chosen", () => {
  assert.deepEqual(
    cleanProps("deposit_decided", {
      orderId: "o1",
      decision: "rejected",
      reasonKind: "custom",
      cancelOrder: true,
      reason: "입금자명이 김귤로 달라요",
      text: "직접 쓴 사유",
    }),
    { orderId: "o1", decision: "rejected", reasonKind: "custom", cancelOrder: true },
  );
  // 사유 글자가 enum 자리에 들어와도 버린다
  assert.deepEqual(
    cleanProps("deposit_decided", { orderId: "o1", decision: "rejected", reasonKind: "금액이 달라요" }),
    { orderId: "o1", decision: "rejected" },
  );
  assert.deepEqual(cleanProps("deposit_decided", { orderId: "o1", decision: "approved" }), {
    orderId: "o1",
    decision: "approved",
  });
  assert.deepEqual(cleanProps("deposit_decided", { orderId: "o1", decision: "maybe" }), { orderId: "o1" });
});

test("DEV-312: invoices and shipments never carry the tracking number or carrier", () => {
  assert.deepEqual(
    cleanProps("invoice_saved", {
      orderId: "o1",
      hasCarrier: true,
      afterShipped: false,
      trackingNumber: "6012-3456-7890",
      carrier: "CJ",
      no: "6012-3456-7890",
    }),
    { orderId: "o1", hasCarrier: true, afterShipped: false },
  );
  assert.deepEqual(
    cleanProps("order_shipped", { orderId: "o1", hasCarrier: false, trackingNumber: "1", recipientName: "김귤" }),
    { orderId: "o1", hasCarrier: false },
  );
});

test("DEV-312: replies and error notices carry only enums, never message or notice text", () => {
  assert.deepEqual(
    cleanProps("producer_reply_sent", { kind: "forwarded", body: "내일 보내 드려요", consumerId: "u1", messageId: "m1" }),
    { kind: "forwarded" },
  );
  assert.deepEqual(cleanProps("producer_reply_sent", { kind: "내일 보내 드려요" }), {});
  assert.deepEqual(
    cleanProps("form_error_shown", { screen: "ship", code: "carrier_required", message: "택배사를 골라 주세요" }),
    { screen: "ship", code: "carrier_required" },
  );
  assert.deepEqual(cleanProps("form_error_shown", { screen: "ship", code: "택배사를 골라 주세요" }), { screen: "ship" });
  assert.deepEqual(cleanProps("form_error_shown", { screen: "/ship?x=1", code: "other" }), { code: "other" });
});

test("DEV-312: draft and sale events keep IDs, enums and a non-negative duration only", () => {
  assert.deepEqual(
    cleanProps("draft_created", { flow: "source", result: "partial", durationMs: 41250, productId: "p1", text: "붙여넣은 글" }),
    { flow: "source", result: "partial", durationMs: 41250, productId: "p1" },
  );
  for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY])
    assert.equal("durationMs" in cleanProps("draft_created", { flow: "text", result: "failed", durationMs: bad }), false);
  assert.deepEqual(cleanProps("draft_requested", { flow: "text", trigger: "retry" }), { flow: "text", trigger: "retry" });
  assert.deepEqual(cleanProps("product_editor_opened", { flow: "manual" }), {});
  assert.deepEqual(
    cleanProps("sale_start_requested", { productId: "p1", screen: "product_sell", requestKind: "initial", requestedGrams: 5000 }),
    { productId: "p1", screen: "product_sell", requestKind: "initial" },
  );
});

test("DEV-312: enum values are short codes (no Korean text, no spaces)", () => {
  for (const [key, values] of Object.entries(ENUM_VALUES))
    for (const v of values) assert.match(v, /^[a-z_]+$/, `${key}=${v}`);
});

test("DEV-496: app_not_responding carries only the blocked time", () => {
  assert.deepEqual(cleanProps("app_not_responding", { blockedMs: 6200, screen: "/me/profile", userName: "김귤" }), { blockedMs: 6200 });
  assert.deepEqual(cleanProps("app_not_responding", { blockedMs: -5 }), {});
});

test("DEV-496: a freeze of 5 s or more is reported once, shorter delays are not", () => {
  const d = createStallDetector(0);
  assert.equal(d.tick(ANR_TICK_MS), null);
  assert.equal(d.tick(2 * ANR_TICK_MS + 4000), null); // 4초 늦음
  const t = 3 * ANR_TICK_MS + 4000 + ANR_THRESHOLD_MS;
  assert.equal(d.tick(t), ANR_THRESHOLD_MS); // 정확히 5초 늦음
  assert.equal(d.tick(t + ANR_TICK_MS), null); // 다음 tick은 다시 정상
});

test("DEV-496: time spent in the background is not counted as a freeze", () => {
  const d = createStallDetector(0);
  d.tick(ANR_TICK_MS);
  d.reset(60_000); // 1분 뒤 앞으로 돌아옴
  assert.equal(d.tick(60_000 + ANR_TICK_MS), null);
});

test("DEV-496 N-05: error messages lose emails, long numbers and URL queries", () => {
  assert.equal(
    scrubErrorText("Failed for kim@example.com at 010-1234-5678 acct 110 123 456789"),
    "Failed for [email] at [number] acct [number]",
  );
  assert.equal(
    scrubErrorText("GET https://api.farmclub.kr/orders?phone=01012345678&q=x failed"),
    "GET https://api.farmclub.kr/orders failed",
  );
  assert.equal(scrubErrorText("Cannot read property 'id' of undefined (line 12)"), "Cannot read property 'id' of undefined (line 12)");
  assert.equal(scrubErrorText("x".repeat(500)).length, 200);
});

test("DEV-496 N-05: $exception events keep type and code location but scrub message and file URLs", () => {
  const props = {
    $exception_message: "bad user kim@example.com",
    $exception_list: [
      {
        type: "TypeError",
        value: "order 20261128 for 010-9876-5432 failed",
        stacktrace: {
          type: "raw",
          frames: [{ filename: "https://farmclub.kr/_expo/app.js?token=abc", function: "submit", lineno: 10, colno: 3 }],
        },
      },
    ],
  };
  scrubException("$exception", props);
  assert.equal(props.$exception_message, "bad user [email]");
  const [ex] = props.$exception_list;
  assert.equal(ex.type, "TypeError");
  assert.equal(ex.value, "order [number] for [number] failed");
  assert.deepEqual(ex.stacktrace.frames[0], { filename: "https://farmclub.kr/_expo/app.js", function: "submit", lineno: 10, colno: 3 });
  // 다른 이벤트는 건드리지 않는다
  const other = { note: "kim@example.com" };
  scrubException("product_viewed", other);
  assert.equal(other.note, "kim@example.com");
});

test("DEV-492 N-05: a sent message is counted without its text, and only known kinds pass", () => {
  assert.deepEqual(
    cleanProps("consumer_message_sent", {
      farmId: "f1",
      room: "direct",
      contentKind: "text",
      aboutOrder: true,
      text: "주소는 서울시 관악구…",
      body: "010-1234-5678",
    }),
    { farmId: "f1", room: "direct", contentKind: "text", aboutOrder: true },
  );
  // 정해진 값이 아니면 버린다(글자가 enum 자리로 새지 않게)
  assert.deepEqual(
    cleanProps("consumer_message_sent", { farmId: "f1", room: "anywhere", contentKind: "안녕하세요", aboutOrder: false }),
    { farmId: "f1", aboutOrder: false },
  );
});

test("DEV-492: follow and view events keep the farm, the entry point and the follower count only", () => {
  assert.deepEqual(
    cleanProps("farm_followed", { farmId: "f1", via: "farm_page", followerCount: 12, farmName: "귤농장" }),
    { farmId: "f1", via: "farm_page", followerCount: 12 },
  );
  assert.deepEqual(cleanProps("farm_viewed", { farmId: "f1", via: "feed" }), { farmId: "f1" });
  assert.deepEqual(cleanProps("post_reacted", { farmId: "f1", broadcastText: "소식" }), { farmId: "f1" });
  assert.deepEqual(cleanProps("farmer_note_saved", { orderId: "o1", length: 5, body: "쪽지 내용" }), { orderId: "o1", length: 5 });
});

test("DEV-492: error notices report only the screen group, never the full address", () => {
  assert.equal(errorArea("/"), "home");
  assert.equal(errorArea("/farms/f-123"), "farms");
  assert.equal(errorArea("/orders/o-9?token=abc"), "orders");
  assert.equal(errorArea("/unknown/place"), "other");
  assert.deepEqual(
    cleanProps("app_error_shown", { area: "orders", boundary: "screen", path: "/orders/o-9" }),
    { area: "orders", boundary: "screen" },
  );
});

// DEV-497 Sentry(앱 ANR·네이티브 크래시). SDK 없이 옵션·정리 규칙만 본다(privacy.ts)
const DSN = "https://public@o0.ingest.example.invalid/0";

test("DEV-497: no DSN means Sentry is never initialised (local, Mock, web, CI)", () => {
  for (const dsn of [undefined, "", "   "])
    assert.equal(crashReportingOptions({ dsn, app: "consumer", dev: false, channel: "preview" }), null);
  assert.equal(crashReportingOptions({ dsn: ` ${DSN} `, app: "consumer", dev: false, channel: "preview" }).dsn, DSN);
});

test("DEV-497 N-05: default PII, screenshots, view hierarchy, replay and tracing are off; native crash and ANR are on", () => {
  const o = crashReportingOptions({ dsn: DSN, app: "producer", dev: false, channel: "production" });
  assert.equal(o.sendDefaultPii, false);
  assert.equal(o.attachScreenshot, false);
  assert.equal(o.attachViewHierarchy, false);
  assert.equal(o.enableCaptureFailedRequests, false);
  assert.equal(o.enableAutoPerformanceTracing, false);
  // ANR(AnrIntegration)·Java 크래시·NDK 크래시는 네이티브 SDK가 잡는다. enableNativeCrashHandling이 false면 ANR 감지가 빠진다
  assert.equal(o.enableNative, true);
  assert.equal(o.enableNativeCrashHandling, true);
  assert.equal(o.enableNdk, true);
  assert.equal(o.enableAutoSessionTracking, true, "release health 세션이 ANR rate 분모");
  // 키가 있기만 해도 켜지는 옵션은 아예 두지 않는다(트레이싱·프로파일링·리플레이·통합 추가)
  for (const key of ["tracesSampleRate", "tracesSampler", "profilesSampleRate", "replaysSessionSampleRate", "replaysOnErrorSampleRate", "integrations", "enableLogs"])
    assert.ok(!(key in o), key);
  // release·dist는 SDK가 네이티브 값(<패키지>@<버전>+<빌드>, dist=<빌드>)으로 채운다
  assert.ok(!("release" in o) && !("dist" in o));
  assert.deepEqual(o.initialScope, { tags: { app: "producer" } });
  assert.equal(o.beforeSend, scrubCrashEvent);
  assert.equal(o.beforeBreadcrumb, scrubCrashBreadcrumb);
});

test("DEV-497: environment follows the build: development, then the EAS Update channel", () => {
  assert.equal(crashEnvironment(true, "preview"), "development");
  assert.equal(crashEnvironment(false, "preview"), "preview");
  assert.equal(crashEnvironment(false, "production"), "production");
  assert.equal(crashEnvironment(false, null), "local");
  assert.equal(crashEnvironment(false, " "), "local");
  assert.equal(crashReportingOptions({ dsn: DSN, app: "consumer", dev: false, channel: "preview" }).environment, "preview");
});

test("DEV-497 N-05: JS error events keep type and code location, lose PII in messages, URLs, request and user", () => {
  const event = {
    message: "login failed for kim@example.com",
    logentry: { message: "call 010-1234-5678", params: ["김귤"] },
    exception: {
      values: [
        {
          type: "TypeError",
          value: "order 20261128 for 010-9876-5432 failed",
          stacktrace: { frames: [{ filename: "app:///index.android.bundle?token=abc", function: "submit", lineno: 10 }] },
        },
      ],
    },
    request: { url: "https://api.farmclub.kr/orders?phone=01012345678", headers: { Authorization: "Bearer x" }, cookies: "s=1" },
    user: { id: "u-1", username: "김귤", email: "kim@example.com", ip_address: "1.2.3.4" },
    breadcrumbs: [
      { category: "console", message: "주소 서울시 관악구" },
      { category: "navigation", data: { from: "/orders/o-1?token=a", to: "/me/profile?x=1", extra: "n" } },
    ],
    tags: { app: "consumer" },
  };
  const out = scrubCrashEvent(event);
  assert.equal(out.message, "login failed for [email]");
  assert.deepEqual(out.logentry, { message: "call [number]" });
  const [ex] = out.exception.values;
  assert.equal(ex.type, "TypeError");
  assert.equal(ex.value, "order [number] for [number] failed");
  assert.deepEqual(ex.stacktrace.frames[0], { filename: "app:///index.android.bundle", function: "submit", lineno: 10 });
  assert.deepEqual(out.request, { url: "https://api.farmclub.kr/orders" });
  assert.deepEqual(out.user, { id: "u-1" });
  assert.deepEqual(out.breadcrumbs, [{ category: "navigation", data: { from: "/orders/o-1", to: "/me/profile" } }]);
  assert.deepEqual(out.tags, { app: "consumer" });
  assert.deepEqual(scrubCrashEvent({ user: { email: "kim@example.com" } }).user, {});
  assert.equal(scrubCrashEvent(null), null);
});

test("DEV-497 N-05: breadcrumbs drop console and touch records and keep only method, status and query-free URLs", () => {
  assert.equal(scrubCrashBreadcrumb({ category: "console", message: "x" }), null);
  assert.equal(scrubCrashBreadcrumb({ category: "touch", message: "Pressed 김귤 농장" }), null);
  assert.equal(scrubCrashBreadcrumb({ category: "ui.click", message: "button" }), null);
  assert.deepEqual(
    scrubCrashBreadcrumb({
      category: "xhr",
      type: "http",
      data: { url: "https://api.farmclub.kr/me?phone=010", method: "POST", status_code: 500, body: "{\"name\":\"김귤\"}", request_body_size: 20 },
    }),
    { category: "xhr", type: "http", data: { url: "https://api.farmclub.kr/me", method: "POST", status_code: 500 } },
  );
  assert.equal(scrubCrashBreadcrumb({ category: "app.lifecycle", message: "user kim@example.com" }).message, "user [email]");
  assert.equal(scrubCrashBreadcrumb(null), null);
});

test("DEV-497: the SDK is called only from the native file, with the DSN from EXPO_PUBLIC_SENTRY_DSN and these options", () => {
  const native = readFileSync(new URL("../packages/analytics/src/crash.native.ts", import.meta.url), "utf8");
  const web = readFileSync(new URL("../packages/analytics/src/crash.ts", import.meta.url), "utf8");
  assert.match(native, /process\.env\.EXPO_PUBLIC_SENTRY_DSN/);
  assert.match(native, /Sentry\.init\(options\)/);
  assert.match(native, /crashReportingOptions\(/);
  assert.match(native, /Sentry\.setUser\(userId \? \{ id: userId \} : null\)/);
  assert.doesNotMatch(web, /from\s+["']@sentry|require\(["']@sentry|import\(["']@sentry/, "웹 파일은 Sentry를 불러오지 않는다");
});


test("DEV-504: isTester is true for seeded test accounts and admin-marked accounts, and identify sends only these four", () => {
  assert.deepEqual(personProps("consumer", { role: "CONSUMER", isTestAccount: false, opsTester: false }), {
    app: "consumer", role: "CONSUMER", isTestAccount: false, isTester: false,
  });
  assert.equal(personProps("consumer", { role: "CONSUMER", isTestAccount: false, opsTester: true }).isTester, true);
  assert.equal(personProps("producer", { role: "PRODUCER", isTestAccount: true }).isTester, true);
  assert.equal(personProps("producer", {}).isTester, false); // 이전 서버 응답(opsTester 없음)
  for (const file of ["client.ts", "client.native.ts"]) {
    const src = readFileSync(new URL(`../packages/analytics/src/${file}`, import.meta.url), "utf8");
    assert.match(src, /identify\(userId, personProps\(app, \{ role, isTestAccount, opsTester \}\)\)/, file);
  }
});

test("DEV-588 DEV-590: replay is set up for both apps and never starts on its own", () => {
  assert.deepEqual(REPLAY_APPS, ["consumer", "producer"]);
  for (const app of ["consumer", "producer"]) {
    const options = sessionReplayOptions(app);
    assert.equal(options.enableSessionReplay, false, `${app}: 시작 때 녹화하지 않고 동의하면 startSessionRecording`);
    assert.equal(options.sessionReplayConfig, REPLAY_CONFIG, `${app}: 같은 가림 설정`);
  }
});

test("DEV-588: replay masks every input, text and image, and sends no logs or network data", () => {
  assert.deepEqual(REPLAY_CONFIG, {
    maskAllTextInputs: true,
    maskAllImages: true,
    maskAllSandboxedViews: true,
    captureLog: false,
    captureNetworkTelemetry: false,
  });
});

test("DEV-588: personal-data screens are masked whole in the producer app replay", () => {
  for (const path of ["/chats", "/chats/u-1", "/ship", "/pending", "/apply", "/farm/account", "/auth/kakao", "/password", "/news/f-1", "/support"])
    assert.equal(isReplayMaskedPath("producer", path), true, path);
  for (const path of ["/", "/products", "/products/p-1/detail", "/settings", "/farm"])
    assert.equal(isReplayMaskedPath("producer", path), false, path);
  assert.deepEqual(NO_CAPTURE_PROPS, { accessibilityLabel: "ph-no-capture", importantForAccessibility: "no", collapsable: false });
});

test("DEV-590: personal-data screens are masked whole in the consumer app replay", () => {
  for (const path of [
    // 웹과 같은 PRIVATE_PATHS
    "/chats", "/chats/f-1", "/chats/support", "/me/profile", "/me/addresses", "/me/addresses/edit",
    "/checkout/p-1/address", "/orders/o-1/inquiry", "/onboarding", "/onboarding/address", "/auth/kakao", "/password",
    // 앱에서만 통째로: 내 정보·내 주문·주문서·소식방·로그인
    "/me", "/me/achievements", "/orders", "/orders/o-1", "/orders/o-1/done", "/checkout/p-1", "/checkout/p-1/pay",
    "/news", "/news/f-1", "/farms/f-1", "/farms/f-1/info", "/farms/f-1/story", "/login",
  ])
    assert.equal(isReplayMaskedPath("consumer", path), true, path);
  for (const path of ["/", "/farms", "/products/p-1", "/welcome", "/terms", "/privacy"])
    assert.equal(isReplayMaskedPath("consumer", path), false, path);
  assert.equal(isReplayMaskedPath("producer", "/orders"), false, "소비자 앱 전용 경로는 생산자에 번지지 않는다");
});

test("DEV-599: leaving a masked screen swaps the mask label instead of removing it", () => {
  // Android는 라벨이 사라지면 contentDescription을 지우지 않는다. 풀 때도 비지 않은 다른 라벨을 줘야 한다
  for (const [app, masked, open] of [["consumer", "/orders", "/"], ["producer", "/chats", "/products"]]) {
    assert.equal(replayMaskProps(app, masked).accessibilityLabel, "ph-no-capture", app);
    const label = replayMaskProps(app, open).accessibilityLabel;
    assert.ok(typeof label === "string" && label.length > 0, `${app}: 푼 상태에도 라벨이 있어야 한다`);
    assert.ok(!label.toLowerCase().includes("ph-no-capture"), `${app}: 푼 라벨에 가림 표시가 들어가면 안 된다`);
    for (const path of [masked, open]) {
      assert.equal(replayMaskProps(app, path).importantForAccessibility, "no", "낭독기가 라벨을 읽지 않는다");
      assert.equal(replayMaskProps(app, path).collapsable, false);
    }
  }
  const native = readFileSync(new URL("../packages/analytics/src/client.native.ts", import.meta.url), "utf8");
  assert.match(native, /createElement\(View, \{ style: \{ flex: 1 \}, \.\.\.replayMaskProps\(app, pathname\) \}, children\)/);
});

test("DEV-588: the native client starts and stops recording only through useSessionReplay; the web client stays as it was", () => {
  const native = readFileSync(new URL("../packages/analytics/src/client.native.ts", import.meta.url), "utf8");
  const web = readFileSync(new URL("../packages/analytics/src/client.ts", import.meta.url), "utf8");
  assert.match(native, /\.\.\.sessionReplayOptions\(app\)/);
  assert.doesNotMatch(native, /enableSessionReplay:\s*true/);
  assert.equal((native.match(/startSessionRecording\(/g) || []).length, 1);
  assert.match(native, /stopSessionRecording\(/);
  assert.match(native, /export const privateArea = NO_CAPTURE_PROPS/);
  assert.doesNotMatch(web, /startSessionRecording|stopSessionRecording/);
  assert.match(web, /export const privateArea = webPrivateArea/);
});
