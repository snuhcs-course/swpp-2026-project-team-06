"""Approved product-information v1: one publication fence, no content inference."""

import hashlib
import json
import math
import re
from copy import deepcopy
from datetime import date
from urllib.parse import urlparse

from sqlalchemy import select

from app.catalog.models import Product, ProductChangeEvent
from app.core.clock import now, today
from app.core.detail import valid_media_uri
from app.core.errors import invalid
from app.core.ids import new_id

EDITABLE = (
    "categoryCode",
    "categoryOtherLabel",
    "qualitySummary",
    "packagingSummary",
    "measuredBrixOn",
)
LABELS = {
    "name": "상품명",
    "variety": "품종",
    "origin": "원산지",
    "storage": "보관 방법",
    "expectedBrix": "예상 당도",
    "measuredBrix": "측정 당도",
    "shippingFeeType": "배송비 방식",
    "shippingFee": "배송비",
    "remoteAreaFee": "도서산간 추가 운임",
    "categoryCode": "품목 분류",
    "categoryOtherLabel": "실제 작물명",
    "qualitySummary": "품질·선별 기준",
    "packagingSummary": "포장 구성",
    "measuredBrixOn": "실제 측정일",
}
ROW_IDS = {
    "name": "PI-01",
    "publicationInformation.categoryCode": "PI-02",
    "publicationInformation.categoryOtherLabel": "PI-02",
    "variety": "PI-03",
    "info.origin": "PI-05",
    "options": "PI-06",
    "shippingFee": "PI-10",
    "remoteAreaFee": "PI-11",
    "publicationInformation.qualitySummary": "PI-14",
    "publicationInformation.packagingSummary": "PI-16",
    "info.storage": "PI-17",
    "expectedBrix": "PI-18",
    "measuredBrix": "PI-18",
    "publicationInformation.measuredBrixOn": "PI-19",
    "photos": "PI-20",
    "publicationInformation.confirm": "CONFIRM",
}
PLACEHOLDERS = {"", "-", "미정", "해당없음", "모름", "n/a", "tbd"}


def real_text(value, maximum=None):
    text = str(value or "").strip()
    return "".join(text.split()).lower() not in PLACEHOLDERS and (
        maximum is None or len(text) <= maximum
    )


def facts(p):
    info = p.publication_information or {}
    return {
        **{key: info.get(key) for key in EDITABLE},
        "name": p.name,
        "variety": p.variety,
        "origin": (p.info or {}).get("origin"),
        "storage": (p.info or {}).get("storage"),
        "expectedBrix": p.expected_brix,
        "measuredBrix": p.measured_brix,
        "shippingFeeType": p.shipping_fee_type,
        "shippingFee": p.shipping_fee,
        "remoteAreaFee": p.remote_area_fee,
    }


def fingerprint(p):
    return hashlib.sha256(
        json.dumps(
            facts(p), sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False
        ).encode()
    ).hexdigest()


def confirmed(p):
    info = p.publication_information or {}
    try:
        return info.get("confirmation", {}).get("hash") == fingerprint(p)
    except (TypeError, ValueError):
        return False


def view(p):
    info = p.publication_information or {}
    return {
        **{key: info.get(key) for key in EDITABLE},
        "requiresV1": info.get("policyVersion", 0) >= 1,
        "contractVersion": info.get("verifiedVersion", 0),
        "confirmed": confirmed(p),
    }


def snapshot(item, db):
    return {
        "facts": deepcopy(facts(item.product)),
        "confirmed": confirmed(item.product),
        "errors": errors(item, db),
        "information": deepcopy(item.product.publication_information or {}),
    }


def save(p, patch, actor_id, db):
    if patch is None:
        return
    previous = deepcopy(p.publication_information or {})
    info = deepcopy(previous)
    data = patch.model_dump(mode="json", by_alias=True, exclude_unset=True)
    for key in EDITABLE:
        if key in data:
            info[key] = data[key]
    p.publication_information = info
    if "confirm" in data and not data["confirm"]:
        info.pop("confirmation", None)
        p.publication_information = deepcopy(info)
    if data.get("confirm"):
        if not actor_id:
            raise invalid(
                {"publicationInformation.confirm": "정보를 확인한 생산자로 로그인해 주세요."}
            )
        payload = facts(p)
        old = previous.get("confirmation", {}).get("facts", {})
        at = now()
        try:
            digest = fingerprint(p)
        except (ValueError, TypeError):
            raise invalid(
                {"measuredBrix": "당도를 0~100 사이의 실제 숫자로 확인해 주세요."}
            ) from None
        info["confirmation"] = {
            "hash": digest,
            "actorId": actor_id,
            "at": at.isoformat(),
            "baseProductVersion": p.version,
            "facts": payload,
            # New facts in this form are explicitly entered/confirmed, never inferred from AI.
            "source": "PRODUCER_CONFIRMATION",
        }
        p.publication_information = deepcopy(info)
        db.add(
            ProductChangeEvent(
                id=new_id("product-change"),
                product_id=p.id,
                actor_user_id=actor_id,
                product_status=p.status,
                page_changed=False,
                delivery_window_proposed=False,
                reserved_count=0,
                created_at=at,
                changes=[
                    {
                        "field": f"publicationInformation.{key}",
                        "label": LABELS.get(key, key),
                        "before": None if old.get(key) is None else str(old[key]),
                        "after": None if value is None else str(value),
                    }
                    for key, value in payload.items()
                    if old.get(key) != value
                ]
                + [
                    {
                        "field": "publicationInformation.confirm",
                        "label": "상품 사실 확인",
                        "before": None,
                        "after": f"v1 · 수정 기준 버전 {p.version}",
                    }
                ],
            )
        )


def preserve_confirmed_facts_for_fee_edit(p, before, actor_id, db):
    """An explicit producer fee edit confirms that fee, never other changed facts."""
    from app.catalog.schemas import PublicationInformationInput

    old = before["facts"]
    current = facts(p)
    fee_keys = {"shippingFeeType", "shippingFee", "remoteAreaFee"}
    if (
        before["confirmed"]
        and old != current
        and all(old.get(k) == v for k, v in current.items() if k not in fee_keys)
    ):
        save(p, PublicationInformationInput(confirm=True), actor_id, db)
        p.publication_information = {
            **p.publication_information,
            "confirmation": {
                **p.publication_information["confirmation"],
                "source": "PRODUCER_FEE_UPDATE",
            },
        }


def errors(item, db=None, *, allow_pending_cover=False):
    p = item.product
    info = p.publication_information or {}
    result = {}

    def add(key, message):
        result[key] = message

    for key, value, label, limit in (
        ("name", p.name, "상품명", 200),
        ("variety", p.variety, "품종", 100),
        ("info.origin", (p.info or {}).get("origin"), "원산지", None),
        ("info.storage", (p.info or {}).get("storage"), "보관 방법", 1000),
    ):
        if not real_text(value, limit):
            add(
                key,
                f"{label}을 실제 확인한 내용으로 적어 주세요."
                + (f" ({limit}자 이내)" if limit else ""),
            )
    category = info.get("categoryCode")
    if category not in ("CITRUS", "SWEET_POTATO", "OTHER"):
        add("publicationInformation.categoryCode", "품목 분류를 선택해 주세요.")
    if category == "OTHER" and not real_text(info.get("categoryOtherLabel"), 100):
        add("publicationInformation.categoryOtherLabel", "실제 작물명을 100자 이내로 적어 주세요.")
    for key in ("qualitySummary", "packagingSummary"):
        if not real_text(info.get(key), 1000):
            add(
                f"publicationInformation.{key}",
                f"{LABELS[key]}을 실제 확인한 내용으로 적어 주세요. (1,000자 이내)",
            )
    for key, value in (("expectedBrix", p.expected_brix), ("measuredBrix", p.measured_brix)):
        if value is not None and (
            isinstance(value, bool) or not math.isfinite(value) or not 0 <= value <= 100
        ):
            add(key, "당도는 0~100 사이의 숫자로 적어 주세요.")
    measured_on = info.get("measuredBrixOn")
    if measured_on is not None or p.measured_brix is not None:
        try:
            valid = (
                bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", measured_on or ""))
                and date.fromisoformat(measured_on or "") <= today()
            )
        except (ValueError, TypeError):
            valid = False
        if not valid:
            add(
                "publicationInformation.measuredBrixOn",
                "오늘까지의 실제 측정일을 적어 주세요. 등록일을 대신 쓰지 마세요.",
            )
    if not item.options or any(
        not real_text(o.label, 50)
        or not math.isfinite(o.weight_kg)
        or not 0.1 <= o.weight_kg <= 100
        or abs(o.weight_kg * 10 - round(o.weight_kg * 10)) > 1e-8
        for o in item.options
    ):
        add("options", "중량은 0.1~100kg, 소수 한 자리로 적고 옵션 이름을 확인해 주세요.")
    if (
        (p.shipping_fee_type == "FREE" and p.shipping_fee != 0)
        or (
            p.shipping_fee_type == "SEPARATE"
            and (type(p.shipping_fee) is not int or p.shipping_fee <= 0)
        )
        or p.shipping_fee_type not in ("FREE", "SEPARATE")
    ):
        add("shippingFee", "무료 배송은 0원, 별도 배송비는 확인한 양의 정수 금액을 적어 주세요.")
    if type(p.remote_area_fee) is not int or p.remote_area_fee < 0:
        add("remoteAreaFee", "도서산간 추가 운임을 확인해 주세요. 추가금이 없으면 0원이에요.")
    if (not p.photos and not allow_pending_cover) or len(p.photos) > 10:
        add("photos", "대표 상품사진을 한 장 이상 넣어 주세요. 사진은 10장까지예요.")
    else:
        for uri in p.photos:
            try:
                valid_media_uri(uri)
            except (TypeError, ValueError):
                add("photos", "유효한 상품사진을 다시 올려 주세요.")
                continue
            path = urlparse(uri).path
            if db is not None and path.startswith("/api/source-media/"):
                from app.source_analysis.models import PublicPhoto

                photo = db.get(PublicPhoto, path.removeprefix("/api/source-media/"))
                if photo is None or photo.product_id != p.id:
                    add("photos", "이 상품의 사진을 사용해 주세요.")
            if db is not None and path.startswith("/api/media/"):
                from app.media.models import PublicMedia

                media = db.get(
                    PublicMedia, path.removeprefix("/api/media/").split("/")[0].rsplit(".", 1)[0]
                )
                if media is None or media.farm_id != p.farm_id or media.kind != "image":
                    add("photos", "이 농가의 상품사진을 사용해 주세요.")
    if not confirmed(p):
        add(
            "publicationInformation.confirm",
            "현재 상품 사실을 직접 확인한 뒤 확인란을 선택해 주세요.",
        )
    return result


def validate(item, db, *, before=None, initial=False, allow_pending_cover=False):
    p = item.product
    info = p.publication_information or {}
    current = errors(item, db, allow_pending_cover=allow_pending_cover)
    strict = initial or info.get("policyVersion", 0) >= 1 or info.get("verifiedVersion", 0) >= 1
    if before is not None:
        changed_category = before["facts"].get("categoryCode") != info.get("categoryCode")
        # An explicit new confirmation is the v1 remediation completion action.
        newly_confirmed = before["information"].get("confirmation") != info.get("confirmation")
        strict = strict or changed_category or newly_confirmed
    if not strict:
        baseline = before["errors"] if before is not None else current
        failures = {key: value for key, value in current.items() if key not in baseline}
        if before is not None:
            key = "publicationInformation.measuredBrixOn"
            changed_measurement = before["facts"].get("measuredBrix") != p.measured_brix
            changed_date = (
                before["facts"].get("measuredBrixOn") != info.get("measuredBrixOn")
                and info.get("measuredBrixOn") is not None
            )
            if key in current and (changed_measurement or changed_date):
                failures[key] = current[key]
    else:
        failures = current
    if failures:
        raise invalid(failures)
    if not current:
        p.publication_information = {**info, "verifiedVersion": 1, "policyVersion": 1}


def remediation_report(db):
    """Read only: identifiers and missing row IDs, never product or producer input values."""
    from app.catalog.service import load_products, missing_fields

    rows = db.scalars(
        select(Product)
        .where(Product.status.in_(("PUBLISHED", "PENDING_APPROVAL")))
        .order_by(Product.id)
    ).all()
    old_rows = {
        "상품명": "PI-01",
        "품종": "PI-03",
        "원산지": "PI-05",
        "보관 방법": "PI-17",
        "중량 옵션": "PI-06",
        "받는 시기": "PI-12",
        "최대 지연 기한": "PI-13",
        "단계 가격": "PI-08",
    }
    return [
        {
            "productId": item.product.id,
            "status": item.product.status,
            "contractVersion": view(item.product)["contractVersion"],
            "confirmed": confirmed(item.product),
            "categoryCode": (item.product.publication_information or {}).get("categoryCode"),
            "fieldPresence": {
                key: bool((item.product.publication_information or {}).get(key)) for key in EDITABLE
            },
            "confirmationSource": (item.product.publication_information or {})
            .get("confirmation", {})
            .get("source"),
            "confirmedAt": (item.product.publication_information or {})
            .get("confirmation", {})
            .get("at"),
            "missingRowIds": sorted(
                {ROW_IDS.get(key, key) for key in errors(item, db)}
                | {old_rows[key] for key in missing_fields(item)}
            ),
        }
        for item in load_products(db, rows)
    ]


if __name__ == "__main__":
    from sqlalchemy import text

    from app.core.db import get_sessionmaker

    with get_sessionmaker()() as session:
        session.execute(text("SET TRANSACTION READ ONLY"))
        print(json.dumps(remediation_report(session), ensure_ascii=False, indent=2))
