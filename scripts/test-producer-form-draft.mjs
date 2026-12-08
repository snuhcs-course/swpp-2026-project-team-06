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
const { draftKey, keepDraft, recallDraft, dropDraft, useKeepDraft, RESTORED_MESSAGE, fileDraftStore, webDraftStore } = load("lib/formDraft.ts", (id) => {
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
    // 앱 SecureStore(2KB 넘으면 메모리만)가 아니라 기기 초안 저장소(앱은 파일)를 쓴다
    assert.match(s, /import \{ draftStore as store \} from "[./]+lib\/draftStore";/, file);
    assert.doesNotMatch(s, /readStore|writeStore/, file);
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

// 앱 저장소: 문서 폴더 아래 초안 폴더에 파일로(expo-file-system SDK 57 동기 API 모양)
function fakeFs() {
  const files = new Map();
  const folder = { exists: false };
  const fs = {
    files,
    folder: () => ({
      get exists() { return folder.exists; },
      create: (o) => { assert.equal(o.idempotent, true); folder.exists = true; },
      delete: () => { assert.ok(folder.exists, "deleting a missing folder throws in expo-file-system"); folder.exists = false; files.clear(); },
    }),
    file: (name) => ({
      get exists() { return files.has(name); },
      textSync: () => { if (!files.has(name)) throw new Error("missing"); return files.get(name); },
      create: () => { assert.ok(folder.exists, "file needs its folder"); if (files.has(name)) throw new Error("exists"); files.set(name, ""); },
      write: (v) => { if (!files.has(name)) throw new Error("create first"); files.set(name, v); },
      delete: () => { if (!files.has(name)) throw new Error("missing"); files.delete(name); },
    }),
  };
  return fs;
}

test("DEV-589: the app keeps drafts as files, so a large setup form survives the app being closed", () => {
  const fs = fakeFs();
  const store = fileDraftStore(fs);
  const key = draftKey("setup", "p-1");
  // 판매 조건 줄이 많은 입력(SecureStore 2KB 한도를 넘는 크기)
  const big = setupForm({ terms: { options: [], rows: Array.from({ length: 10 }, (_, i) => ({ key: `r${i}`, note: "제주 서귀포 남원읍 감귤 ".repeat(20) })) } });
  keepDraft(store, key, "3", big, false);
  assert.ok(fs.files.get(key).length > 2000);
  // 앱을 다시 켠 것처럼 새 저장소로 읽는다(같은 파일)
  assert.deepEqual(plain(recallDraft(fileDraftStore(fs), key, "3")), big);
  keepDraft(store, key, "3", big, false); // 이미 있는 파일에 다시 쓴다
  keepDraft(store, key, "3", big, true);
  assert.equal(fs.files.size, 0);
  assert.doesNotThrow(() => store.write(key, null)); // 없는 파일 지우기
});

test("DEV-589: logging out removes every draft file (the folder)", () => {
  const fs = fakeFs();
  const store = fileDraftStore(fs);
  keepDraft(store, draftKey("setup", "p-1"), "1", setupForm(), false);
  keepDraft(store, draftKey("manual", "u-kang"), "text", "붙여넣은 글", false);
  store.clear();
  assert.equal(fs.files.size, 0);
  assert.equal(recallDraft(store, draftKey("setup", "p-1"), "1"), null);
  assert.doesNotThrow(() => store.clear()); // 폴더가 없어도
});

function fakeLocalStorage(entries) {
  const map = new Map(entries);
  return {
    map,
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("DEV-589: on the web, logging out removes only form-draft keys", () => {
  const ls = fakeLocalStorage([["farmclub-producer:token", "t"], ["farmclub-producer:last-user", "{}"]]);
  const store = webDraftStore(() => ls, "farmclub-producer.");
  keepDraft(store, draftKey("setup", "p-1"), "1", setupForm(), false);
  keepDraft(store, draftKey("sell", "p-2"), "4", { options: [] }, false);
  assert.ok(ls.map.has("farmclub-producer.form-draft.setup.p-1"));
  store.clear();
  assert.deepEqual([...ls.map.keys()], ["farmclub-producer:token", "farmclub-producer:last-user"]);
  // 저장소가 없는 환경(Node·막힌 브라우저)에서도 화면은 돈다
  const none = webDraftStore(() => null, "p.");
  assert.doesNotThrow(() => { none.write("k", "v"); none.clear(); });
  assert.equal(none.read("k"), null);
});

test("DEV-589: logout and withdrawal clear drafts before the token goes", () => {
  const calls = [];
  const { logOut } = load("lib/logout.ts", (id) => {
    if (id === "@farmclub/api") return { auth: { logout: () => calls.push("logout") } };
    if (id === "./draftStore") return { draftStore: { clear: () => calls.push("clear") } };
    throw new Error(id);
  });
  logOut();
  assert.deepEqual(calls, ["clear", "logout"]);
  // 생산자 앱의 로그아웃·탈퇴 버튼은 모두 logOut을 부른다(auth.logout을 직접 부르면 초안이 남는다)
  for (const file of ["app/(tabs)/settings.tsx", "app/pending.tsx", "app/password.tsx", "app/suspended.tsx", "app/apply.tsx", "app/consent.tsx"]) {
    const s = source(file);
    assert.doesNotMatch(s, /auth\.logout\(/, file);
    assert.match(s, /logOut\(\)/, file);
  }
  for (const file of ["app/(tabs)/settings.tsx", "app/pending.tsx"])
    assert.match(source(file), /await auth\.withdraw\(\);[\s\S]{0,120}logOut\(\);/, `${file} withdrawal`);
});

const { holdLeave } = load("lib/leaveGuard.ts", (id) => { throw new Error(id); });
test("DEV-589: the composer lets the login screen take over when the login has ended", () => {
  const base = { allowed: false, signedIn: true, dirty: true, busy: false, guard: false };
  assert.equal(holdLeave(base), true); // 평소: 임시 저장하고 나간다
  assert.equal(holdLeave({ ...base, signedIn: false }), false); // 401·로그아웃: 저장할 수 없으니 붙잡지 않는다
  assert.equal(holdLeave({ ...base, signedIn: false, busy: true, guard: true }), false);
  assert.equal(holdLeave({ ...base, dirty: false }), false);
  assert.equal(holdLeave({ ...base, dirty: false, guard: true }), true);
  assert.equal(holdLeave({ ...base, allowed: true }), false);
  assert.match(source("lib/NewProductComposer.tsx"), /holdLeave\(\{ allowed: allowLeave\.current, signedIn: !!getToken\(\), dirty, busy, guard \}\)/);
});
