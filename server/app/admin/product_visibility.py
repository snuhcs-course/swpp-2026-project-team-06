"""상품 승인·기존 주문과 독립된 운영자 공개 제어(AC-23-13~15)."""

from pydantic import Field, StrictBool, StrictInt, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.admin.models import ManagerEvent
from app.admin.service import run_manager_action
from app.catalog.models import Product
from app.core.clock import now
from app.core.errors import conflict, not_found
from app.core.schemas import CamelModel


class VisibilityInput(CamelModel):
    is_hidden: StrictBool
    version: StrictInt = Field(ge=1)
    reason: str = Field(min_length=1, max_length=500)

    @field_validator("reason")
    @classmethod
    def meaningful_reason(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("변경 사유를 적어 주세요.")
        return value.strip()


class VisibilityView(CamelModel):
    product_id: str
    is_hidden: bool
    version: int


def set_visibility(
    db: Session, admin_id: str, product_id: str, body: VisibilityInput, key: str | None
):
    def run(_: str) -> VisibilityView:
        product = db.scalar(
            select(Product)
            .where(Product.id == product_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if product is None:
            raise not_found("상품을 찾을 수 없어요.")
        if product.version != body.version:
            raise conflict("VERSION_MISMATCH", "상품이 변경됐어요. 새로고침 후 다시 확인해 주세요.")
        if product.is_hidden != body.is_hidden:
            product.is_hidden = body.is_hidden
            product.version += 1
            product.updated_at = now()
        return VisibilityView(
            product_id=product.id, is_hidden=product.is_hidden, version=product.version
        )

    return run_manager_action(
        db,
        actor_id=admin_id,
        action="product.hide" if body.is_hidden else "product.restore",
        target_type="product",
        target_id=product_id,
        scope=f"product-visibility:{product_id}",
        key=key,
        body=body.model_dump(by_alias=True),
        run=run,
    )


# ---------------- 숨김 사유 읽기 (DEV-601, AC-23-27·30) ----------------
# 사유는 상품 행에 없고 감사 기록의 원 요청 본문에만 저장된다(AC-23-14). 읽는 경로는 정해 둔 곳뿐:
# 생산자 상품 카드(AC-23-25)와 관리자 농가 상세·이력(AC-23-27·30).
DONE = ("SUCCEEDED", "RECOVERED")


def audit_reason(event: ManagerEvent) -> str | None:
    """감사 원 요청 본문의 사유(앞뒤 공백 제거). 재시도로 복구돼 본문이 지워졌으면 None."""
    body = event.original_body
    reason = body.get("reason") if isinstance(body, dict) else None
    return reason.strip() if isinstance(reason, str) and reason.strip() else None


def latest_hides(db: Session, product_ids: list[str]) -> dict[str, ManagerEvent]:
    """상품마다 가장 최근에 성공한 숨기기 감사(한 번 조회).

    '가장 최근'은 숨긴 뒤 상품 버전(감사 결과 `version`)이 큰 것, 같으면 늦게 만든 것, 그다음 ID다.
    생산자 카드의 숨김 사유(catalog `operator_hidden_reasons`, AC-23-25)와 같은 규칙이다. 사유는
    그 함수로 읽고, 여기서는 관리자 상세에 필요한 숨긴 시각·운영자를 준다.
    """
    if not product_ids:
        return {}
    latest: dict[str, tuple[tuple, ManagerEvent]] = {}
    for event in db.scalars(
        select(ManagerEvent).where(
            ManagerEvent.event_type == "product.hide",
            ManagerEvent.target_type == "product",
            ManagerEvent.target_id.in_(product_ids),
            ManagerEvent.status.in_(DONE),
        )
    ):
        version = event.result.get("version") if isinstance(event.result, dict) else None
        order = (version if isinstance(version, int) else 0, event.created_at, event.id)
        if event.target_id not in latest or latest[event.target_id][0] < order:
            latest[event.target_id] = (order, event)
    return {pid: found for pid, (_, found) in latest.items()}
