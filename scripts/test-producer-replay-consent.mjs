// DEV-588: 생산자 앱 화면 사용 기록(앱 세션 리플레이) 동의(apps/producer/src/lib/replayConsent.ts).
// 미응답·거절이면 꺼짐, 동의하면 켜짐, 철회하면 꺼짐. 묻는 때와 회원별 저장도 본다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  REPLAY_CONSENT_KEY,
  readReplayConsent,
  replayConsentKey,
  replayOn,
  shouldAskReplayConsent,
  writeReplayConsent,
} from "../apps/producer/src/lib/replayConsent.ts";

function memoryStore() {
  const map = new Map();
  return {
    map,
    read: (k) => (map.has(k) ? map.get(k) : null),
    write: (k, v) => (v === null ? map.delete(k) : map.set(k, v)),
  };
}

test("DEV_588 no answer means replay stays off", () => {
  const store = memoryStore();
  const consent = readReplayConsent(store, "u-farmer");
  assert.equal(consent, null);
  assert.equal(replayOn("u-farmer", consent), false);
});

test("DEV_588 declining keeps replay off", () => {
  const store = memoryStore();
  writeReplayConsent(store, "u-farmer", "denied");
  const consent = readReplayConsent(store, "u-farmer");
  assert.equal(consent, "denied");
  assert.equal(replayOn("u-farmer", consent), false);
});

test("DEV_588 agreeing turns replay on, and only for a logged-in user", () => {
  const store = memoryStore();
  writeReplayConsent(store, "u-farmer", "granted");
  const consent = readReplayConsent(store, "u-farmer");
  assert.equal(replayOn("u-farmer", consent), true);
  assert.equal(replayOn(null, consent), false, "로그아웃하면 끈다");
});

test("DEV_588 withdrawing in settings turns replay off again", () => {
  const store = memoryStore();
  writeReplayConsent(store, "u-farmer", "granted");
  writeReplayConsent(store, "u-farmer", "denied");
  assert.equal(replayOn("u-farmer", readReplayConsent(store, "u-farmer")), false);
});

test("DEV_588 the answer is stored per member under a SecureStore-safe key", () => {
  const store = memoryStore();
  writeReplayConsent(store, "u-farmer", "granted");
  assert.equal(replayConsentKey("u-farmer"), `${REPLAY_CONSENT_KEY}.u-farmer`);
  assert.match(replayConsentKey("u-farmer"), /^[A-Za-z0-9._-]+$/);
  assert.equal(readReplayConsent(store, "u-other"), null, "같은 기기의 다른 계정은 이어받지 않는다");
  assert.equal(readReplayConsent(store, null), null);
  store.write(replayConsentKey("u-broken"), "yes");
  assert.equal(readReplayConsent(store, "u-broken"), null, "깨진 값은 미응답");
});

test("DEV_588 the prompt shows once for a logged-in member who has not answered, only where replay is possible", () => {
  const base = { available: true, userId: "u-farmer", consent: null, dismissed: false };
  assert.equal(shouldAskReplayConsent(base), true);
  assert.equal(shouldAskReplayConsent({ ...base, available: false }), false, "웹·키 없는 빌드");
  assert.equal(shouldAskReplayConsent({ ...base, userId: null }), false);
  assert.equal(shouldAskReplayConsent({ ...base, consent: "granted" }), false);
  assert.equal(shouldAskReplayConsent({ ...base, consent: "denied" }), false);
  assert.equal(shouldAskReplayConsent({ ...base, dismissed: true }), false, "이번 실행에 닫았으면 다시 묻지 않는다");
});

test("DEV_588 the session turns replay on from the stored answer, and the prompt and settings row use the agreed copy", () => {
  const read = (p) => readFileSync(new URL(`../apps/producer/src/${p}`, import.meta.url), "utf8");
  const session = read("lib/session.tsx");
  assert.match(session, /useSessionReplay\("producer", replayOn\(replayUserId, replayConsent\)\)/);
  assert.match(session, /const replayUserId = checked \? \(user\?\.userId \?\? null\) : null;/, "확인한 사용자로만");
  const sheet = read("lib/ReplayConsentSheet.tsx");
  for (const copy of [
    "화면 사용 기록을 수집해도 될까요?",
    "문제가 생겼을 때 원인을 찾는 데만 써요. 입력한 내용과 사진은 가려져요.",
    'label="동의"',
    'label="동의 안 함"',
    'label="화면 사용 기록 수집"',
  ])
    assert.ok(sheet.includes(copy), copy);
  assert.match(read("app/(tabs)/_layout.tsx"), /<ReplayConsentPrompt \/>/);
  assert.match(read("app/(tabs)/settings.tsx"), /<ReplayConsentRow \/>/);
  assert.match(read("app/_layout.tsx"), /<ReplayMask app="producer">/);
});
