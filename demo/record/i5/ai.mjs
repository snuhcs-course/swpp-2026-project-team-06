// I5 demo, AI & operations part (DEV-398).
// Page generation: the grower uploads a PDF of harvest notes with photos. Photo finding, the OCR
// privacy pass, page building and checks are the real local code; only the text extraction step
// uses a fixed response (demo/record/i5/source_worker.py), so no AI provider is called.
// The operator approval is an admin API call off camera. The buyer chat uses the fixed-rule answers.
import { segment, call, testLogin, freshConsumer, runSourceWorker, consumerUrl, producerUrl } from "./kit.mjs";

const PDF = "demo/record/i5/harvest-notes.pdf";
const admin = process.env.FARMCLUB_ADMIN_TOKEN;
if (!admin) throw new Error("FARMCLUB_ADMIN_TOKEN is required (printed by npm run demo)");
const producer = await testLogin("u-kang", "producer");
// A fresh buyer: the chat starts empty and the AI is on for it.
const buyer = await freshConsumer("귤사랑");
await call("PUT", "/api/farms/f-kang/follow", buyer);

const { page, scene, cut, tap, type, wait, scroll, finish } = await segment("ai", "farmclub · AI & operations", { producerToken: producer, consumerToken: buyer });
const button = (name, exact = true) => page.getByRole("button", { name, exact });
const NEW = "New in I5";

// Off camera: a new product with the current sale terms filled in.
await page.goto(producerUrl + "/products/new");
await page.waitForURL(/product-setup\?id=/);
const pid = new URL(page.url()).searchParams.get("id");
const ws = await call("POST", "/api/source-analysis/product-workspaces", producer, { productId: pid });
await call("POST", `/api/source-analysis/product-workspaces/${pid}/setup`, producer, {
  version: ws.version,
  inputs: {
    productName: "", productHint: "하우스 감귤", origin: "제주 서귀포", requestedKg: 200,
    terms: {
      options: [{ optionId: "opt-5", label: "5kg", weightKg: 5 }],
      rows: [{ key: "one", startsAt: "2026-10-07", endsAt: "2026-11-09", options: { "opt-5": { price: 32000 } } }],
      shippingFeeType: "FREE", shippingFee: null, remoteAreaFee: 3000,
      deliveryWindow: { start: "2026-11-10", end: "2026-11-20" }, maxDelayUntil: "2026-11-30",
    },
  },
});
await page.reload();
await button("자료 파일 추가").waitFor();
await wait(800);

await scene("Start from the farmer's own notes", "Upload what the farm already has: a PDF, photos or plain text. Sale terms sit below.", NEW);
const material = page.getByTestId("source-material-box");
await material.scrollIntoViewIfNeeded();
await wait(900);
const chooser = page.waitForEvent("filechooser");
await tap(button("자료 파일 추가"), { after: 0 });
await (await chooser).setFiles(PDF);
await page.getByTestId("attachment-tile").waitFor();
await wait(1800);

await scene("AI reads the text and cuts out the photos", "One tap builds a product page from the PDF and the sale terms.", NEW);
await tap(button("이 정보로 페이지 만들기"), { after: 2600 });
await page.getByTestId("source-run-bar").waitFor();
await wait(1500);
cut();
runSourceWorker();
await page.reload();
await page.getByTestId("check-bar").waitFor({ timeout: 60000 });
await wait(1000);

await scene("A draft page to check", "Every section is written from the notes: taste, quality, storage, the farm's story.", NEW);
await scroll(520);
await wait(1300);
await scroll(520);
await wait(1300);
await scroll(520);
await wait(1300);
await scroll(-1560);
await wait(600);

await scene("Choose the photos", "Photos found inside the PDF. Confirm the main one, keep or drop the rest, or add another to the page.", NEW);
await tap(page.getByRole("button", { name: /^사진 \d장 확인하기$/ }), { after: 1600 });
const sheet = page.getByRole("dialog");
await tap(sheet.getByRole("button", { name: "확인", exact: true }).first(), { after: 1100 });
await tap(sheet.getByRole("button", { name: "확인", exact: true }).first(), { after: 1100 });
const more = sheet.getByRole("button", { name: "페이지에 넣기", exact: true });
if (await more.count()) {
  await tap(more.first(), { after: 1200 });
  const farm = sheet.getByRole("button", { name: /^농장 사진/ }).last();
  if (await farm.count()) await tap(farm, { after: 1400 });
}
await tap(sheet.getByRole("button", { name: "닫기", exact: true }).first(), { after: 1000 });

await scene("Check what the AI pulled", "Facts found in the material sit next to each field. One tap uses the measured sugar level from the notes.", NEW);
await tap(button("✎ 정보 고치기"), { after: 1500 });
const brix = page.getByTestId("fact-brix");
await brix.scrollIntoViewIfNeeded();
await wait(1500);
await tap(brix.getByRole("button", { name: "이 내용으로 바꾸기" }), { after: 1400 });
await tap(button("저장하고 닫기"), { after: 1800 });

await scene("Everything checked: publish", "The farmer sends the page for a quick operator review.", NEW);
const bar = page.getByTestId("check-bar");
await bar.scrollIntoViewIfNeeded();
await wait(1400);
await tap(page.getByRole("button", { name: /^판매 시작 요청/ }).last(), { after: 2400 });
await page.waitForURL(/\/products(\?|$)/, { timeout: 30000 });
await wait(1800);
cut();

// Off camera: the operator approves the sale request (admin API).
const requests = await call("GET", `/api/products/${pid}/capacity-requests`, producer);
const pending = requests.items.find((r) => r.status === "PENDING") ?? requests.items[0];
await call("POST", `/admin/products/${pid}/capacity-requests/${pending.requestId}/approve`, admin, { version: pending.version });

await scene("Approved and live", "After the operator approves, buyers see the new page in the consumer app.", "Operations");
await page.goto(`${consumerUrl}/products/${pid}`);
await button("예약하기").waitFor({ timeout: 20000 });
await wait(1500);
await scroll(600);
await wait(1500);
await scroll(600);
await wait(1500);

await scene("AI answers buyers, too", "Routine questions get an instant answer from what the farm registered. The rest go to the farmer.", "AI");
await page.goto(`${consumerUrl}/products/p-house`);
await tap(button("채팅"), { after: 1500 });
const input = page.getByRole("textbox", { name: "메시지", exact: true });
await type(input, "배송은 언제예요?");
await tap(button("전송"), { after: 2600 });
await type(input, "얼마나 달아요?");
await tap(button("전송"), { after: 2600 });
await type(input, "택배비 빼주시면 안 돼요?");
await tap(button("전송"), { after: 3000 });

await finish();
