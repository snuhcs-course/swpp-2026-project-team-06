import type { Order } from "@farmclub/api";

// 탭 이름은 주문이 끝났는지로 나눈다(DEV-607 베타 피드백: '미확정'이 입금 확인 전으로 읽혔다).
// 값(pending·confirmed)은 링크(?filter=)와 테스트가 쓰므로 그대로 두고 이름과 순서만 바꾼다.
// '완료'는 구매 확정(COMPLETED)뿐이다. 배송 완료는 구매 확정을 눌러야 끝나므로 '진행 중'에 남는다
export const orderGroups = [
  { value: "pending", label: "진행 중" },
  { value: "confirmed", label: "완료" },
  { value: "canceled", label: "취소·환불" },
] as const;
export type OrderGroup = (typeof orderGroups)[number]["value"];
const groups: Record<Order["status"], OrderGroup | null> = {
  PENDING_PAYMENT: null,
  AWAITING_DEPOSIT: "pending",
  RESERVED: "pending",
  PREPARING: "pending",
  SHIPPED: "pending",
  DELIVERED: "pending",
  COMPLETED: "confirmed",
  CANCELED: "canceled",
  REFUNDED: "canceled",
  PARTIALLY_REFUNDED: "canceled",
};
export const orderGroup = (order: Pick<Order, "status">) =>
  groups[order.status];
export const selectedOrderGroup = (filter: unknown): OrderGroup =>
  orderGroups.find((g) => g.value === filter)?.value ?? "pending";
export function compareOrders(
  a: Pick<Order, "status" | "actions" | "createdAt" | "orderId">,
  b: Pick<Order, "status" | "actions" | "createdAt" | "orderId">,
) {
  const needsAction = (o: typeof a) =>
    orderGroup(o) === "pending" &&
    (o.actions.includes("confirm") ||
      o.actions.includes("respondDeliveryWindow"));
  return (
    Number(needsAction(b)) - Number(needsAction(a)) ||
    b.createdAt.localeCompare(a.createdAt) ||
    b.orderId.localeCompare(a.orderId)
  );
}
