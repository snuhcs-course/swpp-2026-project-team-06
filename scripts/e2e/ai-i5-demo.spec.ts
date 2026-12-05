// I5 guided recording with the same caption, cursor, and encoder as the I2/I3 demos.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { startRecording } from "../../demo/record/lib.mjs";
import { expect, test } from "./fixtures";
import { apiLogin, apiUrl, consumerUrl, monitor, producerUrl } from "./helpers";

const digest = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

test.use({ trace: "off" });
test("DEV-394 AC-13-1 AC-13-8: record grounded chat and producer handoff", async ({ request }, info) => {
  test.skip(process.env.FARMCLUB_I5_AI_DEMO !== "1", "Local demo recording only");
  test.setTimeout(240_000);
  for (const url of [apiUrl, consumerUrl, producerUrl]) {
    const { hostname, username, password } = new URL(url);
    expect(["localhost", "127.0.0.1", "[::1]"]).toContain(hostname);
    expect(username || password).toBe("");
  }

  const token = await apiLogin(request, "u-kang", "producer");
  const consumerToken = await apiLogin(request, "u-seojun", "consumer");
  const headers = { Authorization: `Bearer ${token}` };
  const farm = await request.get(`${apiUrl}/api/farms/me/ai-settings`, { headers });
  expect(farm.ok()).toBeTruthy();
  const settings = await farm.json();
  const saved = await request.put(`${apiUrl}/api/farms/me/ai-settings`, {
    headers: { ...headers, "Idempotency-Key": crypto.randomUUID() },
    data: { ...settings, enabled: true },
  });
  expect(saved.ok()).toBeTruthy();
  const room = await request.get(`${apiUrl}/api/messaging/producer/chats/u-seojun/messages`, { headers });
  expect(room.ok()).toBeTruthy();
  const { thread } = await room.json();
  if (thread.aiMode !== "AUTO") {
    const reset = await request.put(`${apiUrl}/api/messaging/producer/chats/u-seojun/ai-mode`, {
      headers: { ...headers, "Idempotency-Key": crypto.randomUUID() },
      data: { mode: "AUTO", version: thread.version },
    });
    expect(reset.ok()).toBeTruthy();
  }

  const { page, tap, type, wait, finish } = await startRecording("i5-ai-operations", "farmclub");
  const clean = monitor(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const product = `${consumerUrl}/products/p-house`;
  const input = () => page.getByRole("textbox", { name: "메시지", exact: true });
  const forwarded = "택배비 빼주시면 안 돼요?";
  const reply = "상품에 안내된 배송비가 적용돼요.";
  const handoffText = "AI가 답하기 어려운 질문이라 농가에 답변을 요청했어요. 농가가 답하면 여기서 볼 수 있어요.";
  const phaseTimes: Record<string, number> = {};
  const caption = async (app: string, step: number, title: string, desc: string, ids: string) => {
    await page.evaluate((value) => {
      (window as unknown as { __dcCap: (data: typeof value) => void }).__dcCap(value);
    }, { app: `farmclub ${app} 앱`, step: `STEP ${step}`, title, desc, ids });
    phaseTimes[title] = Date.now();
    await wait(1100);
  };
  let passed = false;
  try {
    // Prime the isolated browser session so the video starts on the product.
    await page.addInitScript(({ consumerOrigin, producerOrigin, consumerToken, producerToken }) => {
      if (location.origin === consumerOrigin) localStorage.setItem("farmclub-consumer:token", consumerToken);
      if (location.origin === producerOrigin) {
        localStorage.setItem("farmclub-producer:token", producerToken);
        localStorage.setItem("farmclub-producer:help-guide-seen", "1");
      }
    }, { consumerOrigin: new URL(consumerUrl).origin, producerOrigin: new URL(producerUrl).origin, consumerToken, producerToken: token });

    await page.goto(product);
    await expect(button("채팅")).toBeVisible({ timeout: 20000 });
    await caption("소비자", 1, "상품에서 농가에 문의", "상품 상세의 채팅 버튼으로 농가에 질문해요.", "FEAT-12 · FEAT-13");
    await tap(button("채팅"));
    await expect(page).toHaveURL(/\/chats\/f-kang\?.*productId=p-house/);
    await expect(input()).toBeEditable();

    await caption("소비자", 2, "등록 정보로 바로 답변", "받는 시기와 실측 당도는 농가가 등록한 값으로 답해요.", "FEAT-13 · AC-13-1 · AC-13-3");
    await type(input(), "배송은 언제예요?");
    await tap(button("전송"));
    await expect(page.getByText(/에 받을 예정이에요\.$/).last()).toBeVisible();
    await wait(1700);
    await type(input(), "얼마나 달아요?");
    await tap(button("전송"));
    await expect(page.getByText("등록된 실측 당도는 11.8Brix예요.", { exact: true }).last()).toBeVisible();
    await wait(1650);

    await caption("소비자", 3, "농가 판단이 필요한 질문", "배송비 할인 요청은 농가에 전달해요.", "FEAT-13 · M-07");
    const originalHandoffs = await page.getByText(handoffText, { exact: true }).count();
    await type(input(), forwarded);
    await tap(button("전송"));
    await expect(page.getByText(forwarded, { exact: true })).toBeVisible();
    await expect(page.getByText(handoffText, { exact: true })).toHaveCount(originalHandoffs + 1);
    await expect(page.getByText(/배송비는 .*원이에요|무료배송이에요/)).toHaveCount(0);
    await wait(2100);

    await page.goto(`${producerUrl}/chats`);
    await expect(page.getByTestId("chat-choice-private")).toBeVisible();
    await caption("생산자", 4, "전달받은 질문에 답장", "1:1 채팅에서 답장 요청을 열면 원래 질문이 인용돼요.", "FEAT-13 · SCR-28");
    await tap(page.getByTestId("chat-choice-private"));
    await tap(page.getByTestId("chat-row-first"));
    await expect(page).toHaveURL(/\/chats\/u-seojun/);
    const originalQuestion = page.getByTestId(/^chat-message-/).filter({ hasText: forwarded });
    const replyRequest = originalQuestion.getByRole("button", { name: "답장 요청에 답장", exact: true });
    await tap(replyRequest);
    await expect(page.getByText("선택한 메시지에 답장", { exact: true })).toBeVisible();
    await type(input(), reply);
    await tap(button("전송"));
    await expect(page.getByText(reply, { exact: true })).toBeVisible();
    await expect(replyRequest).toHaveCount(0);
    await wait(2000);

    await page.goto(`${consumerUrl}/chats/f-kang?productId=p-house&start=1`);
    await expect(page.getByText(reply, { exact: true })).toBeVisible();
    await caption("소비자", 5, "같은 채팅에서 농가 답 확인", "농가가 직접 보낸 답장을 같은 대화에서 확인해요.", "FEAT-13");
    await wait(2900);
    clean();
    passed = true;
  } finally {
    const cutEnd = Date.now();
    const video = await finish(info.outputPath("ai-i5-recording.webm"));
    writeFileSync(info.outputPath("manifest.json"), JSON.stringify({
      sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
      recorderSha256: digest("scripts/e2e/ai-i5-demo.spec.ts"),
      video, bytes: statSync(video).size, sha256: digest(video), passed,
      phaseTimes, cutEnd, synthetic: true,
      limitations: "Local synthetic seed. Rule answers and mandatory handoff use no live model calls.",
    }, null, 2) + "\n");
  }
});
