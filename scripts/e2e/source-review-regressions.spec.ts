import { test, expect, type Page } from "./fixtures";
import { closeInfo, loginProducer, monitor, openInfo, producerUrl } from "./helpers";

// DEV-361 PR C: `/products/source-analysis?batchId=…` always opens the composer; the 2-tab workspace screen was deleted.
// DEV-361 PR C: removed the "workspace" variants of "accepts an older review response", "hides provenance controls while preserving
//   returned evidence", "opens all conflicting text choices before field focus", "buyer preview keeps URL and unsaved edits",
//   "explains why analysis cannot start without sources", "retains server refresh after a network failure" and "retries definite and
//   uncertain failures without consent and guards repeated clicks" (2-tab screen only; covered by the composer variant of the same test).
// DEV-361 PR C: removed "DEV-179 AC-SRC-11: workspace preview omits an excluded hero field while keeping its confirmed sibling"
//   (2-tab screen only; covered by "DEV-179 AC-SRC-11: composer preview preserves excluded summary and retains the enabled taste field").
// DEV-361 PR C: the per-file run notes of the 2-tab run panel (refine codes, extraction errors with the file name, PDF skipped pages,
//   empty chunks, rejected candidates, REFINE_INPUT_LIMIT, failed page numbers) moved to the composer AI sheet's run panel (C-25) and are
//   asserted there. Coverage dropped with the screen (no composer equivalent): the multi-product exclusion queue (the composer opens one
//   product only, C-18).

// DEV-543: every product opens in the combined editor. The tests that opened a mocked batch with `composer=1` to check the
//   older editor (its AI sheet, run notes, exclusion modal, top fields and page-text box) were removed; the buyer preview
//   tests below were moved to the combined editor's '미리보기' and '✎ 정보 고치기' sheet.

function reviewFixture() {
  // DEV-346: a not-yet-selling product; selling products lock the composer's product fields.
  const target = { id: "target", name: "회귀 감귤", productId: "p-hallabong",
    basicInfo: { variety: "온주밀감", size: "중과", expectedBrix: null } };
  const source = { id: "anchor", filename: "원문자료.txt", mime: "text/plain",
    targetIds: [target.id], common: false, originalPhoto: false, revision: 1,
    sanitizationVersion: 1, privacyApproved: true, status: "PREPARED", pageCount: 1, error: null };
  const field = { targetId: target.id, fieldKey: "summary", value: "제주에서 자란 감귤",
    state: "UNREVIEWED", provenance: "REFINED", candidateIds: [], photoAssetIds: [], illustrationId: null };
  return {
    batch: { id: "review-fixes", version: 1, reviewVersion: 1, targets: [target], sources: [source] },
    review: { reviewVersion: 1, targets: [target], candidates: [] as {
      id: string; targetId: string | null; fieldKey: string; value: string;
      candidateIds: string[]; evidence: []; historical: boolean; outdated: boolean;
    }[], fields: [], conflicts: [], sourcePhotoRequests: [],
      editorFields: [{ status: "ready", field },
        { status: "ready", field: { ...field, fieldKey: "taste", value: "달콤한 과즙" } }],
      refinementResults: {} as Record<string, unknown> | undefined },
    run: { id: "run", mode: "mock", model: "mock", status: "SUCCEEDED", completed: 1, total: 1,
      inputs: [{ id: source.id, revision: 1, description: "" }], items: [
      { id: "refine", phase: "REFINE", assetId: source.id, revision: 1, status: "SUCCEEDED",
        error: null as string | null, acceptedCount: 1, rejectedCount: 0,
        emptyReason: null as string | null, candidatesSkipped: 0 },
    ] },
    text: "제주에서 자란 감귤\n달콤한 과즙",
  };
}

// Stubs every batch endpoint the producer screens read, with the shapes of packages/api/src/sourceAnalysis.ts.
// DEV-179: contract tests written from the acceptance behavior, without reading
// the composer/workspace implementation. Source-analysis traffic is stubbed.
function contractFixture() {
  const fixture = reviewFixture();
  return {
    ...fixture,
    review: {
      ...fixture.review,
      editorFields: fixture.review.editorFields.map((entry) => ({ ...entry,
        field: { ...entry.field, candidateIds: [] as string[] } })),
      candidates: [] as {
        id: string; targetId: string | null; fieldKey: string; value: string;
        candidateIds: string[]; historical: boolean; outdated: boolean;
        evidence: { sourceId: string; sourceRevision: number; sanitizationVersion: number;
          page: number; spanIds: string[]; quote: string }[];
      }[],
    },
    run: {
      ...fixture.run,
      items: fixture.run.items.map((item) => ({ ...item, pagesAnalysed: 0,
        pagesEmpty: 0, pagesFailed: 0, chunksFailed: 0, ocrFailedPageNumbers: [] as number[], chunkFailedPageNumbers: [] as number[] })),
    },
  };
}

type ContractFixture = ReturnType<typeof contractFixture>;

async function serveContractReview(page: Page, fixture: ContractFixture) {
  await page.route("**/api/source-analysis/batches/**", (route) => {
    const pathname = new URL(route.request().url()).pathname;
    const prefix = `/api/source-analysis/batches/${fixture.batch.id}`;
    if (!pathname.startsWith(prefix))
      return route.fulfill({ status: 404, json: { detail: "Unexpected fixture batch" } });
    const sub = pathname.slice(prefix.length);
    if (sub === "/basic-info" && route.request().method() === "PUT") {
      const body = route.request().postDataJSON();
      for (const update of body.targets ?? []) {
        const target = fixture.batch.targets.find((t) => t.id === update.targetId);
        if (target) target.basicInfo = { ...target.basicInfo, ...update.basicInfo };
      }
      fixture.batch.version++;
      return route.fulfill({ json: fixture.batch });
    }
    if (route.request().method() !== "GET")
      return route.fulfill({ status: 404, json: { detail: `Unstubbed ${sub}` } });
    // Attachment tiles load the first page of a PDF source as a thumbnail.
    if (/\/pages\/\d+\/image$/.test(sub))
      return route.fulfill({ contentType: "image/png", body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64") });
    const json = sub === "/review" ? fixture.review
      : sub === "/runs" ? { items: [fixture.run] }
      : sub === "/drafts" ? { items: [] }
      : sub.endsWith("/text") ? { text: fixture.text, sourceVersion: 1 }
      : /\/pages\/\d+$/.test(sub) ? { sourceRevision: 1, sanitizationVersion: 1,
        privacyApproved: true, spans: [], redactedSpans: [], redactions: [], hasImage: false }
      : sub === "" || sub === "/" ? fixture.batch : null;
    return route.fulfill({ status: json === null ? 404 : 200,
      json: json ?? { detail: `Unstubbed ${sub}` } });
  });
}

/** DEV-361 PR C: the composer is the only batch screen (the 2-tab workspace and its 상세페이지 편집 tab were deleted). */
async function openContractReview(page: Page, fixture: ContractFixture) {
  await page.goto(`${producerUrl}/products/source-analysis?batchId=${fixture.batch.id}&composer=1`);
}


test("DEV-179 DEV-361 AC-SRC-11: composer buyer preview keeps URL and unsaved edits", async ({ page }) => {
  const clean = monitor(page);
  await loginProducer(page, "강영수");
  const fixture = contractFixture();
  await serveContractReview(page, fixture);
  // A new product has no sale settings yet (no sale stages).
  await page.route("**/api/products/mine/p-hallabong", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const response = await route.fetch();
    return route.fulfill({ response, json: { ...(await response.json()), stages: [] } });
  });
  await openContractReview(page, fixture);
  // DEV-543: the combined editor. The unsaved edit is made in the '✎ 정보 고치기' sheet; the preview is '미리보기'
  const unsaved = "구매자가 보게 될 직접 고친 한라봉";
  await (await openInfo(page)).getByLabel("상품명", { exact: true }).fill(unsaved);
  await closeInfo(page);
  const url = page.url();
  await page.getByRole("button", { name: "미리보기", exact: true }).click();
  await expect(page).toHaveURL(url);
  await expect(page.getByText("구매자 화면 미리보기", { exact: true })).toBeVisible();
  await expect(page.getByText(unsaved, { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "원문 보기", exact: true })).toHaveCount(0);
  // The page's edit buttons are hidden in the buyer preview (the bottom save/request bar stays in the combined editor)
  await expect(page.getByRole("button", { name: /^✎ 정보 (고치기|보기)$/ })).toHaveCount(0);
  await expect(page.getByTestId("excluded-chip")).toBeHidden();
  // A new product has no sale settings yet: no "0박스 남음 · 마감" or default shipping row.
  await expect(page.getByText(/박스 남음/)).toHaveCount(0);
  await expect(page.getByText(/도서산간 추가/)).toHaveCount(0);
  await page.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(page).toHaveURL(url);
  await expect((await openInfo(page)).getByLabel("상품명", { exact: true })).toHaveValue(unsaved);
  clean();
});

test("DEV-179 DEV-361 AC-SRC-11: composer buyer preview keeps sale rows once sale settings exist", async ({ page }) => {
  const clean = monitor(page);
  await loginProducer(page, "강영수");
  const fixture = contractFixture();
  // A product with sale settings (seeded selling p-house).
  for (const t of [...fixture.batch.targets, ...fixture.review.targets]) t.productId = "p-house";
  await serveContractReview(page, fixture);
  // DEV-361 C-7: a buyer-visible product also reads its private product draft. Answer "no draft" so the result does not
  // depend on whether another spec left a product workspace for p-house (without one the server answers 400).
  await page.route("**/api/source-analysis/product-workspaces/p-house/product-draft", (route) =>
    route.request().method() !== "GET" ? route.fallback() : route.fulfill({ json: {
      productId: "p-house", version: 1, productStatus: "PUBLISHED", draft: null,
      changes: { now: [], newOrders: [], consent: [] }, reservedCount: 0, conflicts: [] } }));
  await openContractReview(page, fixture);
  // DEV-543: the combined editor's '미리보기'
  await page.getByRole("button", { name: "미리보기", exact: true }).click();
  // DEV-293: 판매 설정이 있으면 받는 시기 줄과 옵션 줄(남은 박스·가격)이 보인다. 물량이 0인 옵션은 가격 자리에 품절 이유
  await expect(page.getByTestId("product-option-row").first()).toBeVisible();
  await expect(page.getByText(/도착 (예정|예상)|받는 시기 확정 전/).first()).toBeVisible();
  clean();
});

// DEV-543: the combined editor edits page text in a section's '문단 직접 고치기' sheet
const storyBox = (page: Page) => page.getByLabel("상품 소개 보충 내용", { exact: true });
async function openStory(page: Page) {
  await page.getByRole("button", { name: "고치기", exact: true }).first().click();
  await page.getByRole("button", { name: "문단 직접 고치기", exact: true }).click();
  await expect(storyBox(page)).toBeVisible();
}

test("DEV-179 DEV-543 AC-SRC-5/11: the combined editor recovers from a network failure on open", async ({ page }) => {
  await loginProducer(page, "강영수");
  const fixture = contractFixture();
  await serveContractReview(page, fixture);
  let fail = true;
  await page.route(`**/api/source-analysis/batches/${fixture.batch.id}/runs`, (route) => {
    if (!fail) return route.fallback();
    fail = false;
    return route.abort("failed");
  });
  await openContractReview(page, fixture);
  const refresh = page.getByRole("button", { name: "다시 확인", exact: true });
  await expect(refresh).toBeVisible();
  await refresh.click();
  await expect(refresh).toHaveCount(0);
  await openStory(page);
  await expect(storyBox(page)).toHaveValue("제주에서 자란 감귤");
});

test("DEV-329 DEV-543: with unsaved page text the Brix field stays typeable and the page is saved before the product info", async ({ page }) => {
  // the mocked batch has no source-copy endpoint on the server (404)
  const clean = monitor(page, [/404/, /status of 409/]);
  await loginProducer(page, "강영수");
  const fixture = contractFixture();
  await serveContractReview(page, fixture);
  let accept = false;
  const puts: string[] = [];
  await page.route(`**/batches/${fixture.batch.id}/**`, (route) => {
    const request = route.request();
    if (request.method() !== "PUT") return route.fallback();
    const sub = new URL(request.url()).pathname.split(`/batches/${fixture.batch.id}`)[1] ?? "";
    if (!accept) return route.fulfill({ status: 409, json: { code: "VERSION_MISMATCH", message: "저장하지 못했어요(테스트)", details: { reason: "VERSION_MISMATCH" } } });
    puts.push(sub);
    if (sub === "/editor") return route.fulfill({ json: { drafts: [] } });
    if (sub === "/basic-info") return route.fulfill({ json: { ...fixture.batch, version: 2, reviewVersion: 2 } });
    return route.fallback();
  });
  await openContractReview(page, fixture);
  // a failed page save leaves the page text unsaved
  await openStory(page);
  await storyBox(page).fill("새로 쓴 소개");
  await page.getByRole("button", { name: "저장하고 닫기", exact: true }).click();
  await expect(page.getByText("저장하지 못했어요(테스트)").first()).toBeVisible();
  await page.getByRole("dialog").filter({ has: storyBox(page) }).getByRole("button", { name: "닫기", exact: true }).click();
  // the Brix field is still typeable
  const brix = (await openInfo(page)).getByLabel("측정 당도 (°Bx)", { exact: true });
  await expect(brix).toBeEditable();
  await brix.click();
  await brix.pressSequentially("13");
  await expect(brix).toHaveValue("13");
  // saving again: the page text goes first, then the product info
  accept = true;
  await page.getByRole("button", { name: "저장하고 닫기", exact: true }).filter({ visible: true }).first().click();
  await expect.poll(() => puts.includes("/basic-info")).toBe(true);
  expect(puts.indexOf("/editor")).toBeGreaterThan(-1);
  expect(puts.indexOf("/editor")).toBeLessThan(puts.indexOf("/basic-info"));
  clean();
});
