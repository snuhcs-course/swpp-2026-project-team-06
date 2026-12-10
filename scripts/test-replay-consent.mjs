// DEV-588(생산자 앱)·DEV-590(소비자 앱): 화면 사용 기록(앱 세션 리플레이) 동의(packages/analytics/src/replayConsent.ts, 두 앱 공용).
// 미응답·거절이면 꺼짐, 동의하면 켜짐, 철회하면 꺼짐, 로그아웃(둘러보기)이면 꺼짐. 묻는 때와 회원별 저장도 본다.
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
} from "../packages/analytics/src/replayConsent.ts";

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

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("DEV_588 DEV_590 both apps share one consent sheet with the agreed copy", () => {
  const sheet = read("packages/ui/src/ReplayConsentSheet.tsx");
  for (const copy of [
    "화면 사용 기록을 수집해도 될까요?",
    "문제가 생겼을 때 원인을 찾는 데만 써요. 입력한 내용과 사진은 가려져요.",
    'label="동의"',
    'label="동의 안 함"',
    'label="화면 사용 기록 수집"',
  ])
    assert.ok(sheet.includes(copy), copy);
  for (const app of ["producer", "consumer"])
    assert.doesNotMatch(
      read(`apps/${app}/src/app/(tabs)/_layout.tsx`),
      /화면 사용 기록을 수집해도/,
      `${app}: 문구는 공용 시트에만 둔다`,
    );
});

test("DEV_588 the producer session turns replay on from the stored answer, with the prompt and settings row", () => {
  const session = read("apps/producer/src/lib/session.tsx");
  assert.match(session, /useSessionReplay\("producer", replayOn\(replayUserId, replayConsent\)\)/);
  assert.match(session, /const replayUserId = checked \? \(user\?\.userId \?\? null\) : null;/, "확인한 사용자로만");
  const tabs = read("apps/producer/src/app/(tabs)/_layout.tsx");
  assert.match(tabs, /useReplayConsentPrompt\("producer", uid\)/);
  assert.match(tabs, /<ReplayConsentSheet visible=\{replay\.visible\} onAnswer=\{replay\.answer\} onClose=\{replay\.dismiss\} \/>/);
  const settings = read("apps/producer/src/app/(tabs)/settings.tsx");
  assert.match(settings, /replayAvailable\("producer"\) && user \?/);
  assert.match(settings, /<ReplayConsentRow consent=\{replay\.consent\} onAnswer=\{replay\.save\} \/>/);
  assert.match(read("apps/producer/src/app/_layout.tsx"), /<ReplayMask app="producer">/);
});

test("DEV_590 the consumer session records only for a checked, logged-in member who agreed", () => {
  const session = read("apps/consumer/src/lib/session.tsx");
  assert.match(session, /const replayUserId = ready \? \(user\?\.userId \?\? null\) : null;/, "확인한 로그인 사용자로만");
  assert.match(session, /useSessionReplay\("consumer", replayOn\(replayUserId, replayConsent\)\)/);
  // 둘러보기(로그아웃): userId가 없으면 동의 값과 상관없이 꺼짐
  assert.equal(replayOn(null, "granted"), false);
  assert.equal(replayOn(undefined, "granted"), false);
});

test("DEV_590 the consumer app asks once on the tabs after login, never while browsing logged out or behind a gate", () => {
  const tabs = read("apps/consumer/src/app/(tabs)/_layout.tsx");
  assert.match(tabs, /const badgeOn = !!user && !accountGated\(user\);/);
  assert.match(tabs, /useReplayConsentPrompt\(\s*"consumer",\s*badgeOn && tabsFocused \? uid : null,?\s*\)/);
  assert.match(tabs, /<ReplayConsentSheet\s+visible=\{replay\.visible\}\s+onAnswer=\{replay\.answer\}\s+onClose=\{replay\.dismiss\}\s*\/>/);
  const base = { available: true, consent: null, dismissed: false };
  assert.equal(shouldAskReplayConsent({ ...base, userId: null }), false, "둘러보기(로그아웃)는 묻지 않는다");
  assert.equal(shouldAskReplayConsent({ ...base, userId: "u-consumer" }), true);
});

test("DEV_590 the consumer 내 정보 settings have the withdraw row and the root wraps screens in ReplayMask", () => {
  const me = read("apps/consumer/src/app/(tabs)/me/index.tsx");
  assert.match(me, /const replay = useReplayConsent\(user\?\.userId\);/);
  assert.match(me, /replayAvailable\("consumer"\) \?/);
  assert.match(me, /<ReplayConsentRow consent=\{replay\.consent\} onAnswer=\{replay\.save\} \/>/);
  assert.match(read("apps/consumer/src/app/_layout.tsx"), /<ReplayMask app="consumer">/);
});

test("DEV_590 consumer and producer answers live under each app's own namespace and per member", () => {
  // 저장 이름은 앱 이름공간(configureApi namespace) 아래라 같은 기기의 두 앱이 서로 이어받지 않는다
  for (const app of ["consumer", "producer"])
    assert.match(read(`apps/${app}/src/lib/session.tsx`), new RegExp(`configureApi\\(\\{ namespace: "${app}"`));
  const store = memoryStore();
  writeReplayConsent(store, "u-consumer", "granted");
  assert.equal(replayOn("u-consumer", readReplayConsent(store, "u-consumer")), true, "동의하면 켜짐");
  writeReplayConsent(store, "u-consumer", "denied");
  assert.equal(replayOn("u-consumer", readReplayConsent(store, "u-consumer")), false, "철회하면 꺼짐");
});
