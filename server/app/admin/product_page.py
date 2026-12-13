"""운영자 상품 페이지 수정(AC-23-16~18, DEV-592; AC-23-19·20, DEV-593).

생산자 동의를 받은 뒤 운영자가 상품명·설명·판매페이지·사진·품종·등급·예상 당도·상품정보 표시·
농가 한마디를 고친다. 측정 당도는 생산자만 적고, 운영자는 `clearBrix`로 당도 표시를 지울 수만
있다. 검증은 생산자 수정과 같은 스키마를 쓰고, 가격·옵션·단계·배송·상태·물량은 받지 않는다.
생산자의 composer 비공개 초안은 바꾸지 않는다.
"""

import hashlib
from copy import deepcopy

from pydantic import Field, StrictBool, StrictInt, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.admin.service import run_manager_action
from app.catalog import service as catalog
from app.catalog.models import Product
from app.catalog.schemas import ProductInfo, ProductPhotos
from app.core.clock import now
from app.core.detail import DetailContent, valid_media_uri
from app.core.errors import conflict, invalid, not_found
from app.core.schemas import CamelModel
from app.source_analysis.schemas import ILLUSTRATIONS, MODULE_FIELDS, SectionId

MODULE_TEXT_MAX = 3000
NOTICE = (
    "farmclub 운영팀이 '{name}' 판매페이지를 다듬었어요. 바뀐 내용은 상품 목록에서 확인할 수 "
    "있어요. 고치고 싶은 곳이 있으면 이 대화방으로 알려 주세요."
)


class ModuleTextInput(CamelModel):
    module_id: str = Field(min_length=1, max_length=100)
    field_key: str = Field(min_length=1, max_length=100)
    value: str = Field(max_length=MODULE_TEXT_MAX)


class ModulePhoto(CamelModel):
    uri: str
    alt: str = Field(default="", max_length=200)

    _uri = field_validator("uri")(valid_media_uri)


class ModulePhotosInput(CamelModel):
    module_id: str = Field(min_length=1, max_length=100)
    photos: list[ModulePhoto] = Field(max_length=10)


class ModuleIllustrationInput(CamelModel):
    module_id: str = Field(min_length=1, max_length=100)
    illustration_id: str | None = None


INFO_LABELS = {
    "origin": "원산지",
    "producer": "생산자",
    "size": "크기",
    "packedAt": "포장일",
    "storage": "보관 방법",
    "contact": "상담 안내",
}


class PageEditInput(CamelModel):
    version: StrictInt = Field(ge=1)
    reason: str = Field(min_length=1, max_length=500)
    name: str | None = Field(default=None, max_length=200)
    description: str | None = None
    detail_content: DetailContent | None = None
    photos: ProductPhotos | None = None
    module_texts: list[ModuleTextInput] | None = Field(default=None, max_length=200)
    module_photos: list[ModulePhotosInput] | None = Field(default=None, max_length=30)
    module_illustrations: list[ModuleIllustrationInput] | None = Field(default=None, max_length=30)
    hidden_section_ids: list[SectionId] | None = Field(default=None, max_length=9)
    clear_module_detail: StrictBool = False
    variety: str | None = Field(default=None, max_length=100)
    grade: str | None = Field(default=None, max_length=20)
    expected_brix: float | None = Field(
        default=None, ge=0, le=100, allow_inf_nan=False, strict=True
    )
    info: ProductInfo | None = None
    farmer_note: str | None = Field(default=None, max_length=2000)
    clear_brix: StrictBool = False

    @field_validator("reason")
    @classmethod
    def meaningful_reason(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("변경 사유를 적어 주세요.")
        return value.strip()

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str | None) -> str | None:
        if value is not None and not value.strip():
            raise ValueError("상품명을 적어 주세요")
        return value


class PageEditResult(CamelModel):
    product_id: str
    version: int
    changed: list[str]
    change_id: str | None
    notified: bool
    producer_draft_pending: bool


def _summary(value) -> str | None:
    if value is None:
        return None
    if isinstance(value, list):
        return f"{len(value)}장"
    return f"{len(value)}자"


def _module(detail: dict, module_id: str, where: str) -> dict:
    """모듈을 찾고, 없으면 알려진 18개 모듈만 표준 순서 자리에 새로 만든다(DEV-593)."""
    modules = detail.setdefault("modules", [])
    found = next((m for m in modules if m.get("id") == module_id), None)
    if found is not None:  # 이미 있는 모듈은 그대로 고친다
        return found
    if module_id not in MODULE_FIELDS:
        raise invalid({where: f"없는 모듈이에요: {module_id}"})
    new = {"id": module_id, "texts": [], "photos": [], "illustrationId": None}
    # 표준 순서에서 이 모듈보다 뒤에 오는 첫 모듈 앞에 넣는다. 모르는 모듈이 섞여 있으면 맨 뒤
    rank = {m: i for i, m in enumerate(MODULE_FIELDS)}
    at = next(
        (i for i, m in enumerate(modules) if rank.get(m.get("id"), -1) > rank[module_id]),
        len(modules),
    )
    modules.insert(at, new)
    return new


def _module_detail(product: Product, body: PageEditInput) -> dict | None:
    """모듈 페이지 수정. 기존 구조(design 등)는 두고, 알려진 모듈·필드만 더한다."""
    edits = body.module_texts or body.module_photos or body.module_illustrations
    if body.clear_module_detail:
        if edits or body.hidden_section_ids is not None:
            raise invalid({"clearModuleDetail": "모듈 페이지를 지우면서 고칠 수는 없어요"})
        return None
    detail = deepcopy(product.module_detail)
    if not edits and body.hidden_section_ids is None:
        return detail
    if not detail:
        detail = {"schemaVersion": 1, "modules": []}
    for t in body.module_texts or []:
        module = _module(detail, t.module_id, "moduleTexts")
        texts = module.setdefault("texts", [])
        entry = next((x for x in texts if x.get("fieldKey") == t.field_key), None)
        if entry is None and t.field_key not in MODULE_FIELDS.get(t.module_id, []):
            raise invalid({"moduleTexts": f"없는 문구예요: {t.module_id}/{t.field_key}"})
        if entry is None:
            texts.append({"fieldKey": t.field_key, "value": t.value})
        else:
            entry["value"] = t.value
    for p in body.module_photos or []:
        _module(detail, p.module_id, "modulePhotos")["photos"] = [
            ph.model_dump() for ph in p.photos
        ]
    for il in body.module_illustrations or []:
        if il.illustration_id is not None and il.illustration_id not in ILLUSTRATIONS:
            raise invalid({"moduleIllustrations": f"없는 그림이에요: {il.illustration_id}"})
        _module(detail, il.module_id, "moduleIllustrations")["illustrationId"] = il.illustration_id
    if body.hidden_section_ids is not None:
        detail["hiddenSectionIds"] = list(dict.fromkeys(body.hidden_section_ids))
    return detail


def _notify(db: Session, farm_id: str, name: str) -> bool:
    from app.farms import service as farms
    from app.messaging import support

    farm = farms.get_farm(db, farm_id)
    if farm is None or farm.approval_status not in support.SUPPORT_STATUSES:
        return False
    support.farm_support_thread(db, farm, lock=True)
    support.operator_send(db, farm_id, NOTICE.format(name=name))
    return True


def _producer_draft_pending(db: Session, product_id: str) -> bool:
    from app.source_analysis.models import ProductWorkspace

    draft = db.scalar(
        select(ProductWorkspace.product_draft).where(ProductWorkspace.product_id == product_id)
    )
    return draft is not None


def edit_page(db: Session, admin_id: str, product_id: str, body: PageEditInput, key: str | None):
    def run(_: str) -> PageEditResult:
        item = catalog.load_product(db, product_id, for_update=True)
        if item is None:
            raise not_found("상품을 찾을 수 없어요.")
        p = item.product
        if p.version != body.version:
            raise conflict("VERSION_MISMATCH", "상품이 변경됐어요. 새로고침 후 다시 확인해 주세요.")
        if p.status == "CLOSED":
            raise conflict("INVALID_TRANSITION", "판매 종료 상품은 고칠 수 없어요.")

        from app.catalog import publication_information as publication

        information_before = publication.snapshot(item, db)
        sent = body.model_fields_set
        after: dict = {}
        if "name" in sent and body.name is not None:
            after["name"] = body.name.strip()
        if "description" in sent and body.description is not None:
            after["description"] = body.description
        if "photos" in sent and body.photos is not None:
            after["photos"] = list(body.photos)
        if "detail_content" in sent and body.detail_content is not None:
            after["detail_content"] = body.detail_content.model_dump(by_alias=True)
        for field in ("variety", "grade", "farmer_note"):
            value = getattr(body, field)
            if field in sent and value is not None:
                after[field] = value.strip()
        if body.clear_brix:
            if "expected_brix" in sent:
                raise invalid({"clearBrix": "당도를 지우면서 예상 당도를 적을 수는 없어요"})
            after |= {"expected_brix": None, "measured_brix": None, "measured_brix_at": None}
        elif "expected_brix" in sent:
            after["expected_brix"] = body.expected_brix
        if "info" in sent and body.info is not None:
            given = body.info.model_dump(by_alias=True, exclude_unset=True)
            after["info"] = {**(p.info or {}), **given}
        module = _module_detail(p, body)
        if module != p.module_detail:
            after["module_detail"] = module

        labels = {
            "name": "상품명",
            "description": "설명",
            "photos": "사진",
            "variety": "품종",
            "grade": "등급",
            "expected_brix": "예상 당도",
            "measured_brix": "측정 당도",
            "farmer_note": "농가 한마디",
        }
        changes: list[dict] = []
        page_changed = False
        changed: list[str] = []
        for field, value in after.items():
            before = getattr(p, field)
            if before == value:
                continue
            if field == "measured_brix_at":  # 측정 당도와 함께 지우는 시각, 따로 기록하지 않는다
                setattr(p, field, value)
                continue
            changed.append(field)
            if field == "info":
                for k, label in INFO_LABELS.items():
                    if (before or {}).get(k) != value.get(k):
                        changes.append(
                            {
                                "field": f"info.{k}",
                                "label": label,
                                "before": (before or {}).get(k),
                                "after": value.get(k),
                            }
                        )
            elif field in labels:
                entry = {"field": field, "label": labels[field]}
                if field in ("name", "variety", "grade", "expected_brix", "measured_brix"):
                    entry |= {
                        "before": None if before is None else str(before),
                        "after": None if value is None else str(value),
                    }
                else:
                    entry |= {"before": _summary(before), "after": _summary(value)}
                    if field == "photos" and before[:1] != value[:1]:
                        entry["after"] += " · 대표사진 바뀜"
                changes.append(entry)
            else:
                page_changed = True
            setattr(p, field, value)
        if page_changed:
            changes.append({"field": "page", "label": "판매페이지", "before": None, "after": None})

        change_id, notified = None, False
        if changed:
            if p.status in ("PUBLISHED", "PENDING_APPROVAL"):
                db.flush()
                catalog.check_listed(db, p, before=information_before)
            p.version += 1
            p.updated_at = now()
            db.flush()
            change_id = catalog.record_change(
                db,
                p,
                admin_id,
                changes,
                page_changed=page_changed,
                delivery_window_proposed=False,
                reserved_count=0,
            ).id
            notified = _notify(db, p.farm_id, p.name)
        return PageEditResult(
            product_id=p.id,
            version=p.version,
            changed=changed,
            change_id=change_id,
            notified=notified,
            producer_draft_pending=_producer_draft_pending(db, p.id),
        )

    return run_manager_action(
        db,
        actor_id=admin_id,
        action="product.page_edit",
        target_type="product",
        target_id=product_id,
        scope=f"product-page:{product_id}",
        key=key,
        body=body.model_dump(by_alias=True, exclude_unset=True),
        run=run,
    )


def upload_media(db: Session, admin_id: str, farm_id: str, data: bytes, declared: str | None, key):
    """농가 공개 사진 업로드(AC-23-18). 생산자 업로드와 같은 검사·저장을 쓴다."""
    from app.farms import service as farms
    from app.media import service as media
    from app.media.schemas import MediaView

    def run(_: str) -> MediaView:
        farm = farms.get_farm(db, farm_id)
        if farm is None:
            raise not_found("농가를 찾을 수 없어요.")
        row = media.save(db, farm, data, declared)
        return MediaView(
            url=media.url_of(row), kind=row.kind, mime_type=row.mime_type, size=row.size
        )

    return run_manager_action(
        db,
        actor_id=admin_id,
        action="media.upload",
        target_type="farm",
        target_id=farm_id,
        scope=f"admin-media:{farm_id}",
        key=key,
        body={"size": len(data), "sha256": hashlib.sha256(data).hexdigest()},
        run=run,
    )
