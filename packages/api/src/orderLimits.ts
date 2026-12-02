// 한 주문 상한(R-23, DEV-542 PM 12/2). 서버 `server/app/orders/service.py`의 ORDER_MAX_BOXES와 같은 값이다.
// 입금 안내부터 물량을 잡으므로(R-28) 한 사람이 남은 물량을 다 잡고 입금하지 않는 일을 막는다. 모든 상품 고정, 농가 설정 없음.
export const ORDER_MAX_BOXES = 10;

/** 옵션 시트·주문서가 고를 수 있는 최대 수량: 남은 박스와 한 주문 상한 중 작은 값 */
export const orderableQuantity = (left: number) => Math.max(0, Math.min(ORDER_MAX_BOXES, left));
