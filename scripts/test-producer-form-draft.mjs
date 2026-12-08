// DEV-589: 상품 등록 중 입력이 사라지거나 막힌 이유를 모르는 문제.
// (1) 나갈 때 묻지 않는 등록 화면(자료·판매 설정, 판매·가격, 글로 새 상품)의 저장하지 않은 입력은 기기에 두었다가
//     다시 열 때 되살린다(apps/producer/src/lib/formDraft.ts).
// (2) 필수 칸이 비어 막히면 앱(iOS·Android)에서도 그 칸까지 스크롤한다(apps/producer/src/lib/FieldFeedback.tsx scrollToField).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";

const ts = createRequire(import.meta.url)("typescript");
const load = (file, require) => {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../apps/producer/src/${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { exports, require, setTimeout, clearTimeout });
  return exports;
};

// 화면 하나를 흉내 내는 최소 React: 렌더마다 훅을 차례로 부르고, effect는 deps가 바뀔 때만, 화면이 사라지면 cleanup
function fakeReact() {
  let slots = [];
  let i = 0;
  const pending = [];
  const react = {
    useRef: (v) => {
      const k = i++;
      if (!slots[k]) slots[k] = { current: v };
      return slots[k];
    },
    useEffect: (fn, deps) => {
      const k = i++;
      const old = slots[k];
      if (old && deps && deps.length === old.deps.length && deps.every((d, j) => Object.is(d, old.deps[j]))) return;
      pending.push(() => {
        old?.cleanup?.();
        slots[k] = { deps, cleanup: fn() };
      });
    },
  };
  return {
    react,
    render(hook) {
      i = 0;
      hook();
      pending.splice(0).forEach((f) => f());
    },
    unmount() {
      for (const s of slots) s?.cleanup?.();
      slots = [];
    },
  };
}

// vm 안에서 만든 값은 다른 realm이라 deepEqual 전에 평범한 값으로 바꾼다
const plain = (v) => JSON.parse(JSON.stringify(v));
function memoryStore() {
  const map = new Map();
  return { map, read: (k) => (map.has(k) ? map.get(k) : null), write: (k, v) => (v === null ? map.delete(k) : map.set(k, v)) };
}

const fake = fakeReact();
const { draftKey, keepDraft, recallDraft, dropDraft, useKeepDraft, RESTORED_MESSAGE } = load("lib/formDraft.ts", (id) => {
  if (id === "react") return fake.react;
  throw new Error(id);
});

const setupForm = (over = {}) => ({
  name: "",
  hint: "카라향",
  origin: "제주 서귀포",
  kg: 120,
  terms: { options: [{ optionId: "o1", label: "3kg", weightKg: 3 }], rows: [] },
  ...over,
});

test("DEV-589: keys are per screen and product, and only use SecureStore key characters", () => {
  assert.equal(draftKey("setup", "p-1"), "form-draft.setup.p-1");
  assert.notEqual(draftKey("setup", "p-1"), draftKey("sell", "p-1"));
  assert.match(draftKey("manual", "u:kang/1"), /^[A-Za-z0-9._-]+$/);
  assert.equal(RESTORED_MESSAGE, "저장하지 않은 입력을 되살렸어요.");
});

test("DEV-589: input typed and left without 임시 저장 comes back on the same server version", () => {
  const store = memoryStore();
  const key = draftKey("setup", "p-1");
  keepDraft(store, key, "3", setupForm(), false);
  assert.deepEqual(plain(recallDraft(store, key, "3")), setupForm());
  // 되살린 뒤에도 저장하기 전까지는 남는다(한 번 더 나가도 사라지지 않게)
  assert.deepEqual(plain(recallDraft(store, key, "3")), setupForm());
});

test("DEV-589: nothing is kept when nothing changed, and saving drops what was kept", () => {
  const store = memoryStore();
  const key = draftKey("setup", "p-1");
  keepDraft(store, key, "3", setupForm(), true);
  assert.equal(store.map.size, 0);
  keepDraft(store, key, "3", setupForm(), false);
  dropDraft(store, key);
  assert.equal(recallDraft(store, key, "3"), null);
});

test("DEV-589: input from an older server version is not restored and is removed", () => {
  const store = memoryStore();
  const key = draftKey("sell", "p-1");
  keepDraft(store, key, "3", { options: [] }, false);
  assert.equal(recallDraft(store, key, "4"), null);
  assert.equal(store.map.size, 0);
  store.write(key, "{broken");
  assert.equal(recallDraft(store, key, "3"), null);
  assert.equal(store.map.size, 0);
});

test("DEV-589: a store that throws never breaks the screen", () => {
  const bad = { read: () => { throw new Error("x"); }, write: () => { throw new Error("x"); } };
  assert.doesNotThrow(() => keepDraft(bad, "k", "1", "글", false));
  assert.equal(recallDraft(bad, "k", "1"), null);
  assert.doesNotThrow(() => dropDraft(bad, "k"));
});

test("DEV-589: leaving right after typing (back, Android back, login expiry) still keeps the input", () => {
  const store = memoryStore();
  const key = draftKey("setup", "p-1");
  let value = setupForm({ hint: "" });
  const screen = () => useKeepDraft(store, key, "3", value, () => false);
  fake.render(screen);
  value = setupForm({ hint: "카라향" });
  fake.render(screen);
  // 0.4초를 기다리지 않고 화면이 사라진다
  fake.unmount();
  assert.deepEqual(plain(recallDraft(store, key, "3")), setupForm({ hint: "카라향" }));
});

test("DEV-589: leaving after 임시 저장 leaves nothing behind", () => {
  const store = memoryStore();
  const key = draftKey("setup", "p-1");
  let saved = false;
  const screen = () => useKeepDraft(store, key, "3", setupForm(), () => saved);
  fake.render(screen);
  saved = true;
  fake.unmount();
  assert.equal(store.map.size, 0);
});

test("DEV-589: nothing is written before the screen has loaded its server version", () => {
  const store = memoryStore();
  fake.render(() => useKeepDraft(store, draftKey("setup", "p-1"), null, null, () => false));
  fake.unmount();
  assert.equal(store.map.size, 0);
});

// 화면 연결: 나갈 때 묻지 않는 세 등록 화면이 기기 초안을 쓰고, 필수 칸 오류 화면이 ScrollView를 넘긴다
const source = (file) => readFileSync(new URL(`../apps/producer/src/${file}`, import.meta.url), "utf8");
test("DEV-589: the registration screens without a leave check keep and restore their input", () => {
  for (const [file, screen] of [
    ["app/product-setup.tsx", "setup"],
    ["app/(tabs)/products/[id]/sell.tsx", "sell"],
    ["app/(tabs)/products/manual.tsx", "manual"],
  ]) {
    const s = source(file);
    assert.match(s, new RegExp(`draftKey\\("${screen}"`), file);
    assert.match(s, /useKeepDraft\(store, /, file);
    assert.match(s, /recallDraft<[^>]+>\(store, /, file);
    assert.match(s, /RESTORED_MESSAGE/, file);
    assert.doesNotMatch(s, /addListener\("beforeRemove"/, `${file} would ask instead`);
  }
});

const rn = { web: false };
const { scrollToField } = load("lib/FieldFeedback.tsx", (id) => {
  if (id === "react/jsx-runtime") return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
  if (id === "react") return { createContext: (v) => ({ v }), useContext: () => ({}), useEffect: () => {}, useRef: (v) => ({ current: v }) };
  if (id === "react-native") return { AccessibilityInfo: {}, Animated: {}, Platform: { get OS() { return rn.web ? "web" : "ios"; } }, View: "View" };
  if (id === "@farmclub/ui") return { tokens: { color: {}, space: { xl: 32 } } };
  throw new Error(id);
});

test("DEV-589: in the app, the first missing field is scrolled into view (scrollIntoView is web-only)", () => {
  const calls = [];
  const inner = { inner: true };
  const scroll = { getInnerViewRef: () => inner, scrollTo: (o) => calls.push(o) };
  const node = { measureLayout: (relative, ok) => { assert.equal(relative, inner); ok(0, 900); } };
  scrollToField(node, scroll, false);
  assert.deepEqual(plain(calls), [{ y: 868, animated: true }]);
  // 맨 위 칸은 음수로 가지 않는다
  calls.length = 0;
  scrollToField({ measureLayout: (_r, ok) => ok(0, 10) }, scroll, false);
  assert.deepEqual(plain(calls), [{ y: 0, animated: true }]);
  // ScrollView를 모르면 아무것도 하지 않는다(예전과 같음)
  assert.doesNotThrow(() => scrollToField(node, null, false));
});

test("DEV-589: on the web the field still uses scrollIntoView", () => {
  const calls = [];
  scrollToField({ scrollIntoView: (o) => calls.push(o) }, null, true);
  assert.deepEqual(plain(calls), [{ block: "center", behavior: "smooth" }]);
});

test("DEV-589: screens with required-field errors give FieldFeedback their ScrollView", () => {
  for (const file of ["app/product-setup.tsx", "app/(tabs)/products/[id]/sell.tsx", "lib/NewProductComposer.tsx"]) {
    const s = source(file);
    assert.match(s, /FieldFeedbackContext\.Provider value=\{\{ fields[^\n]*, scrollRef \}\}/, file);
    // 자료·판매 설정은 화면 안 Scroll이 문맥의 scrollRef를 단다(<Scroll bottom={BOTTOM_BAR_ROOM}>은 그대로)
    assert.match(s, /<Scroll [^>]*scrollRef=\{scrollRef\}|<UiScroll \{\.\.\.props\} scrollRef=\{scrollRef\}\/>/, file);
  }
});
