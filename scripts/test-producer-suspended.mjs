// 생산자 정지 안내 사유와 운영팀이 숨긴 상품 카드(DEV-604, FEAT-23 AC-23-24·25)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createRequire } from "node:module";
import {
  TEST_HIDDEN_NOTICE,
  TEST_HIDDEN_REASON,
  farmerSuspendReason,
} from "../apps/producer/src/lib/suspendReason.ts";

const require = createRequire(import.meta.url);
const { mockTransport } = require("../.expo/mock-build/packages/api/src/mock/index.js");
const { configureMockStorage, db } = require("../.expo/mock-build/packages/api/src/mock/db.js");
let stored = null;
configureMockStorage({ read: () => stored, write: (s) => (stored = s) });
let n = 0;
const api = (method, path, token, body) =>
  mockTransport({
    method,
    path,
    body,
    headers: { Authorization: token ? `Bearer ${token}` : "", "Idempotency-Key": `suspended-${++n}` },
  });
const ok = async (...args) => {
  const r = await api(...args);
  assert.equal(r.status, 200, JSON.stringify(r));
  return r.body;
};

test("AC-23-24: app test-hidden constant matches the server's reserved reason", () => {
  const server = readFileSync(
    new URL("../server/app/admin/retire_test_farm.py", import.meta.url),
    "utf8",
  );
  const match = server.match(/^RETIRE_REASON = "(.*)"$/m);
  assert.ok(match, "RETIRE_REASON not found in retire_test_farm.py");
  assert.equal(match[1], TEST_HIDDEN_REASON);
});

test("AC-23-24: farmer never sees the internal task number for a test-hidden farm", () => {
  assert.equal(farmerSuspendReason(TEST_HIDDEN_REASON), TEST_HIDDEN_NOTICE);
  assert.equal(farmerSuspendReason(` ${TEST_HIDDEN_REASON} `), TEST_HIDDEN_NOTICE);
  assert.doesNotMatch(farmerSuspendReason(TEST_HIDDEN_REASON), /DEV-\d+/);
  // 운영자가 적은 사유는 그대로, 빈 사유는 상자 없음
  const own = "메시지에 연락처를 적어 직거래를 유도했어요 (10월 9일)";
  assert.equal(farmerSuspendReason(own), own);
  assert.equal(farmerSuspendReason(null), null);
  assert.equal(farmerSuspendReason("  "), null);
});

test("AC-23-24: suspended notice copy matches actual behavior (no cancellation or refund)", () => {
  const screen = readFileSync(
    new URL("../apps/producer/src/app/suspended.tsx", import.meta.url),
    "utf8",
  );
  assert.match(screen, /지금은 소비자에게 농가와 상품이 보이지 않아요\. 정지가 풀리면 그대로 다시 보여요\./);
  assert.doesNotMatch(screen, /취소돼요|돌려드려요|내려졌고/);
  assert.match(screen, /farmerSuspendReason\(user\?\.suspendReason\)/);
});

test("AC-23-25: producer product card carries operator hide and reason (Mock = server)", async () => {
  const t = (await ok("POST", "/api/auth/test-login", null, { userId: "u-kang", app: "producer" })).accessToken;
  const card = async (id) =>
    (await ok("GET", "/api/products/mine?limit=50", t)).items.find((p) => p.productId === id);
  const before = await card("p-house");
  assert.equal(before.operatorHidden, false);
  assert.equal(before.operatorHiddenReason, null);
  db().products["p-house"].isHidden = true;
  db().products["p-house"].hiddenReason = "설명과 실제가 달라요";
  const hidden = await card("p-house");
  assert.equal(hidden.status, "PUBLISHED");
  assert.equal(hidden.operatorHidden, true);
  assert.equal(hidden.operatorHiddenReason, "설명과 실제가 달라요");
  // 사유를 못 찾은 숨김
  db().products["p-house"].hiddenReason = null;
  assert.equal((await card("p-house")).operatorHiddenReason, null);
  // 다시 공개하면 사유도 내려가지 않는다
  db().products["p-house"].isHidden = false;
  db().products["p-house"].hiddenReason = "남은 사유";
  const shown = await card("p-house");
  assert.equal(shown.operatorHidden, false);
  assert.equal(shown.operatorHiddenReason, null);
});
