// 홈에서 농가를 열고 뒤로 → 다른 농가를 열고 뒤로 하면 홈으로 와야 한다(ia.md 4장 뒤로 규칙).
// 예전에는 농가 화면이 따로 쌓여서 두 번째 뒤로가 첫 농가를 다시 열었다.
// 실서버(FastAPI + 소비자 앱) 대상. 시드 농가 둘러보기에 농가가 두 곳 이상 있다.
import { expect, test } from "./fixtures";
import type { Page } from "./fixtures";

import { consumerUrl, loginConsumer, monitor } from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });

const back = (page: Page) => page.getByRole("button", { name: /^(뒤로|닫기)$/ }).first().click();
const farmDots = (page: Page) => page.getByLabel("농가 둘러보기 가로 목록").getByRole("link");

test("farm info opened from home goes back home, even after another farm was opened before", async ({ page }) => {
  const assertClean = monitor(page);
  await loginConsumer(page);
  await page.goto(consumerUrl);
  await expect(farmDots(page).nth(1)).toBeVisible();

  await farmDots(page).nth(0).click();
  await expect(page).toHaveURL(/\/farms\/[^/]+\/info$/);
  const first = new URL(page.url()).pathname;
  await back(page);
  await expect(page).toHaveURL(/\/$/);

  await farmDots(page).nth(1).click();
  await expect(page).toHaveURL(/\/farms\/[^/]+\/info$/);
  expect(new URL(page.url()).pathname).not.toBe(first);
  await back(page);
  await expect(page).toHaveURL(/\/$/);
  assertClean();
});

test("a farm opened from home after a news room goes back home, not to the room", async ({ page }) => {
  const assertClean = monitor(page);
  await loginConsumer(page);
  await page.goto(consumerUrl);
  const news = page.getByLabel("농가 소식 가로 목록").getByRole("button").or(page.getByLabel("농가 소식 가로 목록").getByRole("link"));
  await news.first().click();
  await expect(page).toHaveURL(/\/farms\/[^/]+$/);
  await back(page);
  await expect(page).toHaveURL(/\/$/);

  await farmDots(page).nth(1).click();
  await expect(page).toHaveURL(/\/farms\/[^/]+\/info$/);
  await back(page);
  await expect(page).toHaveURL(/\/$/);
  assertClean();
});
