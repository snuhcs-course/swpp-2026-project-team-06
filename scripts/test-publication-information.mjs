
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { publicationInformationErrors, informationMutationErrors, publicationFactsKey } =
  require("../.expo/mock-build/packages/api/src/publicationInformation.js");
const cases = JSON.parse(readFileSync(new URL("./fixtures/publication-information.json", import.meta.url), "utf8"));
const base = () => ({
  name: "시험 상품", variety: "시험 품종", info: { origin: "시험 산지", storage: "통풍되는 시험 보관" },
  expectedBrix: null, measuredBrix: null, options: [{ label: "5kg", weightKg: 5 }],
  photos: ["/photos/house"], shippingFeeType: "FREE", shippingFee: 0, remoteAreaFee: 0,
  publicationInformation: { categoryCode: "CITRUS", categoryOtherLabel: null, qualitySummary: "시험 선별 기준",
    packagingSummary: "시험 상자와 완충재", measuredBrixOn: null, confirmed: true },
});
for (const item of cases) test("AC-04-12 FB-06-D: shared contract " + item.name, () => {
  const p = base(), value = { ...p, ...item.patch,
    info: { ...p.info, ...item.patch.info },
    publicationInformation: { ...p.publicationInformation, ...item.patch.publicationInformation } };
  assert.deepEqual(Object.keys(publicationInformationErrors(value, "2026-10-07", item.confirmed ?? true)).sort(), [...item.errors].sort());
});
test("AC-04-14 FB-06-F: legacy gaps remain but a newly broken fact cannot regress", () => {
  const p = base();
  p.publicationInformation = { confirmed: false };
  const next = structuredClone(p);
  next.name = "기존 상품 이름 보완";
  assert.deepEqual(informationMutationErrors(next, p, "2026-10-07"), {});
  p.publicationInformation.qualitySummary = "확인한 시험 기준";
  next.publicationInformation.qualitySummary = "";
  assert.ok(informationMutationErrors(next, p, "2026-10-07")["publicationInformation.qualitySummary"]);
});
test("AC-04-11 FB-06-C: confirmed facts become stale after a different fact changes", () => {
  const p = base();
  p.publicationInformation.requiresV1 = true;
  p.publicationInformation.confirmationKey = publicationFactsKey(p);
  assert.deepEqual(informationMutationErrors(p, undefined, "2026-10-07"), {});
  p.info.origin = "다른 시험 산지";
  assert.ok(informationMutationErrors(p, undefined, "2026-10-07")["publicationInformation.confirm"]);
});


const { mockTransport } = require("../.expo/mock-build/packages/api/src/mock/index.js");
const mock = require("../.expo/mock-build/packages/api/src/mock/db.js");
mock.configureMockStorage({ read: () => null, write: () => {} });
let sequence = 0;
const api = (method, path, token, body, id = "publication-test-" + ++sequence) => mockTransport({
  method, path, body, headers: { Authorization: token ? "Bearer " + token : "", "Idempotency-Key": id },
});
const ok = async (...args) => { const r = await api(...args); assert.equal(r.status, 200, JSON.stringify(r)); return structuredClone(r.body); };
async function mockReady(complete = false) {
  mock.reset();
  const token = (await ok("POST", "/api/auth/test-login", null, { userId: "u-kang", app: "producer" })).accessToken;
  const p = await ok("POST", "/api/products", token, {});
  const pid = p.productId;
  const saved = await ok("PATCH", "/api/products/" + pid, token, {
    version: p.version, name: "시험 상품", variety: "시험 품종", photos: ["/photos/house"],
    info: { origin: "시험 산지", storage: "통풍되는 시험 보관" },
    options: [{ optionId: "opt-5", label: "5kg", weightKg: 5 }],
    deliveryWindow: { start: "2026-11-01", end: "2026-11-03" }, maxDelayUntil: "2026-11-10",
    shippingFeeType: "FREE", shippingFee: 0, remoteAreaFee: 0,
    stages: [{ startsAt: "2026-10-08", endsAt: "2026-10-20", options: { "opt-5": { price: 10000, quantity: 10 } } }],
    ...(complete ? { publicationInformation: { categoryCode: "CITRUS", qualitySummary: "시험 선별",
      packagingSummary: "시험 상자", measuredBrixOn: null, confirm: true } } : {}),
  });
  return { token, pid, saved };
}
test("AC-04-11 FB-06-C/E: Mock cannot publish missing facts or forge the server-owned policy", async () => {
  const { token, pid, saved } = await mockReady();
  const r = await api("POST", "/api/products/" + pid + "/capacity-requests", token, {
    version: saved.version, requestedTotalGrams: 100000,
  });
  assert.equal(r.status, 400);
  assert.ok(r.body.details.fields["publicationInformation.categoryCode"]);
  assert.deepEqual(await ok("GET", "/api/products/mine/" + pid, token), saved);
  const forged = await api("PATCH", "/api/products/" + pid, token, {
    version: saved.version, publicationInformation: { requiresV1: false, contractVersion: 1, confirmed: true },
  });
  assert.equal(forged.status, 400);
  assert.deepEqual(await ok("GET", "/api/products/mine/" + pid, token), saved);
});
test("AC-04-11 FB-06-C: Mock complete facts publish idempotently", async () => {
  const { token, pid, saved } = await mockReady(true);
  const body = { version: saved.version, requestedTotalGrams: 100000 };
  const first = await ok("POST", "/api/products/" + pid + "/capacity-requests", token, body, "fixed-publication");
  assert.deepEqual(await ok("POST", "/api/products/" + pid + "/capacity-requests", token, body, "fixed-publication"), first);
  assert.equal((await ok("GET", "/api/products/mine/" + pid, token)).publicationInformation.contractVersion, 1);
});
test("AC-04-10 AC-04-13 FB-06-A/E: Mock incomplete drafts and failed combined changes preserve input", async () => {
  const { token, pid, saved } = await mockReady();
  const partial = await ok("PATCH", "/api/products/" + pid, token, {
    version: saved.version, name: "", publicationInformation: { qualitySummary: "비공개 시험 입력", confirm: false },
  });
  assert.equal(partial.name, "");
  assert.equal(partial.publicationInformation.qualitySummary, "비공개 시험 입력");
  const failure = await api("PATCH", "/api/products/" + pid, token, {
    version: partial.version, name: "실패하면 반영하지 않을 이름",
    stages: [{ startsAt: "2026-10-08", endsAt: "2026-10-20", options: { "opt-5": { price: 0, quantity: 10 } } }],
  });
  assert.equal(failure.status, 400);
  assert.deepEqual(await ok("GET", "/api/products/mine/" + pid, token), partial);
});

test("AC-04-14 FB-06-F: legacy missing measurement date cannot allow a newly invalid date", () => {
  const before = base();
  before.measuredBrix = 12.5;
  before.publicationInformation = { confirmed: false, measuredBrixOn: null };
  const after = structuredClone(before);
  after.publicationInformation.measuredBrixOn = "2026-02-30";
  assert.ok(informationMutationErrors(after, before, "2026-10-07")["publicationInformation.measuredBrixOn"]);
});
