import { mkdirSync } from "node:fs";

import { test, expect, type Page } from "./fixtures";
import { loginProducer, monitor, producerUrl } from "./helpers";

// DEV-594 AC-SRC-5: the reading-blocked card names the material that could not be read and lets the
// farmer take it out right there. Source-analysis traffic is stubbed (same shapes as packages/api/src/sourceAnalysis.ts).

// A small orange photo: the uploaded file the card draws when no light copy exists.
const PHOTO = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCABgAGADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD1iiiiuU3CiiigAoorE1zxTZ6M/kbDcXOM+WpwF/3j2456H8M0m0tyZSUVeRt0Vzuj+MbPU7hbaaI2sznCZbcregzxyeeMfjk4roqE09gjOM1eLCiiimUFFFFABRRRQAUUVQ1XVY9OiwMPOw+RP6n2/nUTnGEXKT0LhCU5csdy8zKilmIVVGSScACvHbiWWe4klmJMsjlnJGMsTzxXVXd/c3rs00rEE5CZ+UfQVk3emidzJEQjnqD0NeY8fCcrNWReLyyrKmpQ1a6GRXrmlzvc6VazStukeFS54+9jnp75rze20rY4edlbHRR0P1rWgup7Vt0EzxnIJ2ng49R3pfXoU5WSuicFllVRcp6Psd5RWXpOsrf/ALqYLHOOQB0Ye3+H+RqV6dOpGpHmi9BTpypy5ZBRRRWhAUUUUAVdRvVsLNpm5Y/KgxnLdq4uaaS4laWVy7sckmtnxNcs11HbBhsRdxAP8R9fw/nWHXz+PrOdTk6I9vBUlCnzdWFFFFeedoUUUUAKrMjBlJVlOQQcEGuw0bUf7QtPnOZo+JOMA+hrjq0/D9y0GppHuASYFWyeM9R+OePxrtwVZ06qXRnLi6SnTb6o66iiivozwQooooA47Xv+QzP/AMB/9BFZ9bPiWDy79JguBKnJz1YcfyxWNXy+Ji41pJ9z6LDtOlFrsFFFFc5sFFFFABVjT/8AkJWv/XZP5iq9aGhQefqsWV3LHlzzjGOh/PFa0YuVSKXczqtRg2+x2NFFFfVnzYUUUUAUtWsTf2LRqSHU70A7kA8frXGMrIxVgVZTggjBBr0CsrWNHW+UzwALcKPoHHoff3/yPNxuFdT34bnfhMSqfuS2OTop80MlvK0UqFHU4INMrwmmnZnsp31QUUUqqzsFUFmY4AAySaAErrdB09rK0Mku5ZJsEoR90DOP51Bo+hm3YXN4o80H5EzkL7n3/wA/Tbr2sFhHB+0nv0PJxeJU/wB3DYKKKK9U80KKKKACiiigCOe3huYzHNGsinsw6f4VnS+HLCRsr5sQxjCNx+ua1aKynRp1PiVzSFWcPhdjJj8N2COGYzSAfwswwfyANaFtaW9mmy3iWMHrjqfqepqailCjThrGNhzq1J6SYUUUVsZBRRRQB//Z";

function fixture() {
  const target = { id: "target", name: "천혜향", productId: "p-hallabong",
    basicInfo: { variety: "천혜향", size: "중과", expectedBrix: null } };
  const source = (id: string, filename: string, mime: string, status: string, error: string | null) => ({
    id, filename, mime, targetIds: [target.id], common: true, originalPhoto: false, revision: 1,
    sanitizationVersion: 1, privacyApproved: status === "PREPARED", status,
    pageCount: status === "PREPARED" ? 1 : 0, error });  // material that failed to prepare has no pages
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
    // The failed photo has no pages; its thumbnail comes from the uploaded file (sent as octet-stream).
    if (sub === "/sources/photo/content")
      return route.fulfill({ contentType: "application/octet-stream", body: Buffer.from(PHOTO, "base64") });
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
  if (process.env.FARMCLUB_CAPTURE_SCREEN) await page.screenshot({ path: `${dir}/${name}-screen.png` });
}

// Captures are taken at 2x so the PR and design board stay sharp.
if (process.env.FARMCLUB_CAPTURE_DIR) test.use({ deviceScaleFactor: 2 });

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
  // Let the thumbnail arrive before the capture (the old card has none).
  await card.getByTestId("reading-blocked-thumb").locator("img")
    .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0 || new Promise((ok) => img.addEventListener("load", ok)),
      undefined, { timeout: 5000 })
    .catch(() => {});
  await page.waitForTimeout(300);
  await capture(page, process.env.FARMCLUB_CAPTURE_NAME ?? "after");
  await expect(card.getByText("IMG_0001.jpg", { exact: true })).toBeVisible();
  await expect(card.getByTestId("reading-blocked-thumb")).toBeVisible();
  // The photo was decoded from the uploaded file, not left as an empty box.
  expect(await card.getByTestId("reading-blocked-thumb").locator("img")
    .evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(card.getByText("분량이나 크기가 커서 다 읽지 못했어요.")).toBeVisible();
  // Nothing here can be re-read, so there is no retry button that could only stay disabled.
  await expect(card.getByRole("button", { name: "다 못 읽은 부분 다시 읽기" })).toHaveCount(0);
  await expect(card.getByText("농장소개.txt", { exact: true })).toHaveCount(0);

  await card.getByRole("button", { name: "이 자료 빼기", exact: true }).click();
  await expect(card).toHaveCount(0);
  expect(removed).toEqual(["photo@1"]);
  clean();
});
