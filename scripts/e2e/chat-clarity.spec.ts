import path from "node:path";
import { expect, test } from "./fixtures";
import { apiLogin, apiUrl, consumerUrl, loginConsumer } from "./helpers";

const captures = path.join(process.cwd(), "docs/design/proposals/DEV-615-616");
const notice = "AI가 등록된 정보로 먼저 안내해요. 확인이 필요한 질문은 농가에 전달해요.";
const farmerNotice = "농가가 직접 답변해요. 답변이 오면 이 대화에서 확인할 수 있어요.";
const endpoint = "/api/messaging/chats/f-halla/messages";

for (const width of [320, 360, 390, 430]) {
  test(`FB-01-A/B and FB-02-A/B: grouped product inquiry and response notice at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await loginConsumer(page);
    await page.goto(consumerUrl + "/chats");
    await page.getByTestId("chat-start-inquiry").click();
    const kang = page.getByTestId("inquiry-farm-f-kang");
    await expect(kang).toHaveCount(1);
    await expect(kang.getByRole("heading", { name: "강씨네 귤밭", exact: true })).toHaveCount(1);
    const products = kang.getByTestId("inquiry-product");
    expect(await products.count()).toBeGreaterThan(1);
    await expect(page.getByTestId("inquiry-farm-f-halla")).toHaveCount(1);
    await kang.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(captures, `after-chooser-${width}.png`) });
    await page.getByTestId("inquiry-search").fill("없는 상품");
    await expect(page.getByText("찾는 상품이 없어요", { exact: true })).toBeVisible();
    await page.getByTestId("inquiry-search").fill("강씨네귤밭");
    await expect(page.getByTestId("inquiry-farm-f-halla")).toHaveCount(0);
    const label = await products.first().getAttribute("aria-label");
    await products.first().click();
    await expect(page).toHaveURL(/\/chats\/f-kang\?.*productId=/);
    expect(new URL(page.url()).searchParams.get("productId")).toBeTruthy();
    expect(label).toContain("강씨네 귤밭");
    await expect(page.getByTestId("chat-response-notice")).toHaveText(farmerNotice);
    await page.screenshot({ path: path.join(captures, `after-farmer-${width}.png`) });
    await page.goto(consumerUrl + "/chats/f-halla");
    await expect(page.getByTestId("chat-response-notice")).toHaveText(notice);
    await expect(page.getByTestId("header-badge")).toHaveText("24시간 상담");
    await page.screenshot({ path: path.join(captures, `after-ai-${width}.png`) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test("FB-01-D: duplicate follow records across pages create one farm group", async ({ page }) => {
  await loginConsumer(page);
  let original: any;
  await page.route("**/api/farms/following*", async route => {
    const cursor = new URL(route.request().url()).searchParams.get("cursor");
    if (!original) original = await (await route.fetch()).json();
    return route.fulfill({ json: { items: [...original.items, ...original.items], nextCursor: cursor ? null : "fb-page2" } });
  });
  await page.goto(consumerUrl + "/chats");
  await page.getByTestId("chat-start-inquiry").click();
  await expect(page.getByTestId("inquiry-farm-f-kang")).toHaveCount(1);
  await expect(page.getByTestId("inquiry-farm-f-halla")).toHaveCount(1);
  const names = await page.getByTestId("inquiry-product").evaluateAll(rows => rows.map(r => r.getAttribute("aria-label")));
  expect(new Set(names).size).toBe(names.length);
});

test("FB-01-E: full and partial failures recover without losing search or duplicating groups", async ({ page }) => {
  await loginConsumer(page);
  let listFails = true, detailFails = true;
  await page.route("**/api/farms/following*", r => listFails ? r.abort("failed") : r.continue());
  await page.route("**/api/farms/f-kang", r => detailFails ? r.abort("failed") : r.continue());
  await page.goto(consumerUrl + "/chats");
  await page.getByTestId("chat-start-inquiry").click();
  await expect(page.getByText("상품을 불러오지 못했어요", { exact: true })).toBeVisible();
  await page.getByTestId("inquiry-search").fill("강씨네");
  listFails = false;
  await page.getByRole("button", { name: "다시 시도", exact: true }).click();
  await expect(page.getByText("일부 농가 상품을 불러오지 못했어요", { exact: true })).toBeVisible();
  await expect(page.getByTestId("inquiry-search")).toHaveValue("강씨네");
  detailFails = false;
  await page.getByRole("button", { name: "다시 시도", exact: true }).click();
  await expect(page.getByTestId("inquiry-farm-f-kang")).toHaveCount(1);
  await expect(page.getByText("일부 농가 상품을 불러오지 못했어요", { exact: true })).toHaveCount(0);
});

for (const state of ["no-follows", "no-products"]) {
  test(`FB-01-E: honest empty state ${state}`, async ({ page }) => {
    await loginConsumer(page);
    if (state === "no-follows")
      await page.route("**/api/farms/following*", r => r.fulfill({ json: { items: [], nextCursor: null } }));
    else await page.route(/\/api\/farms\/f-[a-z]+$/, async r => {
      const json = await (await r.fetch()).json(); return r.fulfill({ json: { ...json, products: [] } });
    });
    await page.goto(consumerUrl + "/chats");
    await page.getByTestId("chat-start-inquiry").click();
    await expect(page.getByText(state === "no-follows" ? "팔로우한 농가와 채팅할 수 있어요" : "팔로우한 농가에 아직 상품이 없어요", {exact:true})).toBeVisible();
    await expect(page.getByRole("button", {name:"농가 둘러보기",exact:true})).toBeVisible();
  });
}

test("FB-02-B/C: real server mode changes update notice, preserve draft and historical authors", async ({page,request}) => {
  const producer = await apiLogin(request,"u-kang","producer");
  const consumer = await apiLogin(request,"u-minji","consumer");
  const ph = {Authorization:`Bearer ${producer}`}, ch = {Authorization:`Bearer ${consumer}`};
  const settingsUrl = apiUrl + "/api/farms/me/ai-settings";
  const modeUrl = apiUrl + "/api/messaging/producer/chats/u-minji/ai-mode";
  const chatUrl = apiUrl + "/api/messaging/chats/f-kang/messages";
  const original = await (await request.get(settingsUrl,{headers:ph})).json();
  const oldThread = (await (await request.get(chatUrl,{headers:ch})).json()).thread;
  async function mode(value:string) {
    const thread=(await (await request.get(chatUrl,{headers:ch})).json()).thread;
    const result=await request.put(modeUrl,{headers:{...ph,"Idempotency-Key":crypto.randomUUID()},data:{mode:value,version:thread.version}});
    expect(result.ok(),await result.text()).toBeTruthy();
  }
  async function enabled(value:boolean) {
    const current=await (await request.get(settingsUrl,{headers:ph})).json();
    const result=await request.put(settingsUrl,{headers:{...ph,"Idempotency-Key":crypto.randomUUID()},data:{...current,enabled:value}});
    expect(result.ok(),await result.text()).toBeTruthy();
  }
  try {
    await enabled(true); await mode("AUTO");
    await loginConsumer(page); await page.goto(consumerUrl + "/chats/f-kang");
    await expect(page.getByTestId("chat-response-notice")).toHaveText(notice);
    const composer=page.getByRole("textbox",{name:"메시지",exact:true});
    await composer.fill("아직 보내지 않은 질문");
    const authors=await page.getByTestId("ai-answer-bubble").count();
    await enabled(false);
    await expect(page.getByTestId("chat-response-notice")).toHaveText(farmerNotice);
    expect((await (await request.get(chatUrl,{headers:ch})).json()).thread.aiMode).toBe("AUTO");
    await expect(page.getByTestId("header-badge")).toHaveCount(0);
    await expect(composer).toHaveValue("아직 보내지 않은 질문");
    await enabled(true);
    await expect(page.getByTestId("chat-response-notice")).toHaveText(notice);
    expect(await page.getByTestId("ai-answer-bubble").count()).toBe(authors);
    await expect(composer).toHaveValue("아직 보내지 않은 질문");
  } finally { await enabled(original.enabled); await mode(oldThread.aiMode); }
});

test("FB-02-E: missing response mode and failed polling stay neutral and retry preserves draft",async({page})=>{
  await loginConsumer(page);
  let missing=true, failed=false;
  await page.route("**"+endpoint+"*",async route=>{
    if(route.request().method()!=="GET")return route.continue();
    if(failed)return route.abort("failed");
    const json=await(await route.fetch()).json();
    if(missing)delete json.farmReply;
    return route.fulfill({json});
  });
  await page.goto(consumerUrl+"/chats/f-halla");
  await expect(page.getByTestId("chat-response-notice")).toContainText("응대 방식을 확인하지 못했어요");
  await expect(page.getByTestId("header-badge")).toHaveCount(0);
  const composer=page.getByRole("textbox",{name:"메시지",exact:true});await composer.fill("실패해도 남는 초안");
  missing=false;await page.getByRole("button",{name:"응대 방식 다시 확인",exact:true}).click();
  await expect(page.getByTestId("chat-response-notice")).toHaveText(notice);
  failed=true;
  await expect(page.getByTestId("chat-response-notice")).toContainText("응대 방식을 확인하지 못했어요");
  await expect(page.getByTestId("header-badge")).toHaveCount(0);
  failed=false;await page.getByRole("button",{name:"응대 방식 다시 확인",exact:true}).click();
  await expect(page.getByTestId("chat-response-notice")).toHaveText(notice);
  await expect(composer).toHaveValue("실패해도 남는 초안");
});

test("FB-01-B/D and FB-02-A/D: first empty conversation reuses thread, sends selected context and labels AI",async({page,request})=>{
  // Use a fresh consumer/farm pair in the runner's disposable DB. The older restoration
  // fixture intentionally allows only prefixed human messages and must not be weakened for AI output.
  expect(["localhost", "127.0.0.1"]).toContain(new URL(process.env.DATABASE_URL!).hostname);
  const token=await apiLogin(request,"u-seojun","consumer");
  const headers={Authorization:`Bearer ${token}`};
  const farmId="f-hyodon", messages="/api/messaging/chats/"+farmId+"/messages";
  const detailResponse=await request.get(apiUrl+"/api/farms/"+farmId,{headers});
  expect(detailResponse.ok()).toBeTruthy();
  const productId=(await detailResponse.json()).products[0].productId;
  expect((await request.get(apiUrl+messages,{headers})).status()).toBe(404);
  await loginConsumer(page,"이서준");
  await page.goto(consumerUrl+"/chats/"+farmId+"?start=1&productId="+productId);
  await expect(page.getByTestId("chat-response-notice")).toHaveText(notice);
  const first=await(await request.get(apiUrl+messages,{headers})).json();
  expect(first.items).toHaveLength(0);
  await page.reload();
  await expect(page.getByTestId("chat-response-notice")).toHaveText(notice);
  const reloaded=await(await request.get(apiUrl+messages,{headers})).json();
  expect(reloaded.thread.threadId).toBe(first.thread.threadId);
  const composer=page.getByRole("textbox",{name:"메시지",exact:true});
  await composer.fill("배송은 언제예요?");
  const sent=page.waitForRequest(r=>r.method()==="POST"&&new URL(r.url()).pathname===messages);
  await page.getByRole("button",{name:"전송",exact:true}).click();
  expect((await sent).postDataJSON().productId).toBe(productId);
  await expect(page.getByTestId("ai-answer-bubble").first()).toContainText("AI 안내");
  await expect(page.getByTestId("chat-response-notice")).toHaveText(notice);
  await composer.fill("농약은 얼마나 치세요?");
  const forwarded=page.waitForResponse(r=>r.request().method()==="POST"&&new URL(r.url()).pathname===messages);
  await page.getByRole("button",{name:"전송",exact:true}).click();
  const handoff=await (await forwarded).json();
  expect(handoff.reply.handoffStatus).toBe("FORWARDED");
  const handoffBubble=page.getByTestId("ai-answer-bubble").filter({hasText:handoff.reply.body});
  await expect(handoffBubble).toBeVisible();
  await expect(handoffBubble).toContainText("농가에 답변을 요청했어요");
  await expect(handoffBubble).not.toContainText("읽었어요");
});

test("FB-02: news and operator support never show the private farm response notice",async({page})=>{
  await loginConsumer(page);
  for(const route of ["/news/f-kang","/chats/support"]){
    await page.goto(consumerUrl+route);
    await expect(page.getByRole("textbox").last()).toBeVisible();
    await expect(page.getByTestId("chat-response-notice")).toHaveCount(0);
  }
});


test("FB-02-C/E: delayed older mode cannot overwrite a newer successful refresh", async ({page}) => {
  await loginConsumer(page);
  let calls=0;
  let release!:()=>void;
  const gate=new Promise<void>(r=>{release=r;});
  let holding!:()=>void;
  const held=new Promise<void>(r=>{holding=r;});
  await page.route("**"+endpoint+"*",async route=>{
    if(route.request().method()!=="GET")return route.continue();
    const json=await(await route.fetch()).json();
    calls++;
    if(calls===1)delete json.farmReply;
    else if(calls===2){holding();await gate;}
    else json.farmReply={mode:"FARM",typicalReplyHours:null};
    await route.fulfill({json});
  });
  try {
    await page.goto(consumerUrl+"/chats/f-halla");
    await expect(page.getByTestId("chat-response-notice")).not.toHaveText(notice);
    // The notice has a single retry button; do not depend on the translated copy here.
    await page.getByTestId("chat-response-notice").getByRole("button").click();
    await held;
    await expect(page.getByTestId("chat-response-notice")).toHaveText(farmerNotice);
    const old = page.waitForResponse(async r => r.url().includes(endpoint) &&
      r.request().method()==="GET" && (await r.json()).farmReply?.mode==="AI");
    release();
    await old;
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect.poll(()=>calls).toBeGreaterThanOrEqual(3);
    await expect(page.getByTestId("chat-response-notice")).toHaveText(farmerNotice);
    await expect(page.getByTestId("header-badge")).toHaveCount(0);
  } finally {release();}
});
