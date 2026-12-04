// DEV-521 (FEAT-09 AC-09-15, AC-09-10): 입금 대기 주문 상세의 버튼 위계. apps/consumer/src/lib/depositActions.ts
// 알리기 전에는 ‘입금을 마쳤어요’가 하단 바 주 버튼, ‘예약 취소하기’는 본문 끝 글자 버튼. 실제 화면은 scripts/e2e/deposit-button-hierarchy.spec.ts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { canReportDeposit, cancelInBody, reportInBar } from "../apps/consumer/src/lib/depositActions.ts";

const before = { status: "AWAITING_DEPOSIT", depositReportedAt: null, actions: ["cancel", "reportDeposit"] };
const reported = { ...before, depositReportedAt: "2026-11-03T13:31:00Z", actions: ["cancel"] };
const reserved = { status: "RESERVED", depositReportedAt: null, actions: ["cancel"] };

test("AC-09-16: transfer copying uses deposit eligibility independently from the fixed bar", () => {
  const both = { ...before, actions: [...before.actions, "respondDeliveryWindow"] };
  assert.equal(canReportDeposit(both), true);
  assert.equal(reportInBar(both), false);
  assert.equal(canReportDeposit(reported), false);
  assert.equal(canReportDeposit(reserved), false);
  assert.equal(canReportDeposit({ ...before, actions: ["cancel"] }), false);
});

test("AC-09-15: before reporting, the bar holds 'I made the deposit' and cancel moves to the end of the body", () => {
  assert.equal(reportInBar(before), true);
  assert.equal(cancelInBody(before), true);
});

test("AC-09-15: after a farm rejection the buyer can report again, so the same layout stays", () => {
  const issue = { ...before, depositIssue: "금액이 달라요" };
  assert.equal(reportInBar(issue), true);
  assert.equal(cancelInBody(issue), true);
});

test("AC-09-10: after reporting there is no report button and no cancel (the bar asks the farm)", () => {
  assert.equal(reportInBar(reported), false);
  assert.equal(cancelInBody(reported), false);
});

test("AC-09-15: other states keep their bars (reserved cancel, delivery-window choice)", () => {
  assert.equal(reportInBar(reserved), false);
  assert.equal(cancelInBody(reserved), false);
  const window = { ...before, actions: [...before.actions, "respondDeliveryWindow"] };
  assert.equal(reportInBar(window), false);
  assert.equal(cancelInBody(window), false);
});

test("AC-09-15: order detail has one 'I made the deposit' button, primary in the bar, and a red text-style cancel", () => {
  const src = readFileSync(new URL("../apps/consumer/src/app/(tabs)/orders/[orderId]/index.tsx", import.meta.url), "utf8");
  const reports = src.split('label="입금을 마쳤어요"');
  assert.equal(reports.length - 1, 1, "one report button");
  // 그 버튼은 하단 바(Bar) 안, variant 없음 = primary
  const bar = src.indexOf("function Bar(");
  assert.ok(src.indexOf('label="입금을 마쳤어요"') > bar);
  assert.equal(/label="입금을 마쳤어요"\s*\n\s*variant=/.test(src), false);
  const bodyCancel = src.slice(src.indexOf("cancelInBody(o) ?"), bar);
  // 본문 끝 취소는 테두리·배경 없는 글자 버튼, 글자는 오류 색 토큰(PM 12/03)
  assert.match(bodyCancel, /accessibilityLabel="예약 취소하기"/);
  assert.match(bodyCancel, /color=\{tokens\.color\.error\}>\s*\n\s*예약 취소하기/);
});
