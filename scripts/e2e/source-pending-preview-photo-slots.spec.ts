import { test, expect, type Page, type APIRequestContext } from "./fixtures";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { apiUrl, producerUrl, apiLogin, loginProducer, monitor } from "./helpers";

// DEV-524: e2e for DEV-452 preview rounds 3–5 — the pending-card preview, the error inside a
// check card and the photo slot picker. Invented text material, fixed extraction response, real
// local worker/DB/app. No provider calls.
const intro = "서귀포 바닷가 언덕에서 키운 한라봉입니다.";
const taste = "껍질이 얇고 과즙이 많아 칼 없이도 쉽게 까집니다.";
const dated = "작년 평균 당도는 13~14브릭스였습니다.";
const storage = "받으신 뒤에는 서늘한 곳에 두세요.";
const material = [intro, taste, dated, storage].join("\n");
const mapping = { [intro]: "summary", [taste]: "taste", [dated]: "farmStory", [storage]: "storage" };

function python(code: string) {
  const cwd = path.resolve("server");
  return execFileSync(path.join(cwd, ".venv/bin/python"), ["-c", code], { cwd, env: process.env, timeout: 120000, stdio: "pipe" }).toString();
}

function work() {
  python(`
from app.source_analysis import worker
from app.ai.source_analysis import ExtractionResponse
from app.source_analysis.schemas import Extraction
mapping = ${JSON.stringify(mapping)}
def reply(mode, model, chunk, targets, images, **kwargs):
 assert mode == 'mock'
 rows=[]
 for page in chunk['pages']:
  for span in page['spans']:
   text=span['text']
   if text in mapping:
    rows.append(dict(targetId=targets[0]['id'],fieldKey=mapping[text],value=text,historical=False,evidence=[dict(sourceId=chunk['sourceId'],sourceRevision=chunk['sourceRevision'],page=page['number'],spanIds=[span['id']],quote=text)]))
 return ExtractionResponse(Extraction(candidates=rows,photo_requests=[]),{'mock':True},None)
worker.extract=reply
for _ in range(100):
 if not worker.run_once(): break
`);
}

/** Combined setup → generated page for a new product; returns its ids. */
async function generated(page: Page, request: APIRequestContext) {
  await loginProducer(page, "강영수");
  await page.goto(`${producerUrl}/products/new`);
  await expect(page).toHaveURL(/product-setup\?id=/);
  const pid = new URL(page.url()).searchParams.get("id")!;
  const headers = { Authorization: `Bearer ${await apiLogin(request, "u-kang", "producer")}` };
  const opened = await request.post(`${apiUrl}/api/source-analysis/product-workspaces`, {
    headers: { ...headers, "Idempotency-Key": `open-${pid}` },
    data: { productId: pid },
  });
  expect(opened.ok()).toBeTruthy();
  const workspace = await opened.json();
  const batch = await (await request.get(`${apiUrl}/api/source-analysis/batches/${workspace.batchId}`, { headers })).json();
  const upload = await request.post(`${apiUrl}/api/source-analysis/batches/${batch.id}/sources`, {
    headers,
    multipart: { batchVersion: String(batch.version), common: "true", file: { name: "farm.txt", mimeType: "text/plain", buffer: Buffer.from(material) } },
  });
  expect(upload.ok()).toBeTruthy();
  const source = await upload.json();
  const saved = await request.post(`${apiUrl}/api/source-analysis/product-workspaces/${pid}/setup`, {
    headers: { ...headers, "Idempotency-Key": `setup-${pid}` },
    data: {
      version: workspace.version,
      inputs: {
        productName: "", productHint: "한라봉", origin: "제주 서귀포", requestedKg: 200,
        terms: {
          options: [{ optionId: "opt-3", label: "3kg", weightKg: 3 }],
          rows: [{ key: "one", startsAt: "2026-10-07", endsAt: "2026-11-09", options: { "opt-3": { price: 35000 } } }],
          shippingFeeType: "FREE", shippingFee: null, remoteAreaFee: 3000,
          deliveryWindow: { start: "2026-11-10", end: "2026-11-20" }, maxDelayUntil: "2026-11-30",
        },
      },
    },
  });
  expect(saved.ok(), await saved.text()).toBeTruthy();
  await page.reload();
  await page.getByRole("button", { name: "이 정보로 페이지 만들기", exact: true }).click();
  await expect(page).toHaveURL(/composer=1.*from=setup|from=setup.*composer=1/);
  work();
  await page.reload();
  await expect(page.getByTestId("check-bar")).toBeVisible({ timeout: 30_000 });
  return { pid, batchId: batch.id as string, sourceId: (source.id ?? source.source?.id) as string };
}

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
});

test("DEV-524 AC-SRC-10: a failed check answer shows its reason inside the card that caused it", async ({ page, request }) => {
  test.setTimeout(240_000);
  // The browser logs the refused request below.
  const clean = monitor(page, [/status of 422/]);
  await generated(page, request);
  await page.getByRole("button", { name: /^확인 \d+ · 고치기$/ }).first().click();
  const sheet = page.getByTestId("section-check");
  await expect(sheet).toBeVisible();
  const card = sheet.locator('[data-testid^="check-passage-"]').first();
  const id = (await card.getAttribute("data-testid"))!.replace("check-passage-", "");
  await card.getByRole("button", { name: "고치기", exact: true }).click();
  await card.locator("textarea").first().fill("서귀포에서 키운 한라봉이에요.");
  // The server refuses this save once (it no longer refuses edits by wording, PM 11/30), so the
  // refusal is played back here: the sheet must show it on the card, with a plain message.
  let refused = false;
  await page.route("**/api/source-analysis/batches/*/source-copy/*", async (route) => {
    if (route.request().method() !== "PUT" || refused) return route.continue();
    refused = true;
    await route.fulfill({
      status: 422,
      contentType: "application/json",
      body: JSON.stringify({ code: "VALIDATION_ERROR", message: "UNSAFE_EDIT", details: { reason: "UNSAFE_EDIT" } }),
    });
  });
  await card.getByRole("button", { name: "저장", exact: true }).click();
  const error = card.getByTestId(`check-error-${id}`);
  await expect(error).toBeVisible({ timeout: 20_000 });
  await expect(error).toContainText("아직 고쳐야 할 표현이 남아 있어요");
  await expect(error).toBeInViewport();
  // Only that card carries the error, and the answer is not saved.
  await expect(sheet.locator('[data-testid^="check-error-"]')).toHaveCount(1);
  await expect(sheet.getByTestId(`check-done-${id}`)).toHaveCount(0);
  // Saving again (the server accepts now) clears the error and folds the card.
  await card.getByRole("button", { name: "저장", exact: true }).click();
  await expect(sheet.getByTestId(`check-done-${id}`)).toBeVisible({ timeout: 20_000 });
  await expect(sheet.locator('[data-testid^="check-error-"]')).toHaveCount(0);
  clean();
});

test("DEV-524 AC-SRC-photo: an unused document photo goes into the slot the owner picks", async ({ page, request }) => {
  test.setTimeout(240_000);
  const clean = monitor(page);
  const { batchId, sourceId } = await generated(page, request);
  // Fourteen photos found in the document: only a few are placed, the rest stay unused.
  python(`
from app.core.db import get_sessionmaker
from app.source_analysis.models import Asset, Batch
from app.source_analysis.worker import add_extracted_photos
from tests.test_photo_extract import _page, photo
with get_sessionmaker()() as db:
    add_extracted_photos(db, db.get(Batch, ${JSON.stringify(batchId)}), db.get(Asset, ${JSON.stringify(sourceId)}), [_page(*(photo(seed=i) for i in range(p * 7 + 1, p * 7 + 8))) for p in range(2)])
    db.commit()
`);
  await page.reload();
  await page.getByRole("button", { name: /^사진 (확인 \d+ · 고치기|고치기 · \d+장)$/ }).click();
  const photos = page.getByTestId("combined-photos");
  await expect(photos).toBeVisible({ timeout: 20_000 });
  const used = async () => Number((await photos.getByText(/페이지에 \d+\/12장/).innerText()).match(/페이지에 (\d+)\/12장/)![1]);
  const before = await used();
  const card = photos.locator('[data-testid^="combined-photo-"]').filter({ hasText: "사용 안 함" }).first();
  const id = (await card.getAttribute("data-testid"))!.replace("combined-photo-", "");
  await card.getByRole("button", { name: "페이지에 넣기", exact: true }).click();
  const slots = page.getByTestId(`photo-slots-${id}`);
  await expect(slots).toContainText("어디에 넣을까요?");
  await slots.getByRole("button", { name: "농장 사진", exact: true }).click();
  const placed = photos.getByTestId(`combined-photo-${id}`);
  await expect(placed.getByText("농장 사진", { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(placed.getByRole("button", { name: "페이지에 넣기", exact: true })).toHaveCount(0);
  await expect.poll(used).toBe(before + 1);
  // It stays there after a reload, and the server agrees.
  const headers = { Authorization: `Bearer ${await apiLogin(request, "u-kang", "producer")}` };
  const batch = await (await request.get(`${apiUrl}/api/source-analysis/batches/${batchId}`, { headers })).json();
  expect(batch.sources.find((s: { id: string }) => s.id === id).placement.fieldKey).toBe("farmPhotos");

  // A page takes at most 12 photos: fill it through the API, then the button is off with the notice.
  type Src = { id: string; revision: number; placement: { fieldKey?: string; extracted?: object } };
  const rep = batch.targets[0].representativeAssetId as string;
  const extracted = (batch.sources as Src[]).filter((s) => s.placement?.extracted);
  const inUse = extracted.filter((s) => s.id === rep || s.placement.fieldKey).length;
  const free = extracted.filter((s) => s.id !== rep && !s.placement.fieldKey);
  expect(free.length).toBeGreaterThan(12 - inUse);
  for (const s of free.slice(0, 12 - inUse)) {
    const r = await request.post(`${apiUrl}/api/source-analysis/batches/${batchId}/sources/${s.id}/confirm-extracted?version=${s.revision}&fieldKey=farmPhotos`, { headers });
    expect(r.ok(), await r.text()).toBeTruthy();
  }
  await page.reload();
  await page.getByRole("button", { name: /^사진 (확인 \d+ · 고치기|고치기 · \d+장)$/ }).click();
  await expect(photos.getByText("페이지에 12/12장", { exact: false })).toBeVisible({ timeout: 20_000 });
  await expect(photos.getByText(/사진은 페이지에 12장까지 넣을 수 있어요/)).toBeVisible();
  const left = photos.locator('[data-testid^="combined-photo-"]').filter({ hasText: "사용 안 함" }).first();
  await expect(left.getByRole("button", { name: "페이지에 넣기", exact: true })).toBeDisabled();
  clean();
});

test("DEV-524 AC-SRC-11: a pending product's card opens a read-only preview; 상품 수정 opens the editor", async ({ page, request }) => {
  test.setTimeout(240_000);
  const clean = monitor(page);
  const { pid } = await generated(page, request);
  // Under review (the request flow itself is covered in source-combined-setup.spec.ts).
  python(`
from app.core.db import get_sessionmaker
import app.farms.models  # noqa: F401  (Product refers to farms)
from app.catalog.models import Product
with get_sessionmaker()() as db:
    db.get(Product, ${JSON.stringify(pid)}).status = 'PENDING_APPROVAL'
    db.commit()
`);
  await page.goto(`${producerUrl}/products?filter=review`);
  const status = page.getByTestId(`page-status-${pid}`);
  await expect(status).toBeVisible({ timeout: 20_000 });
  const card = page.locator("div").filter({ has: status }).filter({ has: page.getByRole("button", { name: "상품 수정", exact: true }) }).last();
  await card.getByRole("button", { name: /페이지 미리보기$/ }).click();
  await expect(page).toHaveURL(/view=1/);
  await expect(page.getByText("상품 미리보기", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(intro).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "미리보기", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^(확인 \d+ · )?고치기$/ })).toHaveCount(0);
  await expect(page.getByTestId("check-bar")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /판매 시작 요청|상품에 반영/ })).toHaveCount(0);

  await page.goto(`${producerUrl}/products?filter=review`);
  await expect(status).toBeVisible({ timeout: 20_000 });
  await card.getByRole("button", { name: "상품 수정", exact: true }).click();
  await expect(page).toHaveURL(/composer=1/);
  await expect(page).not.toHaveURL(/view=1/);
  await expect(page.getByRole("button", { name: "미리보기", exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: /^(확인 \d+ · )?고치기$/ }).first()).toBeVisible();
  clean();
});
