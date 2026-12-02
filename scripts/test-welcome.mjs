// DEV-525 환영 화면(/welcome) 규칙. 화면 흐름은 scripts/e2e/welcome.spec.ts가 본다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  WELCOME_BROWSED,
  WELCOME_TEST_SKIP,
  shouldShowWelcome,
} from "../apps/consumer/src/lib/welcomeRule.ts";

const root = path.resolve(import.meta.dirname, "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");

test("AC_01_39 logged out and not browsing yet this visit → welcome (every fresh open, PM 12/01)", () => {
  assert.equal(shouldShowWelcome(false, false), true);
});

test("AC_01_39 browsing chosen this visit, or logged in → no welcome", () => {
  assert.equal(shouldShowWelcome(false, true), false);
  assert.equal(shouldShowWelcome(true, false), false);
  assert.equal(shouldShowWelcome(true, true), false);
});

test("AC_01_39 browsing is remembered per visit (sessionStorage / this run), not on the device", () => {
  const src = read("apps/consumer/src/lib/welcome.ts");
  assert.equal(WELCOME_BROWSED, "welcome-browsed");
  assert.match(src, /sessionStorage/);
  // 기기에 남는 저장소(localStorage·SecureStore)에 둘러보기를 쓰지 않는다
  assert.doesNotMatch(src, /writeStore\(/);
});

test("AC_01_39 the e2e skip mark is read only in development builds or Mock, never in release", () => {
  const src = read("apps/consumer/src/lib/welcome.ts");
  assert.match(src, /\(__DEV__ \|\| isMock\) && readStore\(WELCOME_TEST_SKIP\) === "1"/);
  assert.equal(WELCOME_TEST_SKIP, "test-skip-welcome");
  assert.match(read("playwright.config.ts"), /test-skip-welcome/);
});

test("AC_01_39 only home (/) redirects; the welcome route sits outside the tabs so the tab bar is hidden", () => {
  const home = read("apps/consumer/src/app/(tabs)/index.tsx");
  assert.match(home, /needsWelcome/);
  assert.match(home, /<Redirect href="\/welcome" \/>/);
  assert.doesNotThrow(() => read("apps/consumer/src/app/welcome.tsx"));
  assert.throws(() => read("apps/consumer/src/app/(tabs)/welcome.tsx"));
});

test("AC_01_40 logout (and withdrawal, which calls logout) clears this visit's browsing and goes to welcome", () => {
  const session = read("apps/consumer/src/lib/session.tsx");
  const logout = session.slice(session.indexOf("const logout = useCallback"), session.indexOf("useAnalytics("));
  assert.match(logout, /clearBrowsed\(\);[\s\S]*?router\.dismissAll\(\);\s*router\.replace\("\/welcome"\)/);
  assert.doesNotMatch(logout, /router\.replace\("\/"\)/);
});

test("AC_01_40 a token that was already expired at launch sends home to welcome; a forced sign-out mid-use still opens login", () => {
  const session = read("apps/consumer/src/lib/session.tsx");
  assert.match(session, /reason: "signedout"/);
  assert.match(session, /here\.current === "\/" && needsWelcome\(\)\) \{[\s\S]*?router\.replace\("\/welcome"\)/);
});

test("AC_01_40 closing the login opened by a forced sign-out goes to welcome, other closes go back", () => {
  const login = read("apps/consumer/src/app/login.tsx");
  assert.match(login, /if \(reason === "signedout"\) \{\s*if \(router\.canDismiss\(\)\) router\.dismissAll\(\);\s*router\.replace\("\/welcome"\);\s*\} else if \(router\.canGoBack\(\)\) router\.back\(\);/);
});

test("AC_01_40 the welcome screen and the login screen start Kakao through the same function", () => {
  const welcome = read("apps/consumer/src/app/welcome.tsx");
  const login = read("apps/consumer/src/app/login.tsx");
  for (const src of [welcome, login]) assert.match(src, /startKakaoLogin\(/);
  assert.doesNotMatch(login, /beginKakaoLogin|openKakaoAuth/);
});

test("AC_01_40 the welcome screen decides 'already logged in' once at open, so a Kakao login started there is not cut off", () => {
  const welcome = read("apps/consumer/src/app/welcome.tsx");
  assert.match(welcome, /useState\(\(\) => !!getToken\(\)\)/);
  assert.doesNotMatch(welcome, /if \(getToken\(\)\) return <Redirect/);
});

test("AC_01_41 DEV-531 /login is the plain login page again (no redirect to the welcome screen)", () => {
  const login = read("apps/consumer/src/app/login.tsx");
  assert.doesNotMatch(login, /pathname: "\/welcome"/);
  // 돌아갈 주소는 앱 안 경로만(`//다른-사이트`는 막는다, DEV-527 리뷰)
  assert.match(login, /const target = next && next\.startsWith\("\/"\) && !next\.startsWith\("\/\/"\) \? next : "\/";/);
});

test("AC_01_41 DEV-531 the welcome screen is intro only: no close/next handling; browse goes back, or pushes home so Back returns here", () => {
  const welcome = read("apps/consumer/src/app/welcome.tsx");
  assert.doesNotMatch(welcome, /useLocalSearchParams|label="닫기"/);
  const browse = welcome.slice(welcome.indexOf("function browse()"), welcome.indexOf("return (", welcome.indexOf("function browse()")));
  assert.match(browse, /markBrowsed\(\);\s*if \(router\.canGoBack\(\)\) router\.back\(\);\s*else router\.push\("\/"\);/);
});

test("AC_01_41 DEV-531 mid-task login lives in the gate sheet (Kakao when on, ID/login otherwise); home news › and header", () => {
  const session = read("apps/consumer/src/lib/session.tsx");
  assert.match(session, /startKakaoLogin\(\{ config, target: g\.next, resume: r, refresh, router, stay: !!r \}\)/);
  assert.match(session, /label=\{kakaoOn \? "아이디로 로그인" : "로그인"\}/);
  const home = read("apps/consumer/src/app/(tabs)/index.tsx");
  assert.match(home, /requireLogin\("tab", "\/chats\?view=news"/);
  assert.match(home, /accessibilityLabel="로그인 또는 가입"/);
  assert.match(home, /router\.push\("\/welcome"\)/);
});

