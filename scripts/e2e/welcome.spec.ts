// DEV-525 환영 화면(/welcome). 다른 스펙은 playwright.config의 storageState로 ‘봄’ 표시를 넣고 시작하므로 여기서는 비운다.
// 실서버(FastAPI + 소비자 앱) 대상. 시드 농가 f-kang.
import { expect, test } from "./fixtures";

import { consumerUrl, loginConsumer, monitor } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } });

const headline = (page: import("./fixtures").Page) =>
  page.getByRole("heading", { name: /누가 키웠는지 아는/ });

test("AC-01-39: first visit to home opens the welcome screen without tabs; browsing is remembered", async ({ page }) => {
  const assertClean = monitor(page);
  await page.goto(consumerUrl);
  await expect(page).toHaveURL(`${consumerUrl}/welcome`);
  await expect(headline(page)).toBeVisible();
  await expect(page.getByText("농부님의 팬이 되고")).toBeVisible();
  await expect(page.getByRole("button", { name: "카카오로 시작하기" })).toBeVisible();
  // 탭 밖 화면이라 하단 탭이 없다
  await expect(page.getByText("내 주문", { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "먼저 둘러볼게요" }).click();
  await expect(page).toHaveURL(`${consumerUrl}/`);
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
  await expect(page.getByText("내 주문", { exact: true }).last()).toBeVisible();

  // 다시 열어도 환영 화면으로 가지 않는다
  await page.goto(consumerUrl);
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
  await expect(page).toHaveURL(`${consumerUrl}/`);
  assertClean();
});

test("AC-01-39: farm links open directly, without the welcome screen", async ({ page }) => {
  const assertClean = monitor(page);
  await page.goto(`${consumerUrl}/farms/f-kang`);
  await expect(page.getByRole("button", { name: "강씨네 귤밭 농가 보기" })).toBeVisible();
  await expect(page).toHaveURL(/\/farms\/f-kang$/);
  await expect(headline(page)).toHaveCount(0);
  assertClean();
});

test("AC-01-39: '아이디로 로그인' opens the login screen with the ID form", async ({ page }) => {
  const assertClean = monitor(page);
  await page.goto(`${consumerUrl}/welcome`);
  await page.getByRole("link", { name: "아이디로 로그인" }).click();
  await expect(page).toHaveURL(/\/login\?.*id=1/);
  assertClean();
});

test("AC-01-40: after logging in, home never redirects; opening /welcome goes home; logout returns to welcome", async ({ page }) => {
  const assertClean = monitor(page);
  await loginConsumer(page);
  await page.goto(consumerUrl);
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
  await page.goto(`${consumerUrl}/welcome`);
  await expect(page).toHaveURL(`${consumerUrl}/`);

  await page.getByText("내 정보", { exact: true }).last().click();
  await page.getByText("로그아웃", { exact: true }).click();
  await expect(page).toHaveURL(`${consumerUrl}/welcome`);
  await expect(headline(page)).toBeVisible();
  assertClean();
});
