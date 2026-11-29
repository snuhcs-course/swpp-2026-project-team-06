"""DEV-452 benchmark v3 paid runner, exercised with the mock provider. Invented material only."""

import hashlib
import json
from argparse import Namespace
from datetime import date

import pytest

from app.ai.source_analysis import MOCK_TEXT
from app.source_analysis import benchmark_v3_run as runner
from tests.test_source_analysis import source_settings  # noqa: F401


def fact(fid, words, critical=False, label="page"):
    return {"id": fid, "mustContain": words, "critical": critical, "label": label, "statement": ""}


def gold_source(sid, facts, **extra):
    return {
        "id": sid,
        "product": "감귤",
        "format": "text",
        "sentences": [{"module": "storage", "text": "", "facts": facts}],
        "forbidden": [],
        "setup": {
            "input_prices": True,
            "input_weights": [5.0],
            "input_labels": ["5kg"],
            "input_months": [12],
        },
        **extra,
    }


def material(sid, text):
    data = text.encode()
    return {
        "id": sid,
        "format": "text",
        "data": data,
        "mime": "text/plain",
        "suffix": ".txt",
        "inputSha256": hashlib.sha256(data).hexdigest(),
        "synthetic": True,
    }


@pytest.fixture
def frozen(tmp_path, monkeypatch):
    gold = {
        "split": "development",
        "sources": [
            gold_source(
                "mock-ok",
                [fact("a", ["제주산 감귤"], critical=True), fact("b", ["서늘한 곳"])],
            ),
            # The mock provider refuses unknown material: an unread case counts as blocked.
            gold_source("mock-unread", [fact("c", ["한라봉"], critical=True)]),
        ],
    }
    path = tmp_path / "gold-v3.json"
    path.write_bytes(json.dumps(gold, ensure_ascii=False).encode())
    monkeypatch.setattr(
        runner,
        "pinned_sha",
        lambda split, version="v3.1": hashlib.sha256(path.read_bytes()).hexdigest(),
    )
    rows = [material("mock-ok", MOCK_TEXT), material("mock-unread", "한라봉 안내문입니다.")]
    monkeypatch.setattr(runner, "materials", lambda *a, **k: rows)
    return path


def args(tmp_path, gold, **extra):
    return Namespace(
        gold=gold,
        split="development",
        material_dir=tmp_path,
        font=None,
        out=tmp_path / "private" / "trial-1",
        trial=1,
        provider="mock",
        env_file=None,
        max_usd=1.0,
        ocr_model_dir="",
        **extra,
    )


def test_AC_SRC_10_benchmark_runner_scores_a_mock_trial_through_the_app(
    client, tmp_path, frozen, monkeypatch
):
    monkeypatch.setattr(runner, "ROOT", tmp_path / "checkout")
    summary = runner.execute(args(tmp_path, frozen), client=client)
    out = tmp_path / "private" / "trial-1"
    assert json.loads((out / "trial-1.json").read_text()) == summary
    cases = {c["id"]: c for c in summary["cases"]}
    assert cases["mock-ok"]["status"] == "DONE"
    ok = cases["mock-ok"]["scores"]
    assert (ok["facts"], ok["on_page"], ok["critical_on_page"], ok["blocked"]) == (2, 2, 1, 0)
    assert ok["sentences"] >= 1 and ok["untraceable"] == 0 and ok["unsupported_numbers"] == 0
    # Never dropped: the unread case stays in the denominators and counts as blocked.
    unread = cases["mock-unread"]["scores"]
    assert (unread["facts"], unread["on_page"], unread["blocked"]) == (1, 0, 1)
    total = summary["total"]
    assert (total["facts"], total["on_page"], total["blocked"]) == (3, 2, 1)
    saved = json.loads((out / "cases" / "mock-ok.json").read_text())
    assert "제주산 감귤입니다." in saved["readText"]
    assert saved["setupInputs"]["terms"]["deliveryWindow"] == {
        "start": "2026-12-01",
        "end": "2026-12-31",
    }
    protocol = json.loads((out / "protocol.json").read_text())
    assert protocol["goldSentToModels"] is False and protocol["provider"] == "mock"
    assert summary["costUsd"] == 0


def test_AC_SRC_10_benchmark_runner_counts_a_refused_generation_as_blocked(
    client, tmp_path, frozen, monkeypatch
):
    # The app refuses material that is only a product photo; the case stays in the denominators.
    gold = json.loads(frozen.read_text())
    source = gold["sources"][0]
    row = {**material("mock-ok", MOCK_TEXT), "data": b"", "suffix": ".txt"}
    result = runner.run_case(runner.App(client), source, row)
    assert result["status"] == "FAILED" and result["step"] == "sources"
    assert result["scores"]["blocked"] == 1 and result["scores"]["facts"] == 2


def test_AC_SRC_10_benchmark_runner_refuses_output_inside_the_checkout(
    tmp_path, frozen, monkeypatch
):
    monkeypatch.setattr(runner, "ROOT", tmp_path)
    with pytest.raises(runner.CheckFailed, match="OUTSIDE_CHECKOUT"):
        runner.execute(args(tmp_path, frozen))


def test_AC_SRC_10_benchmark_runner_needs_a_private_bench_database(monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(
        get_settings(), "database_url", "postgresql+psycopg://u:p@localhost/farmclub"
    )
    with pytest.raises(runner.CheckFailed, match="PRIVATE_BENCH_DATABASE_REQUIRED"):
        runner.require_bench_database()
    monkeypatch.setattr(
        get_settings(), "database_url", "postgresql+psycopg://u:p@localhost/farmclub_bench"
    )
    runner.require_bench_database()


def test_AC_SRC_10_benchmark_runner_spend_gate_and_delivery_window():
    assert runner.spend_gate({"usedMicros": 2_000_000}, 3) == 5
    assert runner.spend_gate({"usedMicros": 9_000_000}, 3) == runner.CUMULATIVE_CAP_USD
    with pytest.raises(runner.CheckFailed, match="BUDGET_EXCEEDED"):
        runner.spend_gate({"usedMicros": runner.CUMULATIVE_CAP_USD * 1_000_000}, 1)
    assert runner.window((12, 1, 2)) == (date(2026, 12, 1), date(2027, 2, 28))
    assert runner.window((3, 4)) == (date(2027, 3, 1), date(2027, 4, 30))
    assert runner.window((12,)) == (date(2026, 12, 1), date(2026, 12, 31))


def test_AC_SRC_10_benchmark_pins_both_gold_hashes(tmp_path, monkeypatch):
    assert len(runner.pinned_sha("development")) == 64
    assert len(runner.pinned_sha("development", "v3")) == 64
    assert len(runner.pinned_sha("holdout", "v3")) == 64
    # Holdout v3.1 was pinned on 11/29 (identical to v3); a version nobody pinned is refused.
    assert runner.pinned_sha("holdout") == runner.pinned_sha("holdout", "v3")
    with pytest.raises(runner.CheckFailed, match="GOLD_HASH_NOT_PINNED"):
        runner.pinned_sha("holdout", "v9")
    path = tmp_path / "gold-v3.json"
    path.write_text('{"split": "development", "sources": []}')
    with pytest.raises(runner.CheckFailed, match="GOLD_HASH_MISMATCH"):
        runner.load_gold(path, "development")
    monkeypatch.setattr(
        runner,
        "pinned_sha",
        lambda split, version="v3.1": hashlib.sha256(path.read_bytes()).hexdigest(),
    )
    assert runner.load_gold(path, "development")[0]["sources"] == []


def test_AC_SRC_10_benchmark_runner_refuses_image_material_without_the_ocr_models(tmp_path):
    # 11/28: without the local OCR models every image and PDF case failed at preparation.
    with pytest.raises(runner.CheckFailed, match="OCR_NOT_CONFIGURED"):
        runner.configure_ocr("")
    with pytest.raises(runner.CheckFailed, match="OCR_NOT_CONFIGURED"):
        runner.configure_ocr(tmp_path)


def test_AC_SRC_10_benchmark_runner_stops_on_a_setup_gap(client, tmp_path, frozen, monkeypatch):
    monkeypatch.setattr(runner, "ROOT", tmp_path / "checkout")

    def unprepared(app, source, row):
        issue = {"phase": "PREPARE", "status": "FAILED", "error": "OCR_NOT_CONFIGURED"}
        return {"id": source["id"], "format": "image", "processingIssues": [issue]}

    monkeypatch.setattr(runner, "run_case", unprepared)
    with pytest.raises(runner.CheckFailed, match="RUN_NOT_CONFIGURED"):
        runner.execute(args(tmp_path, frozen), client=client)


def test_AC_SRC_10_benchmark_runner_draws_the_same_synthetic_pdf_in_every_trial(monkeypatch):
    import time

    from app.source_analysis.synthetic import material as draw

    case = {"kind": "pdf", "text": "합성 표 자료"}
    first = draw(case)[0]
    later = time.gmtime(2_000_000_000)
    monkeypatch.setattr(time, "gmtime", lambda *a: later)
    second = draw(case)[0]
    assert first != second  # the drawing time is in the raw bytes
    assert runner.fixed_pdf_dates(first) == runner.fixed_pdf_dates(second)
    assert len(runner.fixed_pdf_dates(first)) == len(first)


def test_AC_SRC_10_benchmark_runner_takes_the_format_from_the_material_when_gold_has_none(
    monkeypatch,
):
    row = material("mock-ok", MOCK_TEXT)
    monkeypatch.setattr(runner, "dataset", lambda *a: [row])
    source = gold_source("mock-ok", [])
    del source["format"]
    gold = {"sources": [source]}
    assert runner.materials(gold, "holdout", ".") == [row]
    assert source["format"] == "text"
    gold["sources"][0]["format"] = "pdf"
    with pytest.raises(runner.CheckFailed, match="MATERIAL_FORMAT_DIFFERS"):
        runner.materials(gold, "holdout", ".")
