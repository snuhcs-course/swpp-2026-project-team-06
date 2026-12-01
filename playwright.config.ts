import { readFileSync } from "node:fs";
import path from "node:path";

import { defineConfig, devices } from "@playwright/test";

// DEV-234: 격리 목록. FARMCLUB_INCLUDE_QUARANTINE=1이면 격리한 것도 돈다.
type Quarantine = { specs?: { file: string }[]; tests?: { title: string }[] };
const quarantine: Quarantine =
  process.env.FARMCLUB_INCLUDE_QUARANTINE === "1"
    ? {}
    : JSON.parse(readFileSync(path.join(__dirname, "scripts/ci/quarantine.json"), "utf8"));
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const quarantinedTitles = (quarantine.tests ?? []).map((t) => escape(t.title));

// DEV-525: 소비자 앱은 로그인하지 않은 첫 방문에 홈 대신 환영 화면(/welcome)을 연다. 기존 스펙은 홈에서 시작하므로
// 모든 컨텍스트(직접 만든 browser.newContext 포함)에 e2e 전용 건너뛰기 표시를 미리 넣는다(앱은 개발 빌드·Mock에서만 읽음).
// 환영 화면 스펙(welcome.spec.ts)만 비운다.
const consumerOrigin = new URL(process.env.FARMCLUB_CONSUMER_URL ?? "http://localhost:8081").origin;
export const welcomeSkipState = {
  cookies: [],
  origins: [
    {
      origin: consumerOrigin,
      // 실서버(farmclub-consumer)와 공유 Mock(farmclub-consumer-shared-v1) 이름공간 둘 다
      localStorage: ["farmclub-consumer", "farmclub-consumer-shared-v1"].map((ns) => ({
        name: `${ns}:test-skip-welcome`,
        value: "1",
      })),
    },
  ],
};

export default defineConfig({
  testDir: "./scripts/e2e",
  fullyParallel: false,
  workers: 1,
  // DEV-234: CI에서만 1회 재시도(재시도로 통과하면 보고서에 flaky로 남는다). 로컬은 바로 실패를 본다.
  retries: process.env.CI ? 1 : 0,
  testIgnore: (quarantine.specs ?? []).map((s) => s.file.replace(/^scripts\/e2e\//, "**/")),
  grepInvert: quarantinedTitles.length ? new RegExp(quarantinedTitles.join("|")) : undefined,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [
    ["line"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
  ],
  outputDir: "test-results",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.FARMCLUB_CONSUMER_URL ?? "http://localhost:8081",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    storageState: welcomeSkipState,
  },
});
