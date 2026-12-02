// DEV-551 (FEAT-17 AC-17-14, SCR-29): 출하 탭은 출하 시각 최신순. 정렬 순수 함수(apps/producer/src/lib/shippedOrder.ts)와
// Mock 생산자 주문 응답의 shippedAt(출하 때 채움, 출하 실행 취소 때 비움)을 본다. 화면은 producer-order-undo.spec.ts.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { byShippedNewest } from "../apps/producer/src/lib/shippedOrder.ts";

const require = createRequire(import.meta.url);
const { mockTransport } = require("../.expo/mock-build/packages/api/src/mock/index.js");
const { db, reset, configureMockStorage } = require("../.expo/mock-build/packages/api/src/mock/db.js");
configureMockStorage({ read: () => null, write: () => {} });

let sequence = 0;
const api = (method, path, token, body) => mockTransport({
  method, path, body,
  headers: { Authorization: token ? `Bearer ${token}` : "", "Idempotency-Key": `dev551-${++sequence}` },
});
async function ok(method, path, token, body) {
  const response = await api(method, path, token, body);
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return structuredClone(response.body);
}
const ids = (rows) => rows.map((o) => o.orderId);

test("AC-17-14: newest shipment first, ties by order id descending, missing shippedAt last", () => {
  const rows = [
    { orderId: "o-1", shippedAt: "2026-12-01T09:00:00Z" },
    { orderId: "o-2", shippedAt: null },
    { orderId: "o-3", shippedAt: "2026-12-02T09:00:00Z" },
    { orderId: "o-4", shippedAt: "2026-12-01T09:00:00Z" },
    { orderId: "o-5" },
  ];
  assert.deepEqual(ids(byShippedNewest(rows)), ["o-3", "o-4", "o-1", "o-5", "o-2"]);
  // 원본(서버 순서)은 그대로 둔다 — 다른 탭은 이 배열을 쓴다
  assert.deepEqual(ids(rows), ["o-1", "o-2", "o-3", "o-4", "o-5"]);
});

test("AC-17-14: offsets in the timestamp compare by instant, not by text", () => {
  const rows = [
    { orderId: "o-a", shippedAt: "2026-12-02T10:00:00+09:00" }, // 01:00Z
    { orderId: "o-b", shippedAt: "2026-12-02T02:00:00Z" },
  ];
  assert.deepEqual(ids(byShippedNewest(rows)), ["o-b", "o-a"]);
});

test("AC-17-14 Mock: shipping fills shippedAt, the later shipment sorts first, and undo clears it", async () => {
  reset();
  const producer = (await ok("POST", "/api/auth/test-login", null, { userId: "u-kang", app: "producer" })).accessToken;
  const list = async () => (await ok("GET", "/api/orders/producer?limit=50", producer)).items;
  const preparing = (await list()).filter((o) => o.status === "PREPARING");
  assert.ok(preparing.length >= 2, "시드에 배송 대기 주문이 2건 이상");
  const [newer, older] = preparing;
  // 출하는 shippedAt을 채우고, 출하 실행 취소는 비운다(배송 대기로 돌아간 주문에 옛 값이 남지 않는다)
  const once = await ok("POST", `/api/orders/${older.orderId}/ship`, producer, {});
  assert.ok(once.shippedAt);
  assert.equal((await list()).find((o) => o.orderId === older.orderId).shippedAt, once.shippedAt);
  const restored = await ok("POST", `/api/orders/${older.orderId}/undo`, producer, { actionId: once.undoAction.actionId });
  assert.equal(restored.status, "PREPARING");
  assert.equal(restored.shippedAt, null);
  assert.equal((await list()).find((o) => o.orderId === older.orderId).shippedAt, null);

  // 주문 시각이 늦은 주문을 먼저 출하한다 → 서버 순서(주문 시각)와 출하 순서가 엇갈린다
  await ok("POST", `/api/orders/${newer.orderId}/ship`, producer, {});
  await ok("POST", `/api/orders/${older.orderId}/ship`, producer, {});
  db().orders[newer.orderId].shippedAt = "2026-12-02T01:00:00.000Z";
  db().orders[older.orderId].shippedAt = "2026-12-02T02:00:00.000Z";
  const shipped = (await list()).filter((o) => o.status === "SHIPPED");
  assert.ok(ids(shipped).indexOf(newer.orderId) < ids(shipped).indexOf(older.orderId), "서버 순서는 주문 시각순");
  const sorted = ids(byShippedNewest(shipped));
  assert.equal(sorted[0], older.orderId, "나중에 출하한 주문이 맨 위");
  assert.equal(sorted[1], newer.orderId);
});
