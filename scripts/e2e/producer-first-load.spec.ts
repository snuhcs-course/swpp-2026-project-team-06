// DEV-578: 생산자 앱을 다시 열 때(웹은 새로고침) 마지막으로 확인한 사용자로 탭을 바로 그리고 `GET /api/auth/me`는 뒤에서
// 다시 확인한다. 확인이 401이면 로그아웃해 로그인 화면으로 간다. 현황 첫 화면은 같은 주소를 한 번씩만 읽고, 주문 목록은
// 2초마다 다시 읽지 않는다. 실서버 스택(scripts/run-integration.mjs)에서 돈다. auth/me 가로채기는 주소 끝만 본다.
// DEV-579: 채팅 탭 배지는 목록(producer/chats) 대신 합계(producer/chats/summary)를 읽고, 배지 수는 목록 모든 페이지 합과 같다.
import { expect, test, type Page, type Request } from "@playwright/test";

import { apiLogin, apiUrl, loginProducer, monitor, producerUrl } from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });

const LAST_USER = "farmclub-producer:last-user";
const tab = (page: Page, id: string) => page.locator(`[data-testid="${id}"]:visible`).last();
const spinner = (page: Page) => page.getByLabel("화면을 준비하고 있어요");

async function loginAndRemember(page: Page) {
  await loginProducer(page, "강영수");
  await expect(tab(page, "tab-index")).toBeVisible();
  // 첫 확인이 끝나 마지막 사용자가 저장될 때까지
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), LAST_USER)).not.toBeNull();
}

/** 다음 `GET /api/auth/me` 하나를 release()까지 붙잡는다. answer가 있으면 그 답(401 등)을 준다 */
async function holdNextMe(page: Page, answer?: { status: number; body: unknown }) {
  let held = false;
  let pending = true;
  let release!: () => void;
  const released = new Promise<void>((r) => (release = r));
  await page.route(/\/api\/auth\/me(\?|$)/, async (route) => {
    if (held || route.request().method() !== "GET") return route.fallback();
    held = true;
    await released;
    pending = false;
    if (answer)
      await route.fulfill({
        status: answer.status,
        contentType: "application/json",
        body: JSON.stringify(answer.body),
        headers: { "access-control-allow-origin": producerUrl, "access-control-allow-credentials": "true" },
      });
    else await route.fallback();
  });
  return { pending: () => pending, release };
}

test("DEV_578 producer: with a remembered user the tabs render before auth/me answers, and a 401 afterwards logs out", async ({ page }) => {
  await loginAndRemember(page);
  const me = await holdNextMe(page, {
    status: 401,
    body: { code: "UNAUTHORIZED", message: "로그인이 필요해요", details: {} },
  });
  await page.reload();

  await expect(tab(page, "tab-index")).toBeVisible();
  await expect(spinner(page)).toHaveCount(0);
  expect(me.pending(), "auth/me must still be on hold while the tabs are shown").toBe(true);

  me.release();
  await expect(page).toHaveURL(/\/login/);
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), LAST_USER)).toBeNull();
});

test("DEV_578 producer: first launch without a remembered user still waits for auth/me (loading indicator, no tabs)", async ({ page }) => {
  await loginAndRemember(page);
  await page.evaluate((k) => localStorage.removeItem(k), LAST_USER);
  const me = await holdNextMe(page);
  await page.reload();

  await expect(spinner(page)).toBeVisible();
  await expect(tab(page, "tab-index")).toHaveCount(0);
  expect(me.pending()).toBe(true);

  me.release();
  await expect(tab(page, "tab-index")).toBeVisible();
  await expect(spinner(page)).toHaveCount(0);
});

/** 이 테스트가 세는 주소(GET만, 사전 확인 OPTIONS 제외) */
const COUNTED: [string, RegExp][] = [
  ["auth/me", /\/api\/auth\/me$/],
  ["orders/producer/dashboard", /\/api\/orders\/producer\/dashboard$/],
  ["farms/me", /\/api\/farms\/me$/],
  ["products/mine", /\/api\/products\/mine$/],
  ["orders/producer", /\/api\/orders\/producer$/],
  ["messaging/producer/chats", /\/api\/messaging\/producer\/chats$/],
  ["messaging/producer/chats/summary", /\/api\/messaging\/producer\/chats\/summary$/],
];
/** 현황 첫 화면에서 주소마다 기대하는 수. 배지는 목록을 읽지 않고 합계만 읽는다(DEV-579) */
const FIRST_LOAD: Record<string, number> = {
  ...Object.fromEntries(COUNTED.map(([name]) => [name, 1])),
  "messaging/producer/chats": 0,
};

function countRequests(page: Page) {
  const counts: Record<string, number> = Object.fromEntries(COUNTED.map(([name]) => [name, 0]));
  page.on("request", (request: Request) => {
    if (request.method() !== "GET") return;
    const path = new URL(request.url()).pathname;
    for (const [name, pattern] of COUNTED) if (pattern.test(path)) counts[name] += 1;
  });
  return counts;
}

test("DEV_578 producer: opening the home tab reads each endpoint once; later focus refreshes; no 2-second order polling", async ({ page }, testInfo) => {
  const assertClean = monitor(page);
  await loginAndRemember(page);

  const counts = countRequests(page);
  await page.reload();
  await expect(tab(page, "tab-index")).toBeVisible();
  // 주문 목록 첫 조회가 끝날 때까지, 그리고 예전 2초 간격이면 두세 번 더 읽었을 시간(주문 목록 새 간격 8초보다 짧게)
  await expect.poll(() => counts["orders/producer"]).toBeGreaterThan(0);
  await page.waitForTimeout(4_000);
  await testInfo.attach("home-first-load-counts.json", { body: JSON.stringify(counts, null, 2), contentType: "application/json" });
  console.log(`DEV-578 home first load: ${JSON.stringify(counts)}`);
  for (const [name] of COUNTED) expect(counts[name], `${name} on first load`).toBe(FIRST_LOAD[name]);

  // 다른 탭에 갔다가 돌아오면 현황은 다시 읽는다(첫 포커스만 건너뜀). 화면을 옮겨도 배지는 다시 읽지 않는다
  await tab(page, "tab-products").click();
  await expect(page).toHaveURL(/\/products/);
  await tab(page, "tab-index").click();
  await expect.poll(() => counts["orders/producer/dashboard"]).toBe(2);
  await expect.poll(() => counts["farms/me"]).toBe(2);
  expect(counts["auth/me"]).toBe(1);
  expect(counts["messaging/producer/chats/summary"], "badge does not reload on navigation").toBe(1);
  expect(counts["messaging/producer/chats"], "badge never pages through the chat list").toBe(0);
  assertClean();
});

test("DEV_579 producer: the chat tab badge shows unread + AI check requests summed over every chat list page", async ({ page, request }) => {
  const assertClean = monitor(page);
  const token = await apiLogin(request, "u-kang", "producer");
  const auth = { Authorization: `Bearer ${token}` };
  // 예전 배지 계산: 목록을 모든 페이지 받아 안 읽음 + 확인 요청을 더한다(limit=1로 페이지를 나눔)
  let expected = 0;
  let cursor: string | undefined;
  do {
    const query = `limit=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    const response = await request.get(`${apiUrl}/api/messaging/producer/chats?${query}`, { headers: auth });
    expect(response.ok()).toBeTruthy();
    const body = (await response.json()) as {
      items: { unreadCount: number; aiCheckRequests?: number }[];
      nextCursor?: string | null;
    };
    for (const item of body.items) expected += item.unreadCount + (item.aiCheckRequests ?? 0);
    cursor = body.nextCursor ?? undefined;
  } while (cursor);
  expect(expected, "seed has something to show on the badge").toBeGreaterThan(0);

  const counts = countRequests(page);
  const summary = page.waitForResponse((r) => /\/api\/messaging\/producer\/chats\/summary$/.test(new URL(r.url()).pathname));
  await loginProducer(page, "강영수");
  await expect(tab(page, "tab-index")).toBeVisible();
  const body = (await (await summary).json()) as { unreadCount: number; aiCheckRequests: number };
  expect(body.unreadCount + body.aiCheckRequests).toBe(expected);
  // 탭 바 배지(접근성 이름 '채팅, 안 읽음 N')가 같은 수를 보인다
  await expect(tab(page, "tab-chats")).toHaveAttribute("aria-label", `채팅, 안 읽음 ${expected}`);
  expect(counts["messaging/producer/chats"], "badge does not read the chat list").toBe(0);
  assertClean();
});
