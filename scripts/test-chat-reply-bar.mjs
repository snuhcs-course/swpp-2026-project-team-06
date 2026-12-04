// DEV-568 (FEAT-12 AC-12-26): 소비자가 농가·AI 말풍선을 한 번 누르면 ‘답장 | 복사’ 줄이 열린다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { canQuickReply, nextQuickReply } from "../packages/ui/src/chatReplyBar.ts";

const consumer = { producer: false, replies: true };

test("test_AC_12_26 consumer farm and AI text bubbles get the tap reply bar", () => {
  assert.equal(canQuickReply({ senderType: "PRODUCER", body: "네, 맞춰드릴게요" }, consumer), true);
  assert.equal(canQuickReply({ senderType: "AI", body: "당도는 11.8Brix예요" }, consumer), true);
});

test("test_AC_12_26 own bubbles, photo or emoticon only bubbles keep the menu only", () => {
  assert.equal(canQuickReply({ senderType: "CONSUMER", body: "내 질문" }, consumer), false);
  assert.equal(canQuickReply({ senderType: "PRODUCER", body: "" }, consumer), false);
  assert.equal(canQuickReply({ senderType: "PRODUCER", body: null }, consumer), false);
  assert.equal(canQuickReply({ senderType: "AI", body: "", emoticonId: "e-1" }, consumer), false);
});

test("test_AC_12_26 producer screens and rooms without replies get no bar", () => {
  assert.equal(canQuickReply({ senderType: "CONSUMER", body: "질문" }, { producer: true, replies: true }), false);
  assert.equal(canQuickReply({ senderType: "AI", body: "AI 안내" }, { producer: true, replies: true }), false);
  assert.equal(canQuickReply({ senderType: "PRODUCER", body: "문의 답" }, { producer: false, replies: false }), false);
});

test("test_AC_12_26 tapping toggles the same bubble, moves to another, closes on others", () => {
  assert.equal(nextQuickReply(null, { id: "m-5", eligible: true }), "m-5");
  assert.equal(nextQuickReply("m-5", { id: "m-5", eligible: true }), null);
  assert.equal(nextQuickReply("m-5", { id: "m-2", eligible: true }), "m-2");
  assert.equal(nextQuickReply("m-5", { id: "m-3", eligible: false }), null);
  assert.equal(nextQuickReply(null, { id: "m-3", eligible: false }), null);
});
