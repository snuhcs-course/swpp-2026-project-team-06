import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { startRecording } from "../../demo/record/lib.mjs";
import { expect, test, type APIRequestContext } from "./fixtures";
import { apiUrl, consumerUrl, monitor } from "./helpers";

// Set up a fresh synthetic consumer before the camera starts. Each take has an
// independent history, so repeat recordings cannot inherit a prior follow receipt.
async function prepareViewer(request: APIRequestContext) {
  const username = "demo" + randomUUID().replaceAll("-", "").slice(0, 12);
  const created = await request.post(apiUrl + "/admin/id-accounts", {
    headers: { Authorization: "Bearer " + process.env.FARMCLUB_ADMIN_TOKEN, "Idempotency-Key": randomUUID() },
    data: { app: "consumer", username, nickname: "귤탐험가", phone: "010-0000-0000" },
  });
  expect(created.ok(), "create the local synthetic consumer").toBeTruthy();
  const { temporaryPassword } = await created.json();
  const login = await request.post(apiUrl + "/api/auth/login", {
    data: { app: "consumer", username, password: temporaryPassword },
  });
  expect(login.ok()).toBeTruthy();
  const changed = await request.post(apiUrl + "/api/auth/me/password", {
    headers: { Authorization: "Bearer " + (await login.json()).accessToken },
    data: { currentPassword: temporaryPassword, newPassword: "Demo!" + randomUUID().slice(0, 16) },
  });
  expect(changed.ok()).toBeTruthy();
  const { accessToken } = await changed.json();
  const consent = await request.post(apiUrl + "/api/auth/me/consents", {
    headers: { Authorization: "Bearer " + accessToken },
    data: { consents: ["TERMS", "PRIVACY", "AGE14"].map(kind => ({ kind, version: "2026-11-20" })) },
  });
  expect(consent.ok()).toBeTruthy();
  return accessToken as string;
}

test.use({ trace: "off" });
test("DEV-393 AC-ENG-1/4: record first follow and persisted news reaction", async ({ request }, info) => {
  test.skip(process.env.FARMCLUB_I5_CONSUMER_DEMO !== "1", "Opt-in local recording");
  test.setTimeout(120_000);
  for (const url of [apiUrl, consumerUrl]) {
    const parsed = new URL(url);
    expect(["localhost", "127.0.0.1", "[::1]"]).toContain(parsed.hostname);
    expect(parsed.username || parsed.password).toBe("");
  }
  expect(process.env.DEMO_PROFILE, "record with a fresh browser").toBeFalsy();
  expect(Boolean(process.env.FARMCLUB_ADMIN_TOKEN)).toBeTruthy();
  const token = await prepareViewer(request);
  const headers = { Authorization: "Bearer " + token };
  const verifyTasks = async (ids: string[]) => {
    const response = await request.get(apiUrl + "/api/engagement/achievements", { headers });
    expect(response.ok()).toBeTruthy();
    const { completedCount, tasks } = await response.json();
    expect(completedCount).toBe(ids.length);
    expect(tasks.filter((task: { completed: boolean }) => task.completed)
      .map((task: { id: string }) => task.id).sort()).toEqual([...ids].sort());
  };
  await verifyTasks([]);
  const { page, cap, tap, wait, finish } = await startRecording("i5-consumer", "farmclub · Consumer");
  const clean = monitor(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const welcome = page.getByTestId("follow-welcome");
  const dashboard = page.getByTestId("achievement-summary");
  const frames = async (name: string) => {
    // The web app is centered at its actual 480px desktop-column width.
    await page.screenshot({ path: info.outputPath(name + ".png"), clip: { x: 400, y: 0, width: 480, height: 800 } });
  };
  let passed = false;
  try {
    await page.addInitScript(({ origin, token }) => {
      if (location.origin === origin) localStorage.setItem("farmclub-consumer:token", token);
    }, { origin: new URL(consumerUrl).origin, token });
    await page.goto(consumerUrl + "/farms/f-halla/info");
    await expect(button("팔로우")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await cap("Follow a farm", "A new consumer opens Halla Orchard and chooses to follow its updates.");
    await frames("01-farm");
    const saved = page.waitForResponse(r => r.url() === apiUrl + "/api/farms/f-halla/follow" && r.request().method() === "PUT");
    await tap(button("팔로우"));
    const response = await saved;
    expect(response.ok()).toBeTruthy();
    const receipt = await response.json();
    expect(receipt.firstFollow).toBe(true);
    expect(receipt.fanNumber).toBeGreaterThan(0);
    await expect(welcome).toContainText(receipt.fanNumber + "번째");
    await cap("A welcome from the farm", "The farm greets the consumer and shows the fan number saved with this first follow.");
    await frames("02-welcome");
    await wait(1800);
    await tap(button("농가 소개 보기"));
    await expect(welcome).toHaveCount(0);
    await expect(page.getByTestId("farm-hero")).toBeVisible();
    await expect(button("팔로잉, 누르면 팔로우를 끊어요")).toBeVisible();
    await verifyTasks(["first_follow"]);
    await cap("Back at the farm", "Following is now active. Open the farm’s news to see what the grower has posted.");
    await frames("03-following");
    await tap(button("소식방"));
    const update = page.getByTestId("news-card").filter({ hasText: "태풍 지나가고 밭 둘러봤는데" });
    const like = update.getByRole("button", { name: "좋아요", exact: true });
    await like.scrollIntoViewIfNeeded();
    await cap("React to a farm update", "The grower reports that the fruit weathered a storm. The consumer leaves a like.");
    await tap(like);
    await expect(update.getByRole("button", { name: "좋아요 취소", exact: true })).toBeVisible();
    await verifyTasks(["first_follow", "first_reaction"]);
    await frames("04-reaction");
    await wait(1500);
    await page.goto(consumerUrl + "/me/achievements");
    await expect(dashboard).toContainText("5개 중 2개 달성");
    await cap("Two challenges completed", "The dashboard counts the follow and the reaction. The other three challenges remain open.");
    await frames("05-challenges");
    await wait(2300);
    await page.reload();
    await expect(dashboard).toContainText("5개 중 2개 달성");
    await expect(page.getByTestId("achievement-first_follow")).toContainText("달성");
    await expect(page.getByTestId("achievement-first_reaction")).toContainText("달성");
    await verifyTasks(["first_follow", "first_reaction"]);
    await wait(1400);
    clean();
    passed = true;
  } finally {
    const file = await finish(info.outputPath("consumer.webm"));
    if (passed) {
      const digest = createHash("sha256").update(readFileSync(file)).digest("hex");
      writeFileSync(info.outputPath("capture.json"), JSON.stringify({
        checkout: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
        videoSha256: digest, counts: [0, 1, 2], persistedAfterReload: true, synthetic: true,
      }, null, 2) + "\n");
    }
  }
});
