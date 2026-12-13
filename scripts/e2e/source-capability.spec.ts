import { expect, test } from "./fixtures";
import { loginProducer, monitor, producerUrl } from "./helpers";

test.skip(process.env.SOURCE_ANALYSIS_ENABLED !== "true");
const statusUrl = "**/api/source-analysis/product-workspaces/page-status";
const configUrl = "**/api/source-analysis/config";
const marker = { productId: "p-house", batchId: "capability-test", nameHint: "하우스 감귤",
  state: "READY", toCheck: 2 };

test("AC-SRC-11: disabled capability keeps the list and manual creation usable without polling workspaces", async ({ page }) => {
  const clean = monitor(page);
  let configs = 0, reads = 0;
  await page.route(configUrl, async (route) => {
    configs++; await route.fulfill({ json: { enabled: false } });
  });
  await page.route(statusUrl, async (route) => { reads++; await route.fulfill({ json: { items: [marker] } }); });
  await loginProducer(page, "강영수");
  await page.goto(`${producerUrl}/products`);
  await expect(page.getByRole("button", { name: /하우스 감귤 5kg.*상품 수정/ })).toBeVisible();
  await expect.poll(() => configs).toBeGreaterThan(0);
  // Wait for a second real polling cycle to guard against a deferred unconditional probe.
  const initial = configs;
  await expect.poll(() => configs, { timeout: 10_000 }).toBeGreaterThan(initial);
  expect(reads).toBe(0);
  await page.getByRole("button", { name: "새 상품", exact: true }).click();
  await expect(page).toHaveURL(/\/products\/manual/);
  expect(reads).toBe(0);
  clean();
});

test("AC-SRC-11: enabled markers survive, then disabling clears them without another workspace request", async ({ page }) => {
  const clean = monitor(page);
  let enabled = true, configs = 0, reads = 0;
  await page.route(configUrl, async (route) => { configs++; await route.fulfill({ json: { enabled } }); });
  await page.route(statusUrl, async (route) => { reads++; await route.fulfill({ json: { items: [marker] } }); });
  await loginProducer(page, "강영수");
  await page.goto(`${producerUrl}/products`);
  const line = page.getByTestId("page-status-p-house");
  await expect(line).toHaveText(/페이지 완성 · 확인할 것 2/);
  const before = reads, configBefore = configs;
  enabled = false;
  await expect.poll(() => configs, { timeout: 10_000 }).toBeGreaterThan(configBefore);
  await expect(line).toHaveCount(0);
  expect(reads).toBe(before);
  enabled = true;
  await expect(line).toHaveText(/페이지 완성 · 확인할 것 2/, { timeout: 10_000 });
  expect(reads).toBeGreaterThan(before);
  clean();
});

test("AC-SRC-11: unreadable config does not probe workspaces and a later poll recovers", async ({ page }) => {
  // Malformed config is a transport failure without manufacturing a server-side 5xx.
  const clean = monitor(page);
  let failed = true, configs = 0, reads = 0;
  await page.route(configUrl, async (route) => {
    configs++; await route.fulfill(failed
      ? { contentType: "application/json", body: "invalid-json" }
      : { json: { enabled: true } });
  });
  await page.route(statusUrl, async (route) => { reads++; await route.fulfill({ json: { items: [marker] } }); });
  await loginProducer(page, "강영수");
  await page.goto(`${producerUrl}/products`);
  await expect(page.getByRole("button", { name: /하우스 감귤 5kg.*상품 수정/ })).toBeVisible();
  await expect.poll(() => configs).toBeGreaterThan(0);
  expect(reads).toBe(0);
  failed = false;
  await expect(page.getByTestId("page-status-p-house")).toBeVisible({ timeout: 10_000 });
  expect(reads).toBeGreaterThan(0);
  clean();
});
