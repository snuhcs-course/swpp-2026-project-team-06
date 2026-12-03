// DEV-521 (FEAT-09 AC-09-15, AC-09-10): 입금 대기 주문 상세에서 ‘입금을 마쳤어요’는 하단에 고정된 주 버튼(채운 색) 하나,
// ‘예약 취소하기’는 본문 끝의 빨간(오류 색) 글자 버튼이다. 취소는 기존 확인 시트를 거친다. 주문은 API로 만든다. 휴대폰 폭 390×844.
import { expect, test, type APIRequestContext } from "./fixtures";

import { apiLogin, apiUrl, consumerUrl, loginConsumer, monitor } from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });

async function awaitingOrder(request: APIRequestContext, token: string, tag: string) {
  const headers = { Authorization: `Bearer ${token}` };
  const created = await request.post(`${apiUrl}/api/orders`, {
    headers: { ...headers, "Idempotency-Key": `dev521-${tag}` },
    data: {
      productId: "p-house",
      optionId: "opt-5",
      quantity: 1,
      recipientName: "DEV521 구매자",
      recipientPhone: "010-1234-5678",
      postalCode: "63584",
      address: "제주특별자치도 서귀포시 통합로 1",
      addressDetail: "101호",
      consents: { deliveryWindow: true, delayRefund: true, shortage: true, cancelPolicy: true, thirdParty: true },
      consentVersion: "dev521",
    },
  });
  expect(created.ok()).toBeTruthy();
  const { orderId } = await created.json();
  const deposit = await request.post(`${apiUrl}/api/orders/${orderId}/deposit`, {
    headers: { ...headers, "Idempotency-Key": `dev521-deposit-${tag}` },
    data: {},
  });
  expect(deposit.ok()).toBeTruthy();
  return orderId as string;
}

test("DEV-521 AC-09-15: 'I made the deposit' is the one primary bar button and cancel is a text button at the end", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  const run = Date.now();
  const token = await apiLogin(request, "u-minji", "consumer");
  const toReport = await awaitingOrder(request, token, `report-${run}`);
  const toCancel = await awaitingOrder(request, token, `cancel-${run}`);

  const assertClean = monitor(page);
  await loginConsumer(page);

  await page.goto(`${consumerUrl}/orders/${toCancel}`);
  await expect(page.getByRole("heading", { name: "입금 대기" })).toBeVisible();
  const report = page.getByRole("button", { name: "입금을 마쳤어요", exact: true });
  const cancel = page.getByRole("button", { name: "예약 취소하기", exact: true });
  await expect(report).toHaveCount(1);
  await expect(cancel).toHaveCount(1);
  // 주 버튼은 첫 화면 아래쪽에 고정되어 있고 채운 배경이다. 취소는 테두리·배경이 없는 글자 버튼
  await expect(report).toBeInViewport();
  const fill = await report.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(fill).toBe("rgb(201, 79, 12)");
  const cancelStyle = await cancel.evaluate((el) => {
    const s = getComputedStyle(el);
    return { bg: s.backgroundColor, border: s.borderTopWidth };
  });
  expect(cancelStyle.bg).toBe("rgba(0, 0, 0, 0)");
  expect(cancelStyle.border).toBe("0px");
  // 취소 글자는 오류 색(tokens.color.error #B42318), ‘농가에 물어보기 ›’는 기본 글자색이라 구분된다(PM 12/03)
  await expect(cancel.getByText("예약 취소하기", { exact: true })).toHaveCSS("color", "rgb(180, 35, 24)");
  await expect(page.getByRole("button", { name: "농가에 물어보기 ›" }).getByText("농가에 물어보기 ›")).not.toHaveCSS(
    "color",
    "rgb(180, 35, 24)",
  );
  // 취소 글자 버튼은 본문 끝(주문 정보 표 아래), 바로 위에 입금 전 취소 안내
  await cancel.scrollIntoViewIfNeeded();
  await expect(page.getByText("입금 전에는 바로 취소돼요.", { exact: true })).toBeVisible();
  const [cancelBox, memoBox] = [
    await cancel.boundingBox(),
    await page.getByText("배송 메모", { exact: true }).boundingBox(),
  ];
  expect(cancelBox!.y).toBeGreaterThan(memoBox!.y);

  // 시트의 정책 설명은 별도 회귀에서 검증한다. 여기서는 보조 링크가
  // 확인 없이 취소하지 않고, 명시적인 확인만 한 번 서버에 전달하는지 본다.
  const cancelPath = `/api/orders/${toCancel}/cancel`;
  const cancelPosts: string[] = [];
  page.on("request", req => {
    if (req.method() === "POST" && new URL(req.url()).pathname === cancelPath) {
      cancelPosts.push(req.url());
    }
  });
  await cancel.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("예약을 취소할까요?", { exact: true })).toBeVisible();
  expect(cancelPosts).toHaveLength(0);
  const confirmed = page.waitForResponse(res =>
    res.request().method() === "POST" && new URL(res.url()).pathname === cancelPath,
  );
  await sheet.getByRole("button", { name: "예약 취소하기", exact: true }).click();
  expect((await confirmed).ok()).toBeTruthy();
  await expect(page.getByText("예약을 취소했어요", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "취소됨", exact: true })).toBeVisible();
  expect(cancelPosts).toHaveLength(1);

  // 다른 주문: 하단 주 버튼으로 알리면 ‘입금 확인 중’, 알림 버튼·취소가 사라진다(AC-09-10)
  await page.goto(`${consumerUrl}/orders/${toReport}`);
  await expect(page.getByRole("heading", { name: "입금 대기" })).toBeVisible();
  await page.getByRole("button", { name: "입금을 마쳤어요", exact: true }).click();
  await expect(page.getByRole("heading", { name: "입금 확인 중" })).toBeVisible();
  await expect(page.getByRole("button", { name: "입금을 마쳤어요", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^예약 취소/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "농가에 물어보기", exact: true })).toBeVisible();
  assertClean();
});

test("DEV-521 AC-09-11: payment guide seller disclosure uses caption text with the named seller on the next line", async ({ page, request }) => {
  const token = await apiLogin(request, "u-minji", "consumer");
  const orderId = await awaitingOrder(request, token, `seller-notice-${Date.now()}`);
  const orderUrl = `${apiUrl}/api/orders/${orderId}`;
  const pay = `${consumerUrl}/checkout/p-house/pay?orderId=${orderId}`;
  await loginConsumer(page);
  const notice = page.getByRole("alert").filter({ hasText: "farmclub은 통신판매중개자예요" });
  const title = notice.getByText("farmclub은 통신판매중개자예요", { exact: true });
  const body = notice.getByText(/^거래 당사자가 아니에요\./);

  for (const sellerInfo of [{ farmName: "테스트 판매 농가" }, null]) {
    await page.route(orderUrl, async route => {
      const response = await route.fetch();
      const order = await response.json();
      await route.fulfill({
        response,
        json: {
          ...order,
          farmName: "테스트 주문 농가",
          sellerInfo: sellerInfo && { ...order.sellerInfo, ...sellerInfo },
        },
      });
    });
    await page.goto(pay);
    const seller = sellerInfo?.farmName ?? "테스트 주문 농가";
    await expect(title).toHaveCSS("font-size", "16px");
    await expect(title).toHaveCSS("line-height", "24px");
    await expect(body).toHaveCSS("font-size", "12px");
    await expect(body).toHaveCSS("line-height", "16px");
    const depositInstructions = page.getByText("농가가 이 이름으로 입금을 찾아요. 이름이 다르면 확인이 늦어질 수 있어요.", { exact: true });
    await expect(depositInstructions).toHaveCSS("font-size", "14px");
    await expect(depositInstructions).toHaveCSS("line-height", "20px");
    // innerText preserves rendered newlines here. Text matchers would normalize the gap to one space.
    await expect.poll(() => body.innerText()).toBe(
      `거래 당사자가 아니에요.\n상품·배송·환불의 책임은 판매자인 ${seller}에 있어요.`,
    );
    await page.unroute(orderUrl);
  }
});

test("AC-09-16: the two unpaid screens copy the same bank, account and total as plain text", async ({ page, context, request }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: consumerUrl });
  const token = await apiLogin(request, "u-minji", "consumer");
  const orderId = await awaitingOrder(request, token, `clipboard-${Date.now()}`);
  const orderUrl = `${apiUrl}/api/orders/${orderId}`;
  const response = await request.get(orderUrl, { headers: { Authorization: `Bearer ${token}` } });
  expect(response.ok()).toBe(true);
  const { depositAccount, depositCode, totalAmount } = await response.json();
  const expected = `${depositAccount.bankName} ${depositAccount.accountNumber} · ${totalAmount.toLocaleString("ko-KR")}원`;
  const readClipboard = () => page.evaluate(() => navigator.clipboard.readText());
  const combined = page.getByRole("button", { name: "계좌·금액 함께 복사", exact: true });
  const assertClean = monitor(page);
  await loginConsumer(page);
  const pay = `${consumerUrl}/checkout/p-house/pay?orderId=${orderId}&optionId=opt-5&quantity=1`;
  const detail = `${consumerUrl}/orders/${orderId}`;
  for (const url of [pay, detail]) {
    await page.goto(url);
    // Start with a distinct value so a stale clipboard from the first screen cannot pass.
    await page.evaluate(() => navigator.clipboard.writeText("before copy"));
    await combined.click();
    await expect(page.getByText("계좌와 금액을 함께 복사했어요.", { exact: true })).toBeVisible();
    await expect.poll(readClipboard).toBe(expected);
    const individual = page.getByRole("button", { name: "복사", exact: true });
    await individual.nth(0).click();
    await expect.poll(readClipboard).toBe(depositAccount.accountNumber);
    await individual.nth(1).click();
    await expect.poll(readClipboard).toBe(depositCode);
    if (url === pay) {
      await page.getByRole("button", { name: "입금할 금액 복사", exact: true }).click();
      await expect.poll(readClipboard).toBe(String(totalAmount));
    }
  }
  // A browser can deny the write even when its clipboard API is available.
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new DOMException("Denied", "NotAllowedError"); };
  });
  await combined.click();
  await expect(page.getByText("복사할 수 없어요. 화면에서 값을 확인해 주세요.", { exact: true })).toBeVisible();

  // An old order without a usable bank account must never copy a placeholder.
  await page.route(orderUrl, async route => {
    const result = await route.fetch();
    await route.fulfill({ response: result, json: { ...await result.json(), depositAccount: null } });
  });
  await page.goto(pay);
  await expect(page.getByText("입금 기한", { exact: true })).toBeVisible();
  await expect(combined).toHaveCount(0);
  await page.unroute(orderUrl);
  await page.goto(`${detail}/done`);
  await expect(page.getByText(depositCode, { exact: true })).toBeVisible();
  await expect(combined).toHaveCount(0);
  await page.goto(detail);
  await page.getByRole("button", { name: "입금을 마쳤어요", exact: true }).click();
  await expect(page.getByRole("heading", { name: "입금 확인 중" })).toBeVisible();
  await expect(combined).toHaveCount(0);
  assertClean();
});
