// DEV-577: Mock도 서버처럼 생산자 탭 배지용 합계(GET /api/messaging/producer/chats/summary)를 준다.
// 목록 모든 페이지의 unreadCount·aiCheckRequests 합과 needsReply 대화 수와 같고, 토큰 없으면 목록처럼 막힌다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { mockTransport } = require("../.expo/mock-build/packages/api/src/mock/index.js");
const { reset, configureMockStorage } = require("../.expo/mock-build/packages/api/src/mock/db.js");
configureMockStorage({ read: () => null, write: () => {} });
const api = (method, path, token, body) =>
  mockTransport({ method, path, body, headers: { Authorization: token ? `Bearer ${token}` : "" } });
async function ok(...args) {
  const response = await api(...args);
  assert.equal(response.status, 200, JSON.stringify(response));
  return structuredClone(response.body);
}
const login = async (id, app) => (await ok("POST", "/api/auth/test-login", null, { userId: id, app })).accessToken;
const CHATS = "/api/messaging/producer/chats";

async function allRows(token) {
  const rows = [];
  let cursor;
  do {
    const qs = `limit=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    const page = await ok("GET", `${CHATS}?${qs}`, token);
    rows.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return rows;
}

test("DEV-577: summary equals the sums over every list page", async () => {
  reset();
  const producer = await login("u-kang", "producer");
  const rows = await allRows(producer);
  const summary = await ok("GET", `${CHATS}/summary`, producer);
  assert.deepEqual(summary, {
    unreadCount: rows.reduce((n, r) => n + r.unreadCount, 0),
    aiCheckRequests: rows.reduce((n, r) => n + (r.aiCheckRequests ?? 0), 0),
    needsReplyCount: rows.filter((r) => r.needsReply).length,
  });
  assert.ok(rows.length > 1);
});

test("DEV-577: summary answers like the list without a token", async () => {
  reset();
  const response = await api("GET", `${CHATS}/summary`, null);
  const listed = await api("GET", CHATS, null);
  assert.equal(response.status, listed.status);
  assert.notEqual(response.status, 200);
});
