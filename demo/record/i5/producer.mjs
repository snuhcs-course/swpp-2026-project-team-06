// I5 demo, producer part (DEV-398). Seed grower 강영수 (f-kang). A buyer question the AI could not
// answer is sent off camera first (same fixed-rule handoff as the AI part).
import { segment, call, testLogin, producerUrl } from "./kit.mjs";

const producer = await testLogin("u-kang", "producer");
const buyer = await testLogin("u-seojun", "consumer");
const settings = await call("GET", "/api/farms/me/ai-settings", producer);
await call("PUT", "/api/farms/me/ai-settings", producer, { ...settings, enabled: true });
const P = "/api/messaging/producer/chats/u-seojun/messages";
const { thread } = await call("GET", P, producer);
if (thread.aiMode !== "AUTO") await call("PUT", "/api/messaging/producer/chats/u-seojun/ai-mode", producer, { mode: "AUTO", version: thread.version });
const question = "농약은 얼마나 치세요?";
const sent = await call("POST", "/api/messaging/chats/f-kang/messages", buyer, { text: question });
if (sent.reply?.handoffStatus !== "FORWARDED") throw new Error("expected the AI to forward the question");

const { page, scene, tap, type, wait, scroll, finish } = await segment("producer", "farmclub · Grower app", { producerToken: producer });
const button = (name) => page.getByRole("button", { name, exact: true });
const NEW = "New in I5";

await page.goto(producerUrl + "/");
await page.getByTestId("tab-chats").waitFor();
await wait(800);
await scene("Questions the AI handed over", "The AI answers routine questions. Anything that needs the farmer lands in 1:1 chats.", NEW);
await tap(page.getByTestId("tab-chats"), { after: 1200 });
await tap(page.getByTestId("chat-choice-private"), { after: 2200 });

await scene("Answer the buyer directly", "Reply to the exact question the AI passed on. The buyer sees it in the same chat.", NEW);
await tap(page.getByTestId("chat-row-first"), { after: 1500 });
const original = page.getByTestId(/^chat-message-/).filter({ hasText: question }).last();
await original.scrollIntoViewIfNeeded();
await wait(900);
await tap(original.getByRole("button", { name: "답장 요청에 답장", exact: true }), { after: 900 });
await type(page.getByRole("textbox", { name: "메시지", exact: true }), "9월 초가 마지막 방제였어요. 수확 전 40일 넘게 쉬었어요.");
await tap(button("전송"), { after: 2200 });

await scene("Post news with photos", "Share today's harvest in the farm's news room. Followers can like and reply.", NEW);
await page.goto(producerUrl + "/chats");
await tap(page.getByTestId("chat-choice-news"), { after: 1500 });
await tap(button("사진·영상"), { after: 1200 });
const chooser = page.waitForEvent("filechooser");
await tap(button("사진·영상 추가"), { after: 0 });
await (await chooser).setFiles("apps/producer/public/photos/tangerine-box.jpg");
await button("사진 빼기").waitFor().catch(() => {});
await wait(1000);
await type(page.getByRole("textbox", { name: "소식 내용", exact: true }), "오늘 아침에 딴 하우스 감귤이에요 🍊 실측 12.1Brix!");
await tap(button("올리기"), { after: 2800 });
const replies = page.getByRole("button", { name: /답장 \d+ 모아 보기/ }).first();
if (await replies.count()) {
  await tap(replies, { after: 2200 });
  await tap(page.getByRole("button", { name: "닫기", exact: true }).last(), { after: 600 });
}

await scene("Orders as cards, top fans marked", "Each order is a card with its status. Returning fans are flagged, and the farmer can leave them a note.", NEW);
await page.goto(producerUrl + "/ship");
const fanCard = page.getByTestId("order-card-FC-1007-0042");
await fanCard.waitFor();
await wait(900);
await fanCard.scrollIntoViewIfNeeded();
await wait(1400);
await tap(page.getByTestId("farmer-note-FC-1007-0042"), { after: 900 });
await type(page.getByRole("dialog").getByRole("textbox").first(), "늘 찾아 주셔서 고마워요. 제일 단 것들로 골라 담을게요!");
await tap(button("쪽지 저장"), { after: 2600 });

await finish();
