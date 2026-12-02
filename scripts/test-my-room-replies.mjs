import assert from "node:assert/strict";
import { test } from "node:test";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import path from "node:path";
import { once } from "node:events";

// DEV-538: 1:1 목록 응답 주체와 게시물별 '내 댓글'·예전 답장의 Mock 계약(서버 test_chat_reply_mode_my_replies.py와 같은 규칙).
async function startMock(dir) {
  const child = spawn(process.execPath, ["scripts/mock-server.mjs"], {
    env: { ...process.env, FARMCLUB_MOCK_PORT: "0", FARMCLUB_MOCK_DIR: dir },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let out = "",
    err = "";
  child.stderr.on("data", (d) => (err += d));
  const base = await new Promise((resolve, reject) => {
    child.stdout.on("data", (d) => {
      const m = /Shared Mock: (http:\/\/\S+)\r?\n/.exec((out += d));
      if (m) resolve(m[1]);
    });
    child.once("close", (code, signal) =>
      reject(new Error(`Mock server exited before listening (exit ${code ?? signal}): ${err.trim() || "no stderr"}`)),
    );
  });
  return { child, base };
}

test("AC-12-24/15-16/15-17: Mock chat list reply mode and my-replies follow the server contract", async () => {
  const dir = mkdtempSync(path.resolve(".expo/my-replies-test-"));
  const { child, base } = await startMock(dir);
  let n = 0;
  async function api(method, url, token, body) {
    const r = await fetch(base + url, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(method !== "GET" ? { "Idempotency-Key": `k-${++n}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  }
  const room = "/api/messaging/rooms/f-kang";
  const ids = (res) => {
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body.items.map((m) => m.messageId);
  };
  const chats = async (token) =>
    Object.fromEntries((await api("GET", "/api/messaging/chats", token)).body.items.map((c) => [c.farmId, c]));
  try {
    const login = async (userId, app) =>
      (await api("POST", "/api/auth/test-login", null, { userId, app })).body.accessToken;
    const minji = await login("u-minji", "consumer"),
      seojun = await login("u-seojun", "consumer"),
      producer = await login("u-kang", "producer");

    // AC-13-9 목록 farmReplyMode = 대화 조회 farmReply.mode
    const sameAsRoom = async () => {
      const list = Object.values(await chats(minji)).filter((c) => !c.isSupport);
      assert.ok(list.length > 0);
      for (const c of list) {
        const page = (await api("GET", `/api/messaging/chats/${c.farmId}/messages`, minji)).body;
        assert.equal(c.farmReplyMode, page.farmReply.mode, c.farmId);
      }
    };
    await sameAsRoom();
    const settings = (await api("GET", "/api/farms/me/ai-settings", producer)).body;
    assert.equal((await api("PUT", "/api/farms/me/ai-settings", producer, { ...settings, enabled: false })).status, 200);
    await sameAsRoom();
    assert.equal((await chats(minji))["f-kang"].farmReplyMode, "FARM");
    assert.equal((await api("POST", "/api/messaging/support/messages", minji, { text: "문의" })).status, 200);
    const support = Object.values(await chats(minji)).filter((c) => c.isSupport);
    assert.equal(support.length, 1);
    assert.equal(support[0].farmReplyMode, "FARM");

    // AC-15-12 게시물별 내 댓글: 본인 답장 중 그 소식에 연결된 것만, 오래된 순
    assert.equal((await api("PUT", "/api/farms/f-kang/follow", seojun)).status, 200);
    const send = async (token, text, broadcastId) =>
      (await api("POST", `${room}/messages`, token, { text, ...(broadcastId ? { broadcastId } : {}) })).body.messageId;
    const a = await send(seojun, "공개 소식에 답장", "n-2");
    const b = await send(seojun, "두 번째", "n-2");
    const m = await send(minji, "민지 답장", "n-2");
    // Mock 시계는 실제 시각이라 같은 ms에 보낸 둘의 순서는 (시각, id) 규칙에 맡기고 집합·정렬만 본다
    const all = await api("GET", `${room}/broadcasts/n-2/my-replies`, seojun);
    assert.deepEqual([...ids(all)].sort(), [a, b].sort());
    const times = all.body.items.map((x) => x.createdAt);
    assert.deepEqual(times, [...times].sort());
    assert.deepEqual(ids(await api("GET", `${room}/broadcasts/n-2/my-replies`, minji)), [m]);
    const first = await api("GET", `${room}/broadcasts/n-2/my-replies?limit=1`, seojun);
    const second = await api("GET", `${room}/broadcasts/n-2/my-replies?limit=1&cursor=${first.body.nextCursor}`, seojun);
    assert.deepEqual([...ids(first), ...ids(second)], ids(all));
    const item = (await api("GET", `${room}/broadcasts/n-2/my-replies`, seojun)).body.items[0];
    assert.equal(item.senderRole, "CONSUMER");
    assert.equal("answersBroadcastId" in item, false);

    // 권한: 다른 농가·없는 소식 404, 생산자 403, 비로그인 401
    assert.equal((await api("GET", `${room}/broadcasts/n-3/my-replies`, seojun)).status, 404);
    assert.equal((await api("GET", `${room}/broadcasts/n-404/my-replies`, seojun)).status, 404);
    assert.equal((await api("GET", `${room}/broadcasts/n-2/my-replies`, producer)).status, 403);
    assert.equal((await api("GET", `${room}/broadcasts/n-2/my-replies`, null)).status, 401);
    // AC-15-1·8: 팔로우를 끊으면 팔로워 전용 소식은 404, 공개 소식의 본인 답장은 그대로
    assert.equal((await api("DELETE", "/api/farms/f-kang/follow", seojun)).status < 300, true);
    assert.equal((await api("GET", `${room}/broadcasts/n-1/my-replies`, seojun)).status, 404);
    assert.deepEqual(ids(await api("GET", `${room}/broadcasts/n-2/my-replies`, seojun)), ids(all));

    // 예전 답장: 소식이 하나도 없을 때 보낸 답장. 지운 소식은 404
    for (const id of ["n-1", "n-2"]) assert.equal((await api("DELETE", `/api/messaging/news/${id}`, producer)).status, 204);
    assert.equal((await api("GET", `${room}/broadcasts/n-2/my-replies`, minji)).status, 404);
    const old = await send(minji, "소식 없을 때 답장");
    assert.deepEqual(ids(await api("GET", `${room}/unlinked-replies`, minji)), [old]);
    assert.deepEqual(ids(await api("GET", `${room}/unlinked-replies`, seojun)), []);
    assert.equal((await api("GET", `${room}/unlinked-replies`, producer)).status, 403);
    assert.equal((await api("GET", "/api/messaging/rooms/f-404/unlinked-replies", minji)).status, 404);
  } finally {
    if (child.exitCode === null) {
      const exit = once(child, "exit");
      child.kill();
      await exit;
    }
  }
});
