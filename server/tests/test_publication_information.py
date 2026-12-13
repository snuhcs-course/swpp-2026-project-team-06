"""FB-06 / AC-04-10~15: publication information, atomicity and gradual legacy remediation."""

import json
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

import pytest
from sqlalchemy import select

from app.catalog import publication_information as publication
from app.catalog.models import CapacityRequest, Product, ProductChangeEvent
from app.core.db import get_sessionmaker
from tests.publication_fixtures import FACTS
from tests.test_source_analysis import source_settings  # noqa: F401


def key(h):
    return {**h, "Idempotency-Key": str(uuid4())}


def mine(client, h, pid):
    return client.get(f"/api/products/mine/{pid}", headers=h).json()


def patch(client, h, pid, **fields):
    return client.patch(
        f"/api/products/{pid}",
        headers=key(h),
        json={"version": mine(client, h, pid)["version"], **fields},
    )


def ready(client, login, *, info=True, category="CITRUS", other=None):
    h = login("u-kang")
    p = client.post("/api/products", headers=h, json={}).json()
    pid = p["productId"]
    r = patch(
        client,
        h,
        pid,
        name="명시적인 시험 상품",
        variety="시험 품종",
        info={"origin": "시험 산지", "storage": "통풍되는 시험 보관 안내"},
        options=[{"optionId": "opt-5", "label": "5kg", "weightKg": 5}],
        photos=["/photos/house"],
        shippingFeeType="FREE",
        shippingFee=0,
        remoteAreaFee=0,
        deliveryWindow={"start": "2026-11-01", "end": "2026-11-03"},
        maxDelayUntil="2026-11-10",
    )
    assert r.status_code == 200, r.text
    r = client.put(
        f"/api/products/{pid}/stages",
        headers=key(h),
        json={
            "version": r.json()["version"],
            "stages": [
                {
                    "startsAt": "2026-10-08",
                    "endsAt": "2026-10-20",
                    "options": {"opt-5": {"price": 10000, "quantity": 10}},
                }
            ],
        },
    )
    assert r.status_code == 200, r.text
    if info:
        r = patch(
            client,
            h,
            pid,
            publicationInformation={
                **FACTS,
                "categoryCode": category,
                "categoryOtherLabel": other,
                "measuredBrixOn": None,
            },
        )
        assert r.status_code == 200, r.text
    return h, pid


def request(client, h, pid, **overrides):
    return client.post(
        f"/api/products/{pid}/capacity-requests",
        headers=key(h),
        json={
            "version": mine(client, h, pid)["version"],
            "requestedTotalGrams": 100000,
            **overrides,
        },
    )


def publish(client, h, pid, admin_headers):
    r = request(client, h, pid)
    assert r.status_code == 200, r.text
    body = r.json()
    approved = client.post(
        f"/admin/products/{pid}/capacity-requests/{body['requestId']}/approve",
        headers=key(admin_headers),
        json={"version": body["version"]},
    )
    assert approved.status_code == 200, approved.text
    return mine(client, h, pid)


def test_AC_04_10_FB_06_A_incomplete_private_draft_reopens_without_fabricated_facts(client, login):
    h = login("u-kang")
    p = client.post("/api/products", headers=h, json={}).json()
    r = patch(
        client,
        h,
        p["productId"],
        name="",
        photos=[],
        info={"storage": "  "},
        publicationInformation={"qualitySummary": "", "confirm": False},
    )
    assert r.status_code == 200, r.text
    actual = mine(client, h, p["productId"])
    assert actual["name"] == "" and actual["info"]["storage"] == "  " and actual["photos"] == []
    assert actual["publicationInformation"]["categoryCode"] is None
    assert not actual["publicationInformation"]["confirmed"]


def test_AC_04_11_FB_06_B_C_E_missing_new_facts_blocks_direct_request_atomically(client, login):
    h, pid = ready(client, login, info=False)
    before = mine(client, h, pid)
    r = request(client, h, pid)
    assert r.status_code == 400, r.text
    assert {
        "publicationInformation.categoryCode",
        "publicationInformation.qualitySummary",
        "publicationInformation.packagingSummary",
        "publicationInformation.confirm",
    } <= r.json()["details"]["fields"].keys()
    assert mine(client, h, pid) == before
    with get_sessionmaker()() as db:
        assert db.scalar(select(CapacityRequest).where(CapacityRequest.product_id == pid)) is None


@pytest.mark.parametrize(
    ("category", "other", "valid"),
    [
        ("CITRUS", None, True),
        ("SWEET_POTATO", None, True),
        ("OTHER", "시험 감자", True),
        ("OTHER", "", False),
        ("OTHER", "해당 없음", False),
    ],
)
def test_AC_04_12_FB_06_D_crop_conditions_do_not_require_brix(
    client, login, category, other, valid
):
    h, pid = ready(client, login, category=category, other=other)
    r = request(client, h, pid)
    assert r.status_code == (200 if valid else 400), r.text
    if not valid:
        assert "publicationInformation.categoryOtherLabel" in r.json()["details"]["fields"]


@pytest.mark.parametrize(
    ("value", "field"),
    [
        (" ", "qualitySummary"),
        ("미정", "qualitySummary"),
        ("-", "packagingSummary"),
        ("해당 없음", "packagingSummary"),
        ("🌱" * 1000, None),
    ],
)
def test_AC_04_12_FB_06_D_meaningful_text_and_unicode_limit(client, login, value, field):
    h, pid = ready(client, login)
    r = patch(
        client,
        h,
        pid,
        publicationInformation={
            "qualitySummary": value,
            "packagingSummary": value,
            "confirm": True,
        },
    )
    assert r.status_code == 200, r.text
    result = request(client, h, pid)
    assert result.status_code == (200 if field is None else 400), result.text
    if field:
        assert "publicationInformation." + field in result.json()["details"]["fields"]


def test_AC_04_12_FB_06_D_storage_whitespace_is_not_a_fact(client, login):
    h, pid = ready(client, login)
    assert (
        patch(
            client, h, pid, info={"storage": "  "}, publicationInformation={"confirm": True}
        ).status_code
        == 200
    )
    r = request(client, h, pid)
    assert r.status_code == 400 and "보관 방법" in r.json()["details"]["fields"]


@pytest.mark.parametrize("measured_on", [None, "2026-10-08"])
def test_AC_04_12_FB_06_D_new_measurement_needs_real_nonfuture_date(client, login, measured_on):
    h, pid = ready(client, login)
    r = patch(
        client,
        h,
        pid,
        measuredBrix=12.5,
        publicationInformation={
            "measuredBrixOn": measured_on,
            "confirm": True,
        },
    )
    assert r.status_code == 200, r.text
    result = request(client, h, pid)
    assert result.status_code == 400, result.text
    assert "publicationInformation.measuredBrixOn" in result.json()["details"]["fields"]
    actual = mine(client, h, pid)
    assert (
        actual["measuredBrixAt"]
        and actual["publicationInformation"]["measuredBrixOn"] == measured_on
    )


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("measuredBrix", True),
        ("expectedBrix", 101),
        ("measuredBrix", -1),
        ("shippingFee", True),
        ("remoteAreaFee", 1.5),
    ],
)
def test_AC_04_11_FB_06_C_invalid_numbers_do_not_coerce_or_mutate(client, login, field, value):
    h, pid = ready(client, login)
    before = mine(client, h, pid)
    r = patch(client, h, pid, **{field: value})
    assert r.status_code == 400, r.text
    assert mine(client, h, pid) == before


@pytest.mark.parametrize("weight", [0.01, 100.1, 1.01])
def test_AC_04_12_FB_06_D_publication_weight_boundary(client, login, weight):
    h, pid = ready(client, login)
    r = patch(
        client, h, pid, options=[{"optionId": "opt-5", "label": "시험 옵션", "weightKg": weight}]
    )
    assert r.status_code == 200, r.text
    result = request(client, h, pid)
    assert result.status_code == 400 and "options" in result.json()["details"]["fields"]


def test_AC_04_11_FB_06_C_readonly_policy_and_audit_cannot_be_forged(client, login):
    h, pid = ready(client, login)
    before = mine(client, h, pid)
    for field in ("policyVersion", "requiresV1", "contractVersion", "confirmed", "confirmation"):
        r = patch(client, h, pid, publicationInformation={field: 0})
        assert r.status_code == 400, (field, r.text)
    assert mine(client, h, pid) == before


def test_AC_04_11_FB_06_C_E_confirmed_publish_is_idempotent_and_owner_audited(client, login):
    h, pid = ready(client, login)
    body = {"version": mine(client, h, pid)["version"], "requestedTotalGrams": 100000}
    headers = key(h)
    first = client.post(f"/api/products/{pid}/capacity-requests", headers=headers, json=body)
    second = client.post(f"/api/products/{pid}/capacity-requests", headers=headers, json=body)
    assert first.status_code == second.status_code == 200, first.text
    assert first.json() == second.json()
    assert mine(client, h, pid)["publicationInformation"]["contractVersion"] == 1
    with get_sessionmaker()() as db:
        p = db.get(Product, pid)
        assert p.publication_information["confirmation"]["actorId"] == "u-kang"
        assert p.publication_information["confirmation"]["source"] == "PRODUCER_CONFIRMATION"
        assert (
            len(db.scalars(select(CapacityRequest).where(CapacityRequest.product_id == pid)).all())
            == 1
        )
        assert db.scalars(
            select(ProductChangeEvent).where(ProductChangeEvent.product_id == pid)
        ).all()


def test_AC_04_13_FB_06_E_failed_public_update_keeps_name_photos_version_and_facts(
    client, login, admin_headers
):
    h, pid = ready(client, login)
    before = publish(client, h, pid, admin_headers)
    r = patch(
        client,
        h,
        pid,
        name="보존할 입력",
        photos=[],
        publicationInformation={"qualitySummary": "", "confirm": False},
    )
    assert r.status_code == 400, r.text
    assert {"photos", "publicationInformation.qualitySummary"} <= r.json()["details"][
        "fields"
    ].keys()
    assert mine(client, h, pid) == before


def test_AC_04_14_FB_06_F_legacy_edits_keep_gaps_without_mutating_orders_or_brix_dates(
    client, login
):
    from app.orders.models import Order

    h = login("u-kang")
    with get_sessionmaker()() as db:
        orders = [
            (o.id, o.unit_price, o.unit_weight_grams) for o in db.scalars(select(Order)).all()
        ]
    before = mine(client, h, "p-house")
    assert before["publicationInformation"]["contractVersion"] == 0
    r = patch(client, h, "p-house", name="기존 상품 이름 보완")
    assert r.status_code == 200, r.text
    assert r.json()["publicationInformation"]["measuredBrixOn"] is None
    assert r.json()["measuredBrixAt"] == before["measuredBrixAt"]
    with get_sessionmaker()() as db:
        assert [
            (o.id, o.unit_price, o.unit_weight_grams) for o in db.scalars(select(Order)).all()
        ] == orders


def test_AC_04_14_FB_06_F_legacy_new_field_cannot_regress_and_category_requires_complete_v1(
    client, login
):
    h = login("u-kang")
    assert (
        patch(
            client, h, "p-house", publicationInformation={"qualitySummary": "확인한 시험 선별 기준"}
        ).status_code
        == 200
    )
    before = mine(client, h, "p-house")
    r = patch(client, h, "p-house", publicationInformation={"qualitySummary": ""})
    assert (
        r.status_code == 400
        and "publicationInformation.qualitySummary" in r.json()["details"]["fields"]
    )
    assert mine(client, h, "p-house") == before
    r = patch(client, h, "p-house", publicationInformation={"categoryCode": "CITRUS"})
    assert (
        r.status_code == 400
        and "publicationInformation.packagingSummary" in r.json()["details"]["fields"]
    )


def test_AC_04_14_FB_06_F_legacy_changed_measurement_cannot_reuse_registration_timestamp(
    client, login
):
    h = login("u-kang")
    before = mine(client, h, "p-house")
    r = patch(client, h, "p-house", measuredBrix=13.7)
    assert (
        r.status_code == 400
        and "publicationInformation.measuredBrixOn" in r.json()["details"]["fields"]
    )
    assert mine(client, h, "p-house") == before


def test_AC_04_14_FB_06_F_report_is_readonly_and_omits_content(client):
    with get_sessionmaker()() as db:
        before = [
            (p.id, deepcopy(p.publication_information), p.version, p.status)
            for p in db.scalars(select(Product)).all()
        ]
        report = publication.remediation_report(db)
        assert report and any(
            r["productId"] == "p-house" and "PI-02" in r["missingRowIds"] for r in report
        )
        assert all(
            set(r)
            == {
                "productId",
                "status",
                "contractVersion",
                "confirmed",
                "categoryCode",
                "fieldPresence",
                "confirmationSource",
                "confirmedAt",
                "missingRowIds",
            }
            for r in report
        )
        assert not db.dirty and not db.new
        assert [
            (p.id, p.publication_information, p.version, p.status)
            for p in db.scalars(select(Product)).all()
        ] == before


CONTRACT_CASES = json.loads(
    (
        Path(__file__).resolve().parents[2] / "scripts/fixtures/publication-information.json"
    ).read_text()
)


@pytest.mark.parametrize("case", CONTRACT_CASES, ids=lambda case: case["name"])
def test_AC_04_12_FB_06_D_shared_contract_cases(case):
    """The same field paths and Unicode/date/number boundaries as the UI and Mock."""
    info = {
        "categoryCode": "CITRUS",
        "categoryOtherLabel": None,
        "qualitySummary": "시험 선별 기준",
        "packagingSummary": "시험 상자와 완충재",
        "measuredBrixOn": None,
    }
    values = {
        "name": "시험 상품",
        "variety": "시험 품종",
        "info": {"origin": "시험 산지", "storage": "통풍되는 시험 보관"},
        "expected_brix": None,
        "measured_brix": None,
        "shipping_fee_type": "FREE",
        "shipping_fee": 0,
        "remote_area_fee": 0,
        "photos": ["/photos/house"],
        "publication_information": info,
    }
    aliases = {
        "expectedBrix": "expected_brix",
        "measuredBrix": "measured_brix",
        "shippingFeeType": "shipping_fee_type",
        "shippingFee": "shipping_fee",
        "remoteAreaFee": "remote_area_fee",
    }
    options = [{"label": "5kg", "weightKg": 5}]
    for key, value in case["patch"].items():
        if key == "publicationInformation":
            info.update(value)
        elif key == "options":
            options = value
        elif key == "info":
            values["info"].update(value)
        else:
            values[aliases.get(key, key)] = value
    p = SimpleNamespace(**values)
    if case.get("confirmed", True):
        info["confirmation"] = {"hash": publication.fingerprint(p)}
    item = SimpleNamespace(
        product=p,
        options=[SimpleNamespace(label=o["label"], weight_kg=o["weightKg"]) for o in options],
    )
    assert sorted(publication.errors(item)) == sorted(case["errors"])


def test_AC_04_11_FB_06_C_E_combined_public_patch_is_atomic_with_stage_failure(
    client, login, admin_headers
):
    h, pid = ready(client, login)
    before = publish(client, h, pid, admin_headers)
    stages = [
        {
            "stageId": s["stageId"],
            "startsAt": s["startsAt"],
            "endsAt": s["endsAt"],
            "options": {
                k: {"price": 0, "quantity": v["quantity"]} for k, v in s["options"].items()
            },
        }
        for s in before["stages"]
    ]
    r = patch(
        client,
        h,
        pid,
        name="실패하면 남기지 않을 공개 이름",
        stages=stages,
        publicationInformation={"confirm": True},
    )
    assert r.status_code == 400, r.text
    assert mine(client, h, pid) == before


def test_AC_04_11_FB_06_C_explicit_fee_edit_preserves_other_confirmed_facts(
    client, login, admin_headers
):
    h, pid = ready(client, login)
    publish(client, h, pid, admin_headers)
    r = patch(client, h, pid, shippingFeeType="SEPARATE", shippingFee=3000, remoteAreaFee=0)
    assert r.status_code == 200, r.text
    assert r.json()["publicationInformation"]["confirmed"]
    with get_sessionmaker()() as db:
        proof = db.get(Product, pid).publication_information["confirmation"]
        assert proof["source"] == "PRODUCER_FEE_UPDATE"
        assert proof["actorId"] == "u-kang"
    before = mine(client, h, pid)
    bad = patch(client, h, pid, name="새로운 미확인 사실", shippingFee=4000)
    assert (
        bad.status_code == 400
        and "publicationInformation.confirm" in bad.json()["details"]["fields"]
    )
    assert mine(client, h, pid) == before


def test_AC_04_11_FB_06_C_explicit_uncheck_revokes_confirmation(client, login):
    h, pid = ready(client, login)
    r = patch(client, h, pid, publicationInformation={"confirm": False})
    assert r.status_code == 200 and not r.json()["publicationInformation"]["confirmed"]
    result = request(client, h, pid)
    assert (
        result.status_code == 400
        and "publicationInformation.confirm" in result.json()["details"]["fields"]
    )


def test_AC_04_11_FB_06_C_version_and_owner_checks_precede_information(client, login):
    h, pid = ready(client, login, info=False)
    p = mine(client, h, pid)
    stale = request(client, h, pid, version=p["version"] - 1)
    assert stale.status_code == 409 and stale.json()["details"]["reason"] == "STALE_VERSION"
    other_headers = login("u-misook")
    forbidden = client.post(
        f"/api/products/{pid}/capacity-requests",
        headers=key(other_headers),
        json={"version": p["version"], "requestedTotalGrams": 100000},
    )
    assert forbidden.status_code == 403
    from app.farms.models import Farm

    with get_sessionmaker()() as db, db.begin():
        db.get(Farm, "f-wimi").approval_status = "APPROVED"
    other = client.post(
        f"/api/products/{pid}/capacity-requests",
        headers=key(other_headers),
        json={"version": p["version"], "requestedTotalGrams": 100000},
    )
    assert other.status_code == 404
    assert mine(client, h, pid) == p


def test_AC_04_11_FB_06_C_other_farm_media_cannot_be_published(client, login):
    from app.core.clock import now
    from app.media.models import PublicMedia

    h, pid = ready(client, login)
    with get_sessionmaker()() as db, db.begin():
        db.add(
            PublicMedia(
                id="foreign-pi-photo",
                farm_id="f-wimi",
                uploader_id="u-misook",
                kind="image",
                mime_type="image/jpeg",
                ext="jpg",
                size=10,
                storage_key="synthetic-test-only",
                created_at=now(),
            )
        )
    saved = patch(client, h, pid, photos=["/api/media/foreign-pi-photo.jpg"])
    assert saved.status_code == 200, saved.text
    result = request(client, h, pid)
    assert result.status_code == 400 and "photos" in result.json()["details"]["fields"]


def test_AC_04_11_FB_06_C_admin_edits_cannot_silently_invalidate_v1(client, login, admin_headers):
    h, pid = ready(client, login)
    p = publish(client, h, pid, admin_headers)
    r = client.patch(
        f"/admin/products/{pid}/page",
        headers=key(admin_headers),
        json={
            "version": p["version"],
            "name": "다른 확인이 필요한 이름",
            "reason": "시험 동의 기록",
        },
    )
    assert (
        r.status_code == 400 and "publicationInformation.confirm" in r.json()["details"]["fields"]
    )
    assert mine(client, h, pid) == p


def test_AC_04_11_FB_06_C_source_sale_preflights_facts_before_page_application(
    client, login, monkeypatch
):
    from tests.test_source_sale import setup_page, submit

    preview = setup_page(client, login)
    with get_sessionmaker()() as db, db.begin():
        db.get(Product, "p-house").publication_information = {"policyVersion": 1}

    def unexpected(*args, **kwargs):
        pytest.fail("Page/media application ran before required information validation")

    monkeypatch.setattr("app.source_analysis.publish.apply_draft", unexpected)
    result = submit(client, login, preview)
    assert (
        result.status_code == 400
        and "publicationInformation.categoryCode" in result.json()["details"]["fields"]
    )
    with get_sessionmaker()() as db:
        assert db.get(Product, "p-house").status == "DRAFT"
        assert (
            db.scalar(select(CapacityRequest).where(CapacityRequest.product_id == "p-house"))
            is None
        )


def test_AC_04_10_FB_06_A_partial_measurement_date_saves_privately_then_blocks_publication(
    client, login
):
    h, pid = ready(client, login)
    saved = patch(
        client,
        h,
        pid,
        measuredBrix=12.5,
        publicationInformation={
            "measuredBrixOn": "2026-",
            "confirm": True,
        },
    )
    assert saved.status_code == 200, saved.text
    assert mine(client, h, pid)["publicationInformation"]["measuredBrixOn"] == "2026-"
    result = request(client, h, pid)
    assert result.status_code == 400
    assert (
        "실제 측정일" in result.json()["details"]["fields"]["publicationInformation.measuredBrixOn"]
    )


def test_AC_04_11_FB_06_C_raw_weight_bool_cannot_become_one_kg(client, login):
    h, pid = ready(client, login)
    before = mine(client, h, pid)
    result = patch(
        client, h, pid, options=[{"optionId": "opt-5", "label": "시험", "weightKg": True}]
    )
    assert result.status_code == 400
    assert mine(client, h, pid) == before


def test_AC_04_15_FB_06_D_admin_can_review_other_crop_facts_before_approval(
    client, login, admin_headers
):
    h, pid = ready(client, login, category="OTHER", other="시험 감자")
    submitted = request(client, h, pid)
    assert submitted.status_code == 200, submitted.text
    before = mine(client, h, pid)
    response = client.get("/admin/capacity-requests?kind=all", headers=admin_headers)
    assert response.status_code == 200, response.text
    row = next(row for row in response.json() if row["productId"] == pid)
    assert row["publicationInformation"]["categoryCode"] == "OTHER"
    assert row["publicationInformation"]["categoryOtherLabel"] == "시험 감자"
    assert row["publicationInformation"]["qualitySummary"] == FACTS["qualitySummary"]
    assert row["publicationInformation"]["packagingSummary"] == FACTS["packagingSummary"]
    assert row["publicationInformation"]["confirmed"]
    assert row["productInfo"]["storage"] == before["info"]["storage"]
    assert row["productPhotos"] == before["photos"]
    assert row["changesSinceRequest"] == 0
    assert client.get("/admin/capacity-requests?kind=all", headers=h).status_code == 403
    assert client.get(f"/api/products/{pid}").status_code == 404
    assert mine(client, h, pid) == before


def test_AC_04_14_FB_06_F_migration_preserves_rows_and_separates_existing_future_defaults():
    import os
    import subprocess
    import sys

    import psycopg
    from psycopg import sql
    from sqlalchemy import MetaData, Table, create_engine, inspect, literal, text
    from sqlalchemy.engine import make_url
    from sqlalchemy.orm import Session

    from app.core import seed

    base = make_url(os.environ["DATABASE_URL"])
    assert base.host in {"localhost", "127.0.0.1"}, "Disposable local database only"
    name = f"{base.database}_publication_{uuid4().hex[:8]}"
    url = base.set(database=name)
    admin = base.set(drivername="postgresql", database="postgres")
    with psycopg.connect(admin.render_as_string(hide_password=False), autocommit=True) as conn:
        conn.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
    engine = create_engine(url)
    env = os.environ | {"DATABASE_URL": url.render_as_string(hide_password=False)}

    def alembic(*args):
        result = subprocess.run(
            [sys.executable, "-m", "alembic", *args],
            cwd=Path(__file__).resolve().parents[1],
            env=env,
            capture_output=True,
            text=True,
        )
        assert result.returncode == 0, result.stdout + result.stderr

    def snapshot():
        with engine.connect() as conn:
            counts = {
                table: conn.execute(text(f'SELECT count(*) FROM "{table}"')).scalar_one()
                for table in inspect(engine).get_table_names()
                if table != "alembic_version"
            }
            products = (
                conn.execute(
                    text(
                        "SELECT to_jsonb(p) - 'publication_information' FROM products p ORDER BY id"
                    )
                )
                .scalars()
                .all()
            )
            orders = (
                conn.execute(text("SELECT to_jsonb(o) FROM orders o ORDER BY id")).scalars().all()
            )
        return counts, products, orders

    try:
        alembic("upgrade", "head")
        with Session(engine) as db, db.begin():
            seed.seed(db)
        alembic("downgrade", "0045")
        before = snapshot()
        assert "publication_information" not in {
            c["name"] for c in inspect(engine).get_columns("products")
        }
        alembic("upgrade", "head")
        assert snapshot() == before
        with engine.begin() as conn:
            existing = (
                conn.execute(text("SELECT publication_information FROM products ORDER BY id"))
                .scalars()
                .all()
            )
            assert existing and all(info == {"policyVersion": 0} for info in existing)
            table = Table("products", MetaData(), autoload_with=conn)
            columns = [c.name for c in table.c if c.name not in {"id", "publication_information"}]
            conn.execute(
                table.insert().from_select(
                    ["id", *columns],
                    select(literal("migration-future"), *(table.c[c] for c in columns)).where(
                        table.c.id == "p-house"
                    ),
                )
            )
            assert conn.execute(
                text("SELECT publication_information FROM products WHERE id='migration-future'")
            ).scalar_one() == {"policyVersion": 1}
            conn.execute(table.delete().where(table.c.id == "migration-future"))
        assert snapshot() == before
        alembic("check")
        alembic("downgrade", "0045")
        assert snapshot() == before
    finally:
        engine.dispose()
        with psycopg.connect(admin.render_as_string(hide_password=False), autocommit=True) as conn:
            conn.execute(sql.SQL("DROP DATABASE {} WITH (FORCE)").format(sql.Identifier(name)))
