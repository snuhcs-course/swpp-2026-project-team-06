// DEV-567 (FEAT-08 AC-08-11·AC-08-3, R-23, SCR-04): 옵션·수량 시트에서 + 가 멈춘 이유와 배송비 포함 합계.
// 시트 문구는 apps/consumer/src/lib/quantityLimit.ts의 순수 함수다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ASK_FARM_LINE, quantityCaption, sheetTotal } from "../apps/consumer/src/lib/quantityLimit.ts";

const won = (v) => `${v.toLocaleString("ko-KR")}원`;

test("AC-08-11: before the maximum the caption is '한 번에 최대 N박스'", () => {
  assert.deepEqual(quantityCaption(42, 3, 10), { text: "한 번에 최대 10박스", reached: false, askFarm: false });
  assert.deepEqual(quantityCaption(3, 2, 10), { text: "한 번에 최대 3박스", reached: false, askFarm: false });
});

test("AC-08-11: with 10 or fewer boxes left, reaching them says '지금 N박스만 남았어요' and offers no farm line", () => {
  assert.deepEqual(quantityCaption(3, 3, 10), { text: "지금 3박스만 남았어요", reached: true, askFarm: false });
  assert.deepEqual(quantityCaption(10, 10, 10), { text: "지금 10박스만 남았어요", reached: true, askFarm: false });
  assert.deepEqual(quantityCaption(1, 1, 10), { text: "지금 1박스만 남았어요", reached: true, askFarm: false });
});

test("AC-08-11: at the 10-box cap with more left, the caption says '한 주문은 10박스까지예요' and the farm line shows", () => {
  assert.deepEqual(quantityCaption(42, 10, 10), { text: "한 주문은 10박스까지예요", reached: true, askFarm: true });
  assert.deepEqual(quantityCaption(11, 10, 10), { text: "한 주문은 10박스까지예요", reached: true, askFarm: true });
  assert.equal(ASK_FARM_LINE, "더 필요하면 농가에 문의해 주세요");
});

test("AC-08-11: a sold-out option keeps the plain caption", () => {
  assert.deepEqual(quantityCaption(0, 1, 10), { text: "한 번에 최대 0박스", reached: false, askFarm: false });
});

test("AC-08-3: the sheet total includes a separate shipping fee, like the checkout total", () => {
  assert.deepEqual(sheetTotal("5kg", 29000, 10, "SEPARATE", 4000, won),
    { label: "5kg × 10 · 배송비 4,000원 포함", amount: 294000 });
  assert.deepEqual(sheetTotal("5kg", 29000, 1, "SEPARATE", 4000, won),
    { label: "5kg × 1 · 배송비 4,000원 포함", amount: 33000 });
});

test("AC-08-3: free shipping and an unknown separate fee show the goods amount", () => {
  assert.deepEqual(sheetTotal("5kg", 29000, 3, "FREE", 0, won), { label: "5kg × 3 · 무료배송", amount: 87000 });
  assert.deepEqual(sheetTotal("5kg", 29000, 3, "SEPARATE", 0, won), { label: "5kg × 3 · 배송비 확정 전", amount: 87000 });
  assert.deepEqual(sheetTotal("5kg", 29000, 3, "SEPARATE", null, won), { label: "5kg × 3 · 배송비 확정 전", amount: 87000 });
});
