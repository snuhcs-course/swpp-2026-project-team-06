// DEV-525 환영 화면(/welcome) 규칙. 화면 흐름은 scripts/e2e/welcome.spec.ts가 본다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { WELCOME_SEEN, shouldShowWelcome } from "../apps/consumer/src/lib/welcomeRule.ts";

const root = path.resolve(import.meta.dirname, "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");

test("AC_01_39 first visit without a token and without the seen mark shows the welcome screen", () => {
  assert.equal(shouldShowWelcome(false, null), true);
});

test("AC_01_39 browsing once (seen mark) or being logged in skips the welcome screen", () => {
  assert.equal(shouldShowWelcome(false, "1"), false);
  assert.equal(shouldShowWelcome(true, null), false);
  assert.equal(shouldShowWelcome(true, "1"), false);
  assert.equal(WELCOME_SEEN, "welcome-seen");
});

test("AC_01_39 only home (/) redirects; the welcome route sits outside the tabs so the tab bar is hidden", () => {
  const home = read("apps/consumer/src/app/(tabs)/index.tsx");
  assert.match(home, /needsWelcome/);
  assert.match(home, /<Redirect href="\/welcome" \/>/);
  // 탭 밖(루트 스택) 화면
  assert.doesNotThrow(() => read("apps/consumer/src/app/welcome.tsx"));
  assert.throws(() => read("apps/consumer/src/app/(tabs)/welcome.tsx"));
});

test("AC_01_40 logout (and withdrawal, which calls logout) goes to the welcome screen", () => {
  const session = read("apps/consumer/src/lib/session.tsx");
  const logout = session.slice(session.indexOf("const logout = useCallback"), session.indexOf("useAnalytics("));
  assert.match(logout, /router\.replace\("\/welcome"\)/);
  assert.doesNotMatch(logout, /router\.replace\("\/"\)/);
  // 한 번 로그인하면 기억해 나중에 로그인이 풀려도 홈에서 환영으로 튕기지 않는다
  assert.match(session, /markWelcomeSeen\(\)/);
});

test("AC_01_40 the welcome screen and the login screen start Kakao through the same function", () => {
  const welcome = read("apps/consumer/src/app/welcome.tsx");
  const login = read("apps/consumer/src/app/login.tsx");
  for (const src of [welcome, login]) assert.match(src, /startKakaoLogin\(/);
  assert.doesNotMatch(login, /beginKakaoLogin|openKakaoAuth/);
});
