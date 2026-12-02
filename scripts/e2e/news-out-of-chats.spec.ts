// DEV-518 · DEV-523 베타 전 이름표·이동(보드 docs/design/proposals/DEV-518/ ⑥-1·⑥-2, ②-1~②-4)
import { expect, test } from "./fixtures";
import { consumerUrl, loginConsumer } from "./helpers";

test("DEV-518 home ‘농가 소식’ 전체 opens the news list in the home tab, and a row opens the farm room", async ({ page }) => {
  await loginConsumer(page, "김민지");
  await page.goto(`${consumerUrl}/`);
  await page.getByText("전체", { exact: true }).first().click();
  await expect(page).toHaveURL(/\/news$/);
  await page.getByRole("button", { name: /^강씨네 귤밭, / }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/news\/f-kang/);
  // DEV-523: 판매 줄(강조) 아래 주의 띠(정보), 입력칸 위 누가 보는지 한 줄
  await expect(page.getByRole("button", { name: "판매 품목" })).toBeVisible();
  await expect(page.getByTestId("chat-notice")).toBeVisible();
  await expect(page.getByTestId("composer-audience")).toHaveText("농가 운영자만 봐요");
  await expect(page.getByRole("textbox", { name: "농가에 답장", exact: true })).toHaveAttribute("placeholder", "메시지 입력");
});

test("DEV-518 the old /chats?view=news link lands on the news list", async ({ page }) => {
  await loginConsumer(page, "김민지");
  await page.goto(`${consumerUrl}/chats?view=news`);
  await expect(page).toHaveURL(/\/news$/);
});

test("DEV-518 the chat tab has only 1:1 rows and starts a product inquiry from the header icon", async ({ page }) => {
  await loginConsumer(page, "김민지");
  await page.goto(`${consumerUrl}/chats`);
  await expect(page.getByTestId("chat-row-farmclub")).toBeVisible();
  await expect(page.getByRole("tab", { name: "소식방" })).toHaveCount(0);
  await page.getByTestId("chat-start-inquiry").click();
  await expect(page.getByText("어떤 상품을 물어볼까요?", { exact: true })).toBeVisible();
  const first = page.getByTestId("inquiry-product").first();
  await expect(first).toBeVisible();
  await page.getByTestId("inquiry-search").fill("없는상품이름");
  await expect(page.getByText("찾는 상품이 없어요", { exact: true })).toBeVisible();
  await page.getByTestId("inquiry-search").fill("");
  await page.getByTestId("inquiry-product").first().click();
  await expect(page).toHaveURL(/\/chats\/f-[a-z]+\?.*start=1.*productId=/);
  // 1:1은 둘만의 대화라 ‘누가 봐요’ 한 줄이 없다(소식방에만)
  await expect(page.getByTestId("composer-audience")).toHaveCount(0);
});

test("DEV-518 an AI room shows the ‘24시간 상담’ chip next to the farm name", async ({ page }) => {
  // 시드 김민지–한라네 방은 AI가 답하는 방(김민지–강씨네는 농가가 답한 HUMAN 방, conversation-ui DEV-208)
  await loginConsumer(page, "김민지");
  await page.goto(`${consumerUrl}/chats/f-halla`);
  await expect(page.getByTestId("header-badge")).toHaveText("24시간 상담");
  await expect(page.getByRole("button", { name: "농가 보기", exact: true })).toHaveCount(0);
});
