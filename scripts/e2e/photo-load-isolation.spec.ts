import { test, expect, type Page } from "./fixtures";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { producerUrl, loginProducer, monitor } from "./helpers";

// DEV-361 PR C: removed "AC-SRC-11 DEV-341: product page editor isolates a failed photo and retries only it" (deleted
// ProductPageEditor; covered by "AC-SRC-11 DEV-341: composer editor keeps other photos when one preview fails and retries only it").
// DEV-361 PR C: removed "AC-SRC-11 DEV-341: product page uploads are shrunk to a 1600px JPEG, transparent PNG on white"
// (that client-side shrink ran only in ProductPageEditor's own photo upload; the composer uploads through the batch, no equivalent).
const blobPhotos = (page: Page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLImageElement>("img[src^='blob:']")].filter(
        (i) => i.complete && i.naturalWidth > 0,
      ).length,
  );

/** The loaded photo count once it has stopped changing (three equal readings in a row). */
async function stableBlobPhotos(page: Page) {
  let last = -1,
    same = 0;
  for (let i = 0; i < 100 && same < 3; i++) {
    const now = await blobPhotos(page);
    same = now === last ? same + 1 : 1;
    last = now;
    await page.waitForTimeout(200);
  }
  expect(same, "photo count did not settle").toBeGreaterThanOrEqual(3);
  return last;
}

function work() {
  const cwd = path.resolve("server");
  execFileSync(
    path.join(cwd, ".venv/bin/python"),
    ["-c", "from app.source_analysis.worker import run_once\nfor _ in range(100):\n if not run_once(): break"],
    { cwd, env: process.env, timeout: 120000, stdio: "pipe" },
  );
}

// DEV-341: one photo that fails to load must not blank the others, and only that photo is retried.
test("AC-SRC-11 DEV-341: sales preview shows the other photos when one fails", async ({ page }) => {
  test.skip(process.env.SOURCE_ANALYSIS_ENABLED !== "true");
  const python = (code: string) =>
    execFileSync(path.resolve("server/.venv/bin/python"), ["-c", code], {
      cwd: path.resolve("server"),
      env: process.env,
    }).toString();
  // Remember p-house as it is, so later specs see the same product after this test.
  const original = python(`
import json
from tests import migrations_models
from app.core.db import get_sessionmaker
from app.catalog.models import Product
with get_sessionmaker()() as db:
    p = db.get(Product, "p-house")
    print(json.dumps({"photos": p.photos, "module_detail": p.module_detail}))
`).trim();
  const ids = execFileSync(
    path.resolve("server/.venv/bin/python"),
    [
      "-c",
      `
from pathlib import Path
from tests import migrations_models
from app.core.db import get_sessionmaker
from app.catalog.models import Product
from app.source_analysis.models import PublicPhoto, ProductWorkspace
from app.source_analysis.photos import public_photo
from app.source_analysis.storage import Storage
names = ["tangerine-box.jpg", "basket.jpg", "harvest-hand.jpg"]
with get_sessionmaker()() as db:
    rows = [PublicPhoto(product_id="p-house", storage_key=Storage().put(public_photo(Path("../apps/consumer/public/photos/" + n).read_bytes()))) for n in names]
    db.add_all(rows)
    db.flush()
    uris = [f"/api/source-media/{r.id}" for r in rows]
    p = db.get(Product, "p-house")
    p.photos = [uris[0], *p.photos]
    p.module_detail = {"schemaVersion": 1, "modules": [{"id": "taste", "texts": [{"fieldKey": "taste", "value": "달고 상큼해요"}], "photos": [{"uri": uris[1], "alt": "바구니"}, {"uri": uris[2], "alt": "수확"}]}]}
    p.version += 1
    row = db.get(ProductWorkspace, "p-house")
    if row: db.delete(row)
    db.commit()
    print(" ".join(r.id for r in rows))
`,
    ],
    { cwd: path.resolve("server"), env: process.env },
  )
    .toString()
    .trim()
    .split(/\s+/);
  // Everything after the seed runs inside try, so p-house is always put back (also before a CI retry).
  let failure: unknown = null;
  try {
    const clean = monitor(page, [/Failed to load resource: the server responded with a status of 404/]);
    await loginProducer(page, "강영수");
    await page.route("**/product-workspaces/p-house/photos/*", (route) =>
      route.request().url().includes(ids[1])
        ? route.fulfill({ status: 404, json: { code: "NOT_FOUND", message: "x", details: {} } })
        : route.continue(),
    );
    await page.goto(`${producerUrl}/products/p-house/sell`);
    await expect(page.getByTestId("sales-editor")).toBeVisible();
    // Cover and the second module photo show; only the failed one keeps the placeholder.
    await expect.poll(() => blobPhotos(page)).toBe(2);
    clean();
  } catch (e) {
    failure = e;
    throw e;
  } finally {
    try {
      python(`
import json
from tests import migrations_models
from app.core.db import get_sessionmaker
from app.catalog.models import Product
from app.source_analysis.models import PublicPhoto
saved = json.loads(${JSON.stringify(original)})
with get_sessionmaker()() as db:
    p = db.get(Product, "p-house")
    p.photos, p.module_detail = saved["photos"], saved["module_detail"]
    p.version += 1
    for photo_id in ${JSON.stringify(ids)}:
        db.delete(db.get(PublicPhoto, photo_id))
    db.commit()
`);
    } catch (restoreError) {
      // A failed restore must not hide the test's own failure; it fails the test only when it passed.
      if (!failure) throw restoreError;
      console.warn(`p-house restore failed after a test failure: ${restoreError}`);
    }
  }
});
