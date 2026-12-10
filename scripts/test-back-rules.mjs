// DEV-224 (ia.md 4장 뒤로 규칙, 5장 예외 경로, screens.md 3장): 헤더 뒤로 목적지 표와 맨 router.back() 금지.
// 앱 안 이전 화면이 없으면(주소로 바로 열기·새로고침) parentOf 표의 부모 화면으로 간다(PM 결정 c1).
// 상품·농가 정보·주문 상세에서 연 1:1 방은 연 화면으로 간다(a1).
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import {
  handleHardwareBack,
  parentOf as consumerParent,
  roomBackTarget,
  leaveTabSafely,
  tabOf,
  withoutCurrentTab,
} from "../apps/consumer/src/lib/backTargets.ts";
import { parentOf as producerParent } from "../apps/producer/src/lib/backTargets.ts";

test("DEV-224 c1: consumer parent screen for every stacked screen", () => {
  const rows = [
    ["/farms", {}, "/"],
    ["/farms/f-kang", {}, "/"],
    ["/farms/f-nope", {}, "/"],
    ["/farms/f-kang/info", {}, "/farms/f-kang"],
    ["/news/f-kang", {}, "/"],
    ["/products/p-house", {}, "/"],
    ["/checkout/p-house", { optionId: "opt-5" }, "/products/p-house"],
    ["/checkout/p-house/address", {}, "/checkout/p-house"],
    ["/checkout/p-house/pay", { orderId: "o-11" }, "/orders/o-11"], // 주문이 이미 있으니 주문 상세
    ["/checkout/p-house/pay", {}, "/products/p-house"],
    ["/orders/o-11", {}, "/orders"],
    ["/orders/o-11/done", {}, "/orders"],
    ["/orders/o-11/inquiry", {}, "/orders/o-11"],
    ["/chats/f-kang", {}, "/chats"],
    ["/chats/support", {}, "/chats"],
    ["/news", {}, "/"],
    ["/me/profile", {}, "/me"],
    ["/me/addresses", {}, "/me"],
    ["/me/addresses/edit", {}, "/me/addresses"],
    ["/privacy", {}, "/"],
    ["/terms", {}, "/"],
    ["/orders/", {}, "/orders"],
    ["/unknown/deep", {}, "/"],
  ];
  for (const [p, params, want] of rows) assert.equal(consumerParent(p, params), want, p);
});

test("DEV-224 c1: producer sub-screens go to their fixed list", () => {
  const rows = [
    ["/products/new", "/products"],
    ["/products/manual", "/products"],
    ["/products/source-analysis", "/products"],
    ["/products/p-house/edit", "/products"],
    ["/products/p-house/sell", "/products"],
    ["/products/p-house/stages", "/products"],
    ["/products/p-house/sales", "/products"],
    ["/products/p-house/detail", "/products"],
    ["/chats/u-minji", "/chats?view=private"],
    ["/broadcast/new", "/chats?view=news"],
    ["/ship", "/"],
    ["/farm", "/settings"],
    ["/farm/ai-settings", "/settings"],
    ["/farm/account", "/farm"],
    ["/farm/edit/name", "/farm"],
    ["/farm/detail", "/farm"],
    ["/privacy", "/"],
  ];
  for (const [p, want] of rows) assert.equal(producerParent(p), want, p);
});

test("DEV-224 a1: a 1:1 room opened from a product, farm info or order goes back there", () => {
  assert.equal(roomBackTarget({ farmId: "f-kang", start: "1", productId: "p-house" }), "/products/p-house");
  assert.equal(roomBackTarget({ farmId: "f-kang", start: "1", from: "info" }), "/farms/f-kang/info");
  assert.equal(roomBackTarget({ farmId: "f-kang", from: "order", fromOrder: "o-11" }), "/orders/o-11");
  // 채팅 목록에서 열었거나 주소로 연 방은 보통 규칙(목록)
  assert.equal(roomBackTarget({ farmId: "f-kang" }), null);
  assert.equal(roomBackTarget({ farmId: "f-kang", from: "order" }), null);
});

test("DEV-224 HE-X1: no bare router.back() without a fallback in either app", () => {
  const offenders = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(name)) {
        const lines = readFileSync(p, "utf8").split("\n");
        lines.forEach((line, i) => {
          if (!line.includes("router.back()") || /^\s*(\/\/|\/\*|\*)/.test(line)) return;
          // canGoBack 삼항식(같은 줄이나 바로 위 두 줄)이나 goBackOr 정의 안에서만 허용
          const near = lines.slice(Math.max(0, i - 2), i + 1).join("\n");
          if (!/canGoBack\(\)/.test(near)) offenders.push(`${p}:${i + 1}`);
        });
      }
    }
  };
  walk("apps/consumer/src");
  walk("apps/producer/src");
  assert.deepEqual(offenders, []);
});

// DEV-513 (FEAT-10 AC-10-10): 앞 화면 기록 없이 연 주문 상세에서 Android 뒤로 버튼이 앱을 닫았다.
const fakeRouter = (canGoBack) => {
  const calls = [];
  return {
    calls,
    canGoBack: () => canGoBack,
    back: () => calls.push(["back"]),
    replace: (href) => calls.push(["replace", href]),
  };
};

test("AC-10-10: Android Back with no history opens the order list instead of closing the app", () => {
  const r = fakeRouter(false);
  assert.equal(handleHardwareBack(r, consumerParent("/orders/o-11")), true); // true = 기본 동작(앱 종료) 막음
  assert.deepEqual(r.calls, [["replace", "/orders"]]);
});

test("AC-10-10: Android Back with history goes back one screen, like the header Back", () => {
  const r = fakeRouter(true);
  assert.equal(handleHardwareBack(r, "/orders"), true);
  assert.deepEqual(r.calls, [["back"]]);
});

test("AC-10-10: order detail wires the Android Back to the same fallback as its header Back", () => {
  const screen = readFileSync("apps/consumer/src/app/(tabs)/orders/[orderId]/index.tsx", "utf8");
  assert.match(screen, /useHardwareBack\("\/orders"\)/);
  assert.match(screen, /goBackOr\(router, "\/orders"\)/);
  const nav = readFileSync("apps/consumer/src/lib/nav.ts", "utf8");
  // 화면이 보이는 동안만(useFocusEffect), Android에서만 듣고, 떠나면 뗀다
  assert.match(nav, /useFocusEffect\(/);
  assert.match(nav, /Platform\.OS !== "android"/);
  assert.match(nav, /"hardwareBackPress"[\s\S]*handleHardwareBack\(router, target as Href, \(\) => leaveTab\(target\)\)/);
  assert.match(nav, /sub\.remove\(\)/);
});

// DEV-513 (PM 12/03): 같은 길로 스택 바닥에 올 수 있는 화면(주문 완료·주문 문의·1:1 방)도 Android 뒤로가 헤더 뒤로와 같다.
// 입금 안내는 탭 밖 루트 스택에서 늘 탭 위에 쌓여 바닥이 되지 않아 걸지 않는다(tasks/DEV-513.md).
test("AC-10-10: Android Back with no history on order complete, inquiry and 1:1 chat opens the header Back target", () => {
  const rows = [
    // [화면, Android 뒤로가 쓰는 fallback, 기대]
    ["order complete", consumerParent("/orders/o-11/done"), "/orders"],
    ["order inquiry", consumerParent("/orders/o-11/inquiry"), "/orders/o-11"],
    ["chat from order", roomBackTarget({ farmId: "f-halla", from: "order", fromOrder: "o-11" }) ?? "/chats", "/orders/o-11"],
    ["chat from product", roomBackTarget({ farmId: "f-kang", start: "1", productId: "p-house" }) ?? "/chats", "/products/p-house"],
    ["chat from farm info", roomBackTarget({ farmId: "f-kang", start: "1", from: "info" }) ?? "/chats", "/farms/f-kang/info"],
    ["chat after inquiry or re-login", roomBackTarget({ farmId: "f-halla", orderId: "o-11" }) ?? "/chats", "/chats"],
  ];
  for (const [name, fallback, want] of rows) {
    const r = fakeRouter(false);
    assert.equal(handleHardwareBack(r, fallback), true, name);
    assert.deepEqual(r.calls, [["replace", want]], name);
    assert.doesNotMatch(want, /welcome|login/, name); // 뒤로로 환영·로그인이 나오지 않는다
  }
});

test("AC-10-10: order complete, inquiry and 1:1 chat wire the Android Back like their header Back; pay does not", () => {
  const read = (p) => readFileSync(p, "utf8");
  const done = read("apps/consumer/src/app/(tabs)/orders/[orderId]/done.tsx");
  const inquiry = read("apps/consumer/src/app/(tabs)/orders/[orderId]/inquiry.tsx");
  const chat = read("apps/consumer/src/app/(tabs)/chats/[farmId].tsx");
  const pay = read("apps/consumer/src/app/checkout/[productId]/pay.tsx");
  // 인자 없는 훅 = useGoBack과 같은 parentOf
  assert.match(done, /useHardwareBack\(\);/);
  assert.match(inquiry, /useHardwareBack\(\);/);
  assert.match(inquiry, /back = useGoBack\(\)/);
  // 1:1 방은 헤더와 같은 roomBackTarget ?? "/chats"
  assert.match(chat, /useHardwareBack\(roomBackTarget\(params\) \?\? "\/chats"\)/);
  assert.match(chat, /goBackOr\(router, target \?\? "\/chats"\)/);
  assert.doesNotMatch(pay, /useHardwareBack/);
  const nav = read("apps/consumer/src/lib/nav.ts");
  assert.match(nav, /const target = fallback \?\? parentOf\(pathname, params\)/);
});

// DEV-513 (PM 12/03, 에뮬레이터): 입금 안내 → 주문 완료 → 뒤로 → 상품(탭 기록 바닥) → 뒤로에서 앱이 닫혔다.
// 상품·농가 소식방도 Android 뒤로가 헤더와 같은 곳으로 가고, 다른 탭으로 갈 때는 지금 탭을 탭 기록에서 먼저 뺀다.
test("AC-10-10: product and farm pages with no history go where their header Back goes, never welcome/login", () => {
  const rows = [
    ["product (farm known)", "/farms/f-hyodon", "/farms/f-hyodon"],
    ["product (not loaded)", "/", "/"],
    ["farm news room", "/", "/"],
  ];
  for (const [name, fallback, want] of rows) {
    const r = fakeRouter(false);
    const order = [];
    r.replace = (href) => { order.push("replace"); r.calls.push(["replace", href]); };
    assert.equal(handleHardwareBack(r, fallback, () => order.push("leave")), true, name);
    assert.deepEqual(r.calls, [["replace", want]], name);
    assert.deepEqual(order, ["leave", "replace"], name); // 기록이 없을 때만, replace 전에 탭 기록을 고친다
    assert.doesNotMatch(want, /welcome|login/, name);
  }
  const withHistory = fakeRouter(true);
  let left = false;
  handleHardwareBack(withHistory, "/", () => (left = true));
  assert.deepEqual(withHistory.calls, [["back"]]);
  assert.equal(left, false); // 기록이 있으면 탭 기록을 건드리지 않는다
});

test("AC-10-10: tabOf maps a fallback URL to its bottom-tab route", () => {
  assert.equal(tabOf("/"), "index");
  assert.equal(tabOf("/farms/f-hyodon"), "farms");
  assert.equal(tabOf("/orders?filter=pending"), "orders");
  assert.equal(tabOf("/orders/o-11"), "orders");
  assert.equal(tabOf("/chats"), "chats");
  assert.equal(tabOf("/products/p-house"), "products");
  assert.equal(tabOf("/checkout/p-house"), null); // 탭 밖
});

test("AC-10-10: a cross-tab fallback leaves the current tab out of tab history, so Back cannot loop product <-> farm", () => {
  // 에뮬레이터에서 본 상태: 주문 완료 → 뒤로 뒤 상품 탭만 기록에 남음
  const tabs = {
    key: "tab-1", type: "tab", index: 6,
    routes: ["index", "orders", "news", "chats", "me", "farms", "products"].map((name) => ({ name, key: `${name}-k` })),
    history: [{ type: "route", key: "products-k" }],
  };
  const next = withoutCurrentTab(tabs, "/farms/f-hyodon");
  assert.deepEqual(next.history, []); // 그다음 replace(JUMP_TO)가 [farms]만 남긴다 → 농가의 뒤로는 상품으로 돌아가지 않는다
  assert.equal(next.index, 6);
  assert.deepEqual(next.routes, tabs.routes);
  // 같은 탭 안 fallback(주문 상세 → /orders, 1:1 방 → /chats)이나 탭 밖이면 그대로
  assert.equal(withoutCurrentTab({ ...tabs, index: 1 }, "/orders"), null);
  assert.equal(withoutCurrentTab({ ...tabs, index: 3 }, "/chats"), null);
  assert.equal(withoutCurrentTab(tabs, "/checkout/p-house"), null);
  // 다른 탭 기록은 남긴다
  const two = withoutCurrentTab(
    { ...tabs, history: [{ type: "route", key: "index-k" }, { type: "route", key: "products-k" }] },
    "/farms/f-hyodon",
  );
  assert.deepEqual(two.history, [{ type: "route", key: "index-k" }]);
});

test("AC-10-10: product and farm pages wire the Android Back like their header Back", () => {
  const product = readFileSync("apps/consumer/src/app/(tabs)/products/[productId].tsx", "utf8");
  assert.match(product, /useHardwareBack\(p \? `\/farms\/\$\{p\.farmId\}` : "\/"\)/);
  assert.match(product, /goBackOr\(router, `\/farms\/\$\{p\.farmId\}`\)/);
  const farm = readFileSync("apps/consumer/src/lib/FarmRoom.tsx", "utf8");
  assert.match(farm, /useHardwareBack\("\/"\)/);
  assert.match(farm, /goBackOr\(router, "\/"\)/);
  const nav = readFileSync("apps/consumer/src/lib/nav.ts", "utf8");
  assert.match(nav, /leaveTabSafely\(navRef, fallback/);
});

// DEV-513 PM 12/03 (a): 화면 위 헤더 뒤로(goBackOr, 호출 22곳)도 같은 탭 기록 정리를 쓴다. expo-router 내부 상태 모양이
// 바뀌면 던지지 않고 정리 없이 replace만 한다.
const tabsState = (history = ["products-k"]) => ({
  type: "tab", key: "tab-1", index: 6,
  routes: ["index", "orders", "news", "chats", "me", "farms", "products"].map((name) => ({ name, key: `${name}-k` })),
  history: history.map((key) => ({ type: "route", key })),
});
const rootWith = (tabs) => ({
  type: "stack", key: "root", index: 0,
  routes: [{ name: "__root", key: "r", state: { type: "stack", key: "s", index: 0, routes: [{ name: "(tabs)", key: "t", state: tabs }] } }],
});
const fakeRef = (root) => {
  const dispatched = [];
  return { dispatched, getRootState: () => (typeof root === "function" ? root() : root), dispatch: (a) => dispatched.push(a) };
};
const fakeReset = (state) => ({ type: "RESET", payload: state });

test("AC-10-10: the header Back helper drops the current tab before a cross-tab fallback, through the navigation ref", () => {
  const ref = fakeRef(rootWith(tabsState()));
  leaveTabSafely(ref, "/farms/f-hyodon", fakeReset);
  assert.equal(ref.dispatched.length, 1);
  assert.equal(ref.dispatched[0].target, "tab-1");
  assert.equal(ref.dispatched[0].type, "RESET");
  assert.deepEqual(ref.dispatched[0].payload.history, []);
  // 같은 탭 안 fallback은 건드리지 않는다
  const same = fakeRef(rootWith({ ...tabsState(["orders-k"]), index: 1 }));
  leaveTabSafely(same, "/orders", fakeReset);
  assert.equal(same.dispatched.length, 0);
});

test("AC-10-10: if expo-router's internal state shape changes, the cleanup does nothing and never throws (plain replace)", () => {
  const shapes = [
    undefined,
    null,
    "state",
    {},
    { type: "stack", index: 0 }, // routes 없음
    rootWith({ ...tabsState(), history: undefined }), // 기록 없음
    rootWith({ ...tabsState(), key: 7 }),
    rootWith({ ...tabsState(), routes: [{ name: 1 }] }),
    rootWith({ ...tabsState(), index: "6" }),
    rootWith({ ...tabsState(), type: "expo-tab-v2" }), // 탭 type 이름이 바뀜
  ];
  for (const shape of shapes) {
    const ref = fakeRef(shape);
    assert.doesNotThrow(() => leaveTabSafely(ref, "/farms/f-hyodon", fakeReset), JSON.stringify(shape));
    assert.equal(ref.dispatched.length, 0, JSON.stringify(shape));
  }
  // getRootState·dispatch·reset가 던져도 삼킨다
  assert.doesNotThrow(() => leaveTabSafely(fakeRef(() => { throw new Error("internal"); }), "/farms/f", fakeReset));
  assert.doesNotThrow(() =>
    leaveTabSafely({ getRootState: () => rootWith(tabsState()), dispatch: () => { throw new Error("x"); } }, "/farms/f", fakeReset),
  );
  assert.doesNotThrow(() => leaveTabSafely(fakeRef(rootWith(tabsState())), "/farms/f", () => { throw new Error("x"); }));
  assert.doesNotThrow(() => leaveTabSafely(null, "/farms/f", fakeReset)); // ref를 아직 못 받음
  // 이때 goBackOr는 그대로 replace한다(정리는 replace 앞 단계일 뿐)
  const nav = readFileSync("apps/consumer/src/lib/nav.ts", "utf8");
  assert.match(nav, /if \(router\.canGoBack\(\)\) return router\.back\(\);\n  leaveTab\(fallback\);\n  router\.replace\(fallback as Href\);/);
  const layout = readFileSync("apps/consumer/src/app/_layout.tsx", "utf8");
  assert.match(layout, /useBackNavigationRef\(\);/);
});

test("hidden tab stack keeps only the new screen when re-entered after Back", async () => {
  const { freshPushedStack, dropStalePushedScreens } = await import("../apps/consumer/src/lib/backTargets.ts");
  const stack = (...ids) => ({ key: "farms-stack", index: ids.length - 1, routes: ids.map((id) => ({ key: id, name: "[farmId]/info" })) });
  const tabs = (focus, history, farmsState) => ({
    key: "tabs",
    index: ["index", "farms", "products"].indexOf(focus),
    routes: [
      { key: "index-k", name: "index" },
      { key: "farms-k", name: "farms", state: farmsState },
      { key: "products-k", name: "products" },
    ],
    history: history.map((k) => ({ key: k })),
  });
  // 홈 → 농가 A → 뒤로(farms가 기록에서 빠짐) → 농가 B: B만 남긴다
  const home = tabs("index", ["index-k"], stack("A"));
  const fresh = freshPushedStack(home, tabs("farms", ["index-k", "farms-k"], stack("A", "B")));
  assert.deepEqual(fresh, { target: "farms-stack", state: { key: "farms-stack", index: 0, routes: [{ key: "B", name: "[farmId]/info" }] } });
  // 처음 연 탭(화면 하나)·이미 그 탭 안·기록에 있던 탭으로 돌아옴은 그대로
  assert.equal(freshPushedStack(home, tabs("farms", ["index-k", "farms-k"], stack("B"))), null);
  assert.equal(freshPushedStack(tabs("farms", ["index-k", "farms-k"], stack("A")), tabs("farms", ["index-k", "farms-k"], stack("A", "B"))), null);
  assert.equal(freshPushedStack(tabs("products", ["index-k", "farms-k", "products-k"], stack("A")), tabs("farms", ["index-k", "farms-k"], stack("A", "B"))), null);
  // 하단 탭(내 주문 등)은 대상이 아니고, 모양이 다르거나 탭이 새로 만들어졌으면 null
  assert.equal(freshPushedStack(null, tabs("farms", [], stack("A", "B"))), null);
  assert.equal(freshPushedStack({ ...home, key: "other" }, tabs("farms", ["index-k", "farms-k"], stack("A", "B"))), null);
  assert.equal(freshPushedStack(home, tabs("farms", ["index-k", "farms-k"], { routes: [] })), null);
  // dropStalePushedScreens: 버릴 게 있으면 그 스택에 reset을 보내고, 던지면 삼킨다
  const dispatched = [];
  const root = (t) => ({ key: "root", index: 0, routes: [{ key: "tabs-route", name: "(tabs)", state: { ...t, type: "tab" } }] });
  const ref = { getRootState: () => root(tabs("farms", ["index-k", "farms-k"], stack("A", "B"))), dispatch: (a) => dispatched.push(a) };
  const prev = { ...home, type: "tab" };
  dropStalePushedScreens(ref, prev, (s) => ({ type: "RESET", payload: s }));
  assert.equal(dispatched.length, 1);
  assert.equal(dispatched[0].target, "farms-stack");
  assert.deepEqual(dispatched[0].payload.routes.map((r) => r.key), ["B"]);
  assert.doesNotThrow(() => dropStalePushedScreens({ getRootState: () => { throw new Error("x"); }, dispatch() {} }, prev, (s) => s));
  assert.equal(dropStalePushedScreens(null, prev, (s) => s), null);
  const nav = readFileSync("apps/consumer/src/lib/nav.ts", "utf8");
  assert.match(nav, /addListener\("state"/);
});
