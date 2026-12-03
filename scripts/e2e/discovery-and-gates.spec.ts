import { execFileSync } from "node:child_process";
import path from "node:path";

import { expect, test } from "./fixtures";
import type { Locator } from "@playwright/test";
import type { APIRequestContext } from "./fixtures";

import {
  apiLogin,
  apiUrl,
  consumerUrl,
  loginConsumer,
  loginProducer,
  monitor,
  producerUrl,
} from "./helpers";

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

async function overlayStyle(overlay: Locator, label = "품절") {
  const text = overlay.getByText(label, { exact: true });
  return {
    scrim: await overlay.evaluate((el) => getComputedStyle(el).backgroundColor),
    fontSize: await text.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
    color: await text.evaluate((el) => getComputedStyle(el).color),
  };
}

/** DEV-541 덮개 값: #111111 60% 막 위 흰 굵은 글자(보드 표시 (가), 순백 사진에서도 대비 4.94:1) */
const DARK_SCRIM = "rgba(17, 17, 17, 0.6)";
const WHITE = "rgb(255, 255, 255)";

// DEV-327 (AC-07-3, PM 11/15): 품절 상품은 홈 '제철 상품'과 농가 목록에 남고 사진 위 '품절' 덮개로 보인다.
// DEV-541(대표 12/02): 덮개는 흰 막에서 진한 회색 막 + 흰 글자로 바뀌었다.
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
    scrim: DARK_SCRIM,
    fontSize: 20,
    color: WHITE,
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
    expect(await overlayStyle(row.getByTestId("sold-out-overlay"))).toEqual({
      scrim: DARK_SCRIM,
      fontSize: 16,
      color: WHITE,
    });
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

/** 로컬 DB에서만: 시드를 되돌리거나, 시드 위에 파이썬 몇 줄을 더 실행한다(customer-engagement와 같은 방식) */
function localSeed(extra = "") {
  const url = process.env.DATABASE_URL;
  if (!url || !/@(?:127\.0\.0\.1|localhost):/.test(url)) {
    throw new Error("DEV-541 fixtures require an explicitly local DATABASE_URL");
  }
  execFileSync(
    path.resolve("server/.venv/bin/python"),
    [
      "-c",
      `
from datetime import date
from sqlalchemy import update
from app.catalog.models import Stage
from app.core.db import get_sessionmaker
from app.core import seed
with get_sessionmaker()() as db, db.begin():
    seed.clear(db)
    seed.seed(db)
${extra}
`,
    ],
    { cwd: path.resolve("server"), env: process.env },
  );
}

/** 효돈(f-hyodon)은 12/1에 예약이 열리는 예약 시작 전, 노지(f-halla)는 9/30에 예약이 끝난 판매 완료 */
const upcomingAndEnded = `
with get_sessionmaker()() as db, db.begin():
    db.execute(update(Stage).where(Stage.product_id == "p-hyodon").values(starts_at=date(2026, 12, 1), ends_at=date(2026, 12, 31)))
    db.execute(update(Stage).where(Stage.product_id == "p-noji").values(starts_at=date(2026, 9, 1), ends_at=date(2026, 9, 30)))
`;

// DEV-541 (AC-07-3, 대표 12/02): 홈 '제철 상품'은 판매 중 → 예약 시작 전 → 품절 → 판매 완료를 모두 보이고,
// 예약 시작 전은 흰 알약 + 여는 날, 판매 완료는 진한 회색 막 + 마감일. 상세 하단은 '팔로우'/'소식방 보기'.
test.describe("AC-07-3 DEV-541: upcoming and ended products on home", () => {
  test.beforeEach(() => localSeed(upcomingAndEnded));
  test.afterAll(() => localSeed());

  test("home lists all four states in order with overlays and date lines", async ({ page, request }) => {
    const assertClean = monitor(page);
    const noji = await (await request.get(`${apiUrl}/api/products/p-noji`)).json();
    expect(noji.availability).toBe("ENDED");
    await page.goto(consumerUrl);
    const cards = page.locator('[aria-label$=" 상품 상세"]');
    await expect(page.getByRole("link", { name: "노지 감귤 10kg 상품 상세" })).toBeVisible();
    const names = await cards.evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
    expect(names).toEqual([
      "하우스 감귤 5kg / 10kg 상품 상세",
      "하우스 감귤 3kg 상품 상세",
      "레드향 3kg 상품 상세",
      "노지 감귤 10kg 상품 상세",
    ]);
    await expect(page.getByText("4개", { exact: true })).toBeVisible();

    // 예약 시작 전: 막 없이 흰 알약, 가격 자리는 여는 날, 가격 없음
    const upcoming = cards.nth(1);
    await expect(upcoming.getByTestId("not-open-badge")).toHaveText("예약 시작 전");
    await expect(upcoming.getByText("12월 1일 예약 시작")).toBeVisible();
    await expect(upcoming.getByText(/\d원/)).toHaveCount(0);
    await expect(upcoming.getByTestId("sold-out-overlay")).toHaveCount(0);

    // 판매 완료: 진한 회색 막 + '판매 완료', 가격 자리는 마감일, 예약 수(0명이면 숨김)
    const ended = cards.nth(3);
    expect(await overlayStyle(ended.getByTestId("ended-overlay"), "판매 완료")).toEqual({
      scrim: DARK_SCRIM,
      fontSize: 20,
      color: WHITE,
    });
    await expect(ended.getByText("9월 30일 예약 마감")).toBeVisible();
    await expect(ended.getByText(/\d원/)).toHaveCount(0);
    await expect(ended.getByText(/명 예약$/)).toHaveCount(noji.reservedCount > 0 ? 1 : 0);
    // 판매 중 카드에는 아무것도 얹지 않는다
    await expect(cards.first().getByTestId("not-open-badge")).toHaveCount(0);
    await expect(cards.first().getByTestId("ended-overlay")).toHaveCount(0);
    assertClean();
  });

  test("home shows 12 cards first and 12 more per tap", async ({ page }) => {
    // 상품 수가 많은 경우를 응답으로 만든다: 판매 완료 카드를 14장 더 붙여 18개
    await page.route(/\/api\/home(\?|$)/, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const ended = body.recommended.find((c: { availability: string }) => c.availability === "ENDED");
      for (let i = 0; i < 14; i += 1)
        body.recommended.push({ ...ended, productId: `p-ended-${i}`, name: `지난 감귤 ${i + 1}` });
      await route.fulfill({ response, json: body });
    });
    await page.goto(consumerUrl);
    const cards = page.locator('[aria-label$=" 상품 상세"]');
    await expect(page.getByText("18개", { exact: true })).toBeVisible();
    await expect(cards).toHaveCount(12);
    await page.getByRole("button", { name: "상품 더 보기 · 6개" }).click();
    await expect(cards).toHaveCount(18);
    await expect(page.getByRole("button", { name: /상품 더 보기/ })).toHaveCount(0);
  });

  test("detail of ended and upcoming products offers follow, then the news room", async ({ page }) => {
    const assertClean = monitor(page);
    // 판매 완료 상세: 가격·예약하기 없이 상태 제목과 마감일, 하단 주요 버튼은 '팔로우'
    await page.goto(`${consumerUrl}/products/p-noji`);
    await expect(page.getByText("판매 완료", { exact: true })).toBeVisible();
    await expect(page.getByText(/^9월 30일 예약 마감/)).toBeVisible();
    await expect(page.getByRole("button", { name: "예약하기" })).toHaveCount(0);
    await expect(page.getByText(/알려 드려요|알림을 보내/)).toHaveCount(0);
    // 더 살 수 없으니 예약 안내(받는 시기·입금·최종 출하일·취소 규정 줄)는 없고, 예약 수 줄은 남는다
    for (const guide of [/도착 예정/, "농가 계좌로 직접 입금해요", /^최종 출하일/, /^출하 전 취소 시/])
      await expect(page.getByText(guide)).toHaveCount(0);
    await expect(page.getByText(/^\d+명이 예약했어요$/)).toBeVisible();
    // 비로그인은 관문 시트
    await page.getByRole("button", { name: "팔로우", exact: true }).click();
    await expect(page.getByText("로그인하고 팔로우해요")).toBeVisible();

    // 한라네를 팔로우하지 않은 이서준: 팔로우 → 환영 시트, 다시 열면 '소식방 보기'
    await loginConsumer(page, "이서준");
    await page.goto(`${consumerUrl}/products/p-noji`);
    await page.getByRole("button", { name: "팔로우", exact: true }).click();
    await expect(page.getByTestId("follow-welcome")).toContainText("한라네 과수원");
    await page.goto(`${consumerUrl}/products/p-noji`);
    await page.getByRole("button", { name: "소식방 보기" }).click();
    await expect(page).toHaveURL(/\/farms\/f-halla$/);

    // 예약 시작 전 상세: 여는 날, 팔로우 중인 농가(효돈은 이서준이 팔로우하지 않음 → '팔로우')
    await page.goto(`${consumerUrl}/products/p-hyodon`);
    await expect(page.getByText("다음 예약은 12월 1일에 열려요.")).toBeVisible();
    // 예약 시작 전은 그대로: 입금 안내·취소 규정 줄이 남는다
    await expect(page.getByText("농가 계좌로 직접 입금해요")).toBeVisible();
    await expect(page.getByText(/^출하 전 취소 시/)).toBeVisible();
    await expect(page.getByRole("button", { name: "팔로우", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "예약하기" })).toHaveCount(0);
    assertClean();
  });
});
