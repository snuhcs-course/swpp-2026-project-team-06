// I5 demo, consumer part (DEV-398). Fresh synthetic account; login happens off camera.
import { segment, freshConsumer, call, consumerUrl } from "./kit.mjs";

const token = await freshConsumer("귤탐험가");
await call("POST", "/api/auth/me/addresses", token, {
  recipientName: "귤탐험가", recipientPhone: "010-0000-0000", postalCode: "04001",
  address: "서울 마포구 월드컵북로 12", addressDetail: "101호", isDefault: true,
});
const { page, scene, cut, tap, type, wait, scroll, finish } = await segment("consumer", "farmclub · Consumer app", { consumerToken: token });
const button = (name, exact = true) => page.getByRole("button", { name, exact });
const NEW = "New in I5";

await page.goto(consumerUrl + "/");
await page.getByTestId("stage-price-note").waitFor();
await wait(800);
await scene("One home to browse", "Scroll through farm news, every farm, and this season's products.", NEW);
await wait(1200);
await scroll(330);
await wait(1400);
await scroll(520);
await wait(1800);
await scroll(-850);
await wait(600);

await scene("Each farm has its own page", "Tap a farm to see its photo, farm temperature, story and what it sells.", NEW);
await tap(page.getByText("강씨네 귤밭", { exact: true }).nth(1), { after: 1800 });
await page.getByTestId("farm-hero").waitFor();
await scroll(380);
await wait(1500);
await scroll(-380);

await scene("Follow, and see your fan number", "Following tells you which number fan you are for this farm.", NEW);
await tap(button("팔로우"), { after: 2800 });
await page.getByTestId("follow-welcome").waitFor();
await wait(1200);

await scene("Collect fan badges", "Your fan card on the farm page holds badges: first order, early bird, first review, regular.", NEW);
await tap(button("농가 소개 보기"), { after: 1000 });
const card = page.getByTestId("fan-card");
await card.scrollIntoViewIfNeeded();
await wait(1600);
await tap(page.getByTestId("fan-badge-early_bird"), { after: 2400 });
await tap(page.getByRole("button", { name: "닫기", exact: true }).last(), { after: 800 });

await scene("Like and comment on farm posts", "In the farm's news room, like a post and reply to it.", NEW);
await tap(button("소식방"), { after: 1600 });
const post = page.getByTestId("news-card").first();
await post.scrollIntoViewIfNeeded();
await wait(800);
await tap(post.getByRole("button", { name: "좋아요", exact: true }), { after: 1100 });
await tap(post.getByRole("button", { name: "농가에 답장" }), { after: 800 });
await type(page.getByRole("textbox").last(), "사진만 봐도 달아 보여요! 첫 수확 기다릴게요 🍊");
await tap(button("전송"), { after: 2200 });

await scene("Order, then keep the receipt", "Reserve a box, send the transfer, and get a receipt with every detail.", "");
await page.goto(consumerUrl + "/products/p-house");
await button("예약하기").waitFor();
await wait(1000);
await tap(button("예약하기"), { after: 1200 });
await tap(button("주문서로"), { after: 1500 });
await tap(page.getByRole("checkbox", { name: "모두 동의해요" }), { after: 900 });
await tap(page.getByRole("button", { name: /^[\d,]+원 예약하기$/ }), { after: 2000 });
await page.waitForURL(/\/pay/);
await wait(900);
await tap(button("입금을 마쳤어요"), { after: 1800 });
await page.waitForURL(/\/done/);
await wait(1200);
await scroll(420);
await wait(2000);
cut();

await scene("Orders and challenges", "My orders lists every receipt; challenges fill in as you follow, like and say hello.", NEW);
await page.goto(consumerUrl + "/orders");
await wait(2200);
await page.goto(consumerUrl + "/me/achievements");
await page.getByTestId("achievement-summary").waitFor();
await wait(1800);
await scroll(320);
await wait(1800);

await finish();
