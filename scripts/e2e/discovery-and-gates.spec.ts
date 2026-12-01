import { expect, test } from "./fixtures";
import type { Locator } from "@playwright/test";
import type { APIRequestContext } from "./fixtures";

import { apiLogin, apiUrl, consumerUrl, loginProducer, monitor, producerUrl } from "./helpers";

test("AC-06/07/15: anonymous discovery, public news, and login return", async ({
  page,
}) => {
  const assertClean = monitor(page);
  await page.goto(consumerUrl);
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();

  await page
    .getByRole("link", { name: "강씨네 귤밭 소식방에서 이어 보기" })
    .click();
  await expect(page).toHaveURL(/\/farms\/f-kang/);
  await expect(
    page.getByRole("button", { name: "강씨네 귤밭 농가 보기" }),
  ).toBeVisible();
  // DEV-295: 판매 품목은 한 줄로 접힌 채 시작한다(Figma 7:78)
  await expect(page.getByRole("button", { name: "판매 품목" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );

  await page.goto(`${consumerUrl}/products/p-house`);
  // DEV-141: 상품정보 접기 상태가 aria-expanded로 나온다
  const info = page.getByRole("button", { name: "상품정보" });
  await expect(info).toHaveAttribute("aria-expanded", "false");
  await info.click();
  await expect(info).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "예약하기" }).click();
  await page.getByRole("button", { name: "주문서로" }).click();
  await expect(page.getByText("로그인하고 예약해요")).toBeVisible();
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  // DEV-527: 로그인 입구는 환영 화면, 테스트 계정은 아이디 화면에
  await page.getByRole("link", { name: "아이디로 로그인" }).click();
  await page.getByRole("button", { name: "김민지로 로그인" }).click();
  await expect(page).toHaveURL(/\/checkout\/p-house/);
  assertClean();
});

// DEV-532: 홈 '농가 둘러보기' 가로 목록. 카드는 농가 정보로, '전체'는 농가 목록으로 간다.
test("AC-06-12 DEV-532: home farm row opens farm info and the full farm list", async ({
  page,
}) => {
  const assertClean = monitor(page);
  await page.goto(consumerUrl);
  await expect(page.getByRole("heading", { name: "농가 둘러보기" })).toBeVisible();
  const row = page.getByLabel("농가 둘러보기 가로 목록");
  await expect(row.getByRole("link", { name: "강씨네 귤밭, 팬 128명" })).toBeVisible();

  await row.getByRole("link", { name: /^강씨네 귤밭/ }).click();
  await expect(page).toHaveURL(/\/farms\/f-kang\/info$/);

  await page.goto(consumerUrl);
  await page.getByRole("link", { name: "농가 둘러보기 전체" }).click();
  await expect(page).toHaveURL(/\/farms(\?|$)/);
  assertClean();
});

test("AC-01-3: producer account gates use separate sessions", async ({
  browser,
}) => {
  const gates = [
    ["오미숙", /\/pending$/, "확인 중이에요"],
    ["박순자", /\/pending$/, "신청이 반려됐어요"],
    ["최태호", /\/suspended$/, "계정이 정지됐어요"],
    ["신규 생산자", /\/apply$/, "농가 등록 신청"],
  ] as const;
  for (const [account, url, heading] of gates) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const assertClean = monitor(page);
    await loginProducer(page, account);
    await expect(page).toHaveURL(url);
    await expect(
      page.getByText(heading, { exact: false }).first(),
    ).toBeVisible();
    assertClean();
    await context.close();
  }

  const approved = await browser.newContext();
  const approvedPage = await approved.newPage();
  const assertApprovedClean = monitor(approvedPage);
  await loginProducer(approvedPage, "강영수");
  await expect(approvedPage).toHaveURL(
    new RegExp(`${producerUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/?$`),
  );
  await expect(approvedPage.getByRole("heading", { name: "현황", exact: true })).toBeVisible();
  assertApprovedClean();
  await approved.close();
});

test("N-02: core discovery remains usable at supported widths", async ({
  page,
}) => {
  const assertClean = monitor(page);
  for (const width of [360, 390, 430, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(consumerUrl);
    await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "농가·상품 검색" }),
    ).toBeVisible();
  }
  assertClean();
});

// DEV-214 (FEAT-06 E4): 목록이 있는 채 검색이 실패하면 오류 상자와 ‘이전 목록’, 다시 시도는 처음부터 받아 중복이 없다
test("AC-06-2 AC-06-7: search failure shows a notice and retry does not duplicate", async ({
  page,
}) => {
  // 첫 검색 요청만 네트워크 실패(연결 끊김 문구). 브라우저가 남기는 리소스 실패 로그는 허용
  const assertClean = monitor(page, [/Failed to load resource|ERR_FAILED/]);
  let injected = false;
  await page.route(/\/api\/farms\?.*q=/, async (route) => {
    if (!injected) {
      injected = true;
      await route.abort("failed");
    } else await route.continue();
  });
  await page.goto(`${consumerUrl}/farms`);
  await expect(page.getByText(/마감 임박순 · 농가 \d+곳/)).toBeVisible();
  const before = await page.getByText(/마감 임박순 · 농가 \d+곳/).innerText();
  const count = before.match(/농가 (\d+)곳/)![1];

  await page.getByLabel("농가 검색").fill("한라네");
  await expect(
    page.getByText("‘한라네’ 검색 결과를 불러오지 못했어요"),
  ).toBeVisible();
  await expect(
    page.getByText(
      "인터넷 연결을 확인하고 다시 시도해 주세요. 아래는 이전 목록이에요.",
    ),
  ).toBeVisible();
  await expect(page.getByText(`이전 목록 · 농가 ${count}곳`)).toBeVisible();
  await expect(page.getByText("찾는 농가가 없어요")).toHaveCount(0);

  await page.getByRole("button", { name: "다시 시도" }).click();
  await expect(page.getByText("마감 임박순 · 농가 1곳")).toBeVisible();
  await expect(
    page.getByText("‘한라네’ 검색 결과를 불러오지 못했어요"),
  ).toHaveCount(0);
  await expect(page.getByText("한라네 과수원")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "다시 시도" })).toHaveCount(0);
  assertClean();
});

/** 강씨네 귤밭 생산자(테스트 계정)가 p-house 판매를 중지하거나 재개한다 */
async function setHousePaused(request: APIRequestContext, paused: boolean) {
  const token = await apiLogin(request, "u-kang", "producer");
  const headers = { Authorization: `Bearer ${token}` };
  const product = await (
    await request.get(`${apiUrl}/api/products/mine/p-house`, { headers })
  ).json();
  const response = await request.put(`${apiUrl}/api/products/p-house/sales-settings`, {
    headers: { ...headers, "Idempotency-Key": crypto.randomUUID() },
    data: {
      salesLimitGrams: product.salesLimitGrams,
      maxQuantityPerOrder: product.maxQuantityPerOrder,
      salesPaused: paused,
      version: product.version,
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}

async function overlayStyle(overlay: Locator) {
  return {
    scrim: await overlay.evaluate((el) => getComputedStyle(el).backgroundColor),
    fontSize: await overlay
      .getByText("품절", { exact: true })
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
  };
}

// DEV-327 (AC-07-3, PM 11/15): 품절 상품은 홈 '제철 상품'과 농가 목록에 남고 사진 위 '품절' 덮개로 보인다.
test("AC-07-3 DEV-327: sold-out products stay on home and farm list with a sold-out overlay", async ({
  page,
  request,
}) => {
  const assertClean = monitor(page);
  // 홈: 시드 레드향(이번 기간 품절)은 예약 가능 상품 뒤에 덮개·'이번 기간 품절'과 함께 남는다
  await page.goto(consumerUrl);
  const cards = page.locator('[aria-label$=" 상품 상세"]');
  const redhyang = page.getByRole("link", { name: "레드향 3kg 상품 상세" });
  await expect(redhyang).toBeVisible();
  const names = await cards.evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
  expect(names.at(-1)).toBe("레드향 3kg 상품 상세");
  await expect(redhyang.getByTestId("sold-out-overlay")).toBeVisible();
  await expect(redhyang.getByText("이번 기간 품절")).toBeVisible();
  expect(await overlayStyle(redhyang.getByTestId("sold-out-overlay"))).toEqual({
    scrim: "rgba(255, 255, 255, 0.62)",
    fontSize: 28,
  });
  // 예약 가능 카드에는 덮개가 없다
  await expect(page.getByTestId("sold-out-overlay")).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: "하우스 감귤 5kg / 10kg 상품 상세" }).getByTestId("sold-out-overlay"),
  ).toHaveCount(0);

  // 농가 목록: 하우스를 중지하면(중지는 대표에서 빠짐) 강씨네에 예약 가능 상품이 없어
  // 이번 기간 품절인 레드향이 대표로 남고 덮개·'이번 기간 품절', D-day 칩은 없다
  await setHousePaused(request, true);
  try {
    await page.goto(`${consumerUrl}/farms`);
    const row = page.getByRole("link").filter({ hasText: "강씨네 귤밭" });
    await expect(row.getByText("이번 기간 품절")).toBeVisible();
    await expect(row.getByText(/레드향 3kg/)).toBeVisible();
    await expect(row.getByTestId("sold-out-overlay")).toBeVisible();
    await expect(row.getByText(/^D-/)).toHaveCount(0);
    expect((await overlayStyle(row.getByTestId("sold-out-overlay"))).fontSize).toBe(20);
    // 대표가 품절인 농가는 예약 가능 대표가 있는 농가 뒤(효돈 10/16·한라네 10/25보다 아래), 대표 없는 농가 앞
    await expect(page.getByText("지금 판매 중인 상품 없음")).toBeVisible();
    const rows = await page.getByRole("link").allInnerTexts();
    const at = (name: string) => rows.findIndex((t) => t.includes(name));
    expect(at("강씨네 귤밭")).toBeGreaterThan(at("효돈 하우스농원"));
    expect(at("강씨네 귤밭")).toBeGreaterThan(at("한라네 과수원"));
    expect(at("강씨네 귤밭")).toBeLessThan(
      rows.findIndex((t) => t.includes("지금 판매 중인 상품 없음")),
    );
    await expect(page.getByTestId("sold-out-overlay")).toHaveCount(1);
  } finally {
    await setHousePaused(request, false);
  }
  assertClean();
});
