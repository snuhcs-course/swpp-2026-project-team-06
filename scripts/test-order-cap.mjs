// DEV-542 (FEAT-08 AC-08-11·AC-08-12, R-23): 한 주문 상한 10박스와 남은 박스 수 안내.
// Mock은 서버(server/tests/test_order_cap.py)와 같은 사유·순서를 쓴다. 주문서 안내는 checkoutConflict.ts의 순수 함수.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { conflictView, selectionConflict, clearsOnSelection } from "../apps/consumer/src/lib/checkoutConflict.ts";

const require = createRequire(import.meta.url);
const { mockTransport } = require("../.expo/mock-build/packages/api/src/mock/index.js");
const { db, reset, configureMockStorage } = require("../.expo/mock-build/packages/api/src/mock/db.js");
const { ORDER_MAX_BOXES, orderableQuantity } = require("../.expo/mock-build/packages/api/src/orderLimits.js");
configureMockStorage({ read: () => null, write: () => {} });

let seq = 0;
const api = (method, path, token, body) =>
  mockTransport({
    method, path, body,
    headers: { Authorization: token ? `Bearer ${token}` : "", "Idempotency-Key": `cap-${++seq}` },
  });
async function login(userId = "u-minji") {
  const r = await api("POST", "/api/auth/test-login", null, { userId, app: "consumer" });
  return r.body.accessToken;
}
const input = (quantity) => ({
  productId: "p-house", optionId: "opt-5", quantity,
  recipientName: "Test", recipientPhone: "010-1111-2222", postalCode: "12345", address: "Test address",
  consents: { deliveryWindow: true, delayRefund: true, shortage: true, cancelPolicy: true, thirdParty: true },
  consentVersion: "test",
});
const option = () => {
  const p = db().products["p-house"];
  return p.stages.find((s) => s.startsAt <= "2026-10-07" && s.endsAt >= "2026-10-07")?.options["opt-5"]
    ?? p.stages[0].options["opt-5"];
};
const format = { md: (v) => String(v), won: (v) => `${v.toLocaleString("ko-KR")}원` };
const product = (grams = 1_000_000, quantity = 80, reservedCount = 0) => ({
  options: [{ optionId: "five", label: "5kg", weightKg: 5 }],
  stages: [{ stageId: "now", startsAt: "2026-10-01", endsAt: "2026-10-31",
    options: { five: { price: 29000, quantity, reservedCount } } }],
  currentStageId: "now", remainingGrams: grams,
});
const ctx = (p, quantity) => ({ product: p, optionId: "five", quantity, maxBoxes: ORDER_MAX_BOXES });

test("AC-08-11: the cap is 10 boxes and the sheet offers at most min(10, left)", () => {
  assert.equal(ORDER_MAX_BOXES, 10);
  assert.equal(orderableQuantity(42), 10);
  assert.equal(orderableQuantity(3), 3);
  assert.equal(orderableQuantity(0), 0);
  assert.equal(orderableQuantity(-2), 0);
});

test("AC-08-11: Mock rejects 11 boxes with QUANTITY_LIMIT (not SOLD_OUT), even while paused, and accepts 10", async () => {
  reset();
  const c = await login();
  const before = Object.keys(db().orders).length;
  const over = await api("POST", "/api/orders", c, input(11));
  assert.equal(over.status, 409);
  assert.equal(over.body.details.reason, "QUANTITY_LIMIT");
  assert.equal(over.body.details.maxQuantity, 10);
  assert.equal(Object.keys(db().orders).length, before);

  db().products["p-house"].salesPaused = true;
  const paused = await api("POST", "/api/orders", c, input(11));
  assert.equal(paused.body.details.reason, "QUANTITY_LIMIT");
  db().products["p-house"].salesPaused = false;

  const ten = await api("POST", "/api/orders", c, input(10));
  assert.equal(ten.status, 200, JSON.stringify(ten.body));
  const held = await api("POST", `/api/orders/${ten.body.orderId}/deposit`, c, {});
  assert.equal(held.status, 200, JSON.stringify(held.body));
});

test("AC-08-12: Mock returns how many boxes are left; SOLD_OUT only at zero", async () => {
  reset();
  const c = await login();
  option().reservedCount = option().quantity - 2;
  const short = await api("POST", "/api/orders", c, input(3));
  assert.equal(short.status, 409);
  assert.equal(short.body.details.reason, "NOT_ENOUGH_LEFT");
  assert.equal(short.body.details.remainingQuantity, 2);
  assert.equal((await api("POST", "/api/orders", c, input(2))).status, 200);

  option().reservedCount = option().quantity;
  const none = await api("POST", "/api/orders", c, input(1));
  assert.equal(none.body.details.reason, "SOLD_OUT");
  assert.equal(none.body.details.remainingQuantity, 0);
});

test("AC-08-12: Mock deposit after someone else bought returns the boxes left", async () => {
  reset();
  const a = await login("u-minji");
  const b = await login("u-seojun");
  option().reservedCount = option().quantity - 4;
  const mine = await api("POST", "/api/orders", a, input(3));
  const theirs = await api("POST", "/api/orders", b, input(3));
  assert.equal((await api("POST", `/api/orders/${mine.body.orderId}/deposit`, a, {})).status, 200);
  const late = await api("POST", `/api/orders/${theirs.body.orderId}/deposit`, b, {});
  assert.equal(late.status, 409);
  assert.equal(late.body.details.reason, "NOT_ENOUGH_LEFT");
  assert.equal(late.body.details.remainingQuantity, 1);
});

test("AC-08-12: checkout shows '지금 N박스만 남았어요' with 'N박스로 바꾸기'", () => {
  const v = conflictView({ reason: "NOT_ENOUGH_LEFT", details: { reason: "NOT_ENOUGH_LEFT", remainingQuantity: 2 } },
    ctx(product(), 3), format);
  assert.equal(v.title, "지금 2박스만 남았어요");
  assert.match(v.body, /^2박스로 바꾸면 바로 예약할 수 있어요\./);
  assert.deepEqual(v.primary, { label: "2박스로 바꾸기", action: "useQuantity", enabled: true, quantity: 2 });
  assert.equal(v.inline, null);
  // PM 12/2: 살 수 없는 수량(3박스)의 금액은 숨긴다
  assert.equal(v.hideAmount, true);
  assert.doesNotMatch(v.title + v.body, /품절/);
  assert.equal(clearsOnSelection({ reason: "NOT_ENOUGH_LEFT", details: {} }), true);

  const zero = conflictView({ reason: "NOT_ENOUGH_LEFT", details: { remainingQuantity: 0 } }, ctx(product(), 3), format);
  assert.equal(zero.title, "선택한 옵션이 품절됐어요");
  assert.equal(zero.primary.action, "backToProduct");
});

test("AC-08-11: checkout cap notice offers 10 boxes and the farm chat", () => {
  const v = conflictView({ reason: "QUANTITY_LIMIT", details: { maxQuantity: 10 } }, ctx(product(), 15), format);
  assert.equal(v.title, "한 주문은 10박스까지예요");
  assert.match(v.body, /^10박스 넘게 필요하면 농가에 문의해 주세요\./);
  assert.deepEqual(v.inline, { label: "농가에 문의하기", action: "askFarm" });
  assert.equal(v.primary.label, "10박스로 바꾸기");
  assert.equal(v.hideAmount, true);
  // details가 없으면 화면이 넘긴 상한을 쓴다
  assert.equal(conflictView({ reason: "QUANTITY_LIMIT", details: {} }, ctx(product(), 15), format).title,
    "한 주문은 10박스까지예요");
});

test("AC-08-11/12: quantity on the checkout is checked against the cap and the boxes left before any request", () => {
  assert.equal(selectionConflict(product(), "five", 10, 10), null);
  assert.equal(selectionConflict(product(), "five", 15, 10).reason, "QUANTITY_LIMIT");
  const few = selectionConflict(product(1_000_000, 80, 78), "five", 3, 10);
  assert.equal(few.reason, "NOT_ENOUGH_LEFT");
  assert.equal(few.details.remainingQuantity, 2);
  assert.equal(selectionConflict(product(1_000_000, 80, 80), "five", 1, 10).reason, "SOLD_OUT");
  // 총중량으로도 센다: 12kg 남으면 5kg 2박스
  assert.equal(selectionConflict(product(12_000), "five", 3, 10).details.remainingQuantity, 2);
});
