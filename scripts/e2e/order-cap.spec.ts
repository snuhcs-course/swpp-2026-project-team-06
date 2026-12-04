// DEV-542 (FEAT-08 AC-08-11·AC-08-12, FEAT-13 AC-13-14, R-23·M-07): 한 주문은 10박스까지.
// 15박스가 필요한 구매자: 옵션 시트 상한 → 농가 1:1 채팅 → 질문 → AI가 농가에 넘김 → 농가가 넘긴 질문을 본다.
// 남은 박스가 요청보다 적으면 '품절' 대신 '지금 N박스만 남았어요'와 'N박스로 바꾸기'.
import { expect, test, type APIRequestContext, type Page } from "./fixtures";
import { apiLogin, apiUrl, consumerUrl, loginConsumer, loginProducer, producerUrl } from "./helpers";

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const mutation = (token: string) => ({ ...auth(token), "Idempotency-Key": crypto.randomUUID() });
const P = "/api/messaging/producer/chats/u-seojun/messages";
type Message = { messageId: string; body: string; senderType: string; replyRequested: boolean };
type Product = {
  version: number; currentStageId: string; salesLimitGrams: number; reservedGrams: number; shippedGrams: number;
  stages: { stageId: string; options: Record<string, { price: number; quantity: number; reservedCount: number }> }[];
};

test.beforeEach(() => {
  for (const url of [apiUrl, consumerUrl, producerUrl])
    expect(["localhost", "127.0.0.1", "[::1]"]).toContain(new URL(url).hostname);
});

async function read(request: APIRequestContext, path: string, token: string) {
  const response = await request.get(`${apiUrl}${path}`, { headers: auth(token) });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}

/** 강씨네 AI 켜기 + 이서준 방 AUTO + 팔로우. 끝나면 되돌린다(chat-handoff-reply.spec.ts와 같은 준비) */
async function aiRoom(request: APIRequestContext) {
  const producer = await apiLogin(request, "u-kang", "producer");
  const consumer = await apiLogin(request, "u-seojun", "consumer");
  const initialFollow = (await read(request, "/api/farms/f-kang", consumer)).isFollowing as boolean;
  if (!initialFollow) {
    const followed = await request.put(`${apiUrl}/api/farms/f-kang/follow`, { headers: mutation(consumer) });
    expect(followed.ok(), await followed.text()).toBeTruthy();
  }
  const initialSettings = await read(request, "/api/farms/me/ai-settings", producer);
  const initialMode = (await read(request, P, producer)).thread.aiMode as string;
  const settings = await request.put(`${apiUrl}/api/farms/me/ai-settings`, {
    headers: mutation(producer), data: { ...initialSettings, enabled: true },
  });
  expect(settings.ok(), await settings.text()).toBeTruthy();
  const setMode = async (mode: string) => {
    const { thread } = await read(request, P, producer);
    if (thread.aiMode === mode) return;
    const response = await request.put(`${apiUrl}/api/messaging/producer/chats/u-seojun/ai-mode`, {
      headers: mutation(producer), data: { mode, version: thread.version },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
  };
  await setMode("AUTO");
  const restore = async () => {
    const current = await read(request, "/api/farms/me/ai-settings", producer);
    const response = await request.put(`${apiUrl}/api/farms/me/ai-settings`, {
      headers: mutation(producer), data: { ...initialSettings, version: current.version },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    await setMode(initialMode);
    if (!initialFollow) {
      const unfollow = await request.delete(`${apiUrl}/api/farms/f-kang/follow`, { headers: mutation(consumer) });
      expect(unfollow.ok(), await unfollow.text()).toBeTruthy();
    }
  };
  const messages = async (): Promise<Message[]> => (await read(request, `${P}?limit=50`, producer)).items;
  return { restore, messages };
}

/** p-house 5kg 이번 기간 박스 수를 바꾸는 도우미(checkout-stock-exit.spec.ts와 같은 방식) */
async function stock(request: APIRequestContext) {
  const token = await apiLogin(request, "u-kang", "producer");
  const product = async (): Promise<Product> => read(request, "/api/products/mine/p-house", token);
  const original = await product();
  const option = original.stages.find(s => s.stageId === original.currentStageId)!.options["opt-5"];
  const set = async (quantity: number) => {
    const current = await product();
    const response = await request.put(`${apiUrl}/api/products/p-house/stages`, {
      headers: mutation(token), data: { version: current.version,
        stages: current.stages.map(stage => ({ ...stage, options: Object.fromEntries(
          Object.entries(stage.options).map(([id, value]) => [id, { price: value.price,
            quantity: stage.stageId === original.currentStageId && id === "opt-5" ? quantity : value.quantity }]),
        ) })),
      },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
  };
  const left = Math.min(option.quantity - option.reservedCount,
    Math.floor((original.salesLimitGrams - original.reservedGrams - original.shippedGrams) / 5000));
  return { option, left, set };
}

async function openFilledCheckout(page: Page, quantity: number) {
  const addresses = page.waitForResponse(r => r.url() === `${apiUrl}/api/auth/me/addresses` && r.request().method() === "GET");
  await page.goto(`${consumerUrl}/checkout/p-house?optionId=opt-5&quantity=${quantity}`);
  if ((await (await addresses).json()).length === 0)
    await page.getByRole("button", { name: "받는 사람과 주소 입력" }).click();
  else {
    await page.getByRole("button", { name: "받는 곳 변경" }).click();
    await page.getByRole("button", { name: "새 주소 입력" }).click();
  }
  await page.getByLabel("받는 사람").fill("상한 확인 구매자");
  await page.getByLabel("연락처").fill("010-1234-5678");
  await page.getByLabel("우편번호", { exact: true }).fill("04001");
  await page.getByRole("textbox", { name: "주소", exact: true }).fill("서울 마포구 월드컵북로 12");
  await page.getByLabel("상세 주소").fill("상한 확인 302호");
  await page.getByRole("button", { name: "이 주소로 받기" }).click();
  await page.getByRole("checkbox", { name: "모두 동의해요" }).click();
}

test("DEV-542 AC-08-11 AC-13-14: a buyer who wants 15 boxes hits the cap, asks the farm, and the AI hands it to the farmer", async ({ page, request }) => {
  test.setTimeout(150_000);
  const boxes = await stock(request);
  expect(boxes.left, "seed has more than 10 boxes of 5kg left").toBeGreaterThan(10);
  const room = await aiRoom(request);
  try {
    await loginConsumer(page, "이서준");
    await page.goto(`${consumerUrl}/products/p-house`);
    await page.getByRole("button", { name: "예약하기", exact: true }).click();
    await page.getByRole("radio", { name: /^5kg/ }).click();
    const plus = page.getByRole("button", { name: "더하기", exact: true });
    // 15박스를 원해도 10에서 멈춘다(min(10, 남은 박스))
    for (let i = 0; i < 14 && await plus.isEnabled(); i++) await plus.click();
    await expect(plus).toBeDisabled();
    await expect(page.getByText(/^5kg\S* × 10 ·/)).toBeVisible();
    // 최대에 닿으면 캡션이 + 가 멈춘 이유로 바뀌고, 문의 줄은 한 줄 문장(DEV-567)
    await expect(page.getByText("한 주문은 10박스까지예요", { exact: true })).toBeVisible();
    await expect(page.getByText("한 번에 최대 10박스", { exact: true })).toHaveCount(0);
    await expect(page.getByText("더 필요하면 농가에 문의해 주세요", { exact: true })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("after-option-sheet-cap.png") });

    await page.getByRole("button", { name: "농가에 문의하기", exact: true }).click();
    await expect(page).toHaveURL(/\/chats\/f-kang\?(?=.*start=1)(?=.*productId=p-house)/);
    const pickOrder = page.getByRole("button", { name: "주문 선택", exact: true });
    if (await pickOrder.isVisible()) {
      await pickOrder.click();
      await page.getByRole("button", { name: /^주문 \S+ · .+ · \d+개$/ }).first().click();
    }
    const composer = page.getByRole("textbox", { name: "메시지" });
    await expect(composer).toBeEditable();
    const question = `15박스 한 번에 주문할 수 있을까요? ${Date.now()}`;
    await composer.fill(question);
    await page.getByRole("button", { name: "전송", exact: true }).click();
    await expect(page.getByText(question, { exact: true })).toBeVisible();
    // AI가 약속하지 않고 농가에 넘긴다(M-07): 질문 바로 다음이 AI 안내의 전달 문구(handoffStatus FORWARDED)
    const consumerToken = await apiLogin(request, "u-seojun", "consumer");
    type Mine = { body: string; senderType: string; handoffStatus: string | null };
    const replyTo = async () => {
      const mine: Mine[] = (await read(request, "/api/messaging/chats/f-kang/messages?limit=50", consumerToken)).items;
      const at = mine.findIndex(m => m.body === question);
      return at < 0 ? null : mine[at + 1] ?? null;
    };
    await expect.poll(replyTo).toMatchObject({ senderType: "AI", handoffStatus: "FORWARDED" });
    const handoff = page.getByText(/^AI가 답하기 어려운 질문이라 농가에 답변을 요청했어요/);
    await expect(handoff.last()).toBeVisible();
    const asked = (await room.messages()).find(m => m.body === question);
    expect(asked?.senderType).toBe("CONSUMER");
    expect(asked?.replyRequested).toBe(true);

    await loginProducer(page, "강영수");
    await page.goto(`${producerUrl}/chats/u-seojun`);
    const row = page.getByTestId(`chat-message-${asked!.messageId}`);
    await row.scrollIntoViewIfNeeded();
    await expect(row.getByText(question, { exact: true })).toBeVisible();
    await expect(row.getByRole("button", { name: "답장 요청에 답장", exact: true })).toBeVisible();
  } finally {
    await room.restore();
  }
});

test("DEV-567 AC-08-11: with fewer than 10 boxes left the option sheet says why + stopped", async ({ page, request }) => {
  const boxes = await stock(request);
  expect(boxes.left, "seed has at least 3 boxes of 5kg left").toBeGreaterThanOrEqual(3);
  await loginConsumer(page);
  try {
    await boxes.set(boxes.option.reservedCount + 3);
    await page.goto(`${consumerUrl}/products/p-house`);
    await page.getByRole("button", { name: "예약하기", exact: true }).click();
    await page.getByRole("radio", { name: /^5kg/ }).click();
    const plus = page.getByRole("button", { name: "더하기", exact: true });
    await expect(page.getByText("한 번에 최대 3박스", { exact: true })).toBeVisible();
    for (let i = 0; i < 5 && await plus.isEnabled(); i++) await plus.click();
    await expect(plus).toBeDisabled();
    await expect(page.getByText(/^5kg\S* × 3 ·/)).toBeVisible();
    await expect(page.getByText("지금 3박스만 남았어요", { exact: true })).toBeVisible();
    await expect(page.getByText("한 번에 최대 3박스", { exact: true })).toHaveCount(0);
    // 상한이 아니라 남은 박스 때문이라 농가 문의 줄은 없다
    await expect(page.getByRole("button", { name: "농가에 문의하기", exact: true })).toHaveCount(0);
  } finally {
    await boxes.set(boxes.option.quantity);
  }
});

test("DEV-542 AC-08-11: checkout opened with 15 boxes offers 10 boxes and the farm chat", async ({ page }) => {
  await loginConsumer(page);
  await page.goto(`${consumerUrl}/checkout/p-house?optionId=opt-5&quantity=15`);
  await expect(page.getByText("한 주문은 10박스까지예요", { exact: true })).toBeVisible();
  await expect(page.getByText(/^10박스 넘게 필요하면 농가에 문의해 주세요\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "농가에 문의하기", exact: true })).toBeVisible();
  await expect(page.getByText("품절", { exact: true })).toHaveCount(0);
  // 15박스 금액은 숨기고, 10박스로 바꾸면 금액이 다시 보인다(PM 12/2)
  await expect(page.getByText("입금 금액", { exact: true })).toHaveCount(0);
  await expect(page.getByText("총 입금액", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "10박스로 바꾸기", exact: true }).click();
  await expect(page.getByText(/× 10$/).first()).toBeVisible();
  await expect(page.getByText("총 입금액", { exact: true })).toBeVisible();
  await expect(page.getByText("한 주문은 10박스까지예요", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^[\d,]+원 예약하기$/ })).toBeVisible();
});

test("DEV-542 AC-08-11: lowering the quantity by hand in the option sheet clears the cap notice and shows the total again", async ({ page }) => {
  await loginConsumer(page);
  await page.goto(`${consumerUrl}/checkout/p-house?optionId=opt-5&quantity=12`);
  await expect(page.getByText("한 주문은 10박스까지예요", { exact: true })).toBeVisible();
  await expect(page.getByText("총 입금액", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "옵션·수량 변경", exact: true }).click();
  const minus = page.getByRole("button", { name: "빼기", exact: true });
  await minus.click();
  await minus.click();
  await page.getByRole("button", { name: "바꾸기", exact: true }).click();
  await expect(page.getByText(/× 10$/).first()).toBeVisible();
  await expect(page.getByText("한 주문은 10박스까지예요", { exact: true })).toHaveCount(0);
  await expect(page.getByText("총 입금액", { exact: true })).toBeVisible();
});

test("DEV-542 AC-08-12: when someone buys meanwhile the checkout says how many are left and switches to that number", async ({ page, request }) => {
  test.setTimeout(120_000);
  const boxes = await stock(request);
  expect(boxes.left).toBeGreaterThanOrEqual(3);
  await loginConsumer(page);
  try {
    await openFilledCheckout(page, 3);
    await boxes.set(boxes.option.reservedCount + 2);
    const rejected = page.waitForResponse(r => r.url() === `${apiUrl}/api/orders` && r.request().method() === "POST");
    await page.getByRole("button", { name: /^[\d,]+원 예약하기$/ }).click();
    const response = await rejected;
    expect(response.status()).toBe(409);
    expect((await response.json()).details).toMatchObject({ reason: "NOT_ENOUGH_LEFT", remainingQuantity: 2 });

    await expect(page.getByText("지금 2박스만 남았어요", { exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText("품절", { exact: true })).toHaveCount(0);
    await expect(page.getByText("총 입금액", { exact: true })).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath("after-checkout-left.png") });
    await page.getByRole("button", { name: "2박스로 바꾸기", exact: true }).click();
    await expect(page.getByText(/× 2$/).first()).toBeVisible();
    await expect(page.getByText("총 입금액", { exact: true })).toBeVisible();
    await expect(page.getByText("지금 2박스만 남았어요", { exact: true })).toHaveCount(0);
    // 받는 곳·동의는 그대로라 바로 예약할 수 있다
    await expect(page.getByRole("button", { name: /^[\d,]+원 예약하기$/ })).toBeEnabled();
  } finally {
    await boxes.set(boxes.option.quantity);
  }
});
