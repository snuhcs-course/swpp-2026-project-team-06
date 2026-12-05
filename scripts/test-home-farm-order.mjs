// AC-06-13(DEV-566): 홈 농가 둘러보기는 감귤 농가 → 상품 없는 농가 → 감귤 아닌 상품만 있는 농가,
// 묶음 안은 팬 수 많은 순. 농가 목록(GET /api/farms)은 예약 마감 임박순 그대로. 서버와 같은 순서.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { mockTransport } = require("../.expo/mock-build/packages/api/src/mock/index.js");
const { db, reset, configureMockStorage } = require(
  "../.expo/mock-build/packages/api/src/mock/db.js",
);
configureMockStorage({ read: () => null, write: () => {} });

async function get(path) {
  const r = await mockTransport({ method: "GET", path, headers: {} });
  assert.equal(r.status, 200, JSON.stringify(r));
  return structuredClone(r.body);
}
const homeIds = async () => (await get("/api/home")).farms.map((f) => f.farmId);

test("AC-06-13 home farms: citrus first, then no products, then other items", async () => {
  reset();
  // 한라네의 노지 감귤을 고구마로 바꾸고 팬을 가장 많이. 남원은 공개 상품이 없다.
  const noji = db().products["p-noji"];
  noji.name = "백고구마 5kg";
  noji.variety = "호박고구마";
  db().farms["f-halla"].followerCount = 500;

  assert.deepEqual(await homeIds(), ["f-kang", "f-hyodon", "f-namwon", "f-halla"]);
  // 농가 목록·검색은 이 순서를 쓰지 않는다
  assert.deepEqual(
    (await get("/api/farms")).items.map((f) => f.farmId),
    ["f-kang", "f-hyodon", "f-halla", "f-namwon"],
  );
});

test("AC-06-13 home farms: more fans first within citrus, ties keep deadline order", async () => {
  reset();
  // 시드 팬 수: 강씨네 128 · 한라네 86 · 효돈 41
  assert.deepEqual(await homeIds(), ["f-kang", "f-halla", "f-hyodon", "f-namwon"]);

  for (const id of ["f-kang", "f-halla", "f-hyodon"]) db().farms[id].followerCount = 50;
  assert.deepEqual(await homeIds(), ["f-kang", "f-hyodon", "f-halla", "f-namwon"]);
});
