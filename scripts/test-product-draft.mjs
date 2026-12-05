// DEV-361 상품 초안 Mock 계약: 판매 중·승인 대기 상품의 상품 칸·판매 조건은 '상품에 반영'(apply-all) 전까지
// 구매자에게 보이지 않고, 반영 때 R-18·R-21·R-25와 칸별 충돌을 서버처럼 검사한다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const {
  mockTransport,
} = require("../.expo/mock-build/packages/api/src/mock/index.js");
const {
  db,
  reset,
  configureMockStorage,
} = require("../.expo/mock-build/packages/api/src/mock/db.js");
configureMockStorage({ read: () => null, write: () => {} });

const BASE = "/api/source-analysis/product-workspaces";
let seq = 0;
const api = (method, path, token, body, key = `draft-test-${++seq}`) =>
  mockTransport({
    method,
    path,
    body,
    headers: {
      Authorization: token ? `Bearer ${token}` : "",
      "Idempotency-Key": key,
    },
  });
async function ok(...args) {
  const r = await api(...args);
  assert.equal(r.status, 200, JSON.stringify(r));
  return structuredClone(r.body);
}
async function setup() {
  reset();
  db().users["fixture-admin"] = {
    userId: "fixture-admin",
    name: "Test operator",
    role: "ADMIN",
    farmId: null,
  };
  db().tokens["fixture-admin-token"] = "fixture-admin";
  const p = (
    await ok("POST", "/api/auth/test-login", null, {
      userId: "u-kang",
      app: "producer",
    })
  ).accessToken;
  return { p, a: "fixture-admin-token" };
}
const stages = (product) =>
  product.stages.map((s) => ({
    stageId: s.stageId,
    startsAt: s.startsAt,
    endsAt: s.endsAt,
    options: Object.fromEntries(
      Object.entries(s.options).map(([oid, v]) => [
        oid,
        { price: v.price, quantity: v.quantity },
      ]),
    ),
  }));

test("DEV-361 draft stays private until apply-all, then reaches buyers", async () => {
  const { p, a } = await setup();
  const empty = await ok("GET", `${BASE}/p-house/product-draft`, p);
  assert.equal(empty.draft, null);
  const saved = await ok("PUT", `${BASE}/p-house/product-draft`, p, {
    version: empty.version,
    fields: {
      name: "새 이름",
      variety: "궁천조생",
      info: { origin: "제주 효돈" },
    },
  });
  assert.deepEqual(saved.draft.fields, {
    name: "새 이름",
    info: { origin: "제주 효돈" },
  });
  assert.deepEqual(
    saved.changes.now.map((c) => c.field),
    ["name", "info.origin"],
  );
  assert.equal(
    (await ok("GET", "/api/products/p-house", null)).name,
    "하우스 감귤 5kg / 10kg",
  );
  const applied = await ok("POST", `${BASE}/p-house/apply-all`, p, {
    version: saved.version,
  });
  assert.equal(applied.product.name, "새 이름");
  assert.equal(
    (await ok("GET", "/api/products/p-house", null)).name,
    "새 이름",
  );
  assert.equal(
    (await ok("GET", `${BASE}/p-house/product-draft`, p)).draft,
    null,
  );
  const history = await ok("GET", "/admin/products/p-house/changes", a);
  assert.deepEqual(
    history[0].changes.map((c) => c.field),
    ["name", "info.origin"],
  );
  assert.equal(
    (await api("GET", "/admin/products/p-house/changes", p)).status,
    403,
  );
});

test("DEV-361 R-18 and R-21 on apply, R-25 price only for new orders", async () => {
  const { p } = await setup();
  const product = await ok("GET", "/api/products/mine/p-house", p);
  const cheaper = stages(product);
  cheaper[2].options["opt-5"].price = 30000;
  let view = await ok("PUT", `${BASE}/p-house/product-draft`, p, {
    version: 1,
    fields: {},
    stages: cheaper,
  });
  const r18 = await api("POST", `${BASE}/p-house/apply-all`, p, {
    version: view.version,
  });
  assert.equal(r18.status, 400);
  assert.ok(r18.body.details.fields["stages.2.opt-5.price"]);

  const pricier = stages(product);
  pricier[1].options["opt-5"].price = 34000;
  view = await ok("PUT", `${BASE}/p-house/product-draft`, p, {
    version: view.version,
    fields: { deliveryWindow: { start: "2026-11-12", end: "2026-11-22" } },
    stages: pricier,
  });
  assert.ok(view.reservedCount > 0);
  assert.deepEqual(
    view.changes.consent.map((c) => c.field),
    ["deliveryWindow"],
  );
  assert.deepEqual(
    view.changes.newOrders.map((c) => c.field),
    ["stages"],
  );
  const asked = await api("POST", `${BASE}/p-house/apply-all`, p, {
    version: view.version,
  });
  assert.equal(asked.status, 409);
  assert.equal(asked.body.details.reason, "DELIVERY_CONSENT_REQUIRED");
  assert.equal(asked.body.details.reservedCount, view.reservedCount);
  const done = await ok("POST", `${BASE}/p-house/apply-all`, p, {
    version: view.version,
    confirmDeliveryChange: true,
  });
  assert.equal(done.deliveryWindowProposed, true);
  assert.equal(db().orders["o-42"].unitPrice, 29000);
  assert.deepEqual(db().orders["o-42"].proposedDeliveryWindow, {
    start: "2026-11-12",
    end: "2026-11-22",
  });
  assert.equal(
    db().products["p-house"].stages[1].options["opt-5"].price,
    34000,
  );
});

test("DEV-361 conflicts, pre-sale and closed products", async () => {
  const { p } = await setup();
  const view = await ok("PUT", `${BASE}/p-house/product-draft`, p, {
    version: 1,
    fields: { name: "초안" },
  });
  const product = await ok("GET", "/api/products/mine/p-house", p);
  await ok("PATCH", "/api/products/p-house", p, {
    version: product.version,
    name: "다른 곳",
  });
  const changed = await api("POST", `${BASE}/p-house/apply-all`, p, {
    version: view.version,
  });
  assert.equal(changed.status, 409);
  assert.equal(changed.body.details.reason, "PRODUCT_CHANGED");
  assert.deepEqual(changed.body.details.fields, ["name"]);
  // 다시 저장만 하면 기준값이 그대로라 충돌이 남고, 확인한 칸을 rebase에 넣으면 풀린다
  const again = await ok("PUT", `${BASE}/p-house/product-draft`, p, {
    version: view.version,
    fields: { name: "초안" },
  });
  assert.deepEqual(again.conflicts, ["name"]);
  const confirmed = await ok("PUT", `${BASE}/p-house/product-draft`, p, {
    version: again.version,
    fields: { name: "초안" },
    rebase: ["name"],
  });
  assert.deepEqual(confirmed.conflicts, []);
  await ok("POST", `${BASE}/p-house/apply-all`, p, {
    version: confirmed.version,
  });
  assert.equal(db().products["p-house"].name, "초안");
  for (const pid of ["p-hallabong", "p-josaeng"]) {
    const refused = await api("PUT", `${BASE}/${pid}/product-draft`, p, {
      version: 1,
      fields: { name: "x" },
    });
    assert.equal(refused.status, 409, pid);
    assert.equal(refused.body.details.reason, "INVALID_TRANSITION");
  }
});

test("DEV-361 a field that already became the drafted value is no change", async () => {
  const { p } = await setup();
  const view = await ok("PUT", `${BASE}/p-house/product-draft`, p, {
    version: 1,
    fields: { grade: "상" },
  });
  const product = await ok("GET", "/api/products/mine/p-house", p);
  await ok("PATCH", "/api/products/p-house", p, {
    version: product.version,
    grade: "상",
  });
  const applied = await ok("POST", `${BASE}/p-house/apply-all`, p, {
    version: view.version,
  });
  assert.deepEqual(applied.changes.now, []);
  assert.equal(applied.changeId, null);
  // 서버와 같다: 남은 변경이 없으면 상품 버전도 그대로다
  assert.equal(applied.productVersion, product.version + 1); // PATCH 한 번만 올림
});

test("DEV-361 pending-approval changes keep the status (no re-approval)", async () => {
  const { p } = await setup();
  const view = await ok("PUT", `${BASE}/p-cheonggyeon/product-draft`, p, {
    version: 1,
    fields: { name: "청견 새 이름" },
  });
  const applied = await ok("POST", `${BASE}/p-cheonggyeon/apply-all`, p, {
    version: view.version,
  });
  assert.equal(applied.product.status, "PENDING_APPROVAL");
  assert.equal(db().products["p-cheonggyeon"].name, "청견 새 이름");
});

test("DEV-361 PR C product list marks unapplied private changes like the server", async () => {
  const { p } = await setup();
  const flags = async () =>
    Object.fromEntries(
      (await ok("GET", "/api/products/mine", p)).items.map((c) => [
        c.productId,
        c.hasUnappliedChanges,
      ]),
    );
  assert.equal((await flags())["p-house"], false);
  const empty = await ok("GET", `${BASE}/p-house/product-draft`, p);
  const saved = await ok("PUT", `${BASE}/p-house/product-draft`, p, {
    version: empty.version,
    fields: { name: "산지직송 하우스 감귤" },
  });
  assert.equal((await flags())["p-house"], true);
  // pre-sale products save directly and are never marked
  assert.equal((await flags())["p-hallabong"], false);
  await ok("POST", `${BASE}/p-house/apply-all`, p, { version: saved.version });
  assert.equal((await flags())["p-house"], false);
  // discarding a draft clears the mark too
  const again = await ok("PUT", `${BASE}/p-house/product-draft`, p, {
    version: (await ok("GET", `${BASE}/p-house/product-draft`, p)).version,
    fields: { name: "다시 고친 이름" },
  });
  assert.equal((await flags())["p-house"], true);
  await ok("DELETE", `${BASE}/p-house/product-draft?version=${again.version}`, p);
  assert.equal((await flags())["p-house"], false);
});

test("DEV-361 PM 11/18 photos stop at 10 (cover included) in PATCH and the product draft", async () => {
  const { p } = await setup();
  const ten = Array.from({ length: 10 }, (_, i) => `/photos/cap-${i}.jpg`);
  const product = await ok("GET", "/api/products/mine/p-house", p);
  const eleven = await api("PATCH", "/api/products/p-house", p, {
    version: product.version,
    photos: [...ten, "/photos/cap-10.jpg"],
  });
  assert.equal(eleven.status, 400);
  assert.equal(eleven.body.details.fields.photos, "사진은 대표사진 포함 10장까지예요.");
  await ok("PATCH", "/api/products/p-house", p, { version: product.version, photos: ten });
  assert.deepEqual(db().products["p-house"].photos, ten);
  const drafted = await api("PUT", `${BASE}/p-house/product-draft`, p, {
    version: 1,
    fields: { photos: [...ten, ten[0]] },
  });
  assert.equal(drafted.status, 400);
  assert.equal(drafted.body.details.fields["fields.photos"], "사진은 대표사진 포함 10장까지예요.");
});

test("DEV-361 PM 11/18 a custom weight option (2.5kg) is saved with its own price row", async () => {
  const { p } = await setup();
  const product = await ok("GET", "/api/products/mine/p-house", p);
  // 앱의 weightOption(2.5)과 같은 꼴: 서버가 라벨에서 만드는 ID처럼 소수점은 밑줄
  const custom = { optionId: "opt-2_5", label: "2.5kg", weightKg: 2.5 };
  const options = [custom, ...product.options];
  // R-18: 뒤 기간이 앞 기간보다 싸면 안 된다
  const withCustom = stages(product).map((s, i) => ({
    ...s,
    options: { ...s.options, "opt-2_5": { price: 12000 + i * 1000, quantity: 20 } },
  }));
  const view = await ok("PUT", `${BASE}/p-house/product-draft`, p, {
    version: 1,
    fields: { options },
    stages: withCustom,
  });
  assert.ok(view.changes.now.concat(view.changes.newOrders).some((c) => c.field === "options"));
  await ok("POST", `${BASE}/p-house/apply-all`, p, { version: view.version });
  const after = await ok("GET", "/api/products/mine/p-house", p);
  assert.deepEqual(
    after.options.find((o) => o.optionId === "opt-2_5"),
    { ...custom, note: null },
  );
  assert.deepEqual(
    [...after.stages].sort((a, b) => a.seq - b.seq).map((s) => s.options["opt-2_5"]?.price),
    withCustom.map((_, i) => 12000 + i * 1000),
  );
});

// DEV-576: 판매 시작 요청 → 운영자 승인으로 공개된 상품을 카드에서 바로 연 composer. 열기가 초안 버전을 올리므로
// 앱은 열고 나서 초안을 읽어야 하고, 칸만 반영한 뒤 같은 화면에서 다시 반영해도 지금 버전으로 간다.
const open = (token, productId) =>
  ok("POST", BASE, token, { productId });
async function approved() {
  const { p, a } = await setup();
  // 승인 전 화면이 한 번 열렸던 상태(workspace 있음)
  await open(p, "p-cheonggyeon");
  await ok(
    "POST",
    "/admin/products/p-cheonggyeon/capacity-requests/capacity-p-cheonggyeon/approve",
    a,
    { version: 1 },
  );
  assert.equal(db().products["p-cheonggyeon"].status, "PUBLISHED");
  return { p, a };
}

test("DEV-576 opening after approval bumps the draft version, so a draft read before opening is stale", async () => {
  const { p } = await approved();
  // 고치기 전 순서: 초안을 먼저 읽고 연다 → 읽은 버전은 한 버전 뒤처진다
  const read = await ok("GET", `${BASE}/p-cheonggyeon/product-draft`, p);
  const opened = await open(p, "p-cheonggyeon");
  assert.equal(opened.version, read.version + 1);
  const stale = await api("PUT", `${BASE}/p-cheonggyeon/product-draft`, p, {
    version: read.version,
    fields: { name: "청견 새 이름" },
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.details.reason, "VERSION_MISMATCH");
  // 다시 열어도 상품이 그대로면 더 오르지 않는다
  assert.equal((await open(p, "p-cheonggyeon")).version, opened.version);
});

test("DEV-576 open approved product from the card, edit, apply, then apply again on the same screen", async () => {
  const { p } = await approved();
  // 앱 순서(reloadProduct): 열기 → 초안 읽기 → 저장 → 반영
  await open(p, "p-cheonggyeon");
  let view = await ok("GET", `${BASE}/p-cheonggyeon/product-draft`, p);
  view = await ok("PUT", `${BASE}/p-cheonggyeon/product-draft`, p, {
    version: view.version,
    fields: { name: "청견 새 이름", info: { storage: "서늘한 곳" } },
  });
  await ok("POST", `${BASE}/p-cheonggyeon/apply-all`, p, { version: view.version });
  assert.equal(db().products["p-cheonggyeon"].name, "청견 새 이름");
  // 반영 뒤 화면이 다시 읽는다(reloadProduct(true)): 칸만 반영해 상품 버전이 올랐으니 열기가 초안 버전을 또 올린다
  const before = (await ok("GET", `${BASE}/p-cheonggyeon/product-draft`, p)).version;
  await open(p, "p-cheonggyeon");
  view = await ok("GET", `${BASE}/p-cheonggyeon/product-draft`, p);
  assert.equal(view.version, before + 1);
  view = await ok("PUT", `${BASE}/p-cheonggyeon/product-draft`, p, {
    version: view.version,
    fields: { name: "청견 두 번째 이름" },
  });
  await ok("POST", `${BASE}/p-cheonggyeon/apply-all`, p, { version: view.version });
  assert.equal(db().products["p-cheonggyeon"].name, "청견 두 번째 이름");
});

test("DEV-576 after a version mismatch the re-read version lets the same edits through", async () => {
  const { p } = await approved();
  const read = await ok("GET", `${BASE}/p-cheonggyeon/product-draft`, p);
  await open(p, "p-cheonggyeon");
  const edits = { name: "청견 새 이름", info: { storage: "서늘한 곳" } };
  const stale = await api("PUT", `${BASE}/p-cheonggyeon/product-draft`, p, { version: read.version, fields: edits });
  assert.equal(stale.body.details.reason, "VERSION_MISMATCH");
  // '다시 확인': 고치던 칸은 화면에 두고 버전만 다시 받아 같은 칸을 보낸다
  await open(p, "p-cheonggyeon");
  const fresh = await ok("GET", `${BASE}/p-cheonggyeon/product-draft`, p);
  assert.equal(fresh.version, stale.body.details.version);
  const saved = await ok("PUT", `${BASE}/p-cheonggyeon/product-draft`, p, { version: fresh.version, fields: edits });
  await ok("POST", `${BASE}/p-cheonggyeon/apply-all`, p, { version: saved.version });
  assert.equal(db().products["p-cheonggyeon"].name, "청견 새 이름");
  assert.equal(db().products["p-cheonggyeon"].info.storage, "서늘한 곳");
});
