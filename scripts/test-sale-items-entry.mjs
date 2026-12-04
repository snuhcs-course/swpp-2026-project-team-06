// DEV-519 소비자 소식방 판매 줄이 누르는 곳으로 보이게: 화살표 대신 글자 알약 ‘상품 보기’/‘접기’(시안 A).
// 기본 접힘·화면 읽기 이름·생산자 줄은 그대로(AC-12-12).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const newsRoom = read("packages/ui/src/NewsRoom.tsx");
const farmRoom = read("apps/consumer/src/lib/FarmRoom.tsx");
const shelf = newsRoom.slice(newsRoom.indexOf("export function RoomShelf"));

test("test_AC_12_12 DEV-519 the consumer sale row shows a 상품 보기 / 접기 pill when there are products", () => {
  assert.match(farmRoom, /<RoomShelf\s+key=\{farmId\}\s+accent/);
  assert.match(shelf, /\{accent && products\.length \? \(/);
  assert.match(shelf, /testID="room-shelf-action"/);
  assert.match(shelf, /\{expanded \? "접기" : "상품 보기"\}/);
});

test("test_AC_12_12 DEV-519 the sale row still starts collapsed with the same accessible name", () => {
  assert.match(shelf, /defaultExpanded = false/);
  assert.doesNotMatch(farmRoom, /defaultExpanded/);
  assert.match(shelf, /accessibilityLabel="판매 품목"\s+aria-expanded=\{expanded\}/);
});

test("test_AC_12_12 DEV-519 rows without products and the producer row keep the plain arrow", () => {
  // 알약이 아닌 쪽(생산자 줄·상품 0개)은 예전 20px 화살표
  assert.match(shelf, /\) : \(\s+<View style=\{\{ transform: \[\{ rotate: expanded \? "180deg" : "0deg" \}\] \}\}>\s+<Icon name="chevronDown" size=\{20\}/);
});
