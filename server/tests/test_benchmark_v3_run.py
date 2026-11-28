"""DEV-452 benchmark v3 paid runner. Invented material only."""

import hashlib

import pytest

from app.source_analysis import benchmark_v3_run as runner


def test_AC_SRC_10_benchmark_pins_both_gold_hashes(tmp_path, monkeypatch):
    assert len(runner.pinned_sha("development")) == 64
    assert len(runner.pinned_sha("holdout")) == 64
    path = tmp_path / "gold-v3.json"
    path.write_text('{"split": "development", "sources": []}')
    with pytest.raises(runner.CheckFailed, match="GOLD_HASH_MISMATCH"):
        runner.load_gold(path, "development")
    monkeypatch.setattr(
        runner, "pinned_sha", lambda split: hashlib.sha256(path.read_bytes()).hexdigest()
    )
    assert runner.load_gold(path, "development")[0]["sources"] == []
