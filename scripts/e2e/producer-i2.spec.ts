import { expect, test } from "./fixtures";
import { apiLogin, apiUrl, consumerUrl, loginProducer, producerUrl, openInfo } from "./helpers";

test("FEAT-32 AC-32-4: settings edits survive STALE_VERSION and save with refreshed version", async ({ page, request }) => {
  const token = await apiLogin(request, "u-kang", "producer");
  const settingsUrl = `${apiUrl}/api/farms/me/ai-settings`;
  const currentResponse = await request.get(settingsUrl, { headers: { Authorization: `Bearer ${token}` } });
  const current = await currentResponse.json();
  await loginProducer(page, "강영수");
  await page.goto(`${producerUrl}/farm/ai-settings`);
  const policy = page.getByLabel("소량 주문 원칙", { exact: true });
  await expect(policy).toBeVisible();
  const draft = `편집 내용 보존 ${Date.now()}`;
  await policy.fill(draft);
  const competing = await request.put(settingsUrl, {
    headers: { Authorization: `Bearer ${token}`, "Idempotency-Key": `ac32-competitor-${Date.now()}` },
    data: { ...current, smallOrderPolicy: "다른 탭 변경", version: current.version },
  });
  expect(competing.ok()).toBeTruthy();
  await page.getByRole("button", { name: "설정 저장", exact: true }).click();
  await expect(page.getByText(/최신 설정으로 다시 저장해 주세요/)).toBeVisible();
  await expect(policy).toHaveValue(draft);
  await page.getByRole("button", { name: "설정 저장", exact: true }).click();
  await expect(page.getByText("저장했어요. 이후 질문부터 적용돼요.", { exact: true })).toBeVisible();
  const saved = await request.get(settingsUrl, { headers: { Authorization: `Bearer ${token}` } });
  expect((await saved.json()).smallOrderPolicy).toBe(draft);
});

test("P02 AC-03-3: AI failure preserves text and manual creation excludes a concurrent retry", async ({ page }) => {
  await loginProducer(page, "강영수");
  await page.goto(`${producerUrl}/products/manual`);
  const input = page.getByLabel("카톡·밴드에 쓰던 문구");
  await input.fill("실패해도 남는 생산자 판매 문구");
  await page.route(`${apiUrl}/api/products/drafts`, route => route.fulfill({
    status: 503, json: { code: "AI_UNAVAILABLE", message: "시험용 AI 실패", details: {} },
  }));
  await page.getByRole("button", { name: "초안 만들기" }).click();
  await expect(page.getByText("초안을 만들지 못했어요")).toBeVisible();
  await expect(input).toHaveValue("실패해도 남는 생산자 판매 문구");
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let creates = 0;
  await page.route(`${apiUrl}/api/products`, async route => {
    creates += 1;
    await gate;
    await route.continue();
  });
  await page.getByRole("button", { name: "직접 입력하기" }).click();
  await expect.poll(() => creates).toBe(1);
  await expect(page.getByRole("button", { name: "다시 해 보기" })).toBeDisabled();
  await expect(input).not.toBeEditable();
  release();
  // DEV-361 PR C: 직접 입력도 상품 수정(composer)으로 연다
  await expect(page).toHaveURL(/\/products\/(source-analysis\?|[^/]+\/detail)/);
  // DEV-543: the combined editor; 상품명 is in the '✎ 정보 고치기' sheet
  await expect((await openInfo(page)).getByLabel("상품명", { exact: true })).toHaveValue("");
  expect(creates).toBe(1);
});

test("P02 AC-03-1: empty extraction strings and option arrays remain missing", async ({ page }) => {
  await loginProducer(page, "강영수");
  await page.route(`${apiUrl}/api/products/drafts`, route => route.fulfill({ json: {
    draftId: "empty-fields", failed: false, priceMentioned: null,
    extracted: { name: "감귤", variety: "", options: [], expectedBrix: null, grade: null, deliveryWindow: null, description: "   " },
    missingFields: ["variety", "options", "expectedBrix", "grade", "deliveryWindow", "description"],
  } }));
  let releaseSession!: () => void;
  const sessionGate = new Promise<void>(resolve => { releaseSession = resolve; });
  await page.route(`${apiUrl}/api/auth/me`, async route => {
    await sessionGate;
    await route.continue();
  });
  await page.goto(`${producerUrl}/products/manual`);
  // DEV-578: 로그인한 기기는 마지막으로 확인한 사용자로 탭을 바로 그린다(전에는 auth/me까지 로딩 표시).
  // DEV-58의 뜻은 그대로 잰다: 확인 전에 쓴 문구가 auth/me 답이 온 뒤(탭 key가 그대로)에도 남는다
  await expect(page.getByLabel("화면을 준비하고 있어요")).toHaveCount(0);
  await page.getByLabel("카톡·밴드에 쓰던 문구").fill("감귤");
  const me = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/auth/me");
  releaseSession();
  await me;
  await expect(page.getByLabel("카톡·밴드에 쓰던 문구")).toHaveValue("감귤");
  await page.getByRole("button", { name: "초안 만들기" }).click();
  for (const field of ["품종", "중량 옵션", "측정 당도", "등급", "받는 시기", "설명"]) {
    await expect(page.getByText(`확인 필요 · ${field}`, { exact: true })).toBeVisible();
  }
});

test("P03 AC-04-1 DEV-543: the sale request without name, origin, variety or storage says where to fill them", async ({ page }) => {
  test.skip(process.env.SOURCE_ANALYSIS_ENABLED !== "true", "Requires explicitly enabled local source API");
  test.setTimeout(90000);
  await loginProducer(page, "강영수");
  // 작성 중 한라봉의 칸을 비운 것처럼 보인다(시드는 바꾸지 않음). 품종은 묶음 대상(basicInfo)에서 읽는다
  let blank: { name?: string; info?: Record<string, string>; variety?: string } = {};
  await page.route(`${apiUrl}/api/products/mine/p-hallabong`, async route => {
    if (route.request().method() !== "GET") return route.fallback();
    const response = await route.fetch();
    const product = await response.json();
    await route.fulfill({ response, json: { ...product, ...(blank.name !== undefined ? { name: blank.name } : {}), info: { ...product.info, ...blank.info } } });
  });
  await page.route(/\/api\/source-analysis\/batches\/[^/?]+$/, async route => {
    if (route.request().method() !== "GET" || blank.variety === undefined) return route.fallback();
    const response = await route.fetch();
    const batch = await response.json();
    const targets = batch.targets.map((t: { basicInfo?: Record<string, unknown> }) => ({ ...t, basicInfo: { ...t.basicInfo, variety: blank.variety } }));
    await route.fulfill({ response, json: { ...batch, targets } });
  });
  const requests: string[] = [];
  page.on("request", r => { if (/\/capacity-requests/.test(r.url()) && r.method() === "POST") requests.push(r.url()); });
  const cases: [typeof blank, string][] = [
    [{ name: "" }, "상품명이"],
    [{ info: { origin: "" } }, "원산지가"],
    [{ variety: "" }, "품종명이"],
    [{ info: { storage: "" } }, "보관 방법이"],
  ];
  for (const [fields, label] of cases) {
    blank = fields;
    await page.goto(`${producerUrl}/products/p-hallabong/detail`);
    await page.getByRole("button", { name: /^판매 시작 요청/ }).click();
    await expect(page.getByText(`${label} 없어요. 위 ‘✎ 정보 고치기’에서 채워 주세요.`, { exact: true }).filter({ visible: true }).first()).toBeVisible();
  }
  expect(requests).toEqual([]);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("P04 AC-19-1: sharing failure copies the live link; cancellation does not copy", async ({ page, browser, request }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "shareTest", { value: { copied: "", cancel: false } });
    const state = (window as unknown as { shareTest: { copied: string; cancel: boolean } }).shareTest;
    Object.defineProperty(navigator, "share", { configurable: true, value: async () => {
      throw new DOMException("test", state.cancel ? "AbortError" : "NotAllowedError");
    } });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text: string) => { state.copied = text; } } });
  });
  await loginProducer(page, "강영수");
  await page.goto(`${producerUrl}/farm`);
  await page.getByRole("button", { name: "보내기", exact: true }).click();
  const copied = () => page.evaluate(() => (window as unknown as { shareTest: { copied: string } }).shareTest.copied);
  await expect.poll(copied).toContain("/s/farms/f-kang");
  const link = await copied();
  const response = await request.get(link);
  expect(response.ok()).toBeTruthy();
  expect(await response.text()).toContain("강씨네 귤밭");
  const anonymous = await browser.newContext();
  const landing = await anonymous.newPage();
  await landing.goto(link);
  await expect(landing).toHaveURL(`${consumerUrl}/farms/f-kang`);
  await expect(landing.getByRole("button", { name: "강씨네 귤밭 농가 보기" })).toBeVisible();
  await anonymous.close();
  await page.evaluate(() => {
    const state = (window as unknown as { shareTest: { copied: string; cancel: boolean } }).shareTest;
    state.copied = ""; state.cancel = true;
  });
  await page.getByRole("button", { name: "보내기", exact: true }).click();
  expect(await copied()).toBe("");
});

test("P07 AC-17-2/5: shipment persists carrier and tracking before a failed refresh can be retried", async ({ page, request }) => {
  await loginProducer(page, "강영수");
  await page.goto(`${producerUrl}/ship?status=PREPARING`);
  await page.getByRole("button", { name: /FC-1006-0040.*송장 입력/ }).click();
  await page.getByLabel("송장 번호", { exact: true }).fill("I2-0040");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("택배사를 골라 주세요", { exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "CJ대한통운" }).click();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await page.getByRole("button", { name: "1건 출하 처리" }).click();
  const token = await apiLogin(request, "u-kang", "producer");
  const headers = { Authorization: `Bearer ${token}` };
  const read = async () => (await (await request.get(`${apiUrl}/api/orders/producer?limit=50`, { headers })).json()).items.find((o: { orderId: string }) => o.orderId === "o-40");
  expect((await read()).status).toBe("PREPARING");
  let failRefresh = false;
  await page.route(`${apiUrl}/api/orders/o-40/ship`, async route => {
    const response = await route.fetch();
    expect(response.ok()).toBeTruthy();
    failRefresh = true;
    await route.fulfill({ response });
  });
  await page.route(`${apiUrl}/api/orders/producer?*`, async route => {
    if (!failRefresh) return route.continue();
    failRefresh = false;
    await route.fulfill({ status: 503, json: { code: "TEMPORARY", message: "목록 새로고침 실패", details: {} } });
  });
  await page.getByRole("button", { name: "1건 출하 처리" }).last().click();
  await expect(page.getByText("불러오지 못했어요", { exact: true })).toBeVisible();
  expect(await read()).toMatchObject({ status: "SHIPPED", carrier: "CJ", trackingNumber: "I2-0040" });
  await page.getByRole("button", { name: "다시 시도", exact: true }).click();
  await expect(page.getByText("불러오지 못했어요", { exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: /^출하 \d/ }).click();
  await expect(page.getByText("CJ대한통운 I2-0040", { exact: true })).toBeVisible();
});
