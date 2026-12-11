// DEV-606 (FEAT-10 AC-10-6·AC-10-12, 베타 피드백 12/11): 내 주문 탭 이름과 주문 상세 단계 막대.
// '미확정' 탭에 입금 확인된 주문이 있어 헷갈렸다. 탭은 진행 중/완료/취소·환불, 막대는 입금 확인부터 구매 확정까지 다섯 칸.
import assert from "node:assert/strict";
import { test } from "node:test";
import { orderGroup, orderGroups, selectedOrderGroup } from "../apps/consumer/src/lib/orderGroups.ts";
import { STEPS, stepIndex } from "../apps/consumer/src/lib/orderText.ts";

test("DEV-606 AC-10-6: tabs read 진행 중 / 완료 / 취소·환불, in that order, 진행 중 by default", () => {
  assert.deepEqual(orderGroups.map((g) => g.label), ["진행 중", "완료", "취소·환불"]);
  // 링크(?filter=)·저장된 선택이 깨지지 않게 값은 그대로다
  assert.deepEqual(orderGroups.map((g) => g.value), ["pending", "confirmed", "canceled"]);
  assert.equal(selectedOrderGroup(undefined), "pending");
  assert.equal(selectedOrderGroup("confirmed"), "confirmed");
});

test("DEV-606 AC-10-6: a paid order and a delivered one are 진행 중, only purchase confirmation is 완료", () => {
  const label = (status) => orderGroups.find((g) => g.value === orderGroup({ status }))?.label ?? null;
  for (const s of ["AWAITING_DEPOSIT", "RESERVED", "PREPARING", "SHIPPED", "DELIVERED"]) assert.equal(label(s), "진행 중", s);
  assert.equal(label("COMPLETED"), "완료");
  for (const s of ["CANCELED", "REFUNDED", "PARTIALLY_REFUNDED"]) assert.equal(label(s), "취소·환불", s);
  assert.equal(label("PENDING_PAYMENT"), null);
});

test("DEV-606 AC-10-12: the step bar runs from 입금 확인 to 구매 확정", () => {
  assert.deepEqual([...STEPS], ["입금 확인", "배송 대기", "배송 중", "배송 완료", "구매 확정"]);
});

test("DEV-606 AC-10-12: how many steps are filled for each status", () => {
  const filled = (status) => stepIndex({ status });
  // 입금이 확인된 주문은 '입금 확인'이 차고 지금 '배송 대기'
  assert.equal(filled("PREPARING"), 2);
  assert.equal(STEPS[filled("PREPARING") - 1], "배송 대기");
  assert.equal(filled("RESERVED"), 2); // 옛 상태도 입금 확인 뒤다
  assert.equal(filled("SHIPPED"), 3);
  assert.equal(filled("DELIVERED"), 4);
  assert.equal(filled("COMPLETED"), 5);
  // 입금 대기는 화면이 빈 막대를 그리고, 취소·환불은 막대가 없다
  for (const s of ["AWAITING_DEPOSIT", "PENDING_PAYMENT", "CANCELED", "REFUNDED", "PARTIALLY_REFUNDED"]) assert.equal(filled(s), 0, s);
});
