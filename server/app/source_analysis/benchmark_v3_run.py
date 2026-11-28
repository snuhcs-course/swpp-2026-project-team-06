"""Benchmark v3 "now" arm: one paid end-to-end trial through the app's own routes (DEV-452).

Definition: docs/evaluation/source-preserving-integration/BENCHMARK-v3.md (frozen 2026-11-28).
Run from server/:

    python -m app.source_analysis.benchmark_v3_run --check --gold G --material-dir M

`--check` makes no provider calls and touches no database.
"""

import argparse
import hashlib
import json
import re
from pathlib import Path

from app.source_analysis import benchmark_v3
from app.source_analysis.final_eval import FONT, dataset, estimate

ROOT = Path(__file__).resolve().parents[3]
DEFINITION = ROOT / "docs/evaluation/source-preserving-integration/BENCHMARK-v3.md"
SPLITS = ("development", "holdout")


class CheckFailed(ValueError):
    pass


def pinned_sha(split):
    """The frozen gold hash for a split, read from the benchmark definition."""
    found = re.search(rf"{split} `gold-v3\.json` sha256 `([0-9a-f]{{64}})`", DEFINITION.read_text())
    if not found:
        raise CheckFailed("GOLD_HASH_NOT_PINNED")
    return found.group(1)


def load_gold(path, split):
    raw = Path(path).read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest != pinned_sha(split):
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
        if by_id[source["id"]]["format"] != source["format"]:
            raise CheckFailed("MATERIAL_FORMAT_DIFFERS")
    return [by_id[i] for i in ids]


def material_digest(rows):
    """One hash over every case's input bytes: both trials must report the same value."""
    lines = sorted(f"{r['id']} {r['inputSha256']}" for r in rows)
    return hashlib.sha256("\n".join(lines).encode()).hexdigest()


def check(args):
    from collections import Counter

    from app.core.config import get_settings

    gold, digest = load_gold(args.gold, args.split)
    rows = materials(gold, args.split, args.material_dir, args.font)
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


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", required=True)
    parser.add_argument("--split", choices=SPLITS, default="development")
    parser.add_argument("--gold", type=Path, required=True)
    parser.add_argument("--material-dir", type=Path, required=True)
    parser.add_argument("--font", default=str(FONT) if FONT.exists() else None)
    args = parser.parse_args(argv)
    print(json.dumps(check(args), ensure_ascii=False))


if __name__ == "__main__":
    main()
