import { mkdirSync } from "node:fs";

import { test, expect, type Page } from "./fixtures";
import { loginProducer, monitor, producerUrl } from "./helpers";

// DEV-594 AC-SRC-5: the reading-blocked card names the material that could not be read and lets the
// farmer take it out right there. Source-analysis traffic is stubbed (same shapes as packages/api/src/sourceAnalysis.ts).

function fixture() {
  const target = { id: "target", name: "천혜향", productId: "p-hallabong",
    basicInfo: { variety: "천혜향", size: "중과", expectedBrix: null } };
  const source = (id: string, filename: string, mime: string, status: string, error: string | null) => ({
    id, filename, mime, targetIds: [target.id], common: true, originalPhoto: false, revision: 1,
    sanitizationVersion: 1, privacyApproved: status === "PREPARED", status, pageCount: 1, error });
  const memo = source("memo", "농장소개.txt", "text/plain", "PREPARED", null);
  const photo = source("photo", "IMG_0001.jpg", "image/jpeg", "FAILED", "IMAGE_LIMIT");
  const field = { targetId: target.id, fieldKey: "summary", value: "제주에서 자란 천혜향",
    state: "UNREVIEWED", provenance: "REFINED", candidateIds: [], photoAssetIds: [], illustrationId: null };
  const item = (id: string, phase: string, assetId: string, status: string, error: string | null) => ({
    id, phase, assetId, revision: 1, status, error, acceptedCount: 0, rejectedCount: 0, emptyReason: null,
    candidatesSkipped: 0, pagesAnalysed: 0, pagesEmpty: 0, pagesFailed: 0, chunksFailed: 0,
    ocrFailedPageNumbers: [] as number[], chunkFailedPageNumbers: [] as number[] });
  return {
    batch: { id: "unreadable", version: 1, reviewVersion: 1, targets: [target], sources: [memo, photo] },
    review: { reviewVersion: 1, targets: [target], candidates: [], fields: [], conflicts: [], sourcePhotoRequests: [],
      editorFields: [{ status: "ready", field }],
      processingIssues: [{ sourceId: photo.id, itemId: "prepare-photo", runId: "run", phase: "PREPARE", status: "FAILED",
        error: "IMAGE_LIMIT", pagesSkipped: 0, targetIds: [target.id], common: true }] },
    run: { id: "run", mode: "mock", model: "mock", status: "PARTIAL", completed: 2, total: 2,
      inputs: [{ id: memo.id, revision: 1, description: "" }, { id: photo.id, revision: 1, description: "" }],
      items: [item("extract-memo", "EXTRACT", memo.id, "SUCCEEDED", null),
        item("prepare-photo", "PREPARE", photo.id, "FAILED", "IMAGE_LIMIT")] },
  };
}

type Fixture = ReturnType<typeof fixture>;

async function serve(page: Page, f: Fixture, removed: string[]) {
  await page.route("**/api/source-analysis/batches/**", (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const prefix = `/api/source-analysis/batches/${f.batch.id}`;
    if (!pathname.startsWith(prefix)) return route.fulfill({ status: 404, json: { detail: "Unexpected batch" } });
    const sub = pathname.slice(prefix.length);
    const deleted = sub.match(/^\/sources\/([^/]+)$/);
    if (deleted && request.method() === "DELETE") {
      removed.push(`${deleted[1]}@${new URL(request.url()).searchParams.get("version")}`);
      f.batch.sources = f.batch.sources.filter((s) => s.id !== deleted[1]);
      f.review.processingIssues = f.review.processingIssues.filter((i) => i.sourceId !== deleted[1]);
      f.batch.version++;
      return route.fulfill({ status: 202, json: {} });
    }
    if (request.method() !== "GET") return route.fulfill({ status: 404, json: { detail: `Unstubbed ${sub}` } });
    if (/\/pages\/\d+\/image$/.test(sub))
      return route.fulfill({ contentType: "image/png", body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64") });
    const json = sub === "/review" ? f.review
      : sub === "/runs" ? { items: [f.run] }
      : sub === "/drafts" ? { items: [] }
      : sub.endsWith("/text") ? { text: "제주에서 자란 천혜향", sourceVersion: 1 }
      : /\/pages\/\d+$/.test(sub) ? { sourceRevision: 1, sanitizationVersion: 1,
        privacyApproved: true, spans: [], redactedSpans: [], redactions: [], hasImage: false }
      : sub === "" || sub === "/" ? f.batch : null;
    return route.fulfill({ status: json === null ? 404 : 200, json: json ?? { detail: `Unstubbed ${sub}` } });
  });
}

/** FARMCLUB_CAPTURE_DIR=<dir> saves the card as <dir>/<name>.png (before/after captures for the PR). */
async function capture(page: Page, name: string) {
  const dir = process.env.FARMCLUB_CAPTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.getByTestId("reading-blocked").screenshot({ path: `${dir}/${name}.png` });
}

test("DEV-594 AC-SRC-5: a material that cannot be read is named and removed from the card", async ({ page }) => {
  const clean = monitor(page);
  await page.setViewportSize({ width: 430, height: 900 });
  await loginProducer(page, "강영수");
  const f = fixture();
  const removed: string[] = [];
  await serve(page, f, removed);
  await page.goto(`${producerUrl}/products/source-analysis?batchId=${f.batch.id}&composer=1`);

  const card = page.getByTestId("reading-blocked");
  await expect(card).toBeVisible();
  await capture(page, process.env.FARMCLUB_CAPTURE_NAME ?? "after");
  await expect(card.getByText("IMG_0001.jpg", { exact: true })).toBeVisible();
  await expect(card.getByText("분량이나 크기가 커서 다 읽지 못했어요.")).toBeVisible();
  // Nothing here can be re-read, so there is no retry button that could only stay disabled.
  await expect(card.getByRole("button", { name: "다 못 읽은 부분 다시 읽기" })).toHaveCount(0);
  await expect(card.getByText("농장소개.txt", { exact: true })).toHaveCount(0);

  await card.getByRole("button", { name: "이 자료 빼기", exact: true }).click();
  await expect(card).toHaveCount(0);
  expect(removed).toEqual(["photo@1"]);
  clean();
});
