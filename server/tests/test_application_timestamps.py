"""AC-01-3/7: one application instant has one response representation."""

from datetime import UTC, datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from app.accounts.service import _application_view


@pytest.mark.parametrize("offset", [9, -5, 0])
def test_AC_01_3_application_offset_and_date_boundary_are_normalized_without_mutation(offset):
    applied = datetime(2026, 10, 7, 0, 30, tzinfo=timezone(timedelta(hours=offset)))
    decided = applied + timedelta(hours=2)
    farm = SimpleNamespace(
        id="fixture",
        name="시험 농가",
        region="시험 지역",
        main_items="시험 품목",
        contact_phone="010-0000-0000",
        approval_status="PENDING",
        reject_reason=None,
        applied_at=applied,
        decided_at=decided,
    )
    user = SimpleNamespace(name="시험 생산자")
    result = _application_view(user, farm).model_dump(mode="json", by_alias=True)
    assert result["submittedAt"].endswith("Z")
    assert result["decidedAt"].endswith("Z")
    assert datetime.fromisoformat(result["submittedAt"]) == applied
    assert datetime.fromisoformat(result["decidedAt"]) == decided
    assert farm.applied_at is applied and farm.decided_at is decided
    reloaded = SimpleNamespace(
        **{
            **vars(farm),
            "applied_at": applied.astimezone(UTC),
            "decided_at": decided.astimezone(UTC),
        }
    )
    assert _application_view(user, reloaded).model_dump(mode="json", by_alias=True) == result


def test_AC_01_7_undecided_application_keeps_null_decision_time():
    applied = datetime(2026, 10, 7, 10, 0, tzinfo=timezone(timedelta(hours=9)))
    farm = SimpleNamespace(
        id="fixture",
        name="시험 농가",
        region="시험 지역",
        main_items="시험 품목",
        contact_phone="010-0000-0000",
        approval_status="PENDING",
        reject_reason=None,
        applied_at=applied,
        decided_at=None,
    )
    result = _application_view(SimpleNamespace(name="시험 생산자"), farm).model_dump(
        mode="json", by_alias=True
    )
    assert result["submittedAt"] == "2026-10-07T01:00:00Z"
    assert result["decidedAt"] is None and farm.decided_at is None
