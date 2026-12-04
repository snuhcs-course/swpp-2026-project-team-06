// DEV-525 환영 화면(/welcome). 다른 스펙은 playwright.config의 storageState로 e2e 건너뛰기 표시를 넣고 시작하므로 여기서는 비운다.
// 실서버(FastAPI + 소비자 앱) 대상. 시드 농가 f-kang, 상품 p-house. 로컬 실서버는 카카오 키가 없어 카카오가 꺼져 있다.
import { expect, test } from "./fixtures";
import type { Page } from "./fixtures";

import { consumerUrl, loginConsumer, monitor } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } });

const headline = (page: Page) => page.getByRole("heading", { name: /누가 키웠는지 아는/ });
const tabBar = (page: Page) => page.getByText("내 주문", { exact: true });

async function expectWelcome(page: Page) {
  await expect(page).toHaveURL(`${consumerUrl}/welcome`);
  await expect(headline(page)).toBeVisible();
  await expect(tabBar(page)).toHaveCount(0);
}

/** 저장된 토큰을 서버가 받지 않는 값으로 바꾼다(만료·위조와 같게 401) */
async function breakToken(page: Page) {
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.endsWith(":token")) localStorage.setItem(k, "expired.e2e.token");
  });
}

test("AC-01-39: first open shows the welcome screen with its content and no tabs", async ({ page }) => {
  const assertClean = monitor(page);
  await page.goto(consumerUrl);
  await expectWelcome(page);
  await expect(page.getByText("농가의 팬이 되어 크는 과정을 지켜보고,", { exact: false })).toBeVisible();
  // DEV-560: 카드마다 따로 읽히는 말(줄바꿈은 공백으로 맞춤)
  for (const card of ["좋아하는 농가의 팬 되기", "수확까지 소식 받아보기", "수확 전에 먼저 예약"])
    await expect(page.getByText(card, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "카카오로 시작하기" })).toBeVisible();
  await expect(page.getByRole("button", { name: "먼저 둘러볼게요" })).toBeVisible();
  await expect(page.getByRole("link", { name: "아이디로 로그인" })).toBeVisible();
  await expect(page.getByText("가입할 때 약관 동의를 한 번만 받아요", { exact: false })).toBeVisible();
  await expect(page.getByRole("img", { name: "Farmclub" })).toBeVisible();
  assertClean();
});

test("AC-01-39: browsing lasts for this visit — reload stays home, a new visit (new tab) shows welcome again", async ({ page, context }) => {
  const assertClean = monitor(page);
  await page.goto(consumerUrl);
  await page.getByRole("button", { name: "먼저 둘러볼게요" }).click();
  await expect(page).toHaveURL(`${consumerUrl}/`);
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
  await expect(tabBar(page).last()).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
  await expect(page).toHaveURL(`${consumerUrl}/`);

  // 같은 탭에서 앱 안 다른 화면을 오가도 다시 튕기지 않는다
  await page.getByText("발견", { exact: true }).last().click();
  await expect(page).toHaveURL(`${consumerUrl}/`);

  const second = await context.newPage();
  await second.goto(consumerUrl);
  await expectWelcome(second);
  assertClean();
});

test("AC-01-39: shared links and legal pages open directly, without the welcome screen", async ({ page }) => {
  const assertClean = monitor(page);
  await page.goto(`${consumerUrl}/farms/f-kang`);
  await expect(page.getByRole("button", { name: "강씨네 귤밭 농가 보기" })).toBeVisible();
  await expect(headline(page)).toHaveCount(0);

  await page.goto(`${consumerUrl}/products/p-house`);
  await expect(page.getByRole("button", { name: "예약하기" })).toBeVisible();
  await expect(page).toHaveURL(/\/products\/p-house$/);

  await page.goto(`${consumerUrl}/terms`);
  await expect(page).toHaveURL(/\/terms$/);
  await expect(headline(page)).toHaveCount(0);
  assertClean();
});

test("AC-01-39: '아이디로 로그인' opens the login screen with the ID form open", async ({ page }) => {
  const assertClean = monitor(page);
  await page.goto(consumerUrl);
  await page.getByRole("link", { name: "아이디로 로그인" }).click();
  await expect(page).toHaveURL(/\/login\?.*id=1/);
  await expect(page.getByLabel("아이디")).toBeVisible();
  // 닫으면 환영 화면으로 돌아온다(탭 없음)
  await page.getByRole("button", { name: "닫기" }).click();
  await expectWelcome(page);
  assertClean();
});

test("AC-01-39: Kakao off → '카카오로 시작하기' opens the ID login screen", async ({ page }) => {
  const assertClean = monitor(page);
  await page.goto(consumerUrl);
  await page.getByRole("button", { name: "카카오로 시작하기" }).click();
  await expect(page).toHaveURL(/\/login\?.*id=1/);
  await expect(page.getByLabel("아이디")).toBeVisible();
  assertClean();
});

test("AC-01-39: Kakao on → '카카오로 시작하기' goes to Kakao with our return address", async ({ page }) => {
  await page.route("**/api/auth/kakao/config", (route) =>
    route.fulfill({ json: { enabled: true, clientId: "e2e-client", redirectPath: "/auth/kakao" } }),
  );
  let authorize: URL | null = null;
  await page.route("https://kauth.kakao.com/**", (route) => {
    authorize = new URL(route.request().url());
    return route.fulfill({ status: 200, contentType: "text/html", body: "<p>kakao</p>" });
  });
  await page.goto(consumerUrl);
  await expectWelcome(page);
  await page.getByRole("button", { name: "카카오로 시작하기" }).click();
  await expect.poll(() => authorize?.pathname).toBe("/oauth/authorize");
  expect(authorize!.searchParams.get("client_id")).toBe("e2e-client");
  expect(authorize!.searchParams.get("redirect_uri")).toBe(`${consumerUrl}/auth/kakao`);
  expect(authorize!.searchParams.get("state")).toBeTruthy();
});

test("AC-01-40: logged in — home never redirects and /welcome goes home", async ({ page }) => {
  const assertClean = monitor(page);
  await loginConsumer(page);
  await page.goto(consumerUrl);
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
  await page.goto(`${consumerUrl}/welcome`);
  await expect(page).toHaveURL(`${consumerUrl}/`);
  assertClean();
});

test("AC-01-40: logout → welcome; reopening while logged out starts on welcome; browsing after logout works", async ({ page, context }) => {
  const assertClean = monitor(page);
  await page.goto(consumerUrl);
  await page.getByRole("button", { name: "먼저 둘러볼게요" }).click();
  await loginConsumer(page);
  await page.goto(`${consumerUrl}/me`);
  await page.getByText("로그아웃", { exact: true }).click();
  await expectWelcome(page);
  // 같은 탭에서 둘러봤어도 로그아웃이 지웠으므로 홈 주소를 열면 다시 환영
  await page.goto(consumerUrl);
  await expectWelcome(page);
  await page.getByRole("button", { name: "먼저 둘러볼게요" }).click();
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();

  const reopened = await context.newPage();
  await reopened.goto(consumerUrl);
  await expectWelcome(reopened);
  assertClean();
});

test("AC-01-40: a saved token that is already expired at launch lands on welcome", async ({ page }) => {
  await loginConsumer(page);
  await breakToken(page);
  await page.goto(consumerUrl);
  await expectWelcome(page);
});

test("AC-01-40: forced sign-out mid-use opens login; closing it goes to welcome", async ({ page }) => {
  await loginConsumer(page);
  await page.goto(`${consumerUrl}/`);
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
  await breakToken(page);
  // 다음 요청이 401 → 세션이 ‘로그인이 풀렸어요’ 로그인을 연다
  await page.getByText("내 주문", { exact: true }).last().click();
  await expect(page).toHaveURL(/\/login\?.*reason=signedout/);
  await expect(page.getByText("로그인이 풀렸어요")).toBeVisible();
  await page.getByRole("button", { name: "닫기" }).click();
  await expectWelcome(page);
});

test("AC-01-39: small phone (360×640) — both buttons are reachable on the first screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(consumerUrl);
  await expectWelcome(page);
  await expect(page.getByRole("button", { name: "카카오로 시작하기" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "먼저 둘러볼게요" })).toBeInViewport();
});

test("AC-01-41 DEV-531: after '먼저 둘러볼게요', Back returns to the welcome intro; Back again leaves", async ({ page }) => {
  const assertClean = monitor(page);
  await page.goto("about:blank");
  await page.goto(consumerUrl);
  await expectWelcome(page);
  await page.getByRole("button", { name: "먼저 둘러볼게요" }).click();
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(`${consumerUrl}/welcome`);
  await expect(headline(page)).toBeVisible();
  // 소개만: 닫기·로그인 화면이 아니다
  await expect(page.getByRole("button", { name: "닫기" })).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
  assertClean();
});

test("AC-01-41 DEV-531: the home header '로그인' opens the welcome intro; '먼저 둘러볼게요' goes back to the feed", async ({ page }) => {
  const assertClean = monitor(page);
  await page.goto("about:blank");
  await page.goto(consumerUrl);
  await page.getByRole("button", { name: "먼저 둘러볼게요" }).click();
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
  await page.getByRole("button", { name: "로그인 또는 가입" }).click();
  // 홈 위에 쌓여 열린다: 아래 탭 바는 남아 있지만 보이지 않는다
  await expect(page).toHaveURL(`${consumerUrl}/welcome`);
  await expect(headline(page)).toBeVisible();
  await expect(tabBar(page).last()).toBeHidden();
  // 소개만: 닫기·이어 갈 일 줄이 없다
  await expect(page.getByRole("button", { name: "닫기" })).toHaveCount(0);
  await page.getByRole("button", { name: "먼저 둘러볼게요" }).click();
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
  // 머리로 연 소개는 기록에 남지 않고, 그 아래 첫 소개로 돌아간다
  await page.goBack();
  await expect(page).toHaveURL(`${consumerUrl}/welcome`);
  assertClean();
});

test("AC-01-41 DEV-528: the header '로그인' is only shown when logged out", async ({ page }) => {
  await loginConsumer(page);
  await page.goto(consumerUrl);
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
  await expect(page.getByRole("button", { name: "로그인 또는 가입" })).toHaveCount(0);
});

test("AC-01-41 DEV-531: mid-task login is the sheet; with Kakao off its '로그인' opens the plain login page", async ({ page }) => {
  const assertClean = monitor(page);
  await page.goto(consumerUrl);
  await page.getByRole("button", { name: "먼저 둘러볼게요" }).click();
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
  // ‘전체’도 시트를 거친다(바로 로그인 화면으로 넘어가지 않음)
  await page.getByText("전체", { exact: true }).first().click();
  await expect(page.getByText("로그인이 필요해요", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(`${consumerUrl}/`);
  await page.getByRole("button", { name: "나중에" }).click();
  // 탭 관문 → 시트 ‘로그인’ → 일반 로그인 화면(환영 아님)
  await page.getByText("내 정보", { exact: true }).last().click();
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fme/);
  await expect(page.getByRole("button", { name: "김민지로 로그인" })).toBeVisible();
  await expect(headline(page)).toHaveCount(0);
  await page.getByRole("button", { name: "김민지로 로그인" }).click();
  await expect(page).toHaveURL(/\/me$/);
  assertClean();
});

test("AC-01-41 DEV-531: with Kakao on, the sheet shows '카카오로 시작하기' and '아이디로 로그인'", async ({ page }) => {
  await page.route("**/api/auth/kakao/config", (route) =>
    route.fulfill({ json: { enabled: true, clientId: "e2e-client", redirectPath: "/auth/kakao" } }),
  );
  let authorize: URL | null = null;
  await page.route("https://kauth.kakao.com/**", (route) => {
    authorize = new URL(route.request().url());
    return route.fulfill({ status: 200, contentType: "text/html", body: "<p>kakao</p>" });
  });
  await page.goto(`${consumerUrl}/products/p-house`);
  await page.getByRole("button", { name: "예약하기" }).click();
  await page.getByRole("button", { name: "주문서로" }).click();
  await expect(page.getByText("로그인하고 예약해요")).toBeVisible();
  await expect(page.getByRole("button", { name: "아이디로 로그인" })).toBeVisible();
  await page.getByRole("button", { name: "카카오로 시작하기" }).click();
  await expect.poll(() => authorize?.pathname).toBe("/oauth/authorize");
  expect(authorize!.searchParams.get("redirect_uri")).toBe(`${consumerUrl}/auth/kakao`);
});

test("AC-01-41 DEV-531: a plain /login address is the login page, not the welcome screen", async ({ page }) => {
  await page.goto(`${consumerUrl}/login?next=%2Fme`);
  await expect(page.getByRole("heading", { name: /로그인하고\s*계속해요/ })).toBeVisible();
  await expect(headline(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/login\?next=%2Fme/);
});

test("DEV-529: with 'reduce motion' on, the welcome screen shows everything at once and stays still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(consumerUrl);
  await expectWelcome(page);
  await expect(page.getByRole("button", { name: "먼저 둘러볼게요" })).toBeVisible();
  await page.waitForTimeout(1500);
  const first = await page.screenshot();
  // 사진 전환(5초)·확대·그림 움직임이 모두 멈춰 있어야 한다
  await page.waitForTimeout(6000);
  const second = await page.screenshot();
  expect(first.equals(second)).toBe(true);
});


// DEV-570: 카카오 채널 심사는 URL을 열어 첫 화면 위에서 채널명(팜클럽)을, 같은 화면 아래(스크롤 포함)에서 사업자 정보를 본다.
test("DEV-570: the first screen shows '팜클럽' at the top without a click, and the business-info footer below the fold", async ({ page }) => {
  const assertClean = monitor(page);
  await page.goto(consumerUrl);
  await expectWelcome(page);
  await expect(page.getByText("팜클럽", { exact: true })).toBeInViewport();
  // 첫 화면(화면 높이 칸)은 그대로라 두 버튼이 처음부터 보이고, 푸터는 그 아래에 있다
  await expect(page.getByRole("button", { name: "먼저 둘러볼게요" })).toBeInViewport();
  const footer = page.getByTestId("legal-footer");
  await expect(footer).toHaveCount(1);
  await expect(footer).not.toBeInViewport();
  await footer.scrollIntoViewIfNeeded();
  await expect(footer).toBeInViewport();
  await expect(footer.getByRole("link", { name: "이용약관" })).toBeVisible();
  await expect(footer.getByRole("link", { name: "개인정보 처리방침" })).toBeVisible();
  await expect(footer.getByText("팜클럽(farmclub)은 통신판매중개자이며", { exact: false })).toBeVisible();
  await expect(page).toHaveURL(`${consumerUrl}/welcome`);
  assertClean();
});

test("DEV-570: the browsing home header shows '팜클럽' next to the wordmark", async ({ page }) => {
  await page.goto(consumerUrl);
  await page.getByRole("button", { name: "먼저 둘러볼게요" }).click();
  await expect(page.getByRole("heading", { name: "농가 소식" })).toBeVisible();
  // 처음 열 때의 ‘먼저 둘러볼게요’는 홈을 위에 쌓아 아래 환영 화면도 DOM에 남는다(DEV-531). 위에 쌓인 홈 쪽이 마지막
  await expect(page.getByText("팜클럽", { exact: true }).last()).toBeInViewport();
});
