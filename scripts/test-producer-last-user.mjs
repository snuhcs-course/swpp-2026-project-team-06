// DEV-578: 생산자 앱 마지막 사용자(apps/producer/src/lib/lastUser.ts). 다시 열 때 탭을 바로 그릴 값과 지우는 경우.
import assert from "node:assert/strict";
import { test } from "node:test";

import { homeFor } from "../apps/producer/src/lib/gate.ts";
import {
  LAST_USER_KEY,
  forgetUser,
  lastUserFor,
  rememberUser,
  tokenTag,
} from "../apps/producer/src/lib/lastUser.ts";

const opensTabs = (u) => homeFor(u).home === "/";

function memoryStore() {
  const map = new Map();
  return {
    map,
    read: (k) => (map.has(k) ? map.get(k) : null),
    write: (k, v) => (v === null ? map.delete(k) : map.set(k, v)),
  };
}

const approved = {
  userId: "u-farmer",
  name: "테스트 농부",
  role: "PRODUCER",
  isTestAccount: true,
  farmId: "f-1",
  farmStatus: "APPROVED",
  email: "farmer@example.test",
  phone: "010-0000-0000",
  consentRequired: false,
  originNoticeReadAt: null,
};

test("DEV_578 an approved, ungated producer is remembered for the same token and opens tabs right away", () => {
  const store = memoryStore();
  rememberUser(store, "token-a", approved, opensTabs);
  const cached = lastUserFor(store, "token-a", opensTabs);
  assert.equal(cached?.userId, "u-farmer");
  assert.equal(cached?.farmStatus, "APPROVED");
  assert.equal(cached?.name, "테스트 농부");
});

test("DEV_578 contact details are not kept in the stored copy", () => {
  const store = memoryStore();
  rememberUser(store, "token-a", { ...approved, suspendReason: "x" }, opensTabs);
  const raw = store.read(LAST_USER_KEY);
  assert.ok(raw);
  assert.ok(!raw.includes("farmer@example.test"));
  assert.ok(!raw.includes("010-0000-0000"));
  assert.ok(!raw.includes("token-a"), "the token itself is not stored again");
  const cached = lastUserFor(store, "token-a", opensTabs);
  assert.equal(cached.email, undefined);
  assert.equal(cached.phone, undefined);
  assert.equal(cached.suspendReason, undefined);
});

test("DEV_578 a different token (account switch, another tab signed in again) never uses the stored user", () => {
  const store = memoryStore();
  rememberUser(store, "token-a", approved, opensTabs);
  assert.equal(lastUserFor(store, "token-b", opensTabs), null);
  assert.equal(lastUserFor(store, null, opensTabs), null);
  assert.notEqual(tokenTag("token-a"), tokenTag("token-b"));
});

test("DEV_578 first launch without a stored user keeps waiting (null)", () => {
  assert.equal(lastUserFor(memoryStore(), "token-a", opensTabs), null);
});

for (const [label, change] of [
  ["pending approval", { farmStatus: "PENDING" }],
  ["rejected", { farmStatus: "REJECTED" }],
  ["suspended", { farmStatus: "SUSPENDED" }],
  ["no farm yet", { farmStatus: "NONE", farmId: null }],
  ["consent required", { consentRequired: true }],
  ["temporary password", { mustChangePassword: true, username: "farmer01" }],
]) {
  test(`DEV_578 ${label}: the fresh answer clears the stored user so the next launch waits for the check`, () => {
    const store = memoryStore();
    rememberUser(store, "token-a", approved, opensTabs);
    rememberUser(store, "token-a", { ...approved, ...change }, opensTabs);
    assert.equal(store.read(LAST_USER_KEY), null);
    assert.equal(lastUserFor(store, "token-a", opensTabs), null);
  });
}

test("DEV_578 a stored user that no longer opens tabs (older copy) is ignored", () => {
  const store = memoryStore();
  store.write(LAST_USER_KEY, JSON.stringify({ t: tokenTag("token-a"), u: { ...approved, farmStatus: "SUSPENDED" } }));
  assert.equal(lastUserFor(store, "token-a", opensTabs), null);
});

test("DEV_578 logout / 401 forgets the stored user; broken values are ignored", () => {
  const store = memoryStore();
  rememberUser(store, "token-a", approved, opensTabs);
  forgetUser(store);
  assert.equal(store.read(LAST_USER_KEY), null);
  store.write(LAST_USER_KEY, "{not json");
  assert.equal(lastUserFor(store, "token-a", opensTabs), null);
  store.write(LAST_USER_KEY, JSON.stringify({ t: tokenTag("token-a"), u: { name: "no id" } }));
  assert.equal(lastUserFor(store, "token-a", opensTabs), null);
});
