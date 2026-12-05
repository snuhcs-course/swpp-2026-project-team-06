import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  apiLogin,
  apiUrl,
  consumerUrl,
  loginConsumer,
  loginProducer,
  monitor,
  producerUrl,
} from "./helpers";

test("DEV-514: copy only the chosen message on first entry and after reload", async ({ page, request, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: consumerUrl });
  const token = await apiLogin(request, "u-kang", "producer");
  const stamp = crypto.randomUUID();
  const body = `복사할 농가 메시지 ${stamp}`;
  const response = await request.post(`${apiUrl}/api/messaging/producer/chats/u-minji/messages`, {
    headers: { Authorization: `Bearer ${token}`, "Idempotency-Key": stamp },
    data: { text: body },
  });
  expect(response.ok()).toBeTruthy();
  await loginConsumer(page, "김민지");
  await page.goto(`${consumerUrl}/chats/f-kang`);
  for (const reload of [false, true]) {
    if (reload) await page.reload();
    const message = page.getByText(body, { exact: true });
    await message.dblclick();
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
    await page.evaluate(() => navigator.clipboard.writeText("이전 클립보드"));
    await message.click({ button: "right" });
    await page.getByRole("menuitem", { name: "복사", exact: true }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(body);
    await page.evaluate(() => navigator.clipboard.writeText("이전 클립보드"));
    const row = page.getByTestId(/^chat-message-/).filter({ hasText: body });
    await row.locator('[tabindex="0"]').first().focus();
    await page.keyboard.press("ControlOrMeta+a");
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
    await page.keyboard.press("ControlOrMeta+c");
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(body);
  }
});

test("DEV-289: consumer and producer quote, cancel, send, and reload replies", async ({ page, request }) => {
  test.setTimeout(120_000);
  const assertClean = monitor(page);
  const producerToken = await apiLogin(request, "u-kang", "producer");
  const consumerToken = await apiLogin(request, "u-minji", "consumer");
  const producerAuth = { Authorization: `Bearer ${producerToken}` };
  const consumerAuth = { Authorization: `Bearer ${consumerToken}` };
  const stamp = crypto.randomUUID().replace(/[0-9]/g, d => String.fromCharCode(97 + Number(d)));
  const originalText = `인용할 농가 안내 ${stamp}`;
  const consumerText = `소비자 인용 답변 ${stamp}`;
  const producerText = `농가 인용 답변 ${stamp}`;
  const seeded = await request.post(`${apiUrl}/api/messaging/producer/chats/u-minji/messages`, {
    headers: { ...producerAuth, "Idempotency-Key": `quote-seed-${stamp}` },
    data: { text: originalText },
  });
  expect(seeded.ok()).toBeTruthy();
  const original = (await seeded.json()).message;

  await loginConsumer(page, "김민지");
  await page.goto(`${consumerUrl}/chats/f-kang`);
  await expect(page.getByText(originalText, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "답장", exact: true })).toHaveCount(0);
  const originalRow = page.getByTestId(`chat-message-${original.messageId}`);
  const replyAction = page.getByRole("menuitem", { name: "답장", exact: true });
  await originalRow.click({ button: "right" });
  await expect(replyAction).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(replyAction).toHaveCount(0);
  await originalRow.click({ button: "right" });
  await expect(replyAction).toBeVisible();
  // 메뉴가 입력창을 가릴 수 있으므로 실제 메뉴 위의 바깥 영역을 누른다.
  const menuBox = await page.getByRole("menu", { name: "메시지 메뉴", exact: true }).boundingBox();
  expect(menuBox).not.toBeNull();
  await page.mouse.click(menuBox!.x + menuBox!.width / 2, menuBox!.y / 2);
  await expect(replyAction).toHaveCount(0);
  await originalRow.click({ button: "right" });
  await replyAction.click();
  await expect(page.getByText("선택한 메시지에 답장", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "답장 취소", exact: true }).click();
  await expect(page.getByText("선택한 메시지에 답장", { exact: true })).toHaveCount(0);

  await originalRow.click({ button: "right" });
  await replyAction.click();
  await page.getByRole("textbox", { name: "메시지", exact: true }).fill(consumerText);
  await page.getByRole("button", { name: "전송", exact: true }).click();
  await expect(page.getByText(consumerText, { exact: true })).toBeVisible();
  await expect(page.getByText("선택한 메시지에 답장", { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(originalText, { exact: true })).toHaveCount(2);
  const consumerPage = await request.get(`${apiUrl}/api/messaging/chats/f-kang/messages`, { headers: consumerAuth });
  expect(consumerPage.ok()).toBeTruthy();
  const consumerReply = (await consumerPage.json()).items.find((m: { body: string }) => m.body === consumerText);
  expect(consumerReply.replyToMessageId).toBe(original.messageId);
  expect(consumerReply.replyTo.body).toBe(originalText);

  await loginProducer(page, "강영수");
  await page.goto(`${producerUrl}/chats/u-minji`);
  await expect(page.getByText(consumerText, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "답장", exact: true })).toHaveCount(0);
  const consumerRow = page.getByTestId(`chat-message-${consumerReply.messageId}`);
  await consumerRow.click({ button: "right" });
  await replyAction.click();
  await expect(page.getByText("선택한 메시지에 답장", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "답장 취소", exact: true }).click();
  await expect(page.getByText("선택한 메시지에 답장", { exact: true })).toHaveCount(0);
  await consumerRow.click({ button: "right" });
  await replyAction.click();
  await page.getByRole("textbox", { name: "메시지", exact: true }).fill(producerText);
  await page.getByRole("button", { name: "전송", exact: true }).click();
  await expect(page.getByText(producerText, { exact: true })).toBeVisible();
  await expect(page.getByText("선택한 메시지에 답장", { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(consumerText, { exact: true })).toHaveCount(2);
  const producerPage = await request.get(`${apiUrl}/api/messaging/producer/chats/u-minji/messages`, { headers: producerAuth });
  expect(producerPage.ok()).toBeTruthy();
  const producerReply = (await producerPage.json()).items.find((m: { body: string }) => m.body === producerText);
  expect(producerReply.replyToMessageId).toBe(consumerReply.messageId);
  expect(producerReply.replyTo.body).toBe(consumerText);
  assertClean();
});

test("DEV-289: private producer room toggles farm-wide AI and shows pause immediately after send", async ({ page, request }) => {
  test.setTimeout(120_000);
  const assertClean = monitor(page);
  const token = await apiLogin(request, "u-kang", "producer");
  const auth = { Authorization: `Bearer ${token}` };
  const settingsResponse = await request.get(`${apiUrl}/api/farms/me/ai-settings`, { headers: auth });
  expect(settingsResponse.ok()).toBeTruthy();
  const initial = await settingsResponse.json();
  const enabled = await request.put(`${apiUrl}/api/farms/me/ai-settings`, {
    headers: { ...auth, "Idempotency-Key": `global-ai-on-${Date.now()}` },
    data: { ...initial, enabled: true },
  });
  expect(enabled.ok()).toBeTruthy();

  await loginProducer(page, "강영수");
  await page.goto(`${producerUrl}/chats/u-minji`);
  const on = page.getByRole("button", { name: "전체 AI 응대 ON", exact: true });
  const off = page.getByRole("button", { name: "전체 AI 응대 OFF", exact: true });
  await expect(on).toBeVisible();
  await expect(page.getByText("AI 답변 ON", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^(?:직접 응대|AI 자동 응대|AI 응대 재개)$/ })).toHaveCount(0);
  await on.click();
  await expect(off).toBeVisible();
  await expect(page.getByText("AI 답변 OFF", { exact: true })).toBeVisible();
  expect((await (await request.get(`${apiUrl}/api/farms/me/ai-settings`, { headers: auth })).json()).enabled).toBe(false);
  await page.goto(`${producerUrl}/chats/u-seojun`);
  await expect(off).toBeVisible();
  await expect(page.getByText("AI 답변 OFF", { exact: true })).toBeVisible();
  await off.click();
  await expect(on).toBeVisible();
  await expect(page.getByText("AI 답변 ON", { exact: true })).toBeVisible();
  expect((await (await request.get(`${apiUrl}/api/farms/me/ai-settings`, { headers: auth })).json()).enabled).toBe(true);

  const text = `농가가 직접 보내는 답변 ${Date.now()}`;
  await page.getByRole("textbox", { name: "메시지", exact: true }).fill(text);
  await page.getByRole("button", { name: "전송", exact: true }).click();
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await expect(page.getByText(/직접 응대 중 · AI 재개까지 \d{2}:\d{2}/)).toBeVisible();
  assertClean();
});


test("DEV-289: mobile long press opens the reply menu without visible message actions", async ({ browser, browserName, request }) => {
  test.skip(browserName !== "chromium", "Touch input uses Chromium CDP");
  test.setTimeout(120_000);
  const token = await apiLogin(request, "u-kang", "producer");
  const stamp = crypto.randomUUID().replace(/[0-9]/g, d => String.fromCharCode(97 + Number(d)));
  const originalText = `길게 눌러 답장할 안내 ${stamp}`;
  const seeded = await request.post(`${apiUrl}/api/messaging/producer/chats/u-minji/messages`, {
    headers: { Authorization: `Bearer ${token}`, "Idempotency-Key": `long-press-${stamp}` },
    data: { text: originalText },
  });
  expect(seeded.ok()).toBeTruthy();
  const original = (await seeded.json()).message;
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    const assertClean = monitor(page);
    await loginConsumer(page, "김민지");
    await page.goto(`${consumerUrl}/chats/f-kang`);
    const row = page.getByTestId(`chat-message-${original.messageId}`);
    await expect(row).toBeVisible();
    await expect(page.getByRole("button", { name: "답장", exact: true })).toHaveCount(0);
    await row.scrollIntoViewIfNeeded();
    const box = await row.boundingBox();
    expect(box).not.toBeNull();
    const touch = { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
    const cdp = await context.newCDPSession(page);
    const action = page.getByRole("menuitem", { name: "답장", exact: true });
    // A normal tap does not activate the long-press menu.
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [touch] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(action).toHaveCount(0);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [touch] });
    await page.waitForTimeout(650);
    await expect(action).toBeVisible();
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await action.click();
    await expect(page.getByText("선택한 메시지에 답장", { exact: true })).toBeVisible();
    await expect(page.getByText(originalText, { exact: true })).toHaveCount(2);
    await page.getByRole("button", { name: "답장 취소", exact: true }).click();
    await expect(page.getByText("선택한 메시지에 답장", { exact: true })).toHaveCount(0);
    assertClean();
  } finally {
    await context.close();
  }
});

// DEV-568 (FEAT-12 AC-12-26): 소비자가 농가·AI 말풍선을 한 번 누르면 ‘답장 | 복사’ 줄, 데스크톱은 마우스를 올리면 답장 아이콘.
async function seedFarmMessage(request: APIRequestContext, label: string) {
  const producerToken = await apiLogin(request, "u-kang", "producer");
  const consumerToken = await apiLogin(request, "u-minji", "consumer");
  const consumerAuth = { Authorization: `Bearer ${consumerToken}` };
  const stamp = crypto.randomUUID().replace(/[0-9]/g, d => String.fromCharCode(97 + Number(d)));
  const body = `${label} ${stamp}`;
  const mineBody = `내가 보낸 질문 ${stamp}`;
  const mine = await request.post(`${apiUrl}/api/messaging/chats/f-kang/messages`, {
    headers: { ...consumerAuth, "Idempotency-Key": `quick-mine-${stamp}` },
    data: { text: mineBody },
  });
  expect(mine.ok()).toBeTruthy();
  const seeded = await request.post(`${apiUrl}/api/messaging/producer/chats/u-minji/messages`, {
    headers: { Authorization: `Bearer ${producerToken}`, "Idempotency-Key": `quick-${stamp}` },
    data: { text: body },
  });
  expect(seeded.ok()).toBeTruthy();
  const farm = (await seeded.json()).message as { messageId: string };
  // 시드 AI 답(11.8Brix)은 앞 페이지에 있을 수 있어 cursor로 끝까지 찾는다
  let cursor: string | null = null, aiId: string | undefined, mineId: string | undefined;
  do {
    const list = await request.get(`${apiUrl}/api/messaging/chats/f-kang/messages${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
      { headers: consumerAuth });
    expect(list.ok()).toBeTruthy();
    const json = await list.json() as { items: { messageId: string; senderType: string; body: string }[]; nextCursor: string | null };
    aiId ??= json.items.find(m => m.senderType === "AI" && m.body.includes("11.8Brix"))?.messageId;
    mineId ??= json.items.find(m => m.body === mineBody)?.messageId;
    cursor = json.nextCursor;
  } while (cursor && !aiId);
  expect(aiId && mineId).toBeTruthy();
  return { body, farmId: farm.messageId, aiId: aiId!, mineId: mineId!, stamp, consumerToken };
}

/** 시드 AI 답이 보일 때까지 ‘이전 대화 보기’를 누른다 */
async function revealSeedAi(page: Page) {
  const ai = page.getByText("11.8Brix", { exact: false }).first();
  for (let i = 0; i < 20 && !(await ai.isVisible()); i++) {
    const older = page.getByRole("button", { name: "이전 대화 보기", exact: true });
    if (!(await older.count())) break;
    await older.click();
    await page.waitForTimeout(500);
  }
  await ai.scrollIntoViewIfNeeded();
  await expect(ai).toBeVisible();
  return ai;
}

test.describe("DEV-568 phone width", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("test_AC_12_26 tapping a farm or AI bubble shows the reply bar and replying quotes it", async ({ page, request }) => {
    test.setTimeout(120_000);
    const assertClean = monitor(page);
    const s = await seedFarmMessage(request, "탭해서 답장할 농가 안내");
    const replyText = `탭 답장 ${s.stamp}`;
    await loginConsumer(page, "김민지");
    await page.goto(`${consumerUrl}/chats/f-kang`);
    const farmText = page.getByText(s.body, { exact: true });
    await expect(farmText).toBeVisible();
    // 상시 노출 없음(DEV-289): 누르기 전에는 답장 버튼이 없다
    await expect(page.getByRole("button", { name: "답장", exact: true })).toHaveCount(0);
    await expect(page.getByTestId(`reply-hover-${s.farmId}`)).toHaveCount(0);

    await farmText.tap();
    const bar = page.getByTestId(`quick-reply-bar-${s.farmId}`);
    await expect(bar).toBeVisible();
    await expect(bar.getByRole("button", { name: "답장", exact: true })).toBeVisible();
    await expect(bar.getByRole("button", { name: "복사", exact: true })).toBeVisible();
    // 휴대폰에서는 터치 뒤 마우스 이벤트가 와도 데스크톱 답장 아이콘을 띄우지 않는다
    await expect(page.getByTestId(`reply-hover-${s.farmId}`)).toHaveCount(0);
    // 같은 말풍선을 다시 누르면 닫힌다
    await farmText.tap();
    await expect(bar).toHaveCount(0);
    // 닫힌 뒤에도(말풍선에 포커스가 남아도) 휴대폰에는 데스크톱 답장 아이콘이 없다
    await expect(page.getByTestId(`reply-hover-${s.farmId}`)).toHaveCount(0);
    // AI 말풍선도 열리고, 다른 말풍선을 누르면 옮겨 간다
    const aiRow = page.getByTestId(`chat-message-${s.aiId}`);
    await (await revealSeedAi(page)).tap();
    await expect(page.getByTestId(`quick-reply-bar-${s.aiId}`)).toBeVisible();
    // AI 말풍선 아래 ‘답변 확인 요청’은 그대로 있다
    await expect(aiRow.getByRole("button", { name: "답변 확인 요청", exact: true })).toBeVisible();
    // 내 말풍선을 누르면 줄이 닫히고 새로 열리지 않는다
    const mineText = page.getByTestId(`chat-message-${s.mineId}`).getByText("내가 보낸 질문", { exact: false });
    await mineText.scrollIntoViewIfNeeded();
    await mineText.tap();
    await expect(page.getByTestId(/^quick-reply-bar-/)).toHaveCount(0);

    await farmText.scrollIntoViewIfNeeded();
    await farmText.tap();
    await page.getByTestId(`quick-reply-${s.farmId}`).tap();
    await expect(page.getByTestId(/^quick-reply-bar-/)).toHaveCount(0);
    await expect(page.getByText("선택한 메시지에 답장", { exact: true })).toBeVisible();
    await page.getByRole("textbox", { name: "메시지", exact: true }).fill(replyText);
    await page.getByRole("button", { name: "전송", exact: true }).tap();
    await expect(page.getByText(replyText, { exact: true })).toBeVisible();
    await expect.poll(async () => {
      const after = await request.get(`${apiUrl}/api/messaging/chats/f-kang/messages`, {
        headers: { Authorization: `Bearer ${s.consumerToken}` },
      });
      const items = (await after.json()).items as { body: string; replyToMessageId?: string }[];
      return items.find(m => m.body === replyText)?.replyToMessageId;
    }).toBe(s.farmId);
    assertClean();
  });
});

test("test_AC_12_26 desktop hover shows a reply icon with a tooltip, click and keyboard open the bar", async ({ page, request, context }) => {
  test.setTimeout(120_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: consumerUrl });
  const assertClean = monitor(page);
  const s = await seedFarmMessage(request, "마우스로 답장할 농가 안내");
  await loginConsumer(page, "김민지");
  await page.goto(`${consumerUrl}/chats/f-kang`);
  const farmText = page.getByText(s.body, { exact: true });
  await expect(farmText).toBeVisible();
  const icon = page.getByTestId(`reply-hover-${s.farmId}`);
  await expect(icon).toHaveCount(0);
  await farmText.hover();
  await expect(icon).toBeVisible();
  await expect(icon).toHaveAccessibleName("답장");
  await icon.hover();
  await expect(page.getByTestId(`chat-message-${s.farmId}`).getByText("답장", { exact: true })).toBeVisible();
  // 내 말풍선에는 아이콘이 없다
  await page.getByTestId(`chat-message-${s.mineId}`).getByText("내가 보낸 질문", { exact: false }).hover();
  await expect(icon).toHaveCount(0);
  await expect(page.getByTestId(/^reply-hover-/)).toHaveCount(0);

  await farmText.hover();
  await icon.click();
  await expect(page.getByText("선택한 메시지에 답장", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "답장 취소", exact: true }).click();

  // 클릭하면 휴대폰과 같은 줄, ‘복사’는 그 본문만 복사한다
  await farmText.click();
  await expect(page.getByTestId(`quick-reply-bar-${s.farmId}`)).toBeVisible();
  await page.getByTestId(`quick-copy-${s.farmId}`).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(s.body);
  await expect(page.getByTestId(/^quick-reply-bar-/)).toHaveCount(0);

  // 키보드: 말풍선에 포커스 → Enter로 열고 Escape로 닫는다. 우클릭 메뉴는 그대로
  const row = page.getByTestId(`chat-message-${s.farmId}`).locator('[tabindex="0"]').first();
  await row.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId(`quick-reply-bar-${s.farmId}`)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId(/^quick-reply-bar-/)).toHaveCount(0);
  await farmText.click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: "답장", exact: true })).toBeVisible();
  await expect(page.getByTestId(/^quick-reply-bar-/)).toHaveCount(0);
  assertClean();
});
