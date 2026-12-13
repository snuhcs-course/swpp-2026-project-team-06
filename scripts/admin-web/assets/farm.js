// '농가' 메뉴 공용(DEV-603, DEV-600 보드 3·4·5): 상태 이름, 정지·정지 풀기·테스트 숨김·대리 로그인 확인 창.
// 목록(farms.html)과 상세(farm.html)가 함께 쓴다. admin.js 다음에 불러온다.
// 확인 창 규칙(보드 5): 대상 이름이 버튼에, 사유가 비면 버튼이 꺼진다. 모든 쓰기는 call()이 Idempotency-Key를 붙인다.
const FARM_STATUS = { APPROVED: "승인", SUSPENDED: "정지", PENDING: "확인 중", REJECTED: "반려", WITHDRAWN: "탈퇴" };
const FARM_TONE = { APPROVED: "s-APPROVED", SUSPENDED: "s-SUSPENDED", PENDING: "s-PENDING", REJECTED: "s-REJECTED" };
const SUSPENSION = { ADMIN: "운영자 정지", TEST_HIDDEN: "테스트로 숨김", WITHDRAWN: "탈퇴" };
// '소비자에게 보이나요'의 막는 이유(AC-23-28)
const BLOCK = {
  FARM_SUSPENDED: "농가 정지",
  FARM_NOT_APPROVED: "승인 전·반려",
  TEST_ACCOUNT: "테스트 계정",
  NO_PUBLISHED_PRODUCT: "판매 중 상품 없음",
  ALL_PRODUCTS_HIDDEN: "판매 중 상품 모두 숨김",
  NOT_PUBLISHED: "판매 중 아님",
  HIDDEN: "운영자가 숨김",
};
const ORDER_STATUS = { AWAITING_DEPOSIT: "입금 대기", RESERVED: "예약 완료", PREPARING: "출하 준비" };
const LIFT_CHIPS = ["확인 결과 문제 없음", "이의를 받아들임", "잘못 정지함"];
const REVOKE_CHIPS = ["등록을 마침", "농가가 그만두길 원함"];
const won = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";
const day = (iso) => iso ? new Date(iso).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" }) : "—";
// 조사: 받침이 있으면 앞, 없으면 뒤(서울증류소를 / 한라네 과수원을)
const josa = (word, a, b) => {
  const c = String(word || "").trim().slice(-1).charCodeAt(0) - 0xAC00;
  return c >= 0 && c <= 11171 && c % 28 ? a : b;
};

// 오류를 사람 말로. 서버 메시지가 이미 한국어 문장이고, 칸별 오류는 칸 이름 없이 이어 붙인다
function errorText(err) {
  const fields = Object.values(err.fields || {});
  return fields.length ? fields.join(" ") : err.message;
}

function dialogBody(eyebrow, title, inner, actions) {
  return `<form method="dialog" class="body" novalidate>
    <div><p class="eyebrow">${esc(eyebrow)}</p><h2>${esc(title)}</h2></div>
    ${inner}
    <p class="error" data-error role="alert"></p>
    <div class="actions">${actions}</div>
  </form>`;
}

// 창 안 버튼 처리. 사유 칩·입력이 바뀌면 확인 버튼을 켜고 끈다. 확인은 run(reason, form)
function wireDialog(d, run, { needReason = true, extra } = {}) {
  const form = d.querySelector("form");
  const ok = form.querySelector("[data-ok]");
  const sync = (chip) => {
    const reason = form.querySelector("[data-reason]") ? pickChip(form, chip) : (form.querySelector("[data-reason-input]")?.value || "").trim();
    const preview = form.querySelector("[data-preview]");
    if (preview) preview.textContent = reason;
    if (ok) ok.disabled = (needReason && !reason) || (extra ? !extra(form) : false);
    return reason;
  };
  form.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.matches(".chip")) { e.preventDefault(); sync(b); return; }
    if (b.dataset.act === "cancel") { e.preventDefault(); d.close(); return; }
    if (secretAction(b)) { e.preventDefault(); if (b.dataset.act === "secret-close") d.close(); }
  });
  form.addEventListener("input", () => sync());
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!ok || ok.disabled || run.busy) return;
    const reason = sync();
    run.busy = true; ok.disabled = true;
    form.querySelector("[data-error]").textContent = "";
    try { await run(reason, form); }
    catch (err) { const box = form.querySelector("[data-error]"); if (box) box.textContent = errorText(err); }
    finally { run.busy = false; if (ok.isConnected) sync(); }
  });
  sync();
}

// 정지를 막는 주문(R-24 11/10 예외). 서버가 주는 blockingOrders 그대로, 앞 3건과 나머지 수
function blockedBody(name, message, orders) {
  const list = orders.slice(0, 3).map((o) => `<li><span><strong>${esc(o.orderNo)}</strong> · ${esc(ORDER_STATUS[o.status] || o.status)} · ${o.depositExpired ? "기한 지남" : won(o.totalAmount)}</span>
    <a class="link" href="/users/${encodeURIComponent(o.consumerId)}">사용자 찾기 ›</a></li>`).join("");
  const more = orders.length > 3 ? `<li><span class="hint">외 ${orders.length - 3}건</span><a class="link" href="/user">사용자 찾기 ›</a></li>` : "";
  return dialogBody("농가 정지", `${name}${josa(name, "은", "는")} 지금 정지할 수 없어요`,
    `<p>${esc(message)}</p>${list ? `<ul class="orders">${list}${more}</ul>` : ""}
     <p class="hint">급하면 상품을 모두 숨겨 새 주문을 막아요(Q1).</p>`,
    `<button type="button" data-act="cancel">닫기</button><button type="submit" class="danger solid" data-ok disabled>정지</button>`);
}

// 정지(보드 5A·5B). 먼저 suspend-preview로 막는 주문·영향받는 상품을 본다
async function openSuspend(farmId, name, done) {
  let p;
  try { p = await call(`/admin/farms/${farmId}/suspend-preview`); }
  catch (err) { toast(err.message, true); return; }
  if (p.refusal) {
    const d = openDialog(p.refusal.reason === "FARM_HAS_OPEN_ORDERS"
      ? blockedBody(name, p.refusal.message, p.blockingOrders)
      : dialogBody("농가 정지", `${name}${josa(name, "은", "는")} 지금 정지할 수 없어요`, `<p>${esc(p.refusal.message)}</p>`,
        `<button type="button" data-act="cancel">닫기</button>`));
    wireDialog(d, async () => {});
    return;
  }
  const selling = p.products.filter((x) => x.status === "PUBLISHED").length;
  const d = openDialog(dialogBody("농가 정지", `${name}${josa(name, "을", "를")} 정지할까요?`,
    `<div class="impact">
      <p>소비자에게 농가${selling ? `와 판매 중 상품 ${selling}개가` : "가"} 안 보여요.</p>
      <p>농가는 생산자 앱에서 정지 안내와 운영팀 대화방만 써요.</p>
      <p class="ok-text">출하 전 주문 0건 · 정지할 수 있어요</p>
    </div>
    <p class="hint">허위 정보·직거래 유도는 바로 정지, 나머지는 먼저 경고해요(운영 정책 3장).</p>
    <div class="field"><label for="suspend-reason">농가에게 보일 사유</label>
      <input id="suspend-reason" data-reason-input maxlength="500" placeholder="예: (박) 상품 설명의 중량이 실제 보낸 상자와 달라요 (12월 2일)" autocomplete="off"></div>
    <div class="preview"><span class="hint">생산자 앱에 이렇게 보여요</span>
      <div class="card-in"><strong>정지 사유</strong><p data-preview></p></div></div>`,
    `<button type="button" data-act="cancel">취소</button><button type="submit" class="danger solid" data-ok>${esc(name)} 정지</button>`));
  wireDialog(d, async (reason, form) => {
    try {
      await call(`/admin/farms/${farmId}/suspend`, "POST", { reason });
    } catch (err) {
      if (err.details && err.details.reason === "FARM_HAS_OPEN_ORDERS") { // 그 사이 주문이 들어왔으면 5B로 바꾼다
        form.outerHTML = blockedBody(name, err.message, err.details.orders || []);
        wireDialog(d, async () => {});
        return;
      }
      throw err;
    }
    d.close(); toast(`${name}${josa(name, "을", "를")} 정지했어요`); await done();
  });
}

// 정지 풀기(보드 5C). 운영자 정지·테스트 숨김을 lift-suspension 하나로 푼다(AC-23-29).
// detail은 농가 상세 응답(상품·계정이 필요). 테스트 표시 끄기는 성공 뒤 unmark-tester를 따로 부른다(R-29)
function openLift(detail, done) {
  const name = detail.name, acc = detail.account;
  if (detail.refusal) {
    const d = openDialog(dialogBody("정지 풀기", `${name} 정지를 풀 수 없어요`, `<p>${esc(detail.refusal.message)}</p>`,
      `<button type="button" data-act="cancel">닫기</button>`));
    wireDialog(d, async () => {});
    return;
  }
  const selling = detail.products.filter((x) => x.status === "PUBLISHED" && !x.isHidden).length;
  const kindLine = detail.suspensionKind === "TEST_HIDDEN"
    ? "테스트로 숨긴 농가예요. 숨기기 전처럼 다시 공개돼요."
    : "운영자가 정지한 농가예요. 승인 상태로 돌아가요.";
  const seed = acc.isTestAccount && !acc.opsTester;
  const d = openDialog(dialogBody("정지 풀기", `${name} 정지를 풀까요?`,
    `<div class="impact">
      <p>${kindLine}</p>
      <p>${selling ? `판매 중 상품 ${selling}개가 바로 소비자에게 보여요.` : "판매 중 상품이 없어 소비자에게는 농가만 보여요."}</p>
      ${seed ? `<p>생산자가 시드 테스트 계정이라 풀어도 실사용자에게는 안 보여요.</p>` : ""}
      <p>농가는 다음에 앱을 열면 현황 화면으로 가요.</p>
    </div>
    ${acc.opsTester ? `<label class="check"><input type="checkbox" data-unmark checked>
      <span><strong>생산자 계정의 테스트 표시도 끄기</strong><p class="hint">켜 두면 정지가 풀려도 소비자에게 계속 안 보여요(R-29).</p></span></label>` : ""}
    ${reasonChips(LIFT_CHIPS)}`,
    `<button type="button" data-act="cancel">취소</button><button type="submit" class="primary" data-ok>${esc(name)} 정지 풀기</button>`));
  wireDialog(d, async (reason, form) => {
    const r = await liftSuspension(detail, reason, form.querySelector("[data-unmark]")?.checked);
    d.close(); toast(r.message, !r.ok); await done();
  });
}

// 정지 풀기 → (고르면) 테스트 표시 끄기. 정지 풀기가 실패하면 던지고(창에 오류), 테스트 표시 끄기만 실패하면 알린다
async function liftSuspension(detail, reason, unmark) {
  const name = detail.name;
  await call(`/admin/farms/${detail.farmId}/lift-suspension`, "POST", { reason });
  if (!unmark) return { ok: true, message: `${name} 정지를 풀었어요` };
  try {
    await call(`/admin/users/${detail.account.userId}/unmark-tester`, "POST");
    return { ok: true, message: `${name} 정지를 풀고 테스트 표시도 껐어요` };
  } catch (err) {
    return { ok: false, message: `정지는 풀렸어요. 테스트 표시 끄기는 실패했어요: ${err.message}` };
  }
}

// 테스트 표시 끄기(보드 4 '소비자에게 안 보여요' 상자). 사유를 받지 않는 기존 API(DEV-107)
function openUnmark(detail, done) {
  const acc = detail.account;
  const d = openDialog(dialogBody("테스트 표시 끄기", `${acc.name} 계정의 테스트 표시를 끌까요?`,
    `<div class="impact"><p>운영 검증 계정에서 실사용자 계정으로 바뀌어요.</p>
      <p>농가가 승인이고 판매 중 상품이 있으면 소비자에게 보여요(R-29).</p></div>`,
    `<button type="button" data-act="cancel">취소</button><button type="submit" class="primary" data-ok>테스트 표시 끄기</button>`));
  wireDialog(d, async () => {
    await call(`/admin/users/${acc.userId}/unmark-tester`, "POST");
    d.close(); toast(`${acc.name} 계정의 테스트 표시를 껐어요`); await done();
  }, { needReason: false });
}

// 테스트 농가로 숨기기(옛 '테스트 농가' 메뉴의 숨기기, DEV-98). 미리보기로 거부·주문을 먼저 본다
async function openRetire(detail, done) {
  const name = detail.name;
  let p;
  try { p = await call(`/admin/farms/${detail.farmId}/preview`); }
  catch (err) { toast(err.message, true); return; }
  if (p.refusal) {
    const d = openDialog(dialogBody("테스트 농가로 숨기기", `${name}${josa(name, "은", "는")} 숨길 수 없어요`, `<p>${esc(p.refusal)}</p>`,
      `<button type="button" data-act="cancel">닫기</button>`));
    wireDialog(d, async () => {});
    return;
  }
  const orders = Object.entries(p.openOrders || {}).map(([s, n]) => `${ORDER_STATUS[s] || s} ${n}건`).join(", ");
  const notes = [];
  if (orders) notes.push(`출하 전 테스트 주문: ${orders}. 숨긴 동안 열린 채로 남을 수 있어요.`);
  if (detail.account.accountKind === "REAL") notes.push("생산자가 테스트 계정이 아니에요. 숨기면 이 생산자는 앱에서 정지 안내를 보게 돼요. 운영 검증용 농가가 맞는지 확인하세요.");
  if (p.reportedDeposits) notes.push(`입금했다고 알린 주문 ${p.reportedDeposits}건은 자동 취소되지 않고 기한 뒤 입금 지연 목록에 남아요.`);
  const d = openDialog(dialogBody("테스트 농가로 숨기기", `${name}${josa(name, "을", "를")} 테스트 농가로 숨길까요?`,
    `<div class="impact"><p>소비자 화면(홈·농가 목록·농가·상품·주문)에서 사라져요. 데이터는 지우지 않고 정지 풀기로 다시 공개해요.</p>
      ${notes.map((n) => `<p class="hint">${esc(n)}</p>`).join("")}</div>`,
    `<button type="button" data-act="cancel">취소</button><button type="submit" class="danger solid" data-ok>${esc(name)} 숨기기</button>`));
  wireDialog(d, async () => {
    await call(`/admin/farms/${detail.farmId}/retire`, "POST", {});
    d.close(); toast(`${name}${josa(name, "을", "를")} 테스트 농가로 숨겼어요`); await done();
  }, { needReason: false });
}

// 대리 로그인 붙이기(보드 5E, AC-23-22). 임시 비밀번호는 응답 한 번만, 창 안에만 보인다(secretBox)
function openGrant(detail, done) {
  const name = detail.name, acc = detail.account;
  const d = openDialog(dialogBody("대리 로그인 붙이기", `${name}에 대리 로그인을 붙일까요?`,
    `<div class="impact">
      <p>운영자가 생산자 앱에 이 계정으로 들어가 옵션·가격·물량·계좌를 대신 넣어요.</p>
      <p>농가 문의방에 운영팀 안내가 바로 가요.</p>
      <p>농가의 카카오 로그인은 그대로예요.</p></div>
    <div class="field"><label for="grant-username">붙일 아이디</label>
      <input id="grant-username" data-username maxlength="64" autocomplete="off" placeholder="예: hallahelp">
      <p class="hint">영문 소문자로 시작하는 영문 소문자·숫자 4~20자</p></div>
    <div class="field"><label for="grant-reason">사유 (동의 받은 경로)</label>
      <input id="grant-reason" data-reason-input maxlength="500" autocomplete="off" placeholder="예: 상품 등록 도움, 12월 10일 전화로 농가 동의"></div>`,
    `<button type="button" data-act="cancel">취소</button><button type="submit" class="primary" data-ok>${esc(name)}에 붙이기</button>`));
  wireDialog(d, async (reason, form) => {
    const username = form.querySelector("[data-username]").value.trim();
    const r = await call(`/admin/users/${acc.userId}/operator-login`, "POST", { username, reason });
    form.outerHTML = `<form method="dialog" class="body">
      <div><p class="eyebrow">붙인 뒤 · 한 번만 보여요</p><h2>임시 비밀번호를 지금 적어 두세요</h2></div>
      ${secretBox(r.temporaryPassword, r.username, "이 창을 닫으면 다시 볼 수 없어요. 잊으면 떼고 다시 붙여요.")}
      <div class="actions"><button type="button" class="primary" data-act="secret-close">적어 뒀어요, 닫기</button></div>
    </form>`;
    d.querySelector('.secret-box [data-act="secret-close"]')?.remove(); // 닫기는 아래 버튼 하나로
    d.querySelector("form").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      e.preventDefault();
      if (b.closest(".secret-box")) secretAction(b); // 복사
      else if (b.dataset.act === "secret-close") d.close(); // 닫으면 창 내용(비밀번호)을 지운다
    });
    toast(`${name}에 대리 로그인을 붙였어요`);
    done();
  }, { extra: (form) => form.querySelector("[data-username]").value.trim() !== "" });
}

// 대리 로그인 떼기(보드 5E, AC-23-23)
function openRevoke(detail, done) {
  const name = detail.name, acc = detail.account;
  const d = openDialog(dialogBody("대리 로그인 떼기", `${name} 대리 로그인을 뗄까요?`,
    `<div class="impact">
      <p>붙인 아이디·비밀번호를 지우고 운영자 세션을 끝내요.</p>
      <p>같은 계정이라 농가도 카카오로 다시 로그인해야 해요.</p>
      <p>농가 문의방에 '도움이 끝났어요' 안내가 가요.</p></div>
    ${reasonChips(REVOKE_CHIPS)}`,
    `<button type="button" data-act="cancel">취소</button><button type="submit" class="danger solid" data-ok>${esc(name)} 대리 로그인 떼기</button>`));
  wireDialog(d, async (reason) => {
    await call(`/admin/users/${acc.userId}/operator-login/revoke`, "POST", { reason });
    d.close(); toast(`${name} 대리 로그인을 뗐어요`); await done();
  });
}
