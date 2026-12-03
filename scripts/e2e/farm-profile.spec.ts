// DEV-534: 농가 정보 시안 A(12/02 승인) — 사진 머리·숫자 띠·농가 소개·예약 가능 상품만 가로 카드·지금은 예약할 수 없어요·우리 밭 이야기.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { expect, test } from "./fixtures";
import { apiLogin, apiUrl, consumerUrl, loginConsumer } from "./helpers";

function restoreLocalSeed() {
  const url = process.env.DATABASE_URL;
  if (!url || !/@(?:127\.0\.0\.1|localhost):/.test(url)) {
    throw new Error("Farm profile browser fixtures require an explicitly local DATABASE_URL");
  }
  execFileSync(path.resolve("server/.venv/bin/python"), ["-c", `
from app.core.db import get_sessionmaker
from app.core import seed
with get_sessionmaker()() as db, db.begin():
    seed.clear(db)
    seed.seed(db)
`], { cwd: path.resolve("server"), env: process.env });
}

test.beforeEach(restoreLocalSeed);
test.afterAll(restoreLocalSeed);

type Card = { productId: string; name: string; availability: string; soldOut: boolean };

test("DEV-534: profile shows who, numbers, intro, reservable products, closed products and the farmer's story", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const farm = await (await request.get(`${apiUrl}/api/farms/f-kang`)).json();
  const open = (farm.products as Card[]).filter((p) => p.availability === "AVAILABLE" && !p.soldOut);
  const closed = (farm.products as Card[]).filter((p) => !open.includes(p));

  await loginConsumer(page);
  await page.goto(`${consumerUrl}/farms/f-kang/info`);
  await expect(page.getByTestId("farm-hero")).toContainText(farm.name);
  await expect(page.getByTestId("farm-hero")).toContainText(farm.region);
  await expect(page.getByLabel(`팬 ${farm.followerCount.toLocaleString("ko-KR")}명`)).toBeVisible();
  await expect(page.getByLabel(`예약 가능 ${open.length}개`)).toBeVisible();
  await expect(page.getByTestId("farm-temperature")).toContainText("°C");
  await expect(page.getByTestId("farm-intro")).toContainText(farm.intro);
  // 이야기가 없는 농가에는 '더 보기' 줄이 없다
  await expect(page.getByTestId("farm-story-link")).toHaveCount(0);

  // 예약 가능 상품만 가로 카드, 나머지는 지금은 예약할 수 없어요
  for (const p of open) await expect(page.getByTestId("farm-products-open")).toContainText(p.name);
  for (const p of closed) {
    await expect(page.getByTestId("farm-products-closed")).toContainText(p.name);
    await expect(page.getByTestId("farm-products-open")).not.toContainText(p.name);
  }
  if (!closed.length) await expect(page.getByTestId("farm-products-closed")).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("farm-profile-top.png") });

  // 농가가 상세 페이지를 쓰면 '우리 밭 이야기 · 더 보기'가 생기고 새 화면에서 읽는다
  const kang = { Authorization: `Bearer ${await apiLogin(request, "u-kang", "producer")}` };
  const saved = await request.patch(`${apiUrl}/api/farms/me`, {
    headers: kang,
    data: { detailContent: { blocks: [{ id: "s1", type: "text", title: "3대째 지켜 온 효돈 하우스", body: "하우스 안은 낮 25도를 넘지 않게 맞춰 천천히 익혀요." }] } },
  });
  expect(saved.ok(), await saved.text()).toBeTruthy();
  await page.reload();
  await page.getByTestId("farm-story-link").click();
  await expect(page).toHaveURL(/\/farms\/f-kang\/story$/);
  await expect(page.getByTestId("farm-story")).toContainText("3대째 지켜 온 효돈 하우스");
  await page.screenshot({ path: test.info().outputPath("farm-story.png") });
  await page.getByRole("button", { name: "뒤로" }).first().click();
  await expect(page).toHaveURL(/\/farms\/f-kang\/info$/);
});

test("DEV-534: logged-out visitors see the profile without a fan card and the report link opens the login sheet", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${consumerUrl}/farms/f-kang/info`);
  await expect(page.getByTestId("farm-hero")).toBeVisible();
  await expect(page.getByTestId("fan-card")).toHaveCount(0);
  await page.getByRole("button", { name: "농가 신고", exact: true }).click();
  await expect(page.getByText("로그인하고 신고해요")).toBeVisible();
});

test("DEV-561: '예약 가능' label, follow sheet wording, and only the report link at the bottom", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginConsumer(page);
  // 김민지는 f-namwon(승인된 농가)을 팔로우하지 않는다(시드) → 1:1 채팅은 팔로우 확인 시트를 먼저 띄운다
  await page.goto(`${consumerUrl}/farms/f-namwon/info`);
  await expect(page.getByTestId("farm-hero")).toBeVisible();
  await expect(page.getByLabel(/^예약 가능 \d+개$/)).toBeVisible();
  await expect(page.getByLabel(/^예약 중 /)).toHaveCount(0);
  // 아래 작은 링크는 신고만. 소식방·공유는 위 버튼(소식방 버튼, 머리 공유 아이콘)으로
  await expect(page.getByRole("button", { name: "소식방으로" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "농가 링크 공유" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "농가 신고", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "1:1 채팅", exact: true }).click();
  await expect(page.getByText("팔로우하면 소식을 받고 1:1 채팅도 할 수 있어요.")).toBeVisible();
  await expect(page.getByRole("button", { name: "팔로우하고 채팅하기" })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("farm-follow-sheet.png") });
  await page.getByRole("button", { name: "닫기" }).click();
  await expect(page.getByRole("button", { name: "팔로우하고 채팅하기" })).toHaveCount(0);
});
