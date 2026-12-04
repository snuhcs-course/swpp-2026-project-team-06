import { test, expect, type APIRequestContext } from "./fixtures";
import { startRecording } from "../../demo/record/lib.mjs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { apiUrl, producerUrl, apiLogin } from "./helpers";

// DEV-452 (PM 11/26–27): combined setup → generated page → review in sheets. Invented text material,
// fixed extraction response, real local worker/DB/app. No provider calls.
const intro = "서귀포 바닷가 언덕에서 키운 하우스 감귤입니다.";
const taste = "껍질이 얇고 과즙이 많아 칼 없이도 쉽게 까집니다.";
const option = "가정용 3kg (9~12과) 32,000원";
const dated = "작년 평균 당도는 13~14브릭스였습니다.";
const storage = "받으신 뒤에는 서늘한 곳에 두세요.";
const ended = "작년 판매는 일찍 종료되었습니다.";
const material = [intro, taste, option, dated, storage, ended].join("\n");
function runDraftWorker() {
  const cwd = path.resolve("server");
  execFileSync(
    path.join(cwd, ".venv/bin/python"),
    [
      "-c",
      `
from app.source_analysis import worker
from app.ai.source_analysis import ExtractionResponse
from app.source_analysis.schemas import Extraction
mapping = {${JSON.stringify(intro)}:'summary',${JSON.stringify(taste)}:'taste',${JSON.stringify(option)}:'historicalSales',${JSON.stringify(dated)}:'farmStory',${JSON.stringify(storage)}:'storage',${JSON.stringify(ended)}:'farmStory'}
def reply(mode, model, chunk, targets, images, **kwargs):
 assert mode == 'mock'
 rows=[]
 for page in chunk['pages']:
  for span in page['spans']:
   text=span['text']
   if text in mapping:
    rows.append(dict(targetId=targets[0]['id'],fieldKey=mapping[text],value=text,historical=mapping[text]=='historicalSales',evidence=[dict(sourceId=chunk['sourceId'],sourceRevision=chunk['sourceRevision'],page=page['number'],spanIds=[span['id']],quote=text)]))
 return ExtractionResponse(Extraction(candidates=rows,photo_requests=[]),{'mock':True},None)
worker.extract=reply
for _ in range(100):
 if not worker.run_once(): break
`,
    ],
    { cwd, env: process.env, timeout: 120000, stdio: "pipe" },
  );
}

test("DEV-397 AC-SRC-10 / AC-15-11: record the I5 producer walkthrough", async ({
  request,
}, info) => {
  test.skip(process.env.FARMCLUB_I5_PRODUCER_DEMO !== "1", "Opt-in local demo");
  for (const url of [apiUrl, producerUrl])
    expect(new URL(url).hostname).toBe("localhost");
  expect(process.env.DEMO_HQ).toBe("1");
  expect(process.env.DEMO_PROFILE).toBeFalsy();
  expect(process.env.SOURCE_ANALYSIS_PROVIDER).toBe("mock");
  expect(new URL(process.env.DATABASE_URL!).pathname).toMatch(
    /^\/farmclub_demo_397_\d+_\d+$/,
  );
  test.setTimeout(240000);
  const recordingName = "producer-i5-" + process.pid;
  const { page, tap, type, wait } = await startRecording(
    recordingName,
    "farmclub",
  );
  try {
    const token = await apiLogin(request, "u-kang", "producer");
    await page.addInitScript((token) => {
      localStorage.setItem("farmclub-producer:token", token);
      localStorage.setItem("farmclub-producer:help-guide-seen", "1");
    }, token);
    const shots: [number, number, number][] = [];
    let start = 0;
    const cap = async (title: string, desc: string) => {
      await page.evaluate(
        (v) =>
          (
            window as unknown as { __dcCap: (caption: typeof v) => void }
          ).__dcCap(v),
        { app: "farmclub · Grower", step: "", title, desc },
      );
      await wait(150);
      start = Date.now() / 1000;
    };
    const done = async (seconds: number) => {
      await wait(900);
      shots.push([start, Date.now() / 1000, seconds]);
    };
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await page.goto(producerUrl + "/products/new");
    await expect(page).toHaveURL(/product-setup\?id=/);
    const pid = new URL(page.url()).searchParams.get("id");
    const headers = auth(token);
    const opened = await request.post(
      `${apiUrl}/api/source-analysis/product-workspaces`,
      {
        headers: { ...headers, "Idempotency-Key": `open-${pid}` },
        data: { productId: pid },
      },
    );
    expect(opened.ok()).toBeTruthy();
    const workspace = await opened.json();
    const batch = await (
      await request.get(
        `${apiUrl}/api/source-analysis/batches/${workspace.batchId}`,
        { headers },
      )
    ).json();
    const upload = await request.post(
      `${apiUrl}/api/source-analysis/batches/${batch.id}/sources`,
      {
        headers,
        multipart: {
          batchVersion: String(batch.version),
          common: "true",
          file: {
            name: "수확 노트.txt",
            mimeType: "text/plain",
            buffer: Buffer.from(material),
          },
        },
      },
    );
    expect(upload.ok()).toBeTruthy();
    const saved = await request.post(
      `${apiUrl}/api/source-analysis/product-workspaces/${pid}/setup`,
      {
        headers: { ...headers, "Idempotency-Key": `setup-${pid}` },
        data: {
          version: workspace.version,
          inputs: {
            productName: "",
            productHint: "하우스 감귤",
            origin: "제주 서귀포",
            requestedKg: 200,
            terms: {
              options: [{ optionId: "opt-3", label: "3kg", weightKg: 3 }],
              rows: [
                {
                  key: "one",
                  startsAt: "2026-10-07",
                  endsAt: "2026-11-09",
                  options: { "opt-3": { price: 35000 } },
                },
              ],
              shippingFeeType: "FREE",
              shippingFee: null,
              remoteAreaFee: 3000,
              deliveryWindow: { start: "2026-11-10", end: "2026-11-20" },
              maxDelayUntil: "2026-11-30",
            },
          },
        },
      },
    );
    expect(saved.ok(), await saved.text()).toBeTruthy();

    await page.reload();
    const note = page.getByRole("button", { name: "텍스트 내용 수정" }).first();
    await note.scrollIntoViewIfNeeded();
    await cap(
      "Start with farm notes",
      "The grower brings harvest notes into the product editor.",
    );
    await tap(note);
    await wait(800);
    await done(5);
    await page.reload();
    const generate = button("이 정보로 페이지 만들기");
    await generate.waitFor();
    await cap(
      "Build a product draft",
      "Generate a private listing from the notes and current sale terms.",
    );
    await tap(generate);
    await expect(page.getByTestId("source-run-bar")).toBeVisible();
    await done(5);
    runDraftWorker();
    await page.reload();
    await expect(page.getByTestId("check-bar")).toBeVisible({ timeout: 30000 });
    const tasteSection = page.getByTestId("source-section-taste");
    await tasteSection.scrollIntoViewIfNeeded();
    await cap(
      "Review the draft",
      "Taste and storage notes now have their own sections.",
    );
    await wait(900);
    await tap(tasteSection.getByRole("button", { name: /고치기$/ }));
    await done(5);
    const answerAll = async () => {
      for (let i = 0; i < 20; i++) {
        const dialog = page.getByRole("dialog");
        if (
          await dialog
            .getByRole("button", { name: "괜찮아요", exact: true })
            .count()
        )
          await dialog
            .getByRole("button", { name: "괜찮아요", exact: true })
            .first()
            .click();
        else if (
          await dialog
            .getByRole("button", { name: "빼기", exact: true })
            .count()
        )
          await dialog
            .getByRole("button", { name: "빼기", exact: true })
            .first()
            .click();
        else break;
        await page.waitForTimeout(1500);
      }
    };

    await answerAll();
    const edit = button("문단 직접 고치기");
    await edit.waitFor();
    await cap(
      "Keep the grower’s voice",
      "The grower adds a tasting note and saves the paragraph.",
    );
    await tap(edit);
    const box = page.getByRole("dialog").locator("textarea").first();
    await box.press("End");
    await box.pressSequentially(" 새콤함은 적어요.", { delay: 90 });
    await wait(700);
    await tap(button("저장하고 닫기"));
    await expect(tasteSection).toContainText("새콤함은 적어요.");
    await tasteSection.scrollIntoViewIfNeeded();
    await done(8);
    const post = "오늘 수확한 하우스 감귤이에요 🍊";
    const question = "5kg 한 상자에는 몇 개 정도 들어가나요?";
    const answer = "5kg 한 상자에 35~45개 정도 들어가요!";
    const textbox = (name: string) =>
      page.getByRole("textbox", { name, exact: true });
    const card = page.getByTestId("news-card").filter({ hasText: post }).last();
    await page.goto(producerUrl + "/broadcast/new");
    await textbox("소식 내용").waitFor();
    await cap(
      "Today’s harvest",
      "A photo from the farm, shared with followers.",
    );
    const chooser = page.waitForEvent("filechooser");
    await tap(button("사진·영상 추가"), { after: 0 });
    await (
      await chooser
    ).setFiles("apps/producer/public/photos/tangerine-box.jpg");
    await button("사진 빼기").waitFor();
    await type(textbox("소식 내용"), post);
    const posting = page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname === "/api/messaging/news",
    );
    await tap(button("올리기"));
    const published = await posting;
    expect(published.ok()).toBeTruthy();
    await card.waitFor();
    await card.scrollIntoViewIfNeeded();
    await done(14);
    // Seed the follower's question off camera; the entire cut stays in the producer app.
    const fan = await apiLogin(request, "u-minji", "consumer");
    const inbound = await request.post(
      apiUrl + "/api/messaging/rooms/f-kang/messages",
      {
        headers: mutation(fan),
        data: {
          text: question,
          broadcastId: (await published.json()).broadcastId,
        },
      },
    );
    expect(inbound.ok()).toBeTruthy();
    await page.reload();
    const replies = card.getByRole("button", {
      name: /답장 [1-9]\d* 모아 보기/,
    });
    await replies.scrollIntoViewIfNeeded();
    await cap(
      "Reply to a follower",
      "Open the reply on this post and continue in a private chat.",
    );
    await tap(replies);
    await tap(
      page
        .getByTestId("fan-reply-row")
        .filter({ hasText: question })
        .getByRole("button", { name: "1:1 채팅" }),
    );
    await textbox("메시지").waitFor();
    await done(7);
    await cap(
      "“About 35–45 oranges.”",
      "The grower answers the customer directly.",
    );
    await type(textbox("메시지"), answer);
    await tap(button("전송"));
    await expect(page.getByText(answer, { exact: true }).last()).toBeVisible();
    await done(7);
    const order = await prepareOrder(request);
    await page.goto(producerUrl + "/ship?status=AWAITING_DEPOSIT");
    const approval = button(order.orderNo + " 입금 승인");
    await approval.scrollIntoViewIfNeeded();
    await cap(
      "Manage incoming orders",
      "The grower checks an order card and confirms the payment.",
    );
    await tap(approval);
    await wait(1000);
    await tap(button("확인 · 입금 승인"));
    await done(7);
    await page.goto(producerUrl + "/ship?status=PREPARING");
    await expect(
      page.getByText(order.orderNo, { exact: false }).first(),
    ).toBeVisible();
    await cap(
      "Ready to pack",
      "The confirmed order moves into the preparation queue.",
    );
    await wait(1000);
    await tap(button("실행 취소").first());
    await page
      .getByRole("button", { name: new RegExp(order.orderNo + ".*되돌리기") })
      .first()
      .waitFor();
    await done(5);
    const settingsUrl = apiUrl + "/api/farms/me/ai-settings";
    const current = await request.get(settingsUrl, { headers });
    expect(current.ok()).toBeTruthy();
    const setup = await request.put(settingsUrl, {
      headers: mutation(token),
      data: { ...(await current.json()), enabled: false },
    });
    expect(setup.ok()).toBeTruthy();
    await page.goto(producerUrl + "/farm/ai-settings");
    const on = page.getByText("자동 응답 켜기", { exact: true });
    await on.waitFor();
    await cap(
      "Before calling it a night",
      "The grower turns on automatic replies.",
    );
    await tap(on);
    await button("설정 저장").scrollIntoViewIfNeeded();
    await tap(button("설정 저장"));
    await expect(
      page.getByText("저장했어요. 이후 질문부터 적용돼요.", { exact: true }),
    ).toBeVisible();
    await done(7);
    await page.context().close();
    execFileSync(
      "python3",
      [
        "demo/record/render-producer-i5.py",
        path.join("demo/.raw", recordingName),
        JSON.stringify(shots),
        info.outputPath("producer-i5.mp4"),
      ],
      { stdio: "inherit" },
    );
  } finally {
    await page.context().browser()?.close();
  }
});
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const mutation = (token: string) => ({
  ...auth(token),
  "Idempotency-Key": crypto.randomUUID(),
});
async function prepareOrder(request: APIRequestContext) {
  const consumer = await apiLogin(request, "u-minji", "consumer");

  const response = await request.post(`${apiUrl}/api/orders`, {
    headers: mutation(consumer),
    data: {
      productId: "p-house",
      optionId: "opt-5",
      quantity: 1,
      recipientName: `데모 고객`,
      recipientPhone: "010-0000-0000",
      postalCode: "04001",
      address: "서울 마포구 월드컵북로 12",
      consents: {
        deliveryWindow: true,
        delayRefund: true,
        shortage: true,
        cancelPolicy: true,
        thirdParty: true,
      },
      consentVersion: "dev455-undo",
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const order = await response.json();
  const deposit = await request.post(
    apiUrl + "/api/orders/" + order.orderId + "/deposit",
    { headers: mutation(consumer), data: {} },
  );
  expect(deposit.ok()).toBeTruthy();
  return order;
}
