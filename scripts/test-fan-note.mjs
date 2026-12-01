// DEV-364 AC-FAN-1~3: Mock은 서버와 같은 규칙으로 ★ 우리 팬·농부님의 쪽지·팬 카드 배지를 판정한다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { mockTransport } = require("../.expo/mock-build/packages/api/src/mock/index.js");
const { db, reset, configureMockStorage } = require("../.expo/mock-build/packages/api/src/mock/db.js");
configureMockStorage({ read: () => null, write: () => {} });
let seq = 0;
const api = (method, path, token, body) => mockTransport({ method, path, body, headers: { Authorization: token ? `Bearer ${token}` : "", "Idempotency-Key": `fan-${++seq}` } });
async function ok(...args) { const r = await api(...args); assert.equal(r.status, 200, JSON.stringify(r)); return structuredClone(r.body); }
const login = async (id, app = "consumer") => (await ok("POST", "/api/auth/test-login", null, { userId: id, app })).accessToken;
const NOTE = "/api/orders/o-42/farmer-note";
const CARD = "/api/engagement/farms/f-kang/fan-card";
const receipt = () => db().followReceipts.find(r => r.userId === "u-minji" && r.farmId === "f-kang");
const producerRow = async (kang) => (await ok("GET", "/api/orders/producer?limit=50", kang)).items.find(o => o.orderId === "o-42");

test("AC-FAN-2: ★ needs a current follow and fan number ≤ 10", async () => {
  reset();
  const [kang, minji] = [await login("u-kang", "producer"), await login("u-minji")];
  // 시드 영수증이 생기도록 카드를 한 번 읽는다
  await ok("GET", CARD, minji);
  const number = receipt().fanNumber;
  assert.ok(number <= 10);
  let row = await producerRow(kang);
  assert.equal(row.topFan, true); assert.equal(row.fanNumber, number);
  await ok("DELETE", "/api/farms/f-kang/follow", minji);
  row = await producerRow(kang);
  assert.equal(row.topFan, false); assert.equal(row.fanNumber, null);
  await ok("PUT", "/api/farms/f-kang/follow", minji);
  for (const [n, top] of [[10, true], [11, false]]) {
    receipt().fanNumber = n;
    assert.equal((await producerRow(kang)).topFan, top);
  }
});

test("AC-FAN-3: note length, top-fan and status rules match the server", async () => {
  reset();
  const [kang, minji] = [await login("u-kang", "producer"), await login("u-minji")];
  await ok("GET", CARD, minji);
  for (const body of ["", "   ", "귤".repeat(201)]) assert.equal((await api("PUT", NOTE, kang, { body })).status, 400);
  assert.equal((await ok("PUT", NOTE, kang, { body: "  고마워요 " })).farmerNote, "고마워요");
  assert.equal((await ok("PUT", NOTE, kang, { body: "귤".repeat(200) })).farmerNote.length, 200);
  assert.equal((await api("PUT", NOTE, minji, { body: "소비자" })).status, 403);

  receipt().fanNumber = 50;
  const notTop = await api("PUT", NOTE, kang, { body: "안녕" });
  assert.equal(notTop.status, 409); assert.equal(notTop.body.details.reason, "NOT_TOP_FAN");
  receipt().fanNumber = 1;

  await ok("PUT", NOTE, kang, { body: "제일 단 걸로" });
  const order = db().orders["o-42"];
  assert.equal((await ok("GET", "/api/orders/o-42", minji)).farmerNote, null);
  order.status = "SHIPPED";
  assert.deepEqual((await ok("GET", "/api/orders/o-42", minji)).farmerNote, { state: "SEALED" });
  const locked = await api("DELETE", NOTE, kang);
  assert.equal(locked.status, 409); assert.equal(locked.body.details.reason, "INVALID_TRANSITION");
  order.status = "DELIVERED"; order.deliveredAt = "2026-12-01T00:00:00.000Z";
  assert.deepEqual((await ok("GET", "/api/orders/o-42", minji)).farmerNote, { state: "OPEN", body: "제일 단 걸로" });
  assert.deepEqual((await ok("GET", CARD, minji)).notes.map(n => n.body), ["제일 단 걸로"]);
  order.refundedAt = "2026-12-01T01:00:00.000Z";
  assert.equal((await ok("GET", "/api/orders/o-42", minji)).farmerNote, null);
  assert.deepEqual((await ok("GET", CARD, minji)).notes, []);
});

test("AC-FAN-1: fan card badges come from saved orders and reverse", async () => {
  reset();
  const minji = await login("u-minji");
  const d = db();
  const mine = Object.values(d.orders).filter(o => o.consumerId === "u-minji" && d.products[o.productId]?.farmId === "f-kang");
  for (const o of mine) { o.status = "CANCELED"; o.refundedAt = null; }
  const earned = async () => Object.fromEntries((await ok("GET", CARD, minji)).badges.map(b => [b.id, b.earned]));
  assert.deepEqual(await earned(), { first_reservation: false, early_bird: false, first_review: false, regular: false });

  const o = d.orders["o-42"];
  const stages = [...d.products[o.productId].stages].sort((a, b) => a.seq - b.seq);
  o.status = "PREPARING"; o.paidAt = "2026-11-01T00:00:00.000Z"; o.stageId = stages[0].stageId;
  let got = await earned();
  assert.equal(got.first_reservation, true); assert.equal(got.early_bird, true);
  if (stages[1]) { o.stageId = stages[1].stageId; assert.equal((await earned()).early_bird, false); }

  o.status = "COMPLETED"; o.completedAt = "2026-11-20T00:00:00.000Z";
  d.verifiedReviews = { [o.orderId]: { orderId: o.orderId, consumerId: "u-minji", stars: 5 } };
  got = await earned();
  assert.equal(got.first_review, true); assert.equal(got.regular, false);
  const other = mine.find(x => x.orderId !== "o-42");
  Object.assign(other, { status: "COMPLETED", paidAt: o.paidAt, completedAt: o.completedAt, refundedAt: null });
  assert.equal((await earned()).regular, true);
  o.status = "REFUNDED"; o.refundedAt = "2026-11-21T00:00:00.000Z";
  got = await earned();
  assert.equal(got.regular, false); assert.equal(got.first_review, false);

  const never = await ok("GET", "/api/engagement/farms/f-namwon/fan-card", minji);
  assert.equal(never.fanNumber, null); assert.equal(never.topFan, false);
  assert.equal((await api("GET", CARD, await login("u-kang", "producer"))).status, 403);
});
