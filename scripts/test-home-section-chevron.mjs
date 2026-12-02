// DEV-539 홈(SCR-01) 섹션 머리: 글자 ‘전체’ 대신 › 아이콘 버튼. 화면 흐름은 scripts/e2e/discovery-and-gates.spec.ts·welcome.spec.ts가 본다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const home = readFileSync(path.join(root, "apps/consumer/src/app/(tabs)/index.tsx"), "utf8");
const start = home.indexOf("function SectionHead(");
const head = home.slice(start, home.indexOf("\n}\n", start));
const uses = [...home.matchAll(/<SectionHead\b([\s\S]*?)\/>/g)].map((m) => m[1]);
const use = (title) => uses.find((u) => u.includes(`title="${title}"`));

test("AC_06_4 DEV-539 home section link is an icon-only chevron button named '{title} 전체 보기'", () => {
  assert.ok(start > 0, "home keeps its own SectionHead");
  assert.match(head, /accessibilityRole="button"/);
  assert.match(head, /accessibilityLabel=\{`\$\{title\} 전체 보기`\}/);
  assert.match(head, /<Icon name="chevron" size=\{24\} color=\{tokens\.color\.textMuted\} \/>/);
  // 글자 없이 아이콘만: 버튼 안에 <T>가 없다
  const button = head.slice(head.indexOf("<Pressable"), head.indexOf("</Pressable>"));
  assert.doesNotMatch(button, /<T\b/);
  assert.doesNotMatch(home, /link="전체"/);
});

test("AC_06_4 DEV-539 chevron touch target is 48×48, centred with the title, flush to the right content edge", () => {
  assert.match(head, /width: tokens\.touchTarget\.min,\s*height: tokens\.touchTarget\.min/);
  assert.match(head, /flexDirection: "row",\s*alignItems: "center"/);
  // 48 상자 안 아이콘 24의 여백 12 + 머리 오른쪽 여백 4 = 내용 가장자리 16(gutter)
  assert.match(head, /paddingRight: onMore \? 4 : tokens\.space\.gutter/);
});

test("AC_06_12 AC_01_41 DEV-539 news and farm-browse heads get the chevron; in-season has none (no list screen)", () => {
  assert.equal(uses.length, 3);
  assert.match(use("농가 소식"), /onMore=\{\(\) => requireLogin\("tab", "\/chats\?view=news"/);
  assert.match(use("농가 둘러보기"), /onMore=\{\(\) => router\.push\("\/farms"\)\}/);
  assert.doesNotMatch(use("제철 상품"), /onMore/);
});
