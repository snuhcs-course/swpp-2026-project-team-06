// DEV-520 (FEAT-10 AC-10-11): 주문 상세를 열면 스크롤 없이 상태 제목 아래에서 무엇을 주문했는지 보이고, 누르면 상품 화면이다.
// 주문은 API로 만든다(입금 대기 주문 하나, 입금 확인된 주문 하나). 휴대폰 폭 390×844.
import { expect, test, type APIRequestContext } from "./fixtures";

import { apiLogin, apiUrl, consumerUrl, loginConsumer, monitor } from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });

async function placeOrder(request: APIRequestContext, token: string, tag: string) {
  const headers = { Authorization: `Bearer ${token}` };
  const created = await request.post(`${apiUrl}/api/orders`, {
    headers: { ...headers, "Idempotency-Key": `dev520-${tag}` },
    data: {
      productId: "p-house",
      optionId: "opt-5",
      quantity: 2,
      recipientName: "DEV520 구매자",
      recipientPhone: "010-1234-5678",
      postalCode: "63584",
      address: "제주특별자치도 서귀포시 통합로 1",
      addressDetail: "101호",
      consents: { deliveryWindow: true, delayRefund: true, shortage: true, cancelPolicy: true, thirdParty: true },
      consentVersion: "dev520",
    },
  });
  expect(created.ok()).toBeTruthy();
  const { orderId } = await created.json();
  const deposit = await request.post(`${apiUrl}/api/orders/${orderId}/deposit`, {
    headers: { ...headers, "Idempotency-Key": `dev520-deposit-${tag}` },
    data: {},
  });
  expect(deposit.ok()).toBeTruthy();
  return (await deposit.json()) as { orderId: string; totalAmount: number };
}

test("DEV-520 AC-10-11: order details show the ordered product under the status title without scrolling", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  const run = Date.now();
  const consumerToken = await apiLogin(request, "u-minji", "consumer");
  const producerToken = await apiLogin(request, "u-kang", "producer");
  const awaiting = await placeOrder(request, consumerToken, `awaiting-${run}`);
  const paid = await placeOrder(request, consumerToken, `paid-${run}`);
  const confirmed = await request.post(`${apiUrl}/api/orders/${paid.orderId}/confirm-deposit`, {
    headers: { Authorization: `Bearer ${producerToken}` },
  });
  expect(confirmed.ok()).toBeTruthy();
  const amount = `${awaiting.totalAmount.toLocaleString("ko-KR")}원`;

  const assertClean = monitor(page);
  await loginConsumer(page);

  for (const [orderId, title] of [
    [awaiting.orderId, "입금 대기"],
    [paid.orderId, "배송 대기"],
  ] as const) {
    await page.goto(`${consumerUrl}/orders/${orderId}`);
    const heading = page.getByRole("heading", { name: title });
    await expect(heading).toBeVisible();
    const card = page.getByRole("link", { name: `하우스 감귤 5kg × 2 · ${amount}, 상품 보기` });
    await expect(card).toBeInViewport();
    await expect(card).toContainText("강씨네 귤밭");
    // 제목 바로 아래(첫 화면 안), 예전처럼 아래쪽에 같은 상품 줄이 또 있지 않다
    const [h, c] = [await heading.boundingBox(), await card.boundingBox()];
    expect(c!.y).toBeGreaterThan(h!.y);
    expect(c!.y + c!.height).toBeLessThan(844 / 2);
    await expect(page.getByText(/예약가/)).toHaveCount(0);
  }

  await page.getByRole("link", { name: /상품 보기$/ }).click();
  await expect(page).toHaveURL(/\/products\/p-house/);
  assertClean();
});
