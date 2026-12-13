
import { expect, test } from "./fixtures";
import { apiLogin, apiUrl, loginProducer, monitor, producerUrl } from "./helpers";
import type { APIRequestContext, Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const enabled = process.env.SOURCE_ANALYSIS_ENABLED === "true";
const monitors = new WeakMap<Page, () => void>();
test.beforeEach(async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  monitors.set(page, monitor(page, (info.title.includes("failed publication") || info.title.includes("verified product")) ? [/status of 400/] : []));
});
test.afterEach(async ({ page }) => { monitors.get(page)?.(); });
const facts = { categoryCode: "CITRUS", qualitySummary: "시험용 크기 선별 기준",
  packagingSummary: "시험용 상자와 완충재", measuredBrixOn: null, confirm: true };
const key = () => ({ "Idempotency-Key": "information-e2e-" + crypto.randomUUID() });
async function ready(request: APIRequestContext, complete = false) {
  const token = await apiLogin(request, "u-kang", "producer");
  const headers = { Authorization: "Bearer " + token };
  const seed = await (await request.get(apiUrl + "/api/products/mine/p-house", { headers })).json();
  const created = await request.post(apiUrl + "/api/products", { headers, data: {} });
  expect(created.ok(), await created.text()).toBeTruthy();
  let p = await created.json();
  const response = await request.patch(apiUrl + "/api/products/" + p.productId, {
    headers: { ...headers, ...key() }, data: {
      version: p.version, name: "정보 검증 시험 상품", variety: "시험 품종", expectedBrix: 12.5,
      info: { origin: "시험 산지", storage: "통풍되는 시험 보관 안내" },
      photos: [seed.photos[0]], options: [{ optionId: "opt-5", label: "5kg", weightKg: 5 }],
      shippingFeeType: "FREE", shippingFee: 0, remoteAreaFee: 0,
      deliveryWindow: { start: "2026-11-01", end: "2026-11-03" }, maxDelayUntil: "2026-11-10",
      ...(complete ? { publicationInformation: facts } : {}),
      stages: [{ startsAt: "2026-10-08", endsAt: "2026-10-20",
        options: { "opt-5": { price: 10000, quantity: 20 } } }],
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  p = await response.json();
  return { p, headers, mine: async () => (await request.get(apiUrl + "/api/products/mine/" + p.productId, { headers })).json() };
}
async function openInformation(page: Page, id: string) {
  await page.goto(producerUrl + "/products/" + id + "/detail");
  if (enabled) await page.getByRole("button", { name: "✎ 정보 고치기", exact: true }).click();
  await expect(page.getByTestId("publication-information-editor")).toBeVisible();
}
async function privateSave(page: Page) {
  if (enabled) await page.getByRole("button", { name: "저장하고 닫기", exact: true }).click();
  else await page.getByRole("button", { name: "임시 저장", exact: true }).click();
}
test("AC-04-10 AC-04-13 FB-06-A/E: incomplete information saves and reopens with photos in either source mode", async ({ page, request }) => {
  const { p, mine } = await ready(request);
  await loginProducer(page, "강영수");
  await openInformation(page, p.productId);
  await page.getByRole("radio", { name: "고구마", exact: true }).click();
  await page.getByRole("textbox", { name: "품질·선별 기준", exact: true }).fill("시험용 크기를 직접 확인했어요.");
  await privateSave(page);
  await expect.poll(async () => (await mine()).publicationInformation.qualitySummary).toBe("시험용 크기를 직접 확인했어요.");
  await openInformation(page, p.productId);
  await expect(page.getByRole("textbox", { name: "품질·선별 기준", exact: true })).toHaveValue("시험용 크기를 직접 확인했어요.");
  await expect(page.getByRole("textbox", { name: "포장 구성", exact: true })).toHaveValue("");
  await expect(page.getByRole("radio", { name: "고구마", exact: true })).toHaveAttribute("aria-checked", "true");
  const saved = await mine();
  expect(saved.status).toBe("DRAFT");
  expect(saved.photos).toEqual(p.photos);
  expect(saved.publicationInformation.confirmed).toBe(false);
  expect(saved.expectedBrix).toBe(12.5);
  expect(saved.measuredBrix).toBeNull();
  expect(saved.publicationInformation.measuredBrixOn).toBeNull();
  await page.getByRole("textbox", { name: "실제 측정일", exact: true }).fill("2026-");
  await privateSave(page);
  await openInformation(page, p.productId);
  await expect(page.getByRole("textbox", { name: "실제 측정일", exact: true })).toHaveValue("2026-");
  expect((await mine()).measuredBrix).toBeNull();
});
test("AC-04-11 AC-04-13 FB-06-B/E: failed publication opens the first missing field and preserves entered facts", async ({ page, request }) => {
  const { p, mine } = await ready(request);
  await loginProducer(page, "강영수");
  await openInformation(page, p.productId);
  await page.getByRole("radio", { name: "기타", exact: true }).click();
  await page.getByRole("textbox", { name: "품질·선별 기준", exact: true }).fill("오류가 나도 이 입력은 남아요.");
  if (enabled) {
    await privateSave(page);
    await page.getByRole("button", { name: /^판매 시작 요청/ }).click();
  } else {
    await page.getByRole("button", { name: "다음: 판매·가격", exact: true }).click();
    await page.getByLabel("판매할 총 물량", { exact: true }).fill("50");
    await page.getByRole("button", { name: "최종 미리보기", exact: true }).click();
    await page.getByRole("button", { name: "판매 시작 요청", exact: true }).click();
    await page.getByRole("button", { name: "판매페이지에서 채우기", exact: true }).click();
  }
  await expect(page.getByTestId("invalid-field-publicationInformation.categoryOtherLabel")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "실제 작물명", exact: true })).toBeFocused();
  if (process.env.CAPTURE_INFORMATION === "1") {
    mkdirSync(resolve("docs/design/proposals/DEV-620"), { recursive: true });
    await page.screenshot({ path: resolve("docs/design/proposals/DEV-620/error-" + (enabled ? "enabled" : "disabled") + "-390.png"), animations: "disabled" });
  }
  await expect(page.getByRole("textbox", { name: "품질·선별 기준", exact: true })).toHaveValue("오류가 나도 이 입력은 남아요.");
  expect((await mine()).photos).toEqual(p.photos);
  expect((await mine()).status).toBe("DRAFT");
  await page.getByRole("textbox", { name: "실제 작물명", exact: true }).pressSequentially("시험 감자");
  await expect(page.getByRole("textbox", { name: "실제 작물명", exact: true })).toHaveValue("시험 감자");
  await expect(page.getByRole("textbox", { name: "실제 작물명", exact: true })).toBeFocused();
  await page.getByRole("textbox", { name: "포장 구성", exact: true }).fill("시험용 종이 상자와 완충재");
  await page.getByRole("checkbox", { name: "상품 사실 직접 확인", exact: true }).click();
  if (process.env.CAPTURE_INFORMATION === "1") {
    await page.getByRole("textbox", { name: "품질·선별 기준", exact: true }).click();
    mkdirSync(resolve("docs/design/proposals/DEV-620"), { recursive: true });
    await page.screenshot({ path: resolve("docs/design/proposals/DEV-620/after-" + (enabled ? "enabled" : "disabled") + "-390.png"), animations: "disabled" });
    await page.getByRole("checkbox", { name: "상품 사실 직접 확인", exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: resolve("docs/design/proposals/DEV-620/confirmation-" + (enabled ? "enabled" : "disabled") + "-390.png"), animations: "disabled" });
  }
});
test("AC-04-11 AC-04-12 FB-06-C/D: complete manual draft publishes once and stays confirmed after an explicit fee edit", async ({ page, request }) => {
  test.skip(enabled, "The disabled mode owns the manual composer -> sale-terms journey.");
  const { p, mine } = await ready(request, true);
  await loginProducer(page, "강영수");
  await openInformation(page, p.productId);
  await expect(page.getByRole("checkbox", { name: "상품 사실 직접 확인", exact: true })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "다음: 판매·가격", exact: true }).click();
  await page.getByLabel("판매할 총 물량", { exact: true }).fill("50");
  await page.getByRole("tab", { name: "따로 받기", exact: true }).click();
  await page.getByLabel("배송비", { exact: true }).fill("3000");
  await page.getByRole("button", { name: "최종 미리보기", exact: true }).click();
  await page.getByRole("button", { name: "판매 시작 요청", exact: true }).click();
  await expect.poll(async () => (await mine()).status).toBe("PENDING_APPROVAL");
  expect((await mine()).publicationInformation.contractVersion).toBe(1);
});
test("AC-04-11 AC-04-13 FB-06-C/E: a verified product edits privately then applies the confirmed facts through source apply-all", async ({ page, request }) => {
  test.skip(!enabled, "The enabled mode owns private source draft and apply-all.");
  const { p, headers, mine } = await ready(request, true);
  const submitted = await request.post(apiUrl + "/api/products/" + p.productId + "/capacity-requests", {
    headers: { ...headers, ...key() }, data: { version: p.version, requestedTotalGrams: 100000 },
  });
  expect(submitted.ok(), await submitted.text()).toBeTruthy();
  const pending = await submitted.json();
  const approved = await request.post(apiUrl + "/admin/products/" + p.productId + "/capacity-requests/" + pending.requestId + "/approve", {
    headers: { Authorization: "Bearer " + process.env.FARMCLUB_ADMIN_TOKEN, ...key() }, data: { version: pending.version },
  });
  expect(approved.ok(), await approved.text()).toBeTruthy();
  await loginProducer(page, "강영수");
  await openInformation(page, p.productId);
  await page.getByRole("textbox", { name: "포장 구성", exact: true }).fill("공개 전 비공개로 보관할 시험 포장 구성");
  await expect(page.getByRole("checkbox", { name: "상품 사실 직접 확인", exact: true })).toHaveAttribute("aria-checked", "false");
  await privateSave(page);
  expect((await mine()).publicationInformation.packagingSummary).toBe(facts.packagingSummary);
  await page.getByRole("button", { name: "✎ 정보 고치기", exact: true }).click();
  await page.getByRole("checkbox", { name: "상품 사실 직접 확인", exact: true }).click();
  await privateSave(page);
  await page.getByRole("button", { name: /^상품에 반영(?: \(\d+\))?$/ }).click();
  await page.getByTestId("apply-confirm").getByRole("button", { name: "반영하기", exact: true }).click();
  await expect.poll(async () => (await mine()).publicationInformation.packagingSummary).toBe("공개 전 비공개로 보관할 시험 포장 구성");
  expect((await mine()).publicationInformation.confirmed).toBe(true);
  const unchanged = await mine();
  await page.getByRole("button", { name: "✎ 정보 고치기", exact: true }).click();
  await page.getByRole("button", { name: "판매 조건 고치기", exact: true }).click();
  const editor = page.getByTestId("sales-terms-editor");
  await editor.getByRole("tab", { name: "따로 받기", exact: true }).click();
  await editor.getByLabel("배송비", { exact: true }).fill("0");
  await page.getByRole("button", { name: "수정 담기", exact: true }).click();
  await expect(editor.getByTestId("invalid-field-shipping")).toBeVisible();
  await expect(page.getByText("배송비를 따로 받으면 금액을 적어 주세요.", { exact: true })).toBeVisible();
  await editor.getByLabel("배송비", { exact: true }).fill("3000");
  await page.getByRole("button", { name: "수정 담기", exact: true }).click();
  await expect(editor).toHaveCount(0);
  let rejected = false;
  await page.route("**/api/source-analysis/product-workspaces/" + p.productId + "/apply-all", async route => {
    if (route.request().method() === "POST" && !rejected) {
      rejected = true;
      return route.fulfill({ status: 400, json: { code: "VALIDATION_ERROR",
        message: "입력한 내용을 확인해 주세요.", details: { fields: {
          shippingFee: "무료 배송은 0원, 별도 배송비는 확인한 양의 정수 금액을 적어 주세요.",
        } } } });
    }
    return route.continue();
  });
  await page.getByRole("button", { name: /^상품에 반영(?: \(\d+\))?$/ }).click();
  await page.getByTestId("apply-confirm").getByRole("button", { name: "반영하기", exact: true }).click();
  await expect(page.getByTestId("invalid-field-shippingFee")).toBeVisible();
  await expect(page.getByTestId("invalid-field-shippingFee").getByText("무료 배송은 0원, 별도 배송비는 확인한 양의 정수 금액을 적어 주세요.", { exact: true })).toBeVisible();
  expect((await mine()).shippingFeeType).toBe(unchanged.shippingFeeType);
  expect((await mine()).shippingFee).toBe(unchanged.shippingFee);
  await page.getByRole("button", { name: "저장하고 닫기", exact: true }).click();
  await page.getByRole("button", { name: /^상품에 반영(?: \(\d+\))?$/ }).click();
  await page.getByTestId("apply-confirm").getByRole("button", { name: "반영하기", exact: true }).click();
  await expect.poll(async () => (await mine()).shippingFee).toBe(3000);
  await expect(page.getByTestId("invalid-field-shippingFee")).toHaveCount(0);
});
