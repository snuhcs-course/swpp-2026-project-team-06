// DEV-364 AC-FAN-1~3: 실제 스택에서 ★ 우리 팬 카드 → 쪽지 저장 → 출하(SEALED) → 배송 완료(OPEN) → 팬 카드의 받은 쪽지.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { expect, test } from "./fixtures";
import { apiLogin, apiUrl, consumerUrl, loginConsumer, loginProducer, newPage, producerUrl } from "./helpers";

function python(code: string) {
  const url = process.env.DATABASE_URL;
  if (!url || !/@(?:127\.0\.0\.1|localhost):/.test(url)) {
    throw new Error("Fan note browser fixtures require an explicitly local DATABASE_URL");
  }
  execFileSync(path.resolve("server/.venv/bin/python"), ["-c", code], { cwd: path.resolve("server"), env: process.env });
}
const restoreLocalSeed = () => python(`
from app.core.db import get_sessionmaker
from app.core import seed
with get_sessionmaker()() as db, db.begin():
    seed.clear(db)
    seed.seed(db)
`);
// 배송 완료는 택배 조회로 바뀌므로 테스트에서는 DB로 옮긴다
const markDelivered = (orderId: string) => python(`
import app.main  # noqa: F401 (모든 모델을 불러와 외래 키를 푼다)
from app.core.clock import now
from app.core.db import get_sessionmaker
from app.orders.models import Order
with get_sessionmaker()() as db, db.begin():
    o = db.get(Order, "${orderId}")
    o.status = "DELIVERED"
    o.delivered_at = now()
`);

test.beforeEach(restoreLocalSeed);
test.afterAll(restoreLocalSeed);

test("AC-FAN-2/3: producer writes a note for a top fan; consumer sees it sealed, then opens it after delivery", async ({ page, context, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const kang = { Authorization: `Bearer ${await apiLogin(request, "u-kang", "producer")}` };
  const list = await (await request.get(`${apiUrl}/api/orders/producer?limit=50&status=PREPARING`, { headers: kang })).json();
  const target = list.items.find((o: { orderId: string }) => o.orderId === "o-42");
  expect(target).toMatchObject({ topFan: true, fanNumber: 2, farmerNote: null });

  await loginProducer(page, "강영수");
  await page.goto(`${producerUrl}/ship?status=PREPARING`);
  await expect(page.getByTestId(`top-fan-${target.orderNo}`)).toContainText("우리 팬 · 2번째");
  await page.getByTestId(`farmer-note-${target.orderNo}`).click();
  await page.getByLabel("쪽지", { exact: true }).fill("올해 첫 수확이라 제일 단 걸로 골라 담았어요.");
  await page.screenshot({ path: test.info().outputPath("producer-note-sheet.png") });
  await page.getByRole("button", { name: "쪽지 저장", exact: true }).click();
  await expect(page.getByTestId(`farmer-note-${target.orderNo}`)).toContainText("제일 단 걸로");
  await page.screenshot({ path: test.info().outputPath("producer-top-fan-card.png") });

  const shipped = await request.post(`${apiUrl}/api/orders/o-42/ship`, { headers: kang, data: {} });
  expect(shipped.ok()).toBeTruthy();
  const locked = await request.put(`${apiUrl}/api/orders/o-42/farmer-note`, { headers: kang, data: { body: "다시" } });
  expect(locked.status()).toBe(409);

  const { page: consumer } = await newPage(context);
  await consumer.setViewportSize({ width: 390, height: 844 });
  await loginConsumer(consumer);
  await consumer.goto(`${consumerUrl}/orders/o-42`);
  await expect(consumer.getByTestId("farmer-note-sealed")).toContainText("농부님의 마음이 담겨 있어요");
  await expect(consumer.getByText("제일 단 걸로")).toHaveCount(0);
  await consumer.screenshot({ path: test.info().outputPath("consumer-note-sealed.png") });

  markDelivered("o-42");
  await consumer.reload();
  await consumer.getByTestId("farmer-note-open").click();
  await expect(consumer.getByTestId("farmer-note-body")).toContainText("올해 첫 수확이라 제일 단 걸로 골라 담았어요.");
  await consumer.screenshot({ path: test.info().outputPath("consumer-note-open.png") });
});

test("AC-FAN-1: fan card shows number, top fan, badges and received notes", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const kang = { Authorization: `Bearer ${await apiLogin(request, "u-kang", "producer")}` };
  expect((await request.put(`${apiUrl}/api/orders/o-42/farmer-note`, { headers: kang, data: { body: "고마워요" } })).ok()).toBeTruthy();
  expect((await request.post(`${apiUrl}/api/orders/o-42/ship`, { headers: kang, data: {} })).ok()).toBeTruthy();
  markDelivered("o-42");

  await loginConsumer(page);
  await page.goto(`${consumerUrl}/farms/f-kang/info`);
  const card = page.getByTestId("fan-card");
  await expect(card).toContainText("2번째 소중한 손님");
  await expect(card).toContainText("우리 팬");
  await expect(page.getByTestId("fan-badge-first_reservation")).toHaveAccessibleName(/첫 예약, 받음/);
  await page.screenshot({ path: test.info().outputPath("consumer-fan-card.png") });
  await page.getByTestId("fan-card-notes").click();
  await expect(page.getByText("고마워요")).toBeVisible();

  // 언팔하면 ★는 사라지고 번호는 남는다
  await page.keyboard.press("Escape");
  await page.goto(`${consumerUrl}/farms/f-kang/info`);
  await page.getByRole("button", { name: "팔로잉, 누르면 팔로우를 끊어요" }).click();
  await expect(card).toContainText("2번째 소중한 손님");
  await expect(card).not.toContainText("우리 팬");
});
