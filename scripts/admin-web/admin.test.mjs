// 관리자 페이지 로그인·세션 테스트(DEV-83). 실행: cd scripts/admin-web && npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext, runInNewContext } from "node:vm";

process.env.ADMIN_WEB_PASSWORD = "test-password";
process.env.ADMIN_TOKEN = "test-token";
process.env.FARMCLUB_API_URL = "http://127.0.0.1:9"; // 닿지 않는 주소: 중계까지 가면 502

const { default: page } = await import("./api/page.js");
const { default: login } = await import("./api/login.js");
const { default: logout } = await import("./api/logout.js");
const { default: proxy } = await import("./api/proxy.js");

function call(handler, { method = "GET", url = "/", headers = {}, body } = {}) {
  const req = { method, url, headers: { host: "127.0.0.1:8090", ...headers }, body };
  return new Promise((resolve) => {
    const res = {
      statusCode: 200, headers: {},
      setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      end(b) { resolve({ status: this.statusCode, headers: this.headers, body: b ? String(b) : "" }); },
    };
    Promise.resolve(handler(req, res));
  });
}

const cookieOf = (r) => String(r.headers["set-cookie"] || "").split(";")[0];
const signIn = async () => cookieOf(await call(login, { method: "POST", body: { password: "test-password" } }));

test("미로그인으로 관리 화면에 오면 /login?next=로 보낸다", async () => {
  const r = await call(page, { url: "/api/page?name=producers" });
  assert.equal(r.status, 302);
  assert.equal(r.headers.location, "/login?next=%2Fproducers");
  const home = await call(page, { url: "/api/page?name=home" });
  assert.equal(home.headers.location, "/login");
});

test("틀린 비밀번호는 401, 쿠키 없음", async () => {
  const r = await call(login, { method: "POST", body: { password: "nope" } });
  assert.equal(r.status, 401);
  assert.equal(JSON.parse(r.body).code, "BAD_PASSWORD");
  assert.equal(r.headers["set-cookie"], undefined);
});

test("맞는 비밀번호는 HttpOnly·SameSite=Strict 12시간 쿠키, https면 Secure", async () => {
  const r = await call(login, { method: "POST", body: { password: "test-password" } });
  assert.equal(r.status, 200);
  const c = r.headers["set-cookie"];
  assert.match(c, /^fc_admin=v1\.\d+\.[\w-]+; Path=\/; Max-Age=43200; HttpOnly; SameSite=Strict$/);
  const https = await call(login, { method: "POST", headers: { "x-forwarded-proto": "https" }, body: { password: "test-password" } });
  assert.match(https.headers["set-cookie"], /; Secure$/);
});

test("로그인하면 관리 화면이 열리고 /login은 next로 보낸다", async () => {
  const cookie = await signIn();
  const r = await call(page, { url: "/api/page?name=producers", headers: { cookie } });
  assert.equal(r.status, 200);
  assert.match(r.body, /농가 가입 신청/);
  const l = await call(page, { url: "/api/page?name=login&next=/producers", headers: { cookie } });
  assert.equal(l.headers.location, "/producers");
  const evil = await call(page, { url: "/api/page?name=login&next=//evil.example", headers: { cookie } });
  assert.equal(evil.headers.location, "/producers");
});

test("중계는 세션 없거나 서명이 틀리면 401, 다른 사이트 POST는 403", async () => {
  const path = "/api/proxy?path=" + encodeURIComponent("/admin/producers");
  assert.equal((await call(proxy, { url: path })).status, 401);
  const cookie = await signIn();
  const [ver, exp, mac] = cookie.split("=")[1].split(".");
  const forged = `fc_admin=${ver}.${Number(exp) + 1000}.${mac}`;
  assert.equal((await call(proxy, { url: path, headers: { cookie: forged } })).status, 401);
  const post = await call(proxy, {
    method: "POST", url: "/api/proxy?path=" + encodeURIComponent("/admin/producers/f-1/approve"),
    headers: { cookie, origin: "https://evil.example" },
  });
  assert.equal(post.status, 403);
  const ok = await call(proxy, { url: path, headers: { cookie } });
  assert.equal(ok.status, 502); // 세션 통과 → 실서버 호출까지 감
});

test("12시간이 지나면 세션이 끝난다", async () => {
  const cookie = await signIn();
  const now = Date.now;
  Date.now = () => now() + 12 * 3600 * 1000 + 1000;
  try {
    const r = await call(page, { url: "/api/page?name=producers", headers: { cookie } });
    assert.equal(r.status, 302);
  } finally {
    Date.now = now;
  }
  assert.equal((await call(page, { url: "/api/page?name=producers", headers: { cookie } })).status, 200);
});

test("비밀번호를 바꾸면 기존 세션이 풀린다", async () => {
  const cookie = await signIn();
  process.env.ADMIN_WEB_PASSWORD = "changed";
  try {
    const r = await call(page, { url: "/api/page?name=producers", headers: { cookie } });
    assert.equal(r.status, 302);
  } finally {
    process.env.ADMIN_WEB_PASSWORD = "test-password";
  }
});

test("로그아웃은 쿠키를 지우고 /login으로", async () => {
  const r = await call(logout, { method: "POST" });
  assert.equal(r.status, 303);
  assert.equal(r.headers.location, "/login");
  assert.match(r.headers["set-cookie"], /^fc_admin=; Path=\/; Max-Age=0;/);
});

test("중계는 가입 신청·공급 물량 경로만 넘기고 나머지 관리 API는 400 (DEV-87)", async () => {
  const cookie = await signIn();
  const go = (path, method = "GET") =>
    call(proxy, { method, url: "/api/proxy?path=" + encodeURIComponent(path), headers: { cookie } });
  for (const [path, method] of [
    ["/admin/capacity-requests?status=ALL", "GET"],
    ["/admin/products/p-1/capacity-requests/capacity-p-1/approve", "POST"],
    ["/admin/products/p-1/capacity-requests/capacity-p-1/reject", "POST"],
    ["/admin/products/p-1/changes", "GET"], // 상품 변경 기록(DEV-361)
  ]) {
    assert.equal((await go(path, method)).status, 502, path); // 허용 → 실서버 호출까지 감
  }
  // 주문 환불은 DEV-106 사용자 화면에서 허용했다. 여전히 막는 운영 API로 확인한다
  for (const path of ["/admin/orders/expire-deposits", "/admin/products/p-1/capacity-requests", "/admin/capacity-requests/../orders", "/admin/products/p-1/changes/../capacity-requests"]) {
    assert.equal((await go(path, "POST")).status, 400, path);
  }
});

test("공급 물량 승인 화면도 로그인해야 열린다 (DEV-87)", async () => {
  const r = await call(page, { url: "/api/page?name=capacity" });
  assert.equal(r.headers.location, "/login?next=%2Fcapacity");
  const cookie = await signIn();
  const ok = await call(page, { url: "/api/page?name=capacity", headers: { cookie } });
  assert.equal(ok.status, 200);
  assert.match(ok.body, /공급 물량 승인/);
  assert.match(ok.body, /변경 기록 보기/); // 신청 뒤 생산자 변경 기록(DEV-361)
});

test("중계는 테스트 농가 목록·미리보기·숨기기·되돌리기만 넘긴다 (DEV-98)", async () => {
  const cookie = await signIn();
  const go = (path, method = "GET") =>
    call(proxy, { method, url: "/api/proxy?path=" + encodeURIComponent(path), headers: { cookie } });
  for (const [path, method] of [
    ["/admin/farms", "GET"],
    ["/admin/farms/f-kang/preview", "GET"],
    ["/admin/farms/f-kang/retire", "POST"],
    ["/admin/farms/f-kang/restore", "POST"],
  ]) {
    assert.equal((await go(path, method)).status, 502, path); // 허용 → 실서버 호출까지 감
  }
  for (const path of ["/admin/farms/f-kang", "/admin/farms/f-kang/delete", "/admin/farms/../orders", "/admin/farms/f-kang/retire?x=1"]) {
    assert.equal((await go(path, "POST")).status, 400, path);
  }
});

test("농가 화면(옛 테스트 농가)도 로그인해야 열린다 (DEV-98, DEV-603에서 '농가'로 합침)", async () => {
  const r = await call(page, { url: "/api/page?name=farms" });
  assert.equal(r.headers.location, "/login?next=%2Ffarms");
  const cookie = await signIn();
  const ok = await call(page, { url: "/api/page?name=farms", headers: { cookie } });
  assert.equal(ok.status, 200);
  assert.match(ok.body, /<h1>농가<\/h1>/);
  // 테스트 농가 숨기기는 농가 상세로 옮겼다(기능이 사라지지 않게)
  assert.match(source("./assets/farm.js"), /\/admin\/farms\/\$\{detail\.farmId\}\/retire/);
});

test("중계는 사용자 목록(검색어 인코딩 포함)과 테스트 표시·해제만 넘긴다 (DEV-107)", async () => {
  const cookie = await signIn();
  const go = (path, method = "GET") =>
    call(proxy, { method, url: "/api/proxy?path=" + encodeURIComponent(path), headers: { cookie } });
  for (const [path, method] of [
    ["/admin/users", "GET"],
    ["/admin/users?" + new URLSearchParams({ q: "서울증류소", role: "PRODUCER", kind: "real", limit: "100" }), "GET"],
    ["/admin/users/u-kakao-1/mark-tester", "POST"],
    ["/admin/users/u-kakao-1/unmark-tester", "POST"],
  ]) {
    assert.equal((await go(path, method)).status, 502, path); // 허용 → 실서버 호출까지 감
  }
  for (const path of ["/admin/users/u-1/delete", "/admin/users/../orders", "/admin/users?q=a/b", "/admin/users/u-1/mark-tester?x=1"]) {
    assert.equal((await go(path, "POST")).status, 400, path);
  }
});

test("중계는 사용자 상세와 주문 처리 버튼 경로만 넘긴다 (DEV-106)", async () => {
  const cookie = await signIn();
  const go = (path, method = "GET") =>
    call(proxy, { method, url: "/api/proxy?path=" + encodeURIComponent(path), headers: { cookie } });
  for (const [path, method] of [
    ["/admin/users/u-g4", "GET"],
    ["/admin/users/by-order/FC-1021-1234", "GET"],
    // 입금자명(DEV-342)은 한글이라 퍼센트 인코딩해 보낸다
    [`/admin/users/by-order/${encodeURIComponent("김민지76")}`, "GET"],
    ["/admin/orders/o-g4/confirm-deposit", "POST"],
    ["/admin/orders/o-g4/refund", "POST"],
    ["/admin/orders/o-g4/refunds", "GET"],
    ["/admin/orders/o-g4/delivered", "POST"],
  ]) {
    assert.equal((await go(path, method)).status, 502, path);
  }
  for (const path of [
    "/admin/users/u-g4/orders", "/admin/users/by-order/o-1/x", "/admin/orders/expire-deposits",
    // 인코딩한 점·빗금·공백으로 경로를 바꾸지 못한다(DEV-342)
    "/admin/users/by-order/%2e%2e", "/admin/users/by-order/a%2Fb", "/admin/users/by-order/a%20b",
    "/admin/orders/o-g4", "/admin/orders/o-g4/refund?amount=1", "/admin/users/../orders",
  ]) {
    assert.equal((await go(path, "POST")).status, 400, path);
  }
});

test("사용자 화면도 로그인해야 열린다 (DEV-107)", async () => {
  const r = await call(page, { url: "/api/page?name=users" });
  assert.equal(r.headers.location, "/login?next=%2Fusers");
  const cookie = await signIn();
  const ok = await call(page, { url: "/api/page?name=users", headers: { cookie } });
  assert.equal(ok.status, 200);
  assert.match(ok.body, /테스트로 표시/);
});

test("사용자 상세 화면은 로그인해야 열리고 /users/<id>로 돌아온다 (DEV-106)", async () => {
  const r = await call(page, { url: "/api/page?name=user&id=u-g4" });
  assert.equal(r.headers.location, "/login?next=%2Fusers%2Fu-g4");
  const bad = await call(page, { url: "/api/page?name=user&id=..%2Fx" });
  assert.equal(bad.headers.location, "/login?next=%2Fuser");
  const cookie = await signIn();
  const ok = await call(page, { url: "/api/page?name=user&id=u-g4", headers: { cookie } });
  assert.equal(ok.status, 200);
  assert.match(ok.body, /사용자/);
});

test("사용자 상세는 농가 상품·AI 초안을 읽기만 하고 목록 링크는 생산자면 상세(상품·주문) (DEV-303)", async () => {
  const cookie = await signIn();
  const detail = await call(page, { url: "/api/page?name=user&id=u-kang", headers: { cookie } });
  assert.equal(detail.status, 200);
  assert.match(detail.body, /박스 \/ \$\{o\.quantity\}박스/); // 5kg 29,000원 · 38박스 / 180박스
  assert.match(detail.body, /작성 중 · AI 초안/);
  const list = await call(page, { url: "/api/page?name=users", headers: { cookie } });
  assert.match(list.body, /상세\(상품·주문\)/);
  // 상품은 사용자 상세 응답에 들어 있어 새 중계 경로가 없다(읽기 전용)
  const go = (path, method = "GET") =>
    call(proxy, { method, url: "/api/proxy?path=" + encodeURIComponent(path), headers: { cookie } });
  assert.equal((await go("/admin/users/u-kang")).status, 502); // 허용 → 실서버 호출까지 감
  for (const [path, method] of [["/admin/users/u-kang/products", "GET"], ["/admin/products/p-house", "GET"], ["/admin/products/p-house/approve", "POST"]]) {
    assert.equal((await go(path, method)).status, 400, path);
  }
});

test("중계는 문의함 목록·대화 보기·답장·읽음만 넘긴다 (DEV-111)", async () => {
  const cookie = await signIn();
  const go = (path, method = "GET") =>
    call(proxy, { method, url: "/api/proxy?path=" + encodeURIComponent(path), headers: { cookie } });
  for (const [path, method] of [
    ["/admin/support", "GET"],
    ["/admin/support/f-kang/messages", "GET"],
    ["/admin/support/f-kang/messages", "POST"],
    ["/admin/support/f-kang/read", "POST"],
  ]) {
    assert.equal((await go(path, method)).status, 502, path); // 허용 → 실서버 호출까지 감
  }
  for (const path of ["/admin/support/f-kang", "/admin/support/f-kang/delete", "/admin/support/../orders", "/admin/support?x=1"]) {
    assert.equal((await go(path, "POST")).status, 400, path);
  }
});

test("문의함 화면도 로그인해야 열린다 (DEV-111)", async () => {
  const r = await call(page, { url: "/api/page?name=inbox" });
  assert.equal(r.headers.location, "/login?next=%2Finbox");
  const cookie = await signIn();
  const ok = await call(page, { url: "/api/page?name=inbox", headers: { cookie } });
  assert.equal(ok.status, 200);
  assert.match(ok.body, /문의함/);
});

test("중계는 AI 비용 조회만 넘기고 보고 API는 넘기지 않는다 (DEV-144)", async () => {
  const cookie = await signIn();
  const go = (path, method = "GET") =>
    call(proxy, { method, url: "/api/proxy?path=" + encodeURIComponent(path), headers: { cookie } });
  assert.equal((await go("/admin/ai-usage?limit=50&feature=spec_check")).status, 502); // 허용 → 실서버 호출까지 감
  assert.equal((await go("/admin/ai-usage?limit=50&cursor=WzUwXQ==")).status, 502);
  assert.equal((await go("/admin/spec-check-runs")).status, 400);
  assert.equal((await go("/internal/spec-check-runs", "POST")).status, 400);
});

test("AI 비용 화면도 로그인해야 열린다 (DEV-144)", async () => {
  const r = await call(page, { url: "/api/page?name=ai-cost" });
  assert.equal(r.headers.location, "/login?next=%2Fai-cost");
  const cookie = await signIn();
  const ok = await call(page, { url: "/api/page?name=ai-cost", headers: { cookie } });
  assert.equal(ok.status, 200);
  assert.match(ok.body, /AI 비용/);
});

test("중계는 소비자 문의 대화방 보기·답장·읽음도 넘긴다 (DEV-150)", async () => {
  const cookie = await signIn();
  const go = (path, method = "GET") =>
    call(proxy, { method, url: "/api/proxy?path=" + encodeURIComponent(path), headers: { cookie } });
  for (const [path, method] of [
    ["/admin/support/consumers/u-minji/messages", "GET"],
    ["/admin/support/consumers/u-minji/messages", "POST"],
    ["/admin/support/consumers/u-minji/read", "POST"],
  ]) {
    assert.equal((await go(path, method)).status, 502, path); // 허용 → 실서버 호출까지 감
  }
  for (const path of ["/admin/support/consumers", "/admin/support/consumers/u-minji", "/admin/support/consumers/u-minji/delete", "/admin/support/consumers/../orders"]) {
    assert.equal((await go(path, "POST")).status, 400, path);
  }
});

test("중계는 정지·정지 풀기·되돌리기·이력·활동 로그·홈 건수와 계정 필터를 넘긴다 (DEV-307)", async () => {
  const cookie = await signIn();
  const go = (path, method = "GET") =>
    call(proxy, { method, url: "/api/proxy?path=" + encodeURIComponent(path), headers: { cookie } });
  for (const [path, method] of [
    ["/admin/farms/f-kang/suspend-preview", "GET"],
    ["/admin/farms/f-kang/suspend", "POST"],
    ["/admin/farms/f-kang/unsuspend", "POST"],
    ["/admin/farms/f-kang/history", "GET"],
    ["/admin/producers/f-reject/revert", "POST"],
    ["/admin/users/u-g4/activity", "GET"],
    ["/admin/home", "GET"],
    ["/admin/home?kind=all", "GET"],
    ["/admin/support?kind=test", "GET"],
    ["/admin/producers?status=ALL&kind=all", "GET"],
    ["/admin/capacity-requests?status=PENDING&kind=real", "GET"],
    ["/admin/users?kind=all", "GET"],
  ]) {
    assert.equal((await go(path, method)).status, 502, path); // 허용 → 실서버 호출까지 감
  }
  for (const path of [
    "/admin/farms/f-kang/suspend?x=1", "/admin/farms/f-kang/delete", "/admin/users/u-1/activity/x",
    "/admin/home/x", "/admin/home?x=1", "/admin/support?kind=a/b", "/admin/support?kind=wrong", "/admin/producers/f-1/revert/x", "/admin/farms/../orders",
  ]) {
    assert.equal((await go(path, "POST")).status, 400, path);
  }
});

const proxyGo = (cookie) => (path, method = "GET") =>
  call(proxy, { method, url: "/api/proxy?path=" + encodeURIComponent(path), headers: { cookie } });
const source = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

test("AC-01-22 중계는 아이디 계정 목록·만들기만 넘기고 이웃 경로는 400 (DEV-363)", async () => {
  const go = proxyGo(await signIn());
  for (const [path, method] of [
    ["/admin/id-accounts", "GET"],
    ["/admin/id-accounts?" + new URLSearchParams({ app: "producer", q: "농가", limit: "100" }), "GET"],
    ["/admin/id-accounts", "POST"],
  ]) {
    assert.equal((await go(path, method)).status, 502, path); // 허용 → 실서버 호출까지 감
  }
  for (const path of [
    "/admin/id-accounts/u-pw-1", "/admin/id-accounts/u-pw-1/temporary-password", "/admin/id-accounts/x/delete",
    "/admin/id-accounts?q=a/b", "/admin/id-accounts/../users", "/admin/id-accountsx", "/admin/signups", "/admin/signups/u-1/approve",
  ]) {
    assert.equal((await go(path, "POST")).status, 400, path);
  }
});

test("AC-01-31 중계는 임시 비밀번호 발급 경로만 넘기고 이웃 경로는 400 (DEV-363)", async () => {
  const go = proxyGo(await signIn());
  assert.equal((await go("/admin/users/u-pw-1/temporary-password", "POST")).status, 502);
  for (const path of [
    "/admin/users/u-pw-1/temporary-password/extra", "/admin/users/u-pw-1/temporary-password?x=1",
    "/admin/users/u-pw-1/temporary_password", "/admin/users/u-pw-1/password", "/admin/users/../users/u-1/temporary-password",
  ]) {
    assert.equal((await go(path, "POST")).status, 400, path);
  }
});

test("DEV-439 중계는 기존 사용자 아이디 자격 증명 설정 경로만 넘긴다", async () => {
  const go = proxyGo(await signIn());
  assert.equal((await go("/admin/users/u-uat-p3/id-credentials", "POST")).status, 502);
  for (const path of [
    "/admin/users/u-uat-p3/id-credentials/extra", "/admin/users/u-uat-p3/id-credentials?x=1",
    "/admin/users/u-uat-p3/id_credentials", "/admin/users/../users/u-uat-p3/id-credentials",
  ]) {
    assert.equal((await go(path, "POST")).status, 400, path);
  }
});

// 가짜 실서버로 바꿔 중계 응답 헤더·본문과 콘솔 기록을 본다. 본문 없는 POST는 가짜 req라 body를 문자열로 둔다
async function relaySecret(cookie, path, reqBody, upstreamBody) {
  const realFetch = globalThis.fetch;
  const logged = [], saved = {};
  for (const k of ["log", "info", "warn", "error", "debug"]) { saved[k] = console[k]; console[k] = (...a) => logged.push(a.join(" ")); }
  let seen;
  globalThis.fetch = async (url, init) => {
    seen = { url, method: init.method, headers: init.headers, body: init.body };
    return new Response(JSON.stringify(upstreamBody), { status: 200, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  };
  try {
    const r = await call(proxy, {
      method: "POST", url: "/api/proxy?path=" + encodeURIComponent(path),
      headers: { cookie, "idempotency-key": "k-1", "content-type": "application/json" }, body: reqBody,
    });
    return { r, seen, logged };
  } finally {
    globalThis.fetch = realFetch;
    Object.assign(console, saved);
  }
}

test("AC-01-22 아이디 계정 만들기 응답은 no-store로 그대로 넘기고 멱등 키를 붙이며 콘솔에 남기지 않는다 (DEV-363)", async () => {
  const cookie = await signIn();
  const secret = "Tmp-Create-5678";
  const { r, seen, logged } = await relaySecret(cookie, "/admin/id-accounts", JSON.stringify({ app: "consumer", username: "uat01", nickname: "테스터" }), {
    userId: "u-pw-2", role: "CONSUMER", username: "uat01", mustChangePassword: true, consented: false, issueId: "abc", temporaryPassword: secret,
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers["cache-control"], "no-store");
  assert.equal(JSON.parse(r.body).temporaryPassword, secret);
  assert.equal(seen.method, "POST");
  assert.match(seen.url, /\/admin\/id-accounts$/);
  assert.equal(seen.headers["idempotency-key"], "k-1"); // 서버가 멱등 키를 요구한다
  assert.equal(JSON.parse(seen.body).username, "uat01");
  assert.ok(!logged.some((l) => l.includes(secret)), "임시 비밀번호가 콘솔에 남으면 안 된다");
});

test("AC-01-31 임시 비밀번호 응답은 no-store로 그대로 넘기고 콘솔에 남기지 않는다 (DEV-363)", async () => {
  const cookie = await signIn();
  const secret = "Tmp-Secret-1234";
  const { r, seen, logged } = await relaySecret(cookie, "/admin/users/u-pw-1/temporary-password", "", {
    userId: "u-pw-1", username: "minji01", temporaryPassword: secret, mustChangePassword: true,
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers["cache-control"], "no-store");
  assert.equal(JSON.parse(r.body).temporaryPassword, secret);
  assert.equal(seen.method, "POST");
  assert.match(seen.url, /\/admin\/users\/u-pw-1\/temporary-password$/);
  assert.ok(!logged.some((l) => l.includes(secret)), "임시 비밀번호가 콘솔에 남으면 안 된다");
  assert.doesNotMatch(source("./api/proxy.js") + source("./server.mjs"), /console\.(log|info|warn|error|debug)\([^)]*(body|text\(\))/);
});

test("DEV-439 기존 사용자 자격 증명 응답은 no-store로 전달하고 평문을 기록하지 않는다", async () => {
  const cookie = await signIn();
  const secret = "Tmp-Uat-Secret-567";
  const { r, seen, logged } = await relaySecret(
    cookie,
    "/admin/users/u-uat-p3/id-credentials",
    JSON.stringify({ username: "uatproducer3" }),
    { userId: "u-uat-p3", username: "uatproducer3", temporaryPassword: secret, mustChangePassword: true },
  );
  assert.equal(r.status, 200);
  assert.equal(r.headers["cache-control"], "no-store");
  assert.equal(JSON.parse(r.body).temporaryPassword, secret);
  assert.match(seen.url, /\/admin\/users\/u-uat-p3\/id-credentials$/);
  assert.equal(JSON.parse(seen.body).username, "uatproducer3");
  assert.ok(!logged.some((line) => line.includes(secret)));
});

test("AC-01-37 DEV-439 연결 농가가 있는 활성 시드 생산자만 로그인 설정을 표시한다", async () => {
  const elements = new Map();
  const context = {
    URLSearchParams,
    $: (selector) => {
      if (!elements.has(selector)) elements.set(selector, {});
      return elements.get(selector);
    },
    esc: String,
    call: async () => ({ items: [], total: 0 }),
    toast() {},
  };
  const script = source("./api/_views/users.html").match(/<script>([\s\S]*?)<\/script>/)[1];
  runInNewContext(script, context);
  await Promise.resolve();
  const producer = {
    userId: "u-uat-p3", isTestAccount: true, role: "PRODUCER", signup: "SEED",
    farmId: "f-uat-3", farmName: "UAT 농가 3", farmStatus: "APPROVED", createdAt: "2026-11-16",
  };
  const eligible = context.card(producer);
  assert.match(eligible, /data-act="provision-id-login"/);
  assert.doesNotMatch(eligible, /<form/); // Enter must not submit/navigate the containing page.
  for (const patch of [
    { farmId: null }, { withdrawn: true }, { isTestAccount: false },
    { role: "CONSUMER" }, { signup: "KAKAO" }, { signup: "PASSWORD", username: "uatp3" },
  ]) {
    assert.doesNotMatch(context.card({ ...producer, ...patch }), /data-act="provision-id-login"/);
  }
  assert.match(context.card({ ...producer, signup: "PASSWORD", username: "uatp3" }), /data-act="temp-password"/);
});

function provisioningHarness(reply) {
  const slot = { innerHTML: "" };
  const input = { value: "uatp3", reportValidity: () => true };
  const row = { signup: "SEED", username: null };
  const button = {
    dataset: {}, disabled: false,
    closest: () => ({ querySelector: () => input }),
  };
  const article = { dataset: { id: "u-uat-p3" }, querySelector: () => slot };
  const calls = [];
  const context = {
    document: { querySelector: () => ({}), querySelectorAll: () => [article] },
    addEventListener() {}, location: { pathname: "/users" },
  };
  runInNewContext(source("./assets/admin.js"), context);
  context.renderList = () => {};
  context.toast = () => {};
  context.call = async (...args) => { calls.push(args); return reply(); };
  return { slot, input, row, button, calls, issue: () => context.provisionIdLogin(button, slot, "u-uat-p3", "UAT 생산자 3", row) };
}

test("AC-01-37 DEV-439 확인한 아이디만 한 번 발급하고 응답 비밀번호를 표시한다", async () => {
  let finish;
  const pending = new Promise((resolve) => { finish = resolve; });
  const h = provisioningHarness(() => pending);
  await h.issue();
  assert.equal(h.calls.length, 0);
  h.input.value = "uatp4";
  await h.issue();
  assert.equal(h.calls.length, 0); // A changed username needs fresh confirmation.
  const issuance = h.issue();
  await h.issue(); // Duplicate click while pending must not issue twice.
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0][0], "/admin/users/u-uat-p3/id-credentials");
  assert.equal(h.calls[0][2].username, "uatp4");
  assert.equal(h.button.disabled, true);
  finish({ username: "uatp4", temporaryPassword: "Synthetic-Only-123" });
  await issuance;
  assert.equal(h.row.signup, "PASSWORD");
  assert.equal(h.row.username, "uatp4");
  assert.match(h.slot.innerHTML, /Synthetic-Only-123/);
  assert.equal(h.button.disabled, false);
});

test("AC-01-37 DEV-439 잘못된 입력과 발급 실패는 계정을 바꾸지 않고 재시도를 허용한다", async () => {
  let fail = true;
  const h = provisioningHarness(() => {
    if (fail) throw new Error("already in use");
    return { username: "uatp3", temporaryPassword: "Synthetic-Only-456" };
  });
  h.input.reportValidity = () => false;
  await h.issue();
  assert.equal(h.calls.length, 0);
  h.input.reportValidity = () => true;
  await h.issue(); await h.issue();
  assert.equal(h.row.signup, "SEED");
  assert.equal(h.slot.innerHTML, "");
  assert.equal(h.button.disabled, false);
  fail = false;
  await h.issue(); await h.issue();
  assert.equal(h.calls.length, 2);
  assert.equal(h.row.signup, "PASSWORD");
});

test("AC-01-22 아이디 계정 화면은 로그인해야 열리고 메뉴는 가입 신청 바로 다음, 가입 승인 화면은 없다 (DEV-363)", async () => {
  const r = await call(page, { url: "/api/page?name=id-accounts" });
  assert.equal(r.headers.location, "/login?next=%2Fid-accounts");
  const cookie = await signIn();
  const ok = await call(page, { url: "/api/page?name=id-accounts", headers: { cookie } });
  assert.equal(ok.status, 200);
  assert.match(ok.body, /<h1>아이디 계정<\/h1>/);
  assert.match(ok.body, /아이디 계정 만들기/);
  assert.match(ok.body, /call\("\/admin\/id-accounts", "POST", body\)/);
  assert.match(ok.body, /err\.fields/); // 서버 details.fields를 칸별 빨간 오류로
  assert.match(ok.body, /이 창을 닫으면 다시 볼 수 없어요\. 사용자에게 아이디와 함께 알려 주면, 처음 로그인할 때 새 비밀번호로 바꾸고 약관에 동의해요\./);
  assert.match(ok.body, /임시 비밀번호 사용 중/);
  assert.match(ok.body, /약관 동의 전/);
  assert.match(ok.body, /data-act="temp-password"/);
  // 공개 아이디 가입이 없어져(PM 11/18) 가입 승인 화면·경로를 지웠다
  const gone = await call(page, { url: "/api/page?name=signups", headers: { cookie } });
  assert.equal(gone.status, 302);
  assert.equal(gone.headers.location, "/");
  const rewrites = JSON.parse(source("./vercel.json")).rewrites;
  assert.ok(rewrites.some((w) => w.source === "/id-accounts" && w.destination === "/api/page?name=id-accounts"));
  assert.ok(!rewrites.some((w) => w.source === "/signups"));
  const nav = [...source("./assets/admin.js").matchAll(/href: "([^"]+)"/g)].map((m) => m[1]);
  assert.equal(nav[nav.indexOf("/producers") + 1], "/id-accounts");
  assert.ok(!nav.includes("/signups"));
});

test("AC-01-31 임시 비밀번호는 아이디 계정·사용자 화면에서 한 번만 보이고 저장·기록하지 않는다 (DEV-363)", async () => {
  const cookie = await signIn();
  const users = (await call(page, { url: "/api/page?name=users", headers: { cookie } })).body;
  const ids = (await call(page, { url: "/api/page?name=id-accounts", headers: { cookie } })).body;
  const shared = source("./assets/admin.js");
  assert.match(users, /signup === "PASSWORD"/);
  assert.match(users, /u\.isTestAccount && u\.role === "PRODUCER" && u\.signup === "SEED"/);
  assert.match(users, /data-act="provision-id-login"/);
  assert.match(users, /provisionIdLogin\(b, slot, id, who, u\)/);
  assert.match(shared, /기존 비밀번호·로그인은 무효화되며, 농가 연결과 테스트 분류는 유지됩니다/);
  assert.match(users, /issueTemporaryPassword\(b, slot, id, who\)/);
  assert.doesNotMatch(users, /signupStatus|\/signups/); // 가입 승인 상태는 없어졌다
  assert.match(shared, /이 사용자의 지금 비밀번호와 모든 로그인이 바로 풀려요/);
  assert.match(shared, /이 창을 닫으면 다시 볼 수 없어요\. 사용자에게 알려 주면, 로그인한 뒤 바로 새 비밀번호로 바꿔요\./);
  assert.match(shared, /addEventListener\("pagehide", clearSecrets\)/);
  for (const [name, text] of [["users.html", users], ["id-accounts.html", ids], ["admin.js", shared]]) {
    for (const banned of [/localStorage/, /sessionStorage/, /indexedDB/, /document\.cookie/, /console\./]) {
      assert.doesNotMatch(text, banned, `${name}: ${banned}`);
    }
  }
});

// DEV-479: execute the public user-page handlers; the VM supplies only a tiny DOM/API adapter.
async function productVisibilityHarness({ hidden = false, status = "PUBLISHED", post } = {}) {
  const product = {
    productId: "p-target-479", name: "(테스트)황금향", status, isHidden: hidden, version: 7,
    options: [], photos: [], approvedSupplyGrams: 10000, salesLimitGrams: 8000,
    salesPaused: false, availability: "AVAILABLE", updatedAt: "2026-11-24T00:00:00Z",
  };
  const detail = {
    userId: "u-kang", nickname: "강영수", name: "강영수", role: "PRODUCER",
    isTestAccount: true, accountKind: "SEED_TEST", signup: "SEED", withdrawn: false,
    farm: { farmId: "f-kang", name: "강씨네 귤밭", approvalStatus: "APPROVED" },
    products: [product], drafts: [], orders: [], consents: [], ordersTruncated: false,
  };
  const error = { textContent: "", innerHTML: "" };
  const reload = { hidden: true };
  let markup = "", reason = { value: "", focus() {}, reportValidity: () => true };
  const slot = {
    get innerHTML() { return markup; },
    set innerHTML(value) {
      markup = String(value);
      const textarea = /<textarea\b[^>]*data-f=["']visibility-reason["'][^>]*>([\s\S]*?)<\/textarea>/i.exec(markup);
      const input = /<input\b[^>]*data-f=["']visibility-reason["'][^>]*>/i.exec(markup);
      const initial = textarea?.[1] ?? (input ? /\bvalue=["']([^"']*)/.exec(input[0])?.[1] ?? "" : "");
      reason = { value: initial, focus() {}, reportValidity: () => true };
    },
    querySelector(selector) {
      if (selector.includes("visibility-reload")) return reload;
      if (selector === "input" || selector.includes("visibility-reason")) return /data-f=["']visibility-reason["']/.test(markup) ? reason : null;
      if (selector.includes("data-visibility-error")) return error;
      return null;
    },
    querySelectorAll() { return []; },
  };
  const article = {
    dataset: { productId: product.productId },
    querySelector(selector) { return selector === ".slot" ? slot : slot.querySelector(selector); },
    querySelectorAll() { return []; },
  };
  const nodes = new Map([["#view", { innerHTML: "", onclick: null }]]);
  const calls = [], notifications = [];
  const context = {
    location: { pathname: "/users/u-kang", search: "", href: "http://127.0.0.1:8090/users/u-kang" },
    URL, URLSearchParams, console,
    $: (selector) => {
      if (!nodes.has(selector)) nodes.set(selector, { innerHTML: "", textContent: "", value: "" });
      return nodes.get(selector);
    },
    document: { querySelector: (selector) => context.$(selector), querySelectorAll: () => [article] },
    esc: (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;"),
    when: (value) => String(value ?? ""), won: (value) => `${value ?? 0}원`,
    toast: (...args) => notifications.push(args),
    call: async (route, method = "GET", body) => {
      calls.push({ route, method, body });
      if (method === "POST") {
        const result = post ? await post(route, method, body) : {
          productId: product.productId, isHidden: body.isHidden, version: product.version + 1,
        };
        Object.assign(product, result);
        return result;
      }
      return detail;
    },
  };
  context.window = context;
  const script = source("./api/_views/user.html").match(/<script>([\s\S]*?)<\/script>/)[1];
  runInNewContext(script, context);
  await new Promise((resolve) => setImmediate(resolve));
  await context.load("u-kang");
  calls.length = 0;
  const buttons = [];
  function button(act) {
    const b = {
      dataset: { act }, disabled: false,
      closest(selector) {
        if (selector === "button[data-act]") return this;
        if (selector === "article") return article;
        if (selector === ".slot") return slot;
        return null;
      },
    };
    buttons.push(b);
    return b;
  }
  return {
    context, product, slot, calls, notifications, error,
    get input() { return reason; },
    button,
    click: async (actOrButton) => {
      const target = typeof actOrButton === "string" ? button(actOrButton) : actOrButton;
      return nodes.get("#view").onclick({ target, preventDefault() {} });
    },
  };
}

test("AC_23_13 product cards expose hide/restore only for eligible products and explain the isolated effect", async () => {
  const h = await productVisibilityHarness();
  const visible = h.context.productCard(h.product);
  const hidden = h.context.productCard({ ...h.product, isHidden: true });
  assert.match(visible, /data-act="visibility-form"/);
  assert.match(hidden, /data-act="visibility-form"/);
  assert.match(visible, />공개</);
  assert.match(hidden, />숨김</);
  assert.notEqual(hidden, visible, "the card must distinguish hidden from visible");
  assert.doesNotMatch(h.context.productCard({ ...h.product, status: "DRAFT" }), /data-act="visibility-form"/);
  assert.match(h.context.productCard({ ...h.product, status: "DRAFT", isHidden: true }), /data-act="visibility-form"/);
  await h.click("visibility-form");
  assert.match(h.slot.innerHTML, /\(테스트\)황금향/);
  assert.match(h.slot.innerHTML, /주문/);
  assert.match(h.slot.innerHTML, /그대로|유지|계속/);
  assert.ok(h.input);
  assert.equal(h.calls.length, 0);
  await h.click("cancel");
  assert.equal(h.calls.length, 0);
  assert.doesNotMatch(h.slot.innerHTML, /data-act="visibility-save"/);
});

test("AC_23_14 visibility handler requires a reason, trims it, blocks duplicate clicks and reloads after success", async () => {
  let finish;
  const pending = new Promise((resolve) => { finish = resolve; });
  const h = await productVisibilityHarness({ post: () => pending });
  await h.click("visibility-form");
  h.input.value = "  \n ";
  await h.click("visibility-save");
  assert.equal(h.calls.length, 0);
  assert.match(h.slot.innerHTML, /data-act="visibility-save"/);
  h.input.value = "  합성 테스트 상품만 숨겨요  ";
  const save = h.button("visibility-save");
  const saving = h.click(save);
  await h.click(save);
  const mutations = () => h.calls.filter((entry) => entry.method === "POST");
  assert.equal(mutations().length, 1);
  assert.equal(mutations()[0].route, "/admin/products/p-target-479/visibility");
  assert.deepEqual(JSON.parse(JSON.stringify(mutations()[0].body)), { isHidden: true, version: 7, reason: "합성 테스트 상품만 숨겨요" });
  assert.equal(save.disabled, true);
  finish({ productId: "p-target-479", isHidden: true, version: 8 });
  await saving;
  assert.ok(h.calls.some((entry) => entry.method === "GET" && entry.route === "/admin/users/u-kang"));
});

test("AC_23_14 restore sends inverse visibility and a failed request preserves reason with refresh available", async () => {
  const h = await productVisibilityHarness({ hidden: true, post: async () => { throw new Error("version changed"); } });
  await h.click("visibility-form");
  h.input.value = "확인 후 다시 공개";
  await h.click("visibility-save");
  const mutation = h.calls.find((entry) => entry.method === "POST");
  assert.equal(mutation.route, "/admin/products/p-target-479/visibility");
  assert.deepEqual(JSON.parse(JSON.stringify(mutation.body)), { isHidden: false, version: 7, reason: "확인 후 다시 공개" });
  assert.equal(h.input.value, "확인 후 다시 공개");
  assert.ok(/visibility-reload/.test(h.slot.innerHTML) || /visibility-reload/.test(h.error.innerHTML));
  assert.equal(h.calls.filter((entry) => entry.method === "GET").length, 0);
  await h.click("visibility-reload");
  assert.ok(h.calls.some((entry) => entry.method === "GET" && entry.route === "/admin/users/u-kang"));
});

test("AC_23_13 visibility proxy permits only the exact safe POST path with session and same origin", async () => {
  const target = "/admin/products/p-target_479/visibility";
  const url = "/api/proxy?path=" + encodeURIComponent(target);
  assert.equal((await call(proxy, { method: "POST", url })).status, 401);
  const cookie = await signIn();
  assert.equal((await call(proxy, { method: "POST", url, headers: { cookie, origin: "https://evil.example" } })).status, 403);
  assert.equal((await call(proxy, { method: "POST", url, headers: { cookie, origin: "http://127.0.0.1:8090" } })).status, 502);
  for (const [route, method] of [
    [target, "GET"], [target, "DELETE"], [target + "/extra", "POST"], [target + "?x=1", "POST"],
    ["/admin/products/../orders/visibility", "POST"], ["/admin/products/p%2Fother/visibility", "POST"],
    ["/admin/products/p-target_479/visibility-reset", "POST"],
  ]) {
    const response = await call(proxy, { method, url: "/api/proxy?path=" + encodeURIComponent(route), headers: { cookie } });
    assert.equal(response.status, 400, `${method} ${route}`);
  }
});

// ---------------- 농가 메뉴(DEV-603, DEV-600 보드 3·4·5) ----------------

test("AC-23-26 AC-23-27 AC-23-29 AC-23-31 AC-23-33 AC-23-22 중계는 농가 메뉴 경로를 화면이 쓰는 메서드로만 넘긴다 (DEV-603)", async () => {
  const cookie = await signIn();
  const go = (path, method = "GET") => call(proxy, {
    method, url: "/api/proxy?path=" + encodeURIComponent(path), headers: { cookie, origin: "http://127.0.0.1:8090" },
  });
  const allowed = [
    ["/admin/farms/overview", "GET"],
    ["/admin/farms/overview?status=SUSPENDED&kind=all&q=%EC%84%9C%EC%9A%B8", "GET"], // 한글 검색어
    ["/admin/farms/f-kang/detail", "GET"],
    ["/admin/farms/f-kang/broadcasts?limit=50", "GET"],
    ["/admin/farms/f-kang/broadcasts?limit=50&cursor=WyIyMDI2LTEwIl0%3D", "GET"], // base64 cursor(= 인코딩)
    ["/admin/farms/f-kang/lift-suspension", "POST"],
    ["/admin/broadcasts/n-1/visibility", "POST"],
    ["/admin/users/u-kang/operator-login", "POST"],
    ["/admin/users/u-kang/operator-login/revoke", "POST"],
  ];
  for (const [path, method] of allowed) {
    assert.equal((await go(path, method)).status, 502, `${method} ${path}`); // 허용 → 실서버 호출까지 감
    const other = method === "GET" ? "POST" : "GET";
    assert.equal((await go(path, other)).status, 400, `${other} ${path}`); // 화면이 쓰지 않는 메서드
  }
  for (const [path, method] of [
    ["/admin/products/p-1/page", "PATCH"], // 운영자 수정 편집 화면은 이번 범위 밖(PATCH 중계 없음)
    ["/admin/farms/f-kang/profile", "PATCH"],
    ["/admin/farms/f-kang/media", "POST"],
    ["/admin/farms/f-kang/detail", "DELETE"],
    ["/admin/farms/overview?q=a/b", "GET"],
    ["/admin/farms/overview/../orders", "GET"],
    ["/admin/farms/f-kang/broadcasts/n-1", "GET"],
    ["/admin/farms/f-kang/lift-suspension?x=1", "POST"],
    ["/admin/farms/f%2Fother/lift-suspension", "POST"],
    ["/admin/broadcasts/n-1/visibility/x", "POST"],
    ["/admin/broadcasts/../orders/visibility", "POST"],
    ["/admin/broadcasts", "GET"],
    ["/admin/users/u-kang/operator-login/grant", "POST"],
  ]) {
    assert.equal((await go(path, method)).status, 400, `${method} ${path}`);
  }
  const evil = await call(proxy, {
    method: "POST", url: "/api/proxy?path=" + encodeURIComponent("/admin/farms/f-kang/lift-suspension"),
    headers: { cookie, origin: "https://evil.example" },
  });
  assert.equal(evil.status, 403);
});

test("AC-23-22 대리 로그인 붙이기 응답은 no-store로 그대로 넘기고 콘솔에 남기지 않는다 (DEV-603)", async () => {
  const cookie = await signIn();
  const secret = "Operator-Only-7788";
  const { r, seen, logged } = await relaySecret(cookie, "/admin/users/u-halla/operator-login",
    JSON.stringify({ username: "hallahelp", reason: "상품 등록 도움" }),
    { userId: "u-halla", username: "hallahelp", temporaryPassword: secret, mustChangePassword: false });
  assert.equal(r.status, 200);
  assert.equal(r.headers["cache-control"], "no-store");
  assert.equal(JSON.parse(r.body).temporaryPassword, secret);
  assert.match(seen.url, /\/admin\/users\/u-halla\/operator-login$/);
  assert.equal(JSON.parse(seen.body).reason, "상품 등록 도움");
  assert.ok(!logged.some((l) => l.includes(secret)), "임시 비밀번호가 콘솔에 남으면 안 된다");
});

test("AC-23-27 농가 상세 화면은 로그인해야 열리고 /farms/<id>로 돌아오며 메뉴는 '농가' 하나다 (DEV-603)", async () => {
  const r = await call(page, { url: "/api/page?name=farm&id=f-kang" });
  assert.equal(r.headers.location, "/login?next=%2Ffarms%2Ff-kang");
  const bad = await call(page, { url: "/api/page?name=farm&id=" + encodeURIComponent("../x") });
  assert.equal(bad.headers.location, "/login?next=%2Ffarms");
  const cookie = await signIn();
  const ok = await call(page, { url: "/api/page?name=farm&id=f-kang", headers: { cookie } });
  assert.equal(ok.status, 200);
  assert.match(ok.body, /\/assets\/farm\.js/);
  const rewrites = JSON.parse(source("./vercel.json")).rewrites;
  assert.ok(rewrites.some((w) => w.source === "/farms/:id" && w.destination === "/api/page?name=farm&id=:id"));
  const nav = source("./assets/admin.js");
  assert.match(nav, /href: "\/farms", label: "농가"/);
  assert.doesNotMatch(nav, /label: "테스트 농가"/);
});

// admin.js → farm.js → 화면 스크립트를 한 컨텍스트에서 돌린다. DOM은 필요한 만큼만 흉내 낸다
function farmScreen(view, { path = "/farms", reply = () => new Promise(() => {}) } = {}) {
  const nodes = new Map();
  const node = () => ({ innerHTML: "", style: {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] });
  const calls = [], dialogs = [], toasts = [];
  const context = createContext({
    URLSearchParams, setTimeout, clearTimeout, Promise, JSON, encodeURIComponent, decodeURIComponent,
    document: {
      querySelector: (s) => { if (!nodes.has(s)) nodes.set(s, node()); return nodes.get(s); },
      querySelectorAll: () => [],
    },
    addEventListener() {}, location: { pathname: path, search: "" },
  });
  context.window = context;
  runInContext(source("./assets/admin.js"), context);
  runInContext(source("./assets/farm.js"), context);
  context.call = async (route, method = "GET", body) => { calls.push({ route, method, body }); return reply(route, method, body); };
  context.toast = (msg, err) => toasts.push([msg, !!err]);
  context.openDialog = (html) => { dialogs.push(html); return {}; };
  context.wireDialog = () => {};
  if (view) runInContext(source(view).match(/<script>([\s\S]*?)<\/script>/)[1], context);
  return { context, nodes, calls, dialogs, toasts, run: (code) => runInContext(code, context) };
}

const farmRow = (patch = {}) => ({
  farmId: "f-a", name: "서울증류소", region: "서울", producerId: "u-a", producerName: "김○○", accountKind: "OPS_TESTER",
  withdrawn: false, status: "SUSPENDED", suspensionKind: "TEST_HIDDEN", suspendReason: "운영 테스트 농가라 숨겼어요 (DEV-93)",
  suspendedAt: "2026-11-24T06:10:00Z", suspendedBy: "u-admin", rejectReason: null, appliedAt: "2026-11-17T00:00:00Z",
  decidedAt: "2026-11-18T00:00:00Z", lastChange: { kind: "HIDDEN", at: "2026-11-24T06:10:00Z", actorId: "u-admin" },
  productCount: 3, broadcastCount: 4, openOrderCount: 0,
  consumer: { visible: false, farmPageVisible: false, listedProductCount: 0, reasons: ["FARM_SUSPENDED", "TEST_ACCOUNT"] },
  action: "lift", refusal: null, ...patch,
});

test("AC-23-26 AC-23-12 농가 목록은 모든 계정으로 불러오고 줄마다 정지 종류·소비자에게·할 일 하나를 보인다 (DEV-603)", async () => {
  const s = farmScreen("./api/_views/farms.html");
  assert.equal(s.calls[0].route, "/admin/farms/overview?status=ALL&kind=all"); // 보드 3: '모든 계정'이 기본
  const lift = s.context.row(farmRow());
  assert.match(lift, /data-act="lift"/);
  assert.match(lift, /테스트로 숨김/);
  assert.match(lift, /안 보여요/);
  assert.match(lift, /이유 2개/);
  assert.match(lift, /테스트 표시 켜짐/);
  assert.match(lift, /href="\/farms\/f-a"/);
  const admin = s.context.row(farmRow({ suspensionKind: "ADMIN", suspendReason: "직거래를 유도했어요", consumer: { visible: false, reasons: ["FARM_SUSPENDED"] } }));
  assert.match(admin, /직거래를 유도했어요/);
  assert.match(admin, /농가 정지/);
  const withdrawn = s.context.row(farmRow({ withdrawn: true, suspensionKind: "WITHDRAWN", action: null, refusal: { reason: "FARM_WITHDRAWN", message: "탈퇴한 농가는 정지를 풀 수 없어요." } }));
  assert.doesNotMatch(withdrawn, /data-act="lift"/);
  assert.match(withdrawn, /탈퇴한 농가는 정지를 풀 수 없어요/);
  // 정지는 목록에서 바로 하지 않고 영향을 보는 상세에서 창을 연다(보드 2)
  const approved = s.context.row(farmRow({ status: "APPROVED", suspensionKind: null, suspendReason: null, action: "suspend", consumer: { visible: true, reasons: [] } }));
  assert.match(approved, /href="\/farms\/f-a\?act=suspend"/);
  assert.doesNotMatch(approved, /data-act="suspend"/);
  assert.match(approved, /보여요/);
  assert.match(s.context.row(farmRow({ status: "PENDING", action: "review" })), /href="\/producers"/);
  s.context.document.querySelector("#q").value = "서울 증류소";
  s.nodes.get("#find").onsubmit({ preventDefault() {} });
  assert.equal(s.calls.at(-1).route, "/admin/farms/overview?status=ALL&kind=all&q=%EC%84%9C%EC%9A%B8+%EC%A6%9D%EB%A5%98%EC%86%8C");
});

const farmDetail = (patch = {}) => ({
  ...farmRow(), intro: "", photo: null,
  products: [
    { productId: "p-1", name: "호박고구마 3kg", status: "PUBLISHED", isHidden: false, hiddenAt: null, hiddenBy: null, hiddenReason: null, version: 3, rejectReason: null,
      options: [{ optionId: "o", label: "3kg", weightKg: 3, reserved: 0, quantity: 10, price: 32000 }], orderCount: 0, openOrderCount: 0,
      consumer: { visible: false, reasons: ["FARM_SUSPENDED"] }, updatedAt: "2026-11-20T00:00:00Z" },
    { productId: "p-2", name: "꿀고구마 10kg", status: "PUBLISHED", isHidden: true, hiddenAt: "2026-11-21T00:00:00Z", hiddenBy: "u-admin", hiddenReason: "설명과 실제가 달라요", version: 5, rejectReason: null,
      options: [], orderCount: 1, openOrderCount: 0, consumer: { visible: false, reasons: ["HIDDEN"] }, updatedAt: "2026-11-21T00:00:00Z" },
    { productId: "p-3", name: "밤고구마 5kg", status: "CLOSED", isHidden: false, hiddenAt: null, hiddenBy: null, hiddenReason: null, version: 1, rejectReason: null,
      options: [], orderCount: 0, openOrderCount: 0, consumer: { visible: false, reasons: ["NOT_PUBLISHED"] }, updatedAt: "2026-11-23T00:00:00Z" },
    { productId: "p-4", name: "청견 5kg", status: "PENDING_APPROVAL", isHidden: false, hiddenAt: null, hiddenBy: null, hiddenReason: null, version: 1, rejectReason: null,
      options: [], orderCount: 0, openOrderCount: 0, consumer: { visible: false, reasons: ["NOT_PUBLISHED"] }, updatedAt: "2026-11-23T00:00:00Z" },
  ],
  account: { userId: "u-a", name: "김○○", signup: "KAKAO", hasIdLogin: false, isTestAccount: false, opsTester: true, accountKind: "OPS_TESTER", withdrawn: false, openOrderCount: 0,
    operatorLogin: { attached: false, username: null, grantedAt: null, grantedBy: null, reason: null } },
  support: { farmId: "f-a", exists: true, unreadCount: 1, waiting: true, lastAt: "2026-11-24T00:00:00Z" },
  ...patch,
});
const news = (patch = {}) => ({
  broadcastId: "n-1", createdAt: "2026-11-23T00:00:00Z", editedAt: null, body: "내년 고구마 밭을 갈아엎었어요.", emoticonId: null, visibility: "PUBLIC",
  photoCount: 2, videoCount: 0, reactionCount: 3, replyCount: 2, quotesReply: false, version: 0, status: "VISIBLE",
  hiddenAt: null, hiddenBy: null, hiddenReason: null, deletedAt: null, ...patch,
});

test("AC-23-27 AC-23-28 농가 상세는 지금 상태·막는 이유와 푸는 곳, 상품 줄의 고치기·상태 자리를 보인다 (DEV-603)", async () => {
  const s = farmScreen("./api/_views/farm.html", { path: "/farms/f-a" });
  assert.deepEqual(s.calls.map((c) => c.route), ["/admin/farms/f-a/detail", "/admin/farms/f-a/broadcasts?limit=50", "/admin/farms/f-a/history"]);
  s.context.__d = farmDetail();
  s.run("d = __d; news = { items: [], counts: { all: 0 }, nextCursor: null }; log = { items: [] };");
  const state = s.context.stateCard();
  assert.match(state, /정지 중 · 테스트로 숨김/);
  assert.match(state, /운영 테스트 농가라 숨겼어요/);
  assert.match(state, /data-act="lift"/);
  assert.match(state, /이유 2개/);
  assert.match(state, /data-act="unmark"/); // 운영 검증 계정만 여기서 끈다(R-29)
  s.context.__d = farmDetail({ account: { ...farmDetail().account, opsTester: false, isTestAccount: true } });
  s.run("d = __d;");
  assert.doesNotMatch(s.context.blocks(), /data-act="unmark"/);
  s.context.__d = farmDetail({ status: "APPROVED", suspensionKind: null, suspendReason: null, action: "suspend", consumer: { visible: true, listedProductCount: 1, reasons: [] } });
  s.run("d = __d;");
  const approved = s.context.stateCard();
  assert.match(approved, /data-act="suspend"/);
  assert.match(approved, /data-act="retire"/); // 옛 테스트 농가 숨기기
  assert.match(approved, /소비자에게 보여요 · 판매 중 상품 1개/);
  const [selling, hidden, closed, pending] = s.context.__d.products.map((p) => s.context.productRow(p));
  assert.match(selling, /data-act="edit-page"/);
  assert.match(selling, /data-act="menu"/);
  assert.match(hidden, /운영자가 숨김 · 설명과 실제가 달라요/);
  assert.doesNotMatch(closed, /data-act="edit-page"/); // 판매 종료는 서버가 고치기를 막는다
  assert.doesNotMatch(closed, /data-act="menu"/);
  assert.match(pending, /href="\/capacity"/);
});

test("AC-23-33 AC-23-31 M-23 소식 줄: 숨긴 소식은 사유와 다시 보이기, 농가가 지운 소식은 보기만, 답장은 수만 (DEV-603)", async () => {
  const s = farmScreen("./api/_views/farm.html", { path: "/farms/f-a" });
  s.context.__d = farmDetail();
  s.run("d = __d; open = null;");
  const visible = s.context.newsRow(news());
  assert.match(visible, /data-act="menu"/);
  assert.match(visible, /답장 2/);
  assert.match(visible, /모두/);
  const hidden = s.context.newsRow(news({ status: "OPERATOR_HIDDEN", hiddenAt: "2026-11-22T00:00:00Z", hiddenReason: "사진에 전화번호가 보여요", visibility: "FOLLOWERS" }));
  assert.match(hidden, /운영자가 숨김/);
  assert.match(hidden, /사진에 전화번호가 보여요/);
  assert.match(hidden, /data-act="show"/);
  assert.match(hidden, /팔로워만/);
  const gone = s.context.newsRow(news({ status: "FARM_DELETED", deletedAt: "2026-11-19T00:00:00Z" }));
  assert.match(gone, /농가가 지움/);
  assert.match(gone, /보기만/);
  assert.doesNotMatch(gone, /data-act=/); // 복구 버튼 없음(Q5)
  // '상태 ▾'는 떠 있는 메뉴가 아니라 그 줄 아래 펼침 줄이다(아래 줄 버튼을 가리지 않게)
  s.run("open = { type: 'broadcast', id: 'n-1', mode: 'menu' };");
  const opened = s.context.newsRow(news());
  assert.match(opened, /<tr class="panel"><td colspan="5">/);
  assert.match(opened, /data-act="hide"/);
  s.run("open = { type: 'broadcast', id: 'n-1', mode: 'hide' };");
  const confirm = s.context.newsRow(news());
  assert.match(confirm, /data-ok disabled/); // 사유가 비면 꺼짐
  assert.match(confirm, /운영팀이 숨김/); // Q2: 사유가 농가에게 보인다는 안내
  assert.match(confirm, /소식 숨기기<\/button>/);
});

test("AC-23-14 AC-23-31 숨기기는 그 줄의 버전·사유를 보내고 되돌리기는 응답 버전으로 반대 조치를 만든다 (DEV-603)", async () => {
  const s = farmScreen("./api/_views/farm.html", { path: "/farms/f-a" });
  const plain = (x) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(plain(s.context.visibilityRequest("product", "p-1", true, 3, "테스트 상품")),
    ["/admin/products/p-1/visibility", { isHidden: true, version: 3, reason: "테스트 상품" }]);
  assert.deepEqual(plain(s.context.visibilityRequest("broadcast", "n-1", false, 0, "확인 결과 문제 없음")),
    ["/admin/broadcasts/n-1/visibility", { isHidden: false, version: 0, reason: "확인 결과 문제 없음" }]);
  assert.match(source("./api/_views/farm.html"), /visibilityRequest\(type, id, !hide, r\.version, reason\)/); // 되돌리기
  assert.match(source("./assets/admin.js"), /headers\["Idempotency-Key"\] = crypto\.randomUUID\(\)/); // 모든 쓰기에 멱등 키
});

test("AC-23-29 R-29 정지 풀기는 lift-suspension 뒤 고른 경우에만 테스트 표시를 끄고, 끄기만 실패하면 풀린 사실과 함께 알린다 (DEV-603)", async () => {
  let failUnmark = false, failLift = false;
  const s = farmScreen(null, { reply: (route) => {
    if (failLift && route.endsWith("/lift-suspension")) throw Object.assign(new Error("탈퇴한 농가는 정지를 풀 수 없어요."), { status: 409 });
    if (failUnmark && route.endsWith("/unmark-tester")) throw new Error("운영자 계정은 바꿀 수 없어요.");
    return {};
  } });
  const detail = farmDetail();
  let r = await s.context.liftSuspension(detail, "확인 결과 문제 없음", true);
  assert.deepEqual(JSON.parse(JSON.stringify(s.calls)), [
    { route: "/admin/farms/f-a/lift-suspension", method: "POST", body: { reason: "확인 결과 문제 없음" } },
    { route: "/admin/users/u-a/unmark-tester", method: "POST" },
  ]);
  assert.equal(r.ok, true);
  s.calls.length = 0;
  r = await s.context.liftSuspension(detail, "잘못 정지함", false);
  assert.equal(s.calls.length, 1);
  s.calls.length = 0; failUnmark = true;
  r = await s.context.liftSuspension(detail, "잘못 정지함", true);
  assert.equal(r.ok, false);
  assert.match(r.message, /정지는 풀렸어요/);
  s.calls.length = 0; failLift = true;
  await assert.rejects(s.context.liftSuspension(detail, "잘못 정지함", true), /탈퇴한 농가/);
  assert.equal(s.calls.length, 1); // 정지 풀기가 거부되면 테스트 표시는 건드리지 않는다
});

test("AC-23-29 AC-23-2 R-24 확인 창은 대상 이름 버튼·사유 칩을 쓰고, 정지가 막히면 막는 주문과 꺼진 정지 버튼을 보인다 (DEV-603)", async () => {
  const s = farmScreen(null);
  s.context.openLift(farmDetail(), () => {});
  const lift = s.dialogs.at(-1);
  assert.match(lift, /서울증류소 정지 풀기<\/button>/);
  assert.match(lift, /data-unmark checked/);
  assert.match(lift, /확인 결과 문제 없음/);
  assert.match(lift, /테스트로 숨긴 농가예요/);
  s.context.openLift(farmDetail({ account: { ...farmDetail().account, opsTester: false } }), () => {});
  assert.doesNotMatch(s.dialogs.at(-1), /data-unmark/);
  s.context.openLift(farmDetail({ refusal: { reason: "FARM_WITHDRAWN", message: "탈퇴한 농가는 정지를 풀 수 없어요." } }), () => {});
  assert.match(s.dialogs.at(-1), /탈퇴한 농가는 정지를 풀 수 없어요/);
  assert.doesNotMatch(s.dialogs.at(-1), /정지 풀기<\/button>/);
  const orders = [1, 2, 3, 4, 5].map((i) => ({ orderId: `o-${i}`, orderNo: `FC-1007-000${i}`, status: i === 3 ? "AWAITING_DEPOSIT" : "RESERVED",
    productId: "p", productName: "귤", consumerId: `u-c${i}`, totalAmount: 58000, depositExpired: i === 3 }));
  const blocked = s.context.blockedBody("강씨네 귤밭", "출하 전 주문이 5건 있어 정지할 수 없어요.", orders);
  assert.match(blocked, /강씨네 귤밭은 지금 정지할 수 없어요/);
  assert.match(blocked, /FC-1007-0001/);
  assert.match(blocked, /FC-1007-0003 <\/strong>|FC-1007-0003<\/strong> · 입금 대기 · 기한 지남/);
  assert.doesNotMatch(blocked, /FC-1007-0004/);
  assert.match(blocked, /외 2건/);
  assert.match(blocked, /href="\/users\/u-c1"/);
  assert.match(blocked, /data-ok disabled>정지/);
});

test("AC-23-22 AC-23-23 대리 로그인: 정지·자격 없는 계정은 회색, 붙어 있으면 떼기와 띠, 창은 아이디·사유를 받는다 (DEV-603)", async () => {
  const s = farmScreen("./api/_views/farm.html", { path: "/farms/f-a" });
  const set = (patch) => { s.context.__d = farmDetail(patch); s.run("d = __d;"); return s.context.head(); };
  assert.match(set({}), /data-act="grant" aria-disabled="true"/); // 정지 중(보드 4 ⑦)
  const ok = set({ status: "APPROVED" });
  assert.match(ok, /data-act="grant"/);
  assert.doesNotMatch(ok, /aria-disabled/);
  assert.match(set({ status: "APPROVED", account: { ...farmDetail().account, signup: "SEED" } }), /aria-disabled="true"/);
  const attached = set({ status: "APPROVED", account: { ...farmDetail().account, hasIdLogin: true,
    operatorLogin: { attached: true, username: "hallahelp", grantedAt: "2026-12-10T05:00:00Z", grantedBy: "u-admin", reason: "상품 등록 도움" } } });
  assert.match(attached, /data-act="revoke"/);
  assert.match(attached, /대리 로그인 붙어 있음 · 아이디 hallahelp/);
  assert.match(attached, /상품 등록 도움/);
  s.context.openGrant(farmDetail(), () => {});
  const grant = s.dialogs.at(-1);
  assert.match(grant, /data-username/);
  assert.match(grant, /data-reason-input/);
  assert.match(grant, /서울증류소에 붙이기<\/button>/);
  s.context.openRevoke(farmDetail(), () => {});
  assert.match(s.dialogs.at(-1), /서울증류소 대리 로그인 떼기<\/button>/);
  assert.match(s.dialogs.at(-1), /등록을 마침/);
});

test("DEV-603 메뉴 '농가'는 상세(/farms/<id>)에서도 켜지고 되돌리기 알림은 한 번만 부른다", async () => {
  const s = farmScreen(null, { path: "/farms/f-kang" });
  assert.match(s.nodes.get("#side").innerHTML, /href="\/farms" aria-current="page">농가</);
  const t = s.context.document.querySelector("#toast");
  const button = { onclick: null, disabled: false };
  t.querySelector = () => button;
  let undone = 0;
  s.context.toastUndo("레드향 3kg를 숨겼어요", () => { undone += 1; });
  assert.match(t.innerHTML, /되돌리기/);
  button.onclick(); button.onclick();
  assert.equal(button.disabled, true);
  assert.equal(undone, 1);
});

test("AC-23-2 R-24 미리보기 뒤 그 사이 주문이 들어와 정지가 409 CONFLICT(details.reason FARM_HAS_OPEN_ORDERS)면 막는 주문 창으로 바꾼다 (DEV-603)", async () => {
  // 서버 conflict(): code "CONFLICT", details { reason, orders } (server/app/core/errors.py)
  const orders = [{ orderId: "o-1", orderNo: "FC-1211-0001", status: "RESERVED", consumerId: "u-c1", totalAmount: 29000, depositExpired: false }];
  const s = farmScreen(null, { reply: (route, method) => {
    if (route.endsWith("/suspend-preview")) return { action: "suspend", refusal: null, blockingOrders: [], products: [{ status: "PUBLISHED" }] };
    if (method === "POST" && route.endsWith("/suspend")) {
      throw Object.assign(new Error("출하 전 주문이 1건 있어 정지할 수 없어요."), { status: 409, code: "CONFLICT", details: { reason: "FARM_HAS_OPEN_ORDERS", orders } });
    }
    return {};
  } });
  const runs = [];
  s.context.wireDialog = (d, run) => runs.push(run);
  let closed = false;
  s.context.openDialog = (html) => { s.dialogs.push(html); return { close() { closed = true; } }; };
  await s.context.openSuspend("f-kang", "강씨네 귤밭", () => {});
  assert.equal(runs.length, 1, "정지 창이 열려야 한다");
  const form = { outerHTML: "" };
  await runs[0]("허위 정보", form);
  assert.equal(closed, false, "거부되면 창을 닫지 않는다");
  assert.match(form.outerHTML, /강씨네 귤밭은 지금 정지할 수 없어요/);
  assert.match(form.outerHTML, /FC-1211-0001/);
  assert.equal(runs.length, 2); // 막는 주문 창은 버튼이 꺼진 채 다시 연결된다
  // 다른 409(예: 탈퇴 농가)는 창 오류로 그대로 던진다
  s.context.call = async () => { throw Object.assign(new Error("탈퇴한 농가예요."), { status: 409, code: "CONFLICT", details: { reason: "FARM_WITHDRAWN" } }); };
  await assert.rejects(runs[0]("허위 정보", { outerHTML: "" }), /탈퇴한 농가예요/);
});
