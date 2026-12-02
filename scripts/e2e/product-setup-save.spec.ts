import { test, expect } from "./fixtures";
import { loginProducer, monitor, producerUrl } from "./helpers";

// DEV-543: the setup screen is the only way into a product's page now. These replace the older
// editor's save tests (that screen is gone): a saved setup comes back, a failed save keeps the input.
const sourceEnabled = process.env.SOURCE_ANALYSIS_ENABLED === "true";

async function newSetup(page: import("@playwright/test").Page) {
  await loginProducer(page, "강영수");
  await page.goto(`${producerUrl}/products/new`);
  await expect(page).toHaveURL(/product-setup\?id=/);
  await expect(page.getByLabel("어떤 상품인가요? *", { exact: true })).toBeVisible();
  return new URL(page.url()).searchParams.get("id")!;
}

test("AC-SRC-11 DEV-543: 임시 저장 keeps the typed setup after reloading", async ({ page }) => {
  test.skip(!sourceEnabled, "Requires explicitly enabled local source API");
  test.setTimeout(90000);
  const clean = monitor(page);
  const pid = await newSetup(page);
  await page.getByLabel("어떤 상품인가요? *", { exact: true }).fill("한라봉");
  await page.getByLabel("원산지 (선택)", { exact: true }).fill("제주 서귀포");
  await page.getByLabel("판매할 총 물량 *", { exact: true }).fill("150");
  await page.getByRole("button", { name: "임시 저장", exact: true }).click();
  await expect(page.getByText("자료와 판매 설정을 비공개로 저장했어요.", { exact: true })).toBeVisible();
  await page.goto(`${producerUrl}/product-setup?id=${pid}`);
  await expect(page.getByLabel("어떤 상품인가요? *", { exact: true })).toHaveValue("한라봉");
  await expect(page.getByLabel("원산지 (선택)", { exact: true })).toHaveValue("제주 서귀포");
  await expect(page.getByLabel("판매할 총 물량 *", { exact: true })).toHaveValue("150");
  clean();
});

test("AC-SRC-11 DEV-543: a failed 임시 저장 shows the error and keeps the typed setup", async ({ page }) => {
  test.skip(!sourceEnabled, "Requires explicitly enabled local source API");
  test.setTimeout(90000);
  // the stubbed save fails on purpose (4xx: the monitor counts every 5xx as a failure)
  const clean = monitor(page, [/status of 409/]);
  const pid = await newSetup(page);
  await page.getByLabel("어떤 상품인가요? *", { exact: true }).fill("천혜향");
  await page.getByLabel("판매할 총 물량 *", { exact: true }).fill("80");
  await page.route(`**/api/source-analysis/product-workspaces/${pid}/setup`, (route) =>
    route.fulfill({ status: 409, json: { code: "CONFLICT", message: "저장하지 못했어요(테스트)", details: { reason: "TEST" } } }),
  );
  try {
    await page.getByRole("button", { name: "임시 저장", exact: true }).click();
    await expect(page.getByText("저장하지 못했어요(테스트)")).toBeVisible();
    await expect(page).toHaveURL(/product-setup/);
    await expect(page.getByLabel("어떤 상품인가요? *", { exact: true })).toHaveValue("천혜향");
    await expect(page.getByLabel("판매할 총 물량 *", { exact: true })).toHaveValue("80");
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
  }
  // after the failure the same button saves for real
  await page.getByRole("button", { name: "임시 저장", exact: true }).click();
  await expect(page.getByText("자료와 판매 설정을 비공개로 저장했어요.", { exact: true })).toBeVisible();
  clean();
});
