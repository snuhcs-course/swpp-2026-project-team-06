"""DEV-592 운영자 상품 페이지 수정·사진 업로드(AC-23-16~18)."""

import uuid

import pytest
from sqlalchemy import select

from app.admin.models import ManagerEvent
from app.catalog.models import Product, ProductChangeEvent
from app.core.config import get_settings
from app.core.db import get_sessionmaker
from app.media.models import PublicMedia
from tests.test_settings_inquiries import jpeg_with_exif, png

PRODUCT = "p-house"
URL = f"/admin/products/{PRODUCT}/page"
REASON = "생산자에게 카카오톡으로 동의 받음"
MODULES = {
    "schemaVersion": 1,
    "modules": [
        {
            "id": "story",
            "texts": [
                {"fieldKey": "title", "value": "옛 제목"},
                {"fieldKey": "body", "value": "옛"},
            ],
            "photos": [{"uri": "/api/media/med-old.jpg", "alt": "옛 사진"}],
            "illustrationId": None,
        }
    ],
    "design": {"theme": "keep"},
}


@pytest.fixture(autouse=True)
def storage(monkeypatch, tmp_path):
    settings = get_settings()
    monkeypatch.setattr(settings, "source_storage", "local")
    monkeypatch.setattr(settings, "source_storage_dir", str(tmp_path))
    return tmp_path


def _key():
    return {"Idempotency-Key": str(uuid.uuid4())}


def _product() -> Product:
    with get_sessionmaker()() as db:
        p = db.get(Product, PRODUCT)
        db.expunge(p)
        return p


def _set(**values):
    with get_sessionmaker()() as db, db.begin():
        p = db.get(Product, PRODUCT)
        for k, v in values.items():
            setattr(p, k, v)


def _edit(client, admin_headers, key=None, **fields):
    body = {"version": _product().version, "reason": REASON, **fields}
    return client.patch(URL, headers=admin_headers | (key or _key()), json=body)


def _support_texts(client, admin_headers):
    page = client.get("/admin/support/f-kang/messages", headers=admin_headers).json()
    return [m["body"] for m in page["items"]]


def test_AC_23_16_edits_text_photos_and_block_page(client, admin_headers):
    before = _product()
    block = {"id": "b1", "type": "text", "title": "황금향", "body": "달고 부드러워요"}
    blocks = {"blocks": [block]}
    uploaded = client.post(
        "/admin/farms/f-kang/media",
        headers=admin_headers | _key(),
        files={"file": ("new.jpg", jpeg_with_exif(), "image/jpeg")},
    )
    assert uploaded.status_code == 200, uploaded.text
    photos = [uploaded.json()["url"], *before.photos]
    res = _edit(
        client,
        admin_headers,
        name="제주 하우스 황금향 5kg",
        description="시설하우스에서 키운 황금향이에요.",
        detailContent=blocks,
        photos=photos,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["version"] == before.version + 1
    assert set(body["changed"]) == {"name", "description", "detail_content", "photos"}
    after = _product()
    assert after.name == "제주 하우스 황금향 5kg"
    assert after.photos == photos
    assert after.detail_content["blocks"][0]["title"] == "황금향"
    # 가격·상태 등은 그대로
    assert after.status == before.status and after.shipping_fee == before.shipping_fee
    detail = client.get(f"/api/products/{PRODUCT}").json()
    assert detail["name"] == "제주 하우스 황금향 5kg"


def test_AC_23_16_rejects_fields_outside_page_and_invalid_values(client, admin_headers):
    version = _product().version
    for extra in (
        {"photos": [f"/api/media/m{i}.jpg" for i in range(11)]},
        {"photos": ["data:image/png;base64,AAAA"]},
        {"name": "   "},
        {"detailContent": {"blocks": [{"id": "x", "type": "text", "title": "", "body": ""}]}},
        {"reason": "  "},
    ):
        res = _edit(client, admin_headers, **extra)
        assert res.status_code == 400, (extra, res.text)
    # 가격·옵션 같은 칸은 받지 않는다(무시되고 바뀌지 않음)
    res = _edit(client, admin_headers, shippingFee=99999, description="새 설명")
    assert res.status_code == 200, res.text
    assert _product().shipping_fee != 99999
    assert _product().version == version + 1


def test_AC_23_16_version_mismatch_missing_closed(client, admin_headers):
    res = client.patch(
        URL, headers=admin_headers | _key(), json={"version": 999, "reason": REASON, "name": "x"}
    )
    assert res.status_code == 409 and res.json()["details"]["reason"] == "VERSION_MISMATCH"
    res = client.patch(
        "/admin/products/nope/page",
        headers=admin_headers | _key(),
        json={"version": 1, "reason": REASON},
    )
    assert res.status_code == 404
    _set(status="CLOSED")
    res = _edit(client, admin_headers, name="x")
    assert res.status_code == 409 and res.json()["details"]["reason"] == "INVALID_TRANSITION"


def test_AC_23_16_requires_admin_and_idempotency_key(client, login):
    body = {"version": _product().version, "reason": REASON, "name": "x"}
    assert client.patch(URL, headers=login("u-kang") | _key(), json=body).status_code == 403
    assert client.patch(URL, json=body).status_code == 401


def test_AC_23_16_module_page_text_and_photos(client, admin_headers):
    _set(module_detail=MODULES)
    res = _edit(
        client,
        admin_headers,
        moduleTexts=[{"moduleId": "story", "fieldKey": "body", "value": "새 본문"}],
        modulePhotos=[{"moduleId": "story", "photos": [{"uri": "/api/media/med-a.jpg"}]}],
    )
    assert res.status_code == 200, res.text
    detail = _product().module_detail
    module = detail["modules"][0]
    assert module["texts"] == [
        {"fieldKey": "title", "value": "옛 제목"},
        {"fieldKey": "body", "value": "새 본문"},
    ]
    assert module["photos"] == [{"uri": "/api/media/med-a.jpg", "alt": ""}]
    assert detail["design"] == {"theme": "keep"}

    for bad in (
        {"moduleTexts": [{"moduleId": "story", "fieldKey": "nope", "value": "x"}]},
        {"moduleTexts": [{"moduleId": "nope", "fieldKey": "body", "value": "x"}]},
        {"modulePhotos": [{"moduleId": "nope", "photos": []}]},
        {"clearModuleDetail": True, "moduleTexts": [bad_text()]},
    ):
        res = _edit(client, admin_headers, **bad)
        assert res.status_code == 400, (bad, res.text)


def bad_text():
    return {"moduleId": "story", "fieldKey": "body", "value": "x"}


def test_AC_23_16_clear_module_page_shows_block_page(client, admin_headers):
    _set(module_detail=MODULES)
    res = _edit(client, admin_headers, clearModuleDetail=True)
    assert res.status_code == 200, res.text
    assert _product().module_detail is None
    assert "moduleDetail" not in client.get(f"/api/products/{PRODUCT}").json()


def test_AC_23_16_module_edit_without_module_page_is_400(client, admin_headers):
    res = _edit(client, admin_headers, moduleTexts=[bad_text()])
    assert res.status_code == 400


def test_AC_23_17_change_history_audit_and_support_notice(client, admin_headers):
    res = _edit(client, admin_headers, description="새 설명입니다")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["notified"] is True and body["changeId"]
    assert body["producerDraftPending"] is False
    changes = client.get(f"/admin/products/{PRODUCT}/changes", headers=admin_headers).json()
    assert changes[0]["eventId"] == body["changeId"]
    assert changes[0]["changes"][0]["label"] == "설명"
    with get_sessionmaker()() as db:
        event = db.scalars(
            select(ManagerEvent).where(ManagerEvent.event_type == "product.page_edit")
        ).one()
        assert event.actor_id == "u-admin" and event.status == "SUCCEEDED"
        change = db.get(ProductChangeEvent, body["changeId"])
        assert change.actor_user_id == "u-admin"
    assert any("판매페이지를 다듬었어요" in t for t in _support_texts(client, admin_headers))


def test_AC_23_17_no_change_keeps_version_and_sends_nothing(client, admin_headers):
    before = _product()
    notices = len(_support_texts(client, admin_headers))
    res = _edit(client, admin_headers, name=before.name, photos=before.photos)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["version"] == before.version and body["changed"] == []
    assert body["changeId"] is None and body["notified"] is False
    assert len(_support_texts(client, admin_headers)) == notices


def test_AC_23_17_same_key_replays_without_second_change(client, admin_headers):
    key = _key()
    first = _edit(client, admin_headers, key=key, description="한 번만")
    version = _product().version
    # 같은 키로 처음 본문을 다시 보내면(재전송) 저장된 응답을 돌려주고 다시 바꾸지 않는다
    body = {"version": version - 1, "reason": REASON, "description": "한 번만"}
    again = client.patch(URL, headers=admin_headers | key, json=body)
    assert first.status_code == again.status_code == 200
    assert again.json() == first.json()
    assert _product().version == version


def test_AC_23_18_admin_uploads_farm_photo(client, admin_headers):
    res = client.post(
        "/admin/farms/f-kang/media",
        headers=admin_headers | _key(),
        files={"file": ("a.jpg", jpeg_with_exif(), "image/jpeg")},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["url"].startswith("/api/media/") and body["kind"] == "image"
    served = client.get(body["url"])
    assert served.status_code == 200 and b"GPS" not in served.content
    media_id = body["url"].removeprefix("/api/media/").rsplit(".", 1)[0]
    with get_sessionmaker()() as db:
        row = db.get(PublicMedia, media_id)
        assert row.farm_id == "f-kang" and row.uploader_id == "u-kang"
        assert db.scalars(
            select(ManagerEvent).where(ManagerEvent.event_type == "media.upload")
        ).one()
    # 업로드한 사진을 상품에 넣는다
    res = _edit(client, admin_headers, photos=[body["url"], *_product().photos])
    assert res.status_code == 200, res.text


def test_AC_23_18_rejects_bad_file_missing_farm_and_non_admin(client, admin_headers, login):
    bad = client.post(
        "/admin/farms/f-kang/media",
        headers=admin_headers | _key(),
        files={"file": ("a.txt", b"hello", "text/plain")},
    )
    assert bad.status_code == 400
    missing = client.post(
        "/admin/farms/nope/media",
        headers=admin_headers | _key(),
        files={"file": ("a.png", png(), "image/png")},
    )
    assert missing.status_code == 404
    producer = client.post(
        "/admin/farms/f-kang/media",
        headers=login("u-kang") | _key(),
        files={"file": ("a.png", png(), "image/png")},
    )
    assert producer.status_code == 403
