import { test, expect } from "./fixtures";
import { loginProducer, producerUrl } from "./helpers";

// DEV-361 PR C: the 2-tab workspace screen is gone; `/products/source-analysis?batchId=` always opens the composer.
// The first test now checks the same compact attachment tiles and live analysis states in the composer's AI sheet.
test("AC-SRC-1 DEV-361: New Product opens uploads linked to a new private product", async ({
  page,
}) => {
  await loginProducer(page, "강영수");
  let creates = 0;
  let productId = "";
  await page.route(
    "**/api/source-analysis/product-workspaces",
    async (route) => {
      // Only creations count: the setup page itself reopens the product it was given (productId).
      if (route.request().method() !== "POST" || route.request().postDataJSON()?.productId) return route.continue();
      creates++;
      const response = await route.fetch();
      productId = (await response.json()).productId;
      await route.fulfill({ response });
    },
  );
  await page.goto(`${producerUrl}/products`);
  await page.getByRole("button", { name: "새 상품", exact: true }).click();
  // DEV-452 (PM 11/26): '새 상품' creates one private product and opens its combined setup page.
  await expect(page).toHaveURL(/product-setup\?id=/);
  await expect.poll(() => productId).toBeTruthy();
  expect(new URL(page.url()).searchParams.get("id")).toBe(productId);
  await expect(
    page.getByText("상세를 만들 상품 선택 (최대 10개)", { exact: true }),
  ).toHaveCount(0);
  expect(creates).toBe(1);
});

test("AC-SRC-1: workspace retry reuses the new product and idempotency key", async ({
  page,
}) => {
  await loginProducer(page, "강영수");
  let creates = 0;
  let batches = 0;
  let firstProductId = "";
  const keys: string[] = [];
  await page.route(
    "**/api/source-analysis/product-workspaces",
    async (route) => {
      // Only creations count: the setup page itself reopens the product it was given (productId).
      if (route.request().method() !== "POST" || route.request().postDataJSON()?.productId) return route.continue();
      batches++;
      keys.push(route.request().headers()["idempotency-key"]);
      // Lose the response after the server commits; retry must return the same product.
      const response = await route.fetch();
      const body = await response.json();
      if (batches === 1) {
        creates++;
        firstProductId = body.productId;
        return route.fulfill({
          status: 503,
          json: { code: "UNAVAILABLE", message: "fixture" },
        });
      }
      expect(body.productId).toBe(firstProductId);
      return route.fulfill({ response });
    },
  );
  await page.goto(`${producerUrl}/products/new`);
  await page
    .getByRole("button", { name: "자료 작업 다시 열기", exact: true })
    .click();
  // DEV-452: the retried workspace opens the combined setup page of that same product.
  await expect(page).toHaveURL(new RegExp(`product-setup\\?id=${firstProductId}`));
  expect(creates).toBe(1);
  expect(batches).toBe(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
});
