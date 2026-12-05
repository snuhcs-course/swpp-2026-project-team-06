// DEV-579: 생산자 채팅 탭 배지는 목록(GET /api/messaging/producer/chats)을 모든 페이지 받아 더하지 않고
// 합계(GET /api/messaging/producer/chats/summary) 한 번으로 읽는다. 배지 수는 예전 계산(목록 모든 페이지의
// unreadCount + aiCheckRequests 합)과 같아야 한다. Mock에서 안 읽음·확인 요청·읽음 처리 뒤마다 두 값을 비교한다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createRequire } from "node:module";

import { chatBadgeCount } from "../apps/producer/src/lib/chatBadge.ts";

const require = createRequire(import.meta.url);
const { mockTransport } = require("../.expo/mock-build/packages/api/src/mock/index.js");
const { db, reset, configureMockStorage } = require("../.expo/mock-build/packages/api/src/mock/db.js");
configureMockStorage({ read: () => null, write: () => {} });
let seq = 0;
const api = (method, path, token, body) =>
  mockTransport({ method, path, body, headers: { Authorization: token ? `Bearer ${token}` : "", "Idempotency-Key": `badge-${++seq}` } });
async function ok(...args) {
  const response = await api(...args);
  assert.equal(response.status, 200, JSON.stringify(response));
  return structuredClone(response.body);
}
const login = async (id, app) => (await ok("POST", "/api/auth/test-login", null, { userId: id, app })).accessToken;
const CHATS = "/api/messaging/producer/chats";

/** 예전 배지 계산: 목록을 모든 페이지(limit=1로 페이지를 일부러 나눔) 받아 안 읽음 + 확인 요청을 더한다 */
async function listBadge(token) {
  let sum = 0;
  let cursor;
  do {
    const page = await ok("GET", `${CHATS}?limit=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, token);
    for (const item of page.items) sum += item.unreadCount + (item.aiCheckRequests ?? 0);
    cursor = page.nextCursor;
  } while (cursor);
  return sum;
}
const summaryBadge = async (token) => chatBadgeCount(await ok("GET", `${CHATS}/summary`, token));

async function same(token, label) {
  const before = await listBadge(token);
  const after = await summaryBadge(token);
  assert.equal(after, before, label);
  return after;
}

test("DEV-579: chatBadgeCount is unread messages plus open AI answer check requests", () => {
  assert.equal(chatBadgeCount({ unreadCount: 0, aiCheckRequests: 0 }), 0);
  assert.equal(chatBadgeCount({ unreadCount: 3, aiCheckRequests: 2 }), 5);
  assert.equal(chatBadgeCount({ unreadCount: 0, aiCheckRequests: 1 }), 1);
});

test("DEV-579: badge from the summary equals the old sum over every list page as chats change", async () => {
  reset();
  const producer = await login("u-kang", "producer");
  const minji = await login("u-minji", "consumer");
  const seojun = await login("u-seojun", "consumer");
  // 시드에서 강영수 농가를 팔로우한 소비자는 김민지뿐이라, 대화가 이미 있는 이서준도 팔로우시켜 대화 두 곳에 쌓는다
  db().follows.push({ userId: "u-seojun", farmId: "f-kang" });
  const seen = [await same(producer, "seed")];

  await ok("POST", "/api/messaging/chats/f-kang/messages", minji, { text: "언제 보내 주시나요?" });
  await ok("POST", "/api/messaging/chats/f-kang/messages", seojun, { text: "몇 개 들어 있나요?" });
  await ok("POST", "/api/messaging/chats/f-kang/messages", seojun, { text: "선물 포장 되나요?" });
  seen.push(await same(producer, "after consumer messages"));
  assert.ok(seen[1] > seen[0], `new consumer messages raise the badge: ${seen}`);

  // AI 답변 확인 요청(DEV-296): 자동 답변을 소비자가 확인 요청하면 배지에 더해진다
  const settings = await ok("GET", "/api/farms/me/ai-settings", producer);
  await ok("PUT", "/api/farms/me/ai-settings", producer, { ...settings, smallOrderPolicy: "1kg부터 주문할 수 있어요." });
  const thread = db().threadMeta["f-kang:u-minji"];
  await ok("PUT", `${CHATS}/u-minji/ai-mode`, producer, { mode: "AUTO", version: thread.version });
  const sent = await ok("POST", "/api/messaging/chats/f-kang/messages", minji, { text: "소량 주문 되나요?" });
  assert.equal(sent.reply.senderType, "AI");
  const checksBefore = (await ok("GET", `${CHATS}/summary`, producer)).aiCheckRequests;
  await ok("POST", `/api/messaging/chats/f-kang/messages/${sent.reply.messageId}/report`, minji);
  assert.equal((await ok("GET", `${CHATS}/summary`, producer)).aiCheckRequests, checksBefore + 1);
  seen.push(await same(producer, "after an AI answer check request"));

  // 생산자가 대화를 열어 읽으면 그 대화의 안 읽음이 빠진다
  const last = db().threads["f-kang:u-seojun"].at(-1);
  await ok("PUT", `${CHATS}/u-seojun/read`, producer, { lastReadMessageId: last.messageId });
  seen.push(await same(producer, "after the producer reads a chat"));
  assert.ok(seen[3] < seen[2], `reading lowers the badge: ${seen}`);
});

test("DEV-579: the producer tab badge reads only the summary, not the chat list, and keeps the old value on failure", () => {
  const src = readFileSync("apps/producer/src/app/(tabs)/_layout.tsx", "utf8");
  assert.match(src, /messaging\s*\.producerChatsSummary\(\)/);
  assert.match(src, /setOpen\(chatBadgeCount\(s\)\)/);
  assert.doesNotMatch(src, /producerChats\(/);
  assert.doesNotMatch(src, /allPages/);
  assert.match(src, /\.catch\(\(\) => undefined\)/);
  assert.match(src, /setInterval\(load, 8000\)/);
});
