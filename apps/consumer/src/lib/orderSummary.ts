// SCR-14 주문 상세 맨 위 상품 요약 카드의 글자(DEV-520, FEAT-10 AC-10-11).
// 상태 제목 바로 아래에서 무엇을 주문했는지(상품·옵션·수량·금액) 스크롤 없이 보이게 한다.
import type { Order } from "@farmclub/api";

type SummaryFields = Pick<Order, "productName" | "optionLabel" | "quantity" | "totalAmount">;

/** 둘째 줄: ‘5kg × 2 · 61,000원’. 금액은 합계(입금 대기면 입금액과 같다) */
export function orderSummaryLine(o: SummaryFields, won: (n: number) => string): string {
  return `${o.optionLabel} × ${o.quantity} · ${won(o.totalAmount)}`;
}

/** 카드 전체가 하나의 링크라 읽는 이름에 내용을 모두 담고, 누르면 어디로 가는지 붙인다 */
export function orderSummaryLabel(o: SummaryFields, won: (n: number) => string): string {
  return `${o.productName} ${orderSummaryLine(o, won)}, 상품 보기`;
}
