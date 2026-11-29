"""Benchmark v3 "now" arm: one paid end-to-end trial through the app's own routes (DEV-452).

Definition: docs/evaluation/source-preserving-integration/BENCHMARK-v3.md (frozen 2026-11-28).
Run from server/:

    python -m app.source_analysis.benchmark_v3_run --check --gold G --material-dir M
    python -m app.source_analysis.benchmark_v3_run --execute --trial 1 --gold G \
        --material-dir M --out /private/path/trial-1 --env-file ../.env --max-usd 3

`--check` makes no provider calls and touches no database. `--execute` needs a local database
whose name contains `bench`. Gold and material stay private: everything is written under `--out`
(outside the checkout); stdout carries aggregates only. The gold never reaches the model: only the
material and the owner's setup inputs (derived from the gold, as an owner would enter them) do.
"""

import argparse
import hashlib
import json
import os
import re
import time
from datetime import date, timedelta
from pathlib import Path
from uuid import uuid4

from app.source_analysis import benchmark_v3
from app.source_analysis.block_experiment import write
from app.source_analysis.final_eval import FONT, dataset, estimate

ROOT = Path(__file__).resolve().parents[3]
DEFINITION = ROOT / "docs/evaluation/source-preserving-integration/BENCHMARK-v3.md"
SPLITS = ("development", "holdout")
GOLD_VERSION = "v3.1"
# Everything this runner spends goes to the private bench ledger; a run stops at --max-usd and the
# ledger as a whole at this cap (one trial was about $0.9 on 11/27).
CUMULATIVE_CAP_USD = 10
# Fixed sale terms: only prices' presence is scored, so the values are arbitrary but stable.
REQUESTED_KG = 500
PRICE_PER_KG = 7000
SALE_START = date(2026, 11, 1)
# Rate-limited calls are retried by the worker after `retry_after`; the product waits, so do we.
MAX_WAIT_SECONDS = 180
MAX_JOBS_PER_CASE = 400
USER = "u-kang"


class CheckFailed(ValueError):
    pass


def pinned_sha(split, version=GOLD_VERSION):
    """The frozen gold hash for a split and gold version, read from the benchmark definition."""
    name = re.escape(f"gold-{version}.json")
    found = re.search(rf"{split} `{name}` sha256 `([0-9a-f]{{64}})`", DEFINITION.read_text())
    if not found:
        raise CheckFailed(
            f"GOLD_HASH_NOT_PINNED: {split} {version} (the PM pins it in the definition)"
        )
    return found.group(1)


def load_gold(path, split, version=GOLD_VERSION):
    raw = Path(path).read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest != pinned_sha(split, version):
        raise CheckFailed("GOLD_HASH_MISMATCH")
    gold = json.loads(raw)
    if gold.get("split", split) != split:
        raise CheckFailed("GOLD_SPLIT_MISMATCH")
    return gold, digest


def setup_of(source):
    return {k: tuple(v) if isinstance(v, list) else v for k, v in source["setup"].items()}


def materials(gold, split, material_dir, font=None):
    """Each gold case's material: public files under `<material_dir>/safe`, synthetic from the
    fixture definitions (the same reader as the final evaluation)."""
    rows = dataset(split, "all", Path(material_dir), Path(material_dir), font)
    by_id = {r["id"]: r for r in rows}
    ids = [s["id"] for s in gold["sources"]]
    if sorted(by_id) != sorted(ids):
        raise CheckFailed("MATERIAL_IDS_DIFFER")
    for source in gold["sources"]:
        # The holdout gold was frozen without formats: the material names it there.
        source.setdefault("format", by_id[source["id"]]["format"])
        if by_id[source["id"]]["format"] != source["format"]:
            raise CheckFailed("MATERIAL_FORMAT_DIFFERS")
    for row in rows:
        if row["synthetic"] and row["mime"] == "application/pdf":
            row["data"] = fixed_pdf_dates(row["data"])
            row["inputSha256"] = hashlib.sha256(row["data"]).hexdigest()
    return [by_id[i] for i in ids]


_PDF_DATE = re.compile(rb"/(CreationDate|ModDate) \(D:\d{14}Z\)")


def fixed_pdf_dates(data):
    """A one-page synthetic PDF is stamped with the time it was drawn, so its bytes changed between
    the 11/28 trials. A fixed stamp of the same length keeps the byte offsets valid."""
    return _PDF_DATE.sub(lambda m: b"/" + m.group(1) + b" (D:19700101000000Z)", data)


def material_digest(rows):
    """One hash over every case's input bytes: both trials must report the same value."""
    lines = sorted(f"{r['id']} {r['inputSha256']}" for r in rows)
    return hashlib.sha256("\n".join(lines).encode()).hexdigest()


PINNED_OCR_MANIFEST = Path(__file__).with_name("ocr-manifest.json")


def configure_ocr(model_dir):
    """Image and PDF material are read by the app's local OCR first; without the provisioned
    models every such case fails at preparation (OCR_NOT_CONFIGURED). The models must match the
    manifest pinned in the repo, and the engine is loaded here, before any provider call."""
    from PIL import Image

    from app.core.config import get_settings
    from app.source_analysis import preprocess

    cfg = get_settings()
    cfg.source_ocr_model_dir = str(Path(model_dir).resolve()) if model_dir else ""
    cfg.source_ocr_model_sha256 = hashlib.sha256(PINNED_OCR_MANIFEST.read_bytes()).hexdigest()
    # Parsing runs in a child process (preprocess), which reads its settings from the environment.
    os.environ["SOURCE_OCR_MODEL_DIR"] = cfg.source_ocr_model_dir
    os.environ["SOURCE_OCR_MODEL_SHA256"] = cfg.source_ocr_model_sha256
    preprocess._ocr_engine.cache_clear()
    try:
        preprocess._ocr_engine()
        preprocess.qr_regions(Image.new("RGB", (32, 32), "white"))
    except preprocess.PreparationError as exc:
        raise CheckFailed(str(exc)) from exc
    return cfg.source_ocr_model_dir


def check(args):
    from collections import Counter

    from app.core.config import get_settings

    gold, digest = load_gold(args.gold, args.split, getattr(args, "gold_version", GOLD_VERSION))
    rows = materials(gold, args.split, args.material_dir, args.font)
    if any(r["mime"] != "text/plain" for r in rows):
        configure_ocr(args.ocr_model_dir)
    cfg = get_settings()
    return {
        "version": benchmark_v3.VERSION,
        "split": args.split,
        "goldSha256": digest,
        "materialSha256": material_digest(rows),
        "cases": len(rows),
        "byFormat": dict(Counter(r["format"] for r in rows)),
        "synthetic": sum(r["synthetic"] for r in rows),
        "estimate": estimate(rows, "openrouter", cfg.source_analysis_model),
    }


# --- execute -------------------------------------------------------------------------------


def window(months):
    """The owner's delivery window over the setup months (one continuous span, as the app sends).
    Fixed years keep the run independent of its date: December 2026, then 2027."""
    first, last = months[0], months[-1]
    start = date(2026 if first == 12 else 2027, first, 1)
    end_year = start.year + (1 if last < first else 0)
    end = date(end_year + (last == 12), 1 if last == 12 else last + 1, 1) - timedelta(days=1)
    return start, end


def setup_inputs(source, setup):
    """The setup page as the owner fills it: product, priced weight options, delivery window."""
    options = [
        {"optionId": f"opt-{i + 1}", "label": label, "weightKg": weight}
        for i, (label, weight) in enumerate(
            zip(setup["input_labels"], setup["input_weights"], strict=True)
        )
    ]
    start, end = window(setup["input_months"])
    return {
        "productName": "",
        "productHint": source.get("product") or "",
        "origin": "",
        "requestedKg": REQUESTED_KG,
        "terms": {
            "options": options,
            "rows": [
                {
                    "key": "one",
                    "startsAt": SALE_START.isoformat(),
                    "endsAt": (start - timedelta(days=1)).isoformat(),
                    "options": {
                        o["optionId"]: {"price": round(o["weightKg"] * PRICE_PER_KG)}
                        for o in options
                    },
                }
            ],
            "shippingFeeType": "FREE",
            "shippingFee": None,
            "remoteAreaFee": None,
            "deliveryWindow": {"start": start.isoformat(), "end": end.isoformat()},
            "maxDelayUntil": (end + timedelta(days=14)).isoformat(),
        },
    }


def require_bench_database():
    from sqlalchemy.engine import make_url

    from app.core.config import get_settings

    cfg = get_settings()
    url = make_url(cfg.database_url)
    if (
        cfg.app_env != "local"
        or url.host not in {"127.0.0.1", "localhost"}
        or "bench" not in (url.database or "")
    ):
        raise CheckFailed("PRIVATE_BENCH_DATABASE_REQUIRED")


def prepare_database():
    """Create the schema and seed accounts once; later trials reuse the bench ledger."""
    from sqlalchemy import inspect

    from app.accounts import models as _accounts  # noqa: F401
    from app.admin import models as _admin  # noqa: F401
    from app.catalog import models as _catalog  # noqa: F401
    from app.core import models as _core  # noqa: F401
    from app.core import seed
    from app.core.db import Base, get_engine, get_sessionmaker
    from app.farms import models as _farms  # noqa: F401
    from app.media import models as _media  # noqa: F401
    from app.messaging import models as _messaging  # noqa: F401
    from app.notifications import models as _notifications  # noqa: F401
    from app.orders import models as _orders  # noqa: F401
    from app.source_analysis import models as _source_analysis  # noqa: F401

    engine = get_engine()
    fresh = not inspect(engine).has_table("source_spend")
    Base.metadata.create_all(engine)
    if fresh:
        with get_sessionmaker()() as session, session.begin():
            seed.seed(session)


def ledger():
    from sqlalchemy import func, select

    from app.core.db import get_sessionmaker
    from app.source_analysis.models import Spend

    used = func.coalesce(Spend.charged_micros, Spend.reserved_micros)
    with get_sessionmaker()() as db:
        return {
            "rows": db.scalar(select(func.count()).select_from(Spend)),
            "usedMicros": db.scalar(select(func.coalesce(func.sum(used), 0))),
            "uncertainMicros": db.scalar(
                select(func.coalesce(func.sum(Spend.reserved_micros), 0)).where(
                    Spend.charged_micros.is_(None)
                )
            ),
        }


def spend_gate(before, max_usd):
    """The worker's own reservation check stops the run: its cap is what was used plus this run's
    allowance, never above the cumulative bench cap."""
    cap = CUMULATIVE_CAP_USD * 1_000_000
    if before["usedMicros"] >= cap:
        raise CheckFailed("BUDGET_EXCEEDED")
    return min(cap, before["usedMicros"] + int(max_usd * 1_000_000)) / 1_000_000


class App:
    """The producer app's calls, as `tests/test_product_setup.py` makes them."""

    def __init__(self, client):
        from app.core.security import issue_token

        # The seeded approved producer; a token, not the mock login (off outside test setups).
        self.client = client
        self.auth = {"Authorization": f"Bearer {issue_token(USER, 'PRODUCER')}"}

    def call(self, method, path, *, idempotent=False, ok=(200, 201), **kwargs):
        headers = {**self.auth, **({"Idempotency-Key": str(uuid4())} if idempotent else {})}
        response = self.client.request(
            method, "/api/source-analysis" + path, headers=headers, **kwargs
        )
        if response.status_code not in ok:
            raise RouteError(path.split("/")[-1], response.status_code, response.text)
        return response.json()

    def batch(self, bid):
        return self.call("GET", f"/batches/{bid}")


class RouteError(Exception):
    def __init__(self, step, status, body):
        super().__init__(f"{step}: {status}")
        self.step, self.status = step, status
        try:
            parsed = json.loads(body)
        except ValueError:
            parsed = None
        # API errors are {code, message, details}; validation errors carry no code.
        self.code = parsed.get("code") if isinstance(parsed, dict) else None


def drain(run_id):
    """Run the worker until this run has nothing left to do (waiting out provider retry delays)."""
    from sqlalchemy import func, select

    from app.core.db import get_sessionmaker
    from app.source_analysis import worker
    from app.source_analysis.models import Item

    for _ in range(MAX_JOBS_PER_CASE):
        if worker.run_once():
            continue
        with get_sessionmaker()() as db:
            due = db.scalar(
                select(func.min(Item.available_at)).where(
                    Item.run_id == run_id, Item.status == "QUEUED"
                )
            )
        if due is None:
            return
        from app.core.db import utcnow

        wait = (due - utcnow()).total_seconds()
        if wait > MAX_WAIT_SECONDS:
            return
        time.sleep(max(wait, 0) + 0.5)


def read_text(bid, run_id):
    """The masked text the app read, in the app's own line order (`read_lines`: the vision lines
    extraction was given, else the page spans it was given), for traceability. Falls back to page
    spans then OCR spans kept on the run's items only when `read_lines` returns nothing."""
    from sqlalchemy import select

    from app.core.db import get_sessionmaker
    from app.source_analysis.models import Asset, Item, Page
    from app.source_analysis.source_copy_service import read_lines

    parts, seen = [], set()
    with get_sessionmaker()() as db:
        sources = list(
            db.scalars(
                select(Asset).where(
                    Asset.batch_id == bid, Asset.deleted.is_(False), Asset.original_photo.is_(False)
                )
            )
        )
        ordered = [line["text"] for line in read_lines(db, sources) if line["text"]]
        if ordered:
            return "\n".join(ordered)
        for source in sources:
            pages = db.scalars(
                select(Page)
                .where(Page.asset_id == source.id, Page.revision == source.revision)
                .order_by(Page.number)
            )
            for page in pages:
                for span in page.redacted_spans or []:
                    seen.add(span.get("text"))
                    parts.append(span.get("text") or "")
        for item in db.scalars(select(Item).where(Item.run_id == run_id).order_by(Item.id)):
            for page in item.pages or []:
                for span in page.get("ocrSpans") or []:
                    if span.get("text") and span["text"] not in seen:
                        seen.add(span["text"])
                        parts.append(span["text"])
    return "\n".join(p for p in parts if p)


def run_case(app, source, row):
    """One material through the app: workspace → upload → setup → generate → worker → plan."""
    setup = setup_of(source)
    info = setup_inputs(source, setup)
    started = time.perf_counter()
    result = {"id": source["id"], "format": source["format"], "setupInputs": info}
    try:
        workspace = app.call(
            "POST",
            "/product-workspaces",
            idempotent=True,
            json={"composer": True, "sourceCopyEnabled": True},
        )
        bid, pid = workspace["batchId"], workspace["productId"]
        batch = app.batch(bid)
        name = f"{source['id']}{row['suffix']}"
        app.call(
            "POST",
            f"/batches/{bid}/sources",
            data={
                "batchVersion": batch["version"],
                "common": "false",
                "targetIds": batch["targets"][0]["id"],
            },
            files={"file": (name, row["data"], row["mime"])},
        )
        batch = app.batch(bid)
        body = {"version": workspace["version"], "inputs": info}
        saved = app.call("POST", f"/product-workspaces/{pid}/setup", idempotent=True, json=body)
        body = {
            "version": saved["workspace"]["version"],
            "inputs": info,
            "batchVersion": app.batch(bid)["version"],
        }
        generated = app.call(
            "POST", f"/product-workspaces/{pid}/generate", idempotent=True, json=body
        )
        run_id = generated["run"]["id"]
        drain(run_id)
        target = app.batch(bid)["targets"][0]["id"]
        review = app.call("GET", f"/batches/{bid}/review")
        plan = app.call("GET", f"/batches/{bid}/source-copy", params={"targetId": target})["plan"]
        result.update(
            status="DONE",
            runId=run_id,
            plan=plan,
            processingIssues=review.get("processingIssues", []),
            readText=read_text(bid, run_id),
        )
    except RouteError as exc:
        # A failure is counted as a blocked case, never dropped.
        result.update(status="FAILED", step=exc.step, httpStatus=exc.status, error=exc.code)
        result.update(plan={}, processingIssues=[{"error": exc.code or "ROUTE_FAILED"}])
        result.setdefault("readText", "")
    result["latencyMs"] = round((time.perf_counter() - started) * 1000)
    result["scores"] = benchmark_v3.score_case(
        source,
        result["plan"],
        setup,
        source_text=result.get("readText", ""),
        processing_issues=result["processingIssues"],
    )
    return result


def configure(args, out):
    from app.core.config import get_settings

    cfg = get_settings()
    cfg.source_analysis_enabled = True
    cfg.source_storage = "local"
    cfg.source_storage_dir = str(out / "storage")
    cfg.source_evaluation = True
    if args.provider == "mock":
        cfg.source_analysis_provider = "mock"
        cfg.openrouter_api_key = ""
        return cfg
    from dotenv import dotenv_values

    cfg.source_analysis_provider = "openrouter"
    cfg.openrouter_api_key = dotenv_values(args.env_file).get("OPENROUTER_API_KEY") or ""
    if not cfg.openrouter_api_key:
        raise CheckFailed("MISSING_PROVIDER_KEY")
    return cfg


def git_head():
    import subprocess

    done = subprocess.run(
        ["git", "-C", str(ROOT), "rev-parse", "HEAD"], capture_output=True, text=True, check=False
    )
    return done.stdout.strip() or None


def execute(args, client=None):
    out = Path(args.out).resolve()
    if out.exists() or out.is_relative_to(ROOT):
        raise CheckFailed("NEW_PRIVATE_OUTPUT_OUTSIDE_CHECKOUT_REQUIRED")
    gold, digest = load_gold(args.gold, args.split, getattr(args, "gold_version", GOLD_VERSION))
    listed = materials(gold, args.split, args.material_dir, args.font)
    rows = {r["id"]: r for r in listed}
    if client is None:
        require_bench_database()
        prepare_database()
    ocr = any(r["mime"] != "text/plain" for r in listed) and configure_ocr(args.ocr_model_dir)
    out.mkdir(mode=0o700, parents=True)
    (out / "cases").mkdir(mode=0o700)
    cfg = configure(args, out)
    before = ledger()
    cap = spend_gate(before, args.max_usd)
    cfg.source_budget_usd = cfg.source_evaluation_budget_usd = cap
    from app.ai.source_analysis import PROMPT_VERSION

    protocol = {
        "version": benchmark_v3.VERSION,
        "arm": "now",
        "split": args.split,
        "trial": args.trial,
        "goldSha256": digest,
        "materialSha256": material_digest(listed),
        "codeCommit": git_head(),
        "provider": cfg.source_analysis_provider,
        "model": cfg.source_analysis_model,
        "promptVersion": PROMPT_VERSION,
        "presentationEnabled": cfg.source_presentation_enabled,
        "ocrManifestSha256": cfg.source_ocr_model_sha256 if ocr else None,
        "maxUsd": args.max_usd,
        "ledgerCapUsd": cap,
        "ledgerBefore": before,
        "goldSentToModels": False,
        "noBenchmarkRetries": True,
    }
    write(out / "protocol.json", protocol)
    if client is None:
        from fastapi.testclient import TestClient

        from app.main import app as fastapi_app

        client = TestClient(fastapi_app)
    app = App(client)
    cases = []
    for source in gold["sources"]:
        result = run_case(app, source, rows[source["id"]])
        write(out / "cases" / f"{source['id']}.json", result)
        cases.append(result)
        # A setup gap is not a result: stop instead of scoring every case as blocked.
        gaps = {i.get("error") for i in result["processingIssues"]}
        if any((code or "").endswith("NOT_CONFIGURED") for code in gaps):
            raise CheckFailed("RUN_NOT_CONFIGURED: " + ", ".join(sorted(filter(None, gaps))))
        print(
            json.dumps(
                {
                    "id": source["id"],
                    "status": result["status"],
                    "blocked": result["scores"]["blocked"],
                    "latencyMs": result["latencyMs"],
                }
            ),
            flush=True,
        )
    after = ledger()
    summary = {
        **benchmark_v3.aggregate([(c["format"], c["scores"]) for c in cases]),
        "trial": args.trial,
        "goldSha256": digest,
        "materialSha256": material_digest(listed),
        "cases": [
            {
                k: c.get(k)
                for k in ("id", "format", "status", "step", "error", "latencyMs", "scores")
            }
            for c in cases
        ],
        "costUsd": round((after["usedMicros"] - before["usedMicros"]) / 1e6, 6),
        "uncertainCostUsd": round((after["uncertainMicros"] - before["uncertainMicros"]) / 1e6, 6),
        "ledgerAfter": after,
    }
    write(out / f"trial-{args.trial}.json", summary)
    return summary


def headline(summary):
    keys = (
        "facts",
        "page_text",
        "on_page",
        "available",
        "critical_facts",
        "critical_on_page",
        "critical_available",
        "wrong_removals",
        "missed_removals",
        "forbidden_unasked",
        "questions",
        "sentences",
        "untraceable",
        "unsupported_numbers",
        "blocked",
    )
    return {
        "total": {k: summary["total"].get(k) for k in keys},
        "available": {
            fmt: f"{v['available']}/{v['facts']}" for fmt, v in summary["byFormat"].items()
        },
        "costUsd": summary["costUsd"],
        "uncertainCostUsd": summary["uncertainCostUsd"],
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--execute", action="store_true")
    parser.add_argument("--split", choices=SPLITS, default="development")
    parser.add_argument("--gold", type=Path, required=True)
    parser.add_argument("--gold-version", default=GOLD_VERSION, help="gold hash line to check")
    parser.add_argument("--material-dir", type=Path, required=True)
    parser.add_argument("--font", default=str(FONT) if FONT.exists() else None)
    parser.add_argument(
        "--ocr-model-dir",
        default=os.environ.get("SOURCE_OCR_MODEL_DIR", ""),
        help="provisioned RapidOCR models (provision_ocr); checked against ocr-manifest.json",
    )
    parser.add_argument("--out", type=Path)
    parser.add_argument("--trial", type=int, choices=(1, 2))
    parser.add_argument("--env-file", type=Path)
    parser.add_argument("--max-usd", type=float, default=3.0)
    parser.add_argument("--provider", choices=("openrouter", "mock"), default="openrouter")
    args = parser.parse_args(argv)
    if args.execute and not (args.out and args.trial):
        parser.error("--execute requires --out and --trial")
    if args.execute and args.provider == "openrouter" and not args.env_file:
        parser.error("--execute requires --env-file")
    if not (0 < args.max_usd <= CUMULATIVE_CAP_USD):
        parser.error("--max-usd out of range")
    os.umask(0o077)
    if args.check:
        print(json.dumps(check(args), ensure_ascii=False))
    else:
        print(json.dumps(headline(execute(args)), ensure_ascii=False))


if __name__ == "__main__":
    main()
