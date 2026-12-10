"""DEV-593 운영자 상품 정보·모듈 페이지 구조·농가 프로필 수정(AC-23-19~21)."""

import uuid

from sqlalchemy import select

from app.admin.models import ManagerEvent
from app.core.db import get_sessionmaker
from app.farms.models import Farm
from tests.test_admin_product_page import (
    MODULES,
    PRODUCT,
    REASON,
    _edit,
    _product,
    _set,
    _support_texts,
    storage,  # noqa: F401 - autouse 픽스처(로컬 저장소)
)

FARM_URL = "/admin/farms/f-kang/profile"


def _key():
    return {"Idempotency-Key": str(uuid.uuid4())}


def _farm(farm_id="f-kang") -> Farm:
    with get_sessionmaker()() as db:
        farm = db.get(Farm, farm_id)
        db.expunge(farm)
        return farm


def _profile(client, admin_headers, url=FARM_URL, **fields):
    return client.patch(url, headers=admin_headers | _key(), json={"reason": REASON, **fields})


# ---------------- AC-23-19 상품 정보 ----------------


def test_AC_23_19_edits_variety_grade_brix_info_and_note(client, admin_headers):
    before = _product()
    res = _edit(
        client,
        admin_headers,
        variety="황금향",
        grade="상",
        expectedBrix=13.5,
        info={"origin": "제주 서귀포시 남원읍", "storage": "서늘한 곳"},
        farmerNote="올해 처음 키운 황금향이에요",
    )
    assert res.status_code == 200, res.text
    assert set(res.json()["changed"]) == {
        "variety",
        "grade",
        "expected_brix",
        "info",
        "farmer_note",
    }
    after = _product()
    assert (after.variety, after.grade, after.expected_brix) == ("황금향", "상", 13.5)
    assert after.info["origin"] == "제주 서귀포시 남원읍" and after.info["storage"] == "서늘한 곳"
    # 보내지 않은 상품정보 칸은 그대로
    assert {k: v for k, v in after.info.items() if k not in ("origin", "storage")} == {
        k: v for k, v in before.info.items() if k not in ("origin", "storage")
    }
    assert after.farmer_note == "올해 처음 키운 황금향이에요"
    assert after.measured_brix == before.measured_brix
    changes = client.get(f"/admin/products/{PRODUCT}/changes", headers=admin_headers).json()
    labels = {c["label"] for c in changes[0]["changes"]}
    assert {"품종", "등급", "예상 당도", "원산지", "보관 방법", "농가 한마디"} <= labels


def test_AC_23_19_clear_brix_removes_expected_and_measured(client, admin_headers):
    assert _product().measured_brix is not None
    res = _edit(client, admin_headers, clearBrix=True)
    assert res.status_code == 200, res.text
    assert set(res.json()["changed"]) == {"expected_brix", "measured_brix"}
    after = _product()
    assert (after.expected_brix, after.measured_brix, after.measured_brix_at) == (None, None, None)
    detail = client.get(f"/api/products/{PRODUCT}").json()
    assert detail["measuredBrix"] is None and detail["expectedBrix"] is None
    changes = client.get(f"/admin/products/{PRODUCT}/changes", headers=admin_headers).json()
    assert {c["label"] for c in changes[0]["changes"]} == {"예상 당도", "측정 당도"}
    assert changes[0]["pageChanged"] is False
    # 당도를 지우면서 예상 당도를 적으면 400, 이미 지운 뒤 다시 지우면 변경 없음
    assert _edit(client, admin_headers, clearBrix=True, expectedBrix=12).status_code == 400
    again = _edit(client, admin_headers, clearBrix=True)
    assert again.status_code == 200 and again.json()["changed"] == []


def test_AC_23_19_expected_brix_null_clears_only_expected(client, admin_headers):
    measured = _product().measured_brix
    res = _edit(client, admin_headers, expectedBrix=None)
    assert res.status_code == 200, res.text
    assert _product().expected_brix is None and _product().measured_brix == measured


def test_AC_23_19_rejects_bad_info_values_and_measured_brix(client, admin_headers):
    for bad in ({"expectedBrix": 101}, {"expectedBrix": -1}, {"grade": "x" * 21}):
        res = _edit(client, admin_headers, **bad)
        assert res.status_code == 400, (bad, res.text)
    before = _product().measured_brix
    res = _edit(client, admin_headers, measuredBrix=20, description="측정 당도는 무시")
    assert res.status_code == 200, res.text
    assert _product().measured_brix == before


# ---------------- AC-23-20 모듈 페이지 구조 ----------------


def test_AC_23_20_adds_known_module_and_field_in_page_order(client, admin_headers):
    _set(module_detail=MODULES | {"modules": [{**MODULES["modules"][0], "id": "storage"}]})
    res = _edit(
        client,
        admin_headers,
        moduleTexts=[
            {"moduleId": "taste", "fieldKey": "taste", "value": "달고 부드러워요"},
            {"moduleId": "hero", "fieldKey": "name", "value": "제주 황금향"},
        ],
    )
    assert res.status_code == 200, res.text
    modules = _product().module_detail["modules"]
    assert [m["id"] for m in modules] == ["hero", "taste", "storage"]
    taste = next(m for m in modules if m["id"] == "taste")
    assert taste["texts"] == [{"fieldKey": "taste", "value": "달고 부드러워요"}]
    assert _product().module_detail["design"] == {"theme": "keep"}


def test_AC_23_20_creates_module_page_when_missing(client, admin_headers):
    assert _product().module_detail is None
    res = _edit(
        client,
        admin_headers,
        moduleTexts=[{"moduleId": "summary", "fieldKey": "summary", "value": "한 줄 소개"}],
        modulePhotos=[{"moduleId": "farmPhotos", "photos": [{"uri": "/api/media/med-f.jpg"}]}],
    )
    assert res.status_code == 200, res.text
    detail = _product().module_detail
    assert detail["schemaVersion"] == 1
    assert [m["id"] for m in detail["modules"]] == ["summary", "farmPhotos"]
    assert "moduleDetail" in client.get(f"/api/products/{PRODUCT}").json()


def test_AC_23_20_hides_sections_and_sets_illustration(client, admin_headers):
    _set(module_detail=MODULES)
    res = _edit(
        client,
        admin_headers,
        hiddenSectionIds=["faq", "updates", "faq"],
        moduleIllustrations=[{"moduleId": "story", "illustrationId": None}],
    )
    # 이미 있는 모듈(story)은 표준 18개가 아니어도 고칠 수 있다
    assert res.status_code == 200, res.text
    res = _edit(
        client,
        admin_headers,
        hiddenSectionIds=["faq", "updates", "faq"],
        moduleIllustrations=[{"moduleId": "hero", "illustrationId": "hand-citrus-small"}],
    )
    assert res.status_code == 200, res.text
    detail = _product().module_detail
    assert detail["hiddenSectionIds"] == ["faq", "updates"]
    hero = next(m for m in detail["modules"] if m["id"] == "hero")
    assert hero["illustrationId"] == "hand-citrus-small"


def test_AC_23_20_rejects_unknown_module_field_section_illustration(client, admin_headers):
    for bad in (
        {"moduleTexts": [{"moduleId": "nope", "fieldKey": "x", "value": "x"}]},
        {"moduleTexts": [{"moduleId": "taste", "fieldKey": "summary", "value": "x"}]},
        {"modulePhotos": [{"moduleId": "nope", "photos": []}]},
        {"hiddenSectionIds": ["nope"]},
        {"moduleIllustrations": [{"moduleId": "hero", "illustrationId": "nope"}]},
        {"clearModuleDetail": True, "hiddenSectionIds": []},
    ):
        res = _edit(client, admin_headers, **bad)
        assert res.status_code == 400, (bad, res.text)
    assert _product().module_detail is None


# ---------------- AC-23-21 농가 프로필 ----------------


def test_AC_23_21_edits_farm_profile_with_audit_and_notice(client, admin_headers):
    before = _farm()
    page = {
        "blocks": [{"id": "f1", "type": "text", "title": "우리 농장", "body": "효돈에서 3대째"}]
    }
    res = _profile(
        client,
        admin_headers,
        name="강씨네 효돈 감귤밭",
        intro="물을 아껴 키워요",
        photo="/api/media/med-farm.jpg",
        detailContent=page,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert set(body["changed"]) == {"name", "intro", "photo", "detail_content"}
    assert body["notified"] is True
    after = _farm()
    assert after.name == "강씨네 효돈 감귤밭" and after.photo == "/api/media/med-farm.jpg"
    assert after.detail_content["blocks"][0]["title"] == "우리 농장"
    # 계좌·승인 상태는 그대로
    assert (after.account_number, after.approval_status) == (
        before.account_number,
        before.approval_status,
    )
    assert any("농가 프로필을 다듬었어요" in t for t in _support_texts(client, admin_headers))
    with get_sessionmaker()() as db:
        event = db.scalars(
            select(ManagerEvent).where(ManagerEvent.event_type == "farm.profile_edit")
        ).one()
        assert event.actor_id == "u-admin" and event.target_id == "f-kang"
    assert client.get("/api/farms/f-kang").json()["name"] == "강씨네 효돈 감귤밭"


def test_AC_23_21_rejects_bad_values_unknown_fields_and_missing_farm(client, admin_headers):
    for bad in (
        {"name": "  "},
        {"region": ""},
        {"photo": "data:image/png;base64,AAAA"},
        {"reason": " "},
        {"detailContent": {"blocks": [{"id": "x", "type": "text", "title": "", "body": ""}]}},
    ):
        res = _profile(client, admin_headers, **bad)
        assert res.status_code == 400, (bad, res.text)
    account = _farm().account_number
    res = _profile(client, admin_headers, accountNumber="123-456-789", intro="소개만 바뀜")
    assert res.status_code == 200, res.text
    assert _farm().account_number == account
    assert (
        _profile(client, admin_headers, "/admin/farms/nope/profile", intro="x").status_code == 404
    )


def test_AC_23_21_no_change_and_pending_farm_skip_notice(client, admin_headers, login):
    notices = len(_support_texts(client, admin_headers))
    res = _profile(client, admin_headers, name=_farm().name)
    assert res.status_code == 200 and res.json() == {
        "farmId": "f-kang",
        "changed": [],
        "notified": False,
    }
    assert len(_support_texts(client, admin_headers)) == notices
    res = _profile(client, admin_headers, "/admin/farms/f-wimi/profile", intro="승인 전 농가")
    assert res.status_code == 200, res.text
    assert res.json()["notified"] is False
    assert (
        client.patch(
            FARM_URL, headers=login("u-kang") | _key(), json={"reason": REASON, "intro": "x"}
        ).status_code
        == 403
    )
