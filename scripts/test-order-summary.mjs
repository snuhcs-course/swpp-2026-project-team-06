// DEV-520 (FEAT-10 AC-10-11): 주문 상세 맨 위 상품 요약 카드의 글자. apps/consumer/src/lib/orderSummary.ts
// 화면 배치(상태 제목 아래 카드, 아래쪽 상품 줄 없음)는 소스로 확인한다. 실제 화면은 scripts/e2e/order-summary-top.spec.ts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { orderSummaryLabel, orderSummaryLine } from "../apps/consumer/src/lib/orderSummary.ts";
import { won } from "../packages/ui/src/format.ts";

const order = { productName: "하우스 감귤", optionLabel: "5kg", quantity: 2, totalAmount: 61000 };

test("AC-10-11: summary line shows option × quantity · total amount", () => {
  assert.equal(orderSummaryLine(order, won), "5kg × 2 · 61,000원");
});

test("AC-10-11: the card reads as one link with product, option, quantity, amount and where it goes", () => {
  assert.equal(orderSummaryLabel(order, won), "하우스 감귤 5kg × 2 · 61,000원, 상품 보기");
});

test("AC-10-11: order detail shows the summary right under the status text and no second product row", () => {
  const src = readFileSync(new URL("../apps/consumer/src/app/(tabs)/orders/[orderId]/index.tsx", import.meta.url), "utf8");
  const sentence = src.indexOf("{sentence}</T>");
  const card = src.indexOf("orderSummaryLabel(o, won)");
  const inquiry = src.indexOf('label="상품 문제 문의 · 사진 첨부"');
  const deposit = src.indexOf("<DepositCard");
  assert.ok(sentence > 0 && card > sentence, "card comes after the status sentence");
  assert.ok(card < inquiry && card < deposit, "card comes before the inquiry button and the deposit rows");
  // 예전 아래쪽 상품 줄(‘예약가’)과 상품 화면 링크는 카드 하나만 남는다
  assert.equal(src.includes("예약가"), false);
  assert.equal(src.split("router.push(`/products/${o.productId}`)").length - 1, 1);
});
