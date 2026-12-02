// DEV-224 (ia.md 4장 뒤로 규칙·탭 첫 화면, 5장 없는 농가, screens.md 3장): 하위 화면의 헤더 뒤로와 하단 탭.
// - b1 탭을 누르면 언제나 그 탭의 첫 화면(HE-01 채팅 탭, HE-X3 내 주문 탭)
// - a1 상품·농가 정보·주문 상세에서 연 1:1 방의 뒤로는 연 화면
// - c1 주소로 바로 열기·새로고침 뒤 헤더 뒤로는 부모 화면(HE-X1 제자리 5곳 포함)
// - d1 없는 농가 링크는 '찾을 수 없는 농가예요'와 '농가 둘러보기'
// 실서버(FastAPI + 두 앱) 대상. 시드 김민지(강씨네 귤밭 팔로워, 주문 o-11)·강영수(p-house).
import { expect, test } from "./fixtures";
import type { Page } from "./fixtures";

import { consumerUrl, loginConsumer, loginProducer, monitor, producerUrl } from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });

async function tab(page: Page, label: string) {
  await page.getByRole("tab", { name: new RegExp(`^${label}(,|$)`) }).click();
}
// 헤더 뒤로(입력 화면은 '닫기')
const backButton = (page: Page) => page.getByRole("button", { name: /^(뒤로|닫기)$/ }).first();
const back = (page: Page) => backButton(page).click();
const path = (page: Page) => {
  const u = new URL(page.url());
  return u.pathname + u.search;
};

test("DEV-224 HE-01: a room opened from a product goes back to it, and the chat tab opens the list", async ({ page }) => {
  const assertClean = monitor(page);
  await loginConsumer(page);
  await page.goto(`${consumerUrl}/products/p-house`);
  await page.getByRole("button", { name: "채팅", exact: true }).click();
  await expect(page).toHaveURL(/\/chats\/f-kang\?.*productId=p-house/);
  await back(page);
  await expect(page).toHaveURL(/\/products\/p-house$/);
  // DEV-340 / FEAT-12 HE-01: chat Back consumes history instead of adding
  // another product visit. A second Back must leave the product, never reopen chat.
  await back(page);
  await expect(page).toHaveURL(/\/(?:farms\/f-kang)?$/);
  // Direct product entry falls back to its farm; test the tab-root action
  // from a fresh home visit because farm rooms deliberately hide the tabs.
  await page.goto(consumerUrl);
  await tab(page, "채팅");
  await expect(page).toHaveURL(/\/chats$/);
  // 채팅 탭 안에서 연 방의 뒤로는 목록
  await page.goto(`${consumerUrl}/chats?view=private`);
  await page.getByText("강씨네 귤밭").first().click();
  await expect(page).toHaveURL(/\/chats\/f-kang$/);
  await back(page);
  await expect(page).toHaveURL(/\/chats(\?view=private)?$/);
  assertClean();
});

test("DEV-224 a1: rooms opened from farm info and order detail go back there", async ({ page }) => {
  const assertClean = monitor(page);
  await loginConsumer(page);
  await page.goto(`${consumerUrl}/farms/f-kang/info`);
  await page.getByRole("button", { name: "1:1 채팅" }).click();
  await expect(page).toHaveURL(/\/chats\/f-kang\?.*from=info/);
  await back(page);
  await expect(page).toHaveURL(/\/farms\/f-kang\/info$/);
  // 주문 상세에서 연 방(주소로 열어 탭 기록이 없어도 그 주문으로)
  // o-11 is Minji's paid f-halla order. The legacy route now validates this pair.
  await page.goto(`${consumerUrl}/chats/f-halla?from=order&fromOrder=o-11`);
  await expect(page.getByRole("textbox", { name: "메시지", exact: true })).toBeEditable();
  await back(page);
  await expect(page).toHaveURL(/\/orders\/o-11$/);
  assertClean();
});

test("DEV-224 HE-X3: after order done → home, the orders tab opens the order list", async ({ page }) => {
  const assertClean = monitor(page);
  await loginConsumer(page);
  await page.goto(`${consumerUrl}/orders/o-11/done`);
  await page.getByRole("button", { name: "홈으로" }).click();
  await expect(page).toHaveURL(/\/$/);
  await tab(page, "내 주문");
  await expect(page).toHaveURL(/\/orders(\?filter=[a-z_]+)?$/);
  assertClean();
});

const CONSUMER_DIRECT: [string, RegExp][] = [
  ["/checkout/p-house/pay?orderId=o-11&optionId=opt-5&quantity=1", /^\/orders\/o-11$/], // HE-X1
  ["/orders/o-11/inquiry", /^\/orders\/o-11$/], // HE-X1
  ["/orders/o-11", /^\/orders(\?.*)?$/],
  ["/checkout/p-house?optionId=opt-5&quantity=1", /^\/products\/p-house$/],
  ["/products/p-house", /^\/farms\/f-kang$/],
  ["/farms/f-kang/info", /^\/farms\/f-kang$/],
  ["/chats/f-kang", /^\/chats$/], // 채팅 탭은 1:1만(DEV-518)
  ["/me/addresses/edit", /^\/me\/addresses$/],
];

test("DEV-224 c1: consumer screens opened directly go back to their parent", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await loginConsumer(page);
  for (const [url, want] of CONSUMER_DIRECT) {
    const p = await ctx.newPage();
    await p.goto(`${consumerUrl}${url}`);
    await expect(backButton(p)).toBeVisible();
    await back(p);
    await expect.poll(() => path(p), { message: url }).toMatch(want);
    await p.close();
  }
  await ctx.close();
});

const PRODUCER_DIRECT = [
  "/products/p-house/sell", // HE-X1
  "/products/p-house/stages", // HE-X1
  "/products/source-analysis?composer=1", // HE-X1 판매페이지 만들기
  "/products/p-house/edit",
];

test("DEV-224 c1: producer product sub-screens opened directly go back to the product list", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await loginProducer(page, "강영수");
  for (const url of PRODUCER_DIRECT) {
    const p = await ctx.newPage();
    await p.goto(`${producerUrl}${url}`);
    await expect(backButton(p)).toBeVisible();
    await back(p);
    await expect.poll(() => path(p), { message: url }).toMatch(/^\/products(\?.*)?$/);
    await p.close();
  }
  await ctx.close();
});

// DEV-513 (FEAT-10 AC-10-10): 알파 T4는 주문 상세에서 뒤로를 누르자 앱이 닫혔다. 앞 화면 기록이 없을 때(주소·알림으로 열기,
// 주문 완료의 '주문 상세 보기'는 replace) 뒤로는 주문 내역이다. 웹은 헤더 뒤로로 본다. Android 하드웨어 뒤로는
// 같은 처리 함수를 Mock 테스트(test-back-rules.mjs)가 본다. 환영·로그인 화면은 나오지 않는다(DEV-528 규칙).
test("AC-10-10: order detail with no history goes back to the order list", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const assertClean = monitor(page);
  await loginConsumer(page);
  // 주소로 바로 연 주문 상세(새 탭이라 앞 기록 없음)
  const direct = await ctx.newPage();
  await direct.goto(`${consumerUrl}/orders/o-11`);
  await expect(direct.getByText("주문 상세", { exact: true })).toBeVisible();
  await back(direct);
  await expect.poll(() => path(direct)).toMatch(/^\/orders(\?filter=[a-z_]+)?$/);
  await expect(direct).not.toHaveURL(/\/(welcome|login)/);
  await direct.close();
  // 주문 완료 → '주문 상세 보기'(replace) → 뒤로
  await page.goto(`${consumerUrl}/orders/o-11/done`);
  await page.getByRole("button", { name: /^주문 상세( 보기)?$/ }).click();
  await expect(page).toHaveURL(/\/orders\/o-11$/);
  await back(page);
  await expect.poll(() => path(page)).toMatch(/^\/orders(\?filter=[a-z_]+)?$/);
  await expect(page).not.toHaveURL(/\/(welcome|login)/);
  assertClean();
  await ctx.close();
});

// DEV-513 (FEAT-10 AC-10-10, PM 12/03 (a)): 결제 흐름 뒤 탭 기록에는 상품만 남는다. 주문 완료 → ‘주문 상세 보기’ → 헤더 뒤로 = 상품,
// 상품 → 농가는 다른 탭으로 replace라 상품이 탭 기록에서 빠져야 한다. 안 빠지면 농가의 뒤로가 상품으로 돌아와 둘 사이를 돈다.
test("AC-10-10: header Back after payment, and from a product at the bottom of tab history goes farm → home without looping", async ({ page }) => {
  test.setTimeout(120_000);
  const assertClean = monitor(page);
  await loginConsumer(page);
  await page.goto(`${consumerUrl}/products/p-house`);
  await page.getByRole("button", { name: "예약하기" }).click();
  const addresses = page.waitForResponse(
    (r) => r.url().endsWith("/api/auth/me/addresses") && r.request().method() === "GET",
  );
  await page.getByRole("button", { name: "주문서로" }).click();
  if ((await (await addresses).json()).length === 0) {
    await page.getByRole("button", { name: "받는 사람과 주소 입력" }).click();
    await page.getByLabel("받는 사람").fill("DEV513 구매자");
    await page.getByLabel("연락처").fill("010-1234-5678");
    await page.getByLabel("우편번호", { exact: true }).fill("63584");
    await page.getByRole("textbox", { name: "주소", exact: true }).fill("제주특별자치도 서귀포시 통합로 25");
    await page.getByLabel("상세 주소").fill("통합동 101호");
    await page.getByRole("button", { name: "이 주소로 받기" }).click();
  }
  await page.getByRole("checkbox", { name: "모두 동의해요" }).click();
  await page.getByRole("button", { name: /^[\d,]+원 예약하기$/ }).click();
  await expect(page).toHaveURL(/\/pay/);
  await page.getByRole("button", { name: "입금을 마쳤어요" }).click();
  await expect(page).toHaveURL(/\/orders\/[^/]+\/done$/);
  await page.getByRole("button", { name: "주문 상세 보기" }).click();
  await expect(page).toHaveURL(/\/orders\/[^/]+$/);
  // 웹은 주소로 연 상품이 앱 안 이전 화면으로 남지 않아 주문 내역으로 간다(Android 앱은 상품으로 간다, 에뮬레이터)
  await back(page);
  await expect.poll(() => path(page)).toMatch(/^\/orders(\?filter=[a-z_]+)?$/);
  // 상품이 탭 기록 바닥인 상태(주소로 열기)에서 헤더 뒤로 두 번: 농가 → 홈. 상품으로 되돌아와 돌지 않는다
  await page.goto(`${consumerUrl}/products/p-house`);
  await back(page);
  await expect.poll(() => path(page)).toMatch(/^\/farms\/[^/]+$/);
  await back(page);
  await expect.poll(() => path(page)).toBe("/");
  await expect(page).not.toHaveURL(/\/(welcome|login)/);
  assertClean();
});

test("DEV-224 d1: a link to a farm that does not exist shows the not-found screen", async ({ page }) => {
  const assertClean = monitor(page, [/404/, /Failed to load resource/]);
  await page.goto(`${consumerUrl}/farms/f-nope`);
  await expect(page.getByText("찾을 수 없는 농가예요")).toBeVisible();
  await expect(page.getByText("링크가 바뀌었거나 지금은 활동하지 않는 농가예요.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^팔로우/ })).toHaveCount(0);
  await expect(page.getByText("소식방", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "농가 둘러보기" }).click();
  await expect(page).toHaveURL(/\/farms$/);
  assertClean();
});


test("DEV-340 HE-01: repeated product → chat → Back twice returns home", async ({ page }) => {
  const assertClean = monitor(page);
  await loginConsumer(page);
  for (let visit = 0; visit < 2; visit++) {
    await page.getByRole("link", { name: "하우스 감귤 5kg / 10kg 상품 상세", exact: true }).click();
    await expect(page).toHaveURL(/\/products\/p-house$/);
    await page.getByRole("button", { name: "채팅", exact: true }).click();
    await expect(page).toHaveURL(/\/chats\/f-kang\?.*productId=p-house/);
    await back(page);
    await expect(page).toHaveURL(/\/products\/p-house$/);
    await back(page);
    await expect(page).toHaveURL(new RegExp(`${consumerUrl}/$`));
  }
  assertClean();
});
