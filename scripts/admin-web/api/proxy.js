// 관리자 페이지의 중계(DEV-82, DEV-83, DEV-87, DEV-98, DEV-111). 브라우저 → 이 함수 → 실서버 /admin/….
// 실서버 CORS는 소비자·생산자 앱 주소만 허용하므로 서버 쪽에서 대신 부른다.
// 아래 ALLOWED 경로만 넘긴다(가입 신청, 공급 물량 신청, 테스트 농가 숨기기 DEV-98, 정지·활동 로그·홈 DEV-307,
// 아이디 계정 만들기·임시 비밀번호 DEV-363, 농가 메뉴·소식 숨김·대리 로그인 DEV-603). 로그인 세션 쿠키가 맞으면
// 이 함수 환경 변수에 둔 운영자 토큰(ADMIN_TOKEN)을 붙인다. 토큰은 브라우저로 가지 않는다.
import { configured, loggedIn, readBody, sameOrigin, sendJson } from "./_lib/session.js";

const API_BASE = (process.env.FARMCLUB_API_URL || "https://api.farmclub.kr").replace(/\/+$/, "");
const QUERY = "(\\?[A-Za-z0-9=&_-]*)?";
const ID = "[A-Za-z0-9_-]+";
// 주문 찾기 값: ID·주문 번호, 또는 퍼센트 인코딩한 한글 입금자명(DEV-342). %80~%FF(UTF-8 바이트)만 받아
// %2F(/)·%2E(.)·%20 같은 경로 문자를 몰래 넣지 못한다
const REF = "(?:[A-Za-z0-9_-]|%[89A-Fa-f][0-9A-Fa-f])+";
const PRODUCT_VISIBILITY = new RegExp(`^/admin/products/${ID}/visibility$`);
const ALLOWED = [
  // 반려 되돌리기(revert)는 DEV-307
  new RegExp(`^/admin/producers(/${ID}/(approve|reject|decisions|revert))?${QUERY}$`),
  // 운영자가 만드는 아이디 계정(DEV-363): 목록(GET, 검색어는 한글이라 퍼센트 인코딩까지)·만들기(POST).
  // 만들기 응답에 평문 임시 비밀번호가 있어 아래에서 본문을 기록·저장하지 않고 no-store로만 넘긴다
  new RegExp(`^/admin/id-accounts(\\?[A-Za-z0-9=&_%.+-]*)?$`),
  new RegExp(`^/admin/capacity-requests${QUERY}$`),
  new RegExp(`^/admin/products/${ID}/capacity-requests/${ID}/(approve|reject)$`),
  new RegExp(`^/admin/products/${ID}/changes${QUERY}$`), // 상품 변경 기록(DEV-361, 조회만)
  PRODUCT_VISIBILITY, // 상품별 공개 제어(DEV-479)
  // 정지 미리보기·정지·정지 풀기·결정 이력(DEV-307)
  new RegExp(`^/admin/farms(/${ID}/(preview|retire|restore|suspend-preview|suspend|unsuspend|history))?$`),
  // 사용자 검색어는 한글이라 퍼센트 인코딩(%·+·.)까지 받는다(DEV-107)
  new RegExp(`^/admin/users(\\?[A-Za-z0-9=&_%.+-]*)?$`),
  new RegExp(`^/admin/users/${ID}/(mark|unmark)-tester$`),
  new RegExp(`^/admin/users/${ID}/activity$`), // 활동 로그(DEV-307)
  // 아이디 계정 임시 비밀번호 발급(DEV-363). 응답에 평문 비밀번호가 있어 아래에서 본문을 기록·저장하지 않고 no-store로만 넘긴다
  new RegExp(`^/admin/users/${ID}/temporary-password$`),
  // 기존 UAT 생산자 ID 로그인 설정(DEV-439). 일회성 임시 비밀번호도 no-store로만 중계한다
  new RegExp(`^/admin/users/${ID}/id-credentials$`),
  new RegExp(`^/admin/home(\\?kind=(real|test|all))?$`), // 홈 할 일 건수(DEV-307)
  // 사용자 상세와 그 화면의 주문 처리 버튼(DEV-106). 운영 API는 기존 것을 그대로 쓴다
  new RegExp(`^/admin/users/(${ID}|by-order/${REF})$`),
  new RegExp(`^/admin/orders/${ID}/(confirm-deposit|refund|refunds|delivered)$`),
  // 문의함(DEV-111): 목록, 대화 보기·답장, 읽음 표시
  new RegExp(`^/admin/support(\\?kind=(real|test|all))?$`), // 계정 필터만(DEV-307)
  new RegExp(`^/admin/ai-usage${QUERY}$`), // DEV-144 AI 비용(조회만)
  new RegExp(`^/admin/support/${ID}/(messages|read)$`),
  // 소비자 문의 대화방(DEV-150)
  new RegExp(`^/admin/support/consumers/${ID}/(messages|read)$`),
];
// '농가' 메뉴(DEV-603): 경로마다 화면이 쓰는 메서드 하나만 넘긴다.
// 목록 검색어는 한글이라 퍼센트 인코딩까지, 소식 목록 cursor는 base64(=는 %3D)라 같은 문자만 받는다
const FARM_MENU = [
  [new RegExp(`^/admin/farms/overview(\\?[A-Za-z0-9=&_%.+-]*)?$`), "GET"], // 농가 목록(AC-23-26)
  [new RegExp(`^/admin/farms/${ID}/detail$`), "GET"], // 농가 상세(AC-23-27)
  [new RegExp(`^/admin/farms/${ID}/broadcasts(\\?[A-Za-z0-9=&_%-]*)?$`), "GET"], // 농가 소식 목록(AC-23-33)
  [new RegExp(`^/admin/farms/${ID}/lift-suspension$`), "POST"], // 정지 풀기 하나(AC-23-29)
  [new RegExp(`^/admin/broadcasts/${ID}/visibility$`), "POST"], // 소식 숨기기·다시 보이기(AC-23-31)
  // 대리 로그인 붙이기·떼기(AC-23-22·23). 붙이기 응답에 평문 임시 비밀번호가 있어 no-store로만 넘긴다
  [new RegExp(`^/admin/users/${ID}/operator-login(/revoke)?$`), "POST"],
];

const send = (res, status, code, message) => sendJson(res, status, { code, message });

// 허용 경로이고 그 경로가 받는 메서드면 true
function allowed(path, method) {
  const farm = FARM_MENU.find(([re]) => re.test(path));
  if (farm) return farm[1] === method;
  if (!ALLOWED.some((re) => re.test(path)) || !["GET", "POST"].includes(method)) return false;
  return !(PRODUCT_VISIBILITY.test(path) && method !== "POST");
}

export default async function handler(req, res) {
  const url = new URL(req.url, "http://local");
  const path = url.searchParams.get("path") || "";
  if (!allowed(path, req.method)) {
    return send(res, 400, "BAD_PROXY_PATH", "허용하지 않는 경로예요.");
  }
  if (!configured()) {
    return send(res, 503, "NOT_CONFIGURED", "중계에 비밀번호·운영자 토큰이 설정되지 않았어요.");
  }
  if (!loggedIn(req)) {
    return send(res, 401, "NOT_LOGGED_IN", "로그인이 필요해요.");
  }
  if (req.method === "POST" && !sameOrigin(req)) {
    return send(res, 403, "BAD_ORIGIN", "다른 사이트에서 보낸 요청이에요.");
  }
  const headers = { Accept: "application/json", Authorization: "Bearer " + process.env.ADMIN_TOKEN };
  for (const h of ["idempotency-key", "content-type"]) {
    if (req.headers[h]) headers[h] = req.headers[h];
  }
  try {
    const upstream = await fetch(API_BASE + path, {
      method: req.method,
      headers,
      body: req.method === "POST" ? await readBody(req) : undefined,
    });
    if (upstream.status === 401 || upstream.status === 403) {
      return send(res, 503, "ADMIN_TOKEN_INVALID", "중계의 운영자 토큰이 만료됐거나 잘못됐어요. 재발급해 ADMIN_TOKEN을 바꿔 주세요.");
    }
    res.statusCode = upstream.status;
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/json");
    res.setHeader("Cache-Control", "no-store"); // 임시 비밀번호·아이디 계정 만들기(DEV-363) 응답이 브라우저·중간 캐시에 남지 않게. 본문은 기록하지 않는다
    res.end(await upstream.text());
  } catch {
    send(res, 502, "UPSTREAM_ERROR", "실서버에 연결하지 못했어요.");
  }
}
