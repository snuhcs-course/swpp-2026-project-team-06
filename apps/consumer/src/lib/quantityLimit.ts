// 옵션·수량 시트의 수량 캡션과 합계 줄(SCR-04, FEAT-08 AC-08-11·AC-08-3, R-23, DEV-567).
// 순수 함수라 Mock 테스트(scripts/test-option-sheet-limit.mjs)가 바로 부른다. 상한 값은 화면이 넘긴다(ORDER_MAX_BOXES).

export type QuantityCaption = {
  text: string;
  /** 수량이 최대에 닿아 ‘더하기’가 꺼졌다. 캡션을 진하게 보인다 */
  reached: boolean;
  /** 상한(10박스)에 닿았는데 더 남아 있다. ‘농가에 문의하기’ 줄을 보인다 */
  askFarm: boolean;
};

/** 상한 줄 아래 문의 문장. 390px에서 ‘농가에 문의하기’와 한 줄에 들어가는 길이(DEV-567) */
export const ASK_FARM_LINE = "더 필요하면 농가에 문의해 주세요";

/** 수량 캡션. 최대 전에는 ‘한 번에 최대 N박스’, 최대에 닿으면 + 가 멈춘 이유 */
export function quantityCaption(
  left: number,
  quantity: number,
  maxBoxes: number,
): QuantityCaption {
  const max = Math.max(0, Math.min(maxBoxes, left));
  if (max === 0 || quantity < max)
    return { text: `한 번에 최대 ${max}박스`, reached: false, askFarm: false };
  if (left > maxBoxes)
    return { text: `한 주문은 ${maxBoxes}박스까지예요`, reached: true, askFarm: true };
  return { text: `지금 ${left}박스만 남았어요`, reached: true, askFarm: false };
}

/**
 * 시트 합계 줄. 배송비 별도(금액 있음)면 배송비를 더한 금액 = 주문서 총 입금액(도서산간 추가 운임은 주소를 알아야 해서 주문서에서만).
 * 무료배송은 상품 금액 그대로, 별도인데 금액이 없으면 ‘배송비 확정 전’과 상품 금액.
 */
export function sheetTotal(
  optionLabel: string,
  price: number,
  quantity: number,
  shippingFeeType: string,
  shippingFee: number | null | undefined,
  won: (value: number) => string,
): { label: string; amount: number } {
  const goods = price * quantity;
  const head = `${optionLabel} × ${quantity}`;
  if (shippingFeeType === "FREE") return { label: `${head} · 무료배송`, amount: goods };
  if (shippingFee != null && shippingFee > 0)
    return { label: `${head} · 배송비 ${won(shippingFee)} 포함`, amount: goods + shippingFee };
  return { label: `${head} · 배송비 확정 전`, amount: goods };
}
