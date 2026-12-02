// SCR-29 출하 탭 순서(DEV-551, FEAT-17 AC-17-14). 순수 함수라 scripts/test-shipped-tab-order.mjs가 바로 읽는다.
import type { ProducerOrder } from "@farmclub/api";

export type ShippedFields = Pick<ProducerOrder, "orderId" | "shippedAt">;

/** 출하 시각 최신순, 같으면 주문 ID 내림차순, 출하 시각이 없으면(옛 서버) 맨 뒤. 원본 배열은 그대로 둔다 */
export function byShippedNewest<T extends ShippedFields>(orders: readonly T[]): T[] {
  const at = (o: T) => (o.shippedAt ? Date.parse(o.shippedAt) : Number.NaN);
  return [...orders].sort((a, b) => {
    const x = at(a);
    const y = at(b);
    const missing = Number(Number.isNaN(x)) - Number(Number.isNaN(y));
    if (missing) return missing;
    if (x !== y && !Number.isNaN(x)) return y - x;
    return a.orderId < b.orderId ? 1 : a.orderId > b.orderId ? -1 : 0;
  });
}
