"""관리자 농가 목록·상세(DEV-601, FEAT-23 AC-23-26~28).

관리자 웹 '농가' 메뉴(DEV-600 보드 3·4)가 쓰는 읽기 API다. 모든 상태의 농가를 한 표로 보고,
정지 종류·사유·정지 시각과 '소비자에게 보이나요?'의 답과 막는 이유를 함께 준다.

'소비자에게 보이나요?'는 공개 경로와 같은 조건을 실사용자(테스트 계정 아님) 소비자 기준으로 본다.
- 농가: 승인(`APPROVED`)이고 생산자 계정이 테스트 계정(시드 테스트·운영 검증)이 아님
  (`farms.service.public_farm_clause`, R-29).
- 상품: 판매 중(`PUBLISHED`)이고 운영자 숨김(`is_hidden`)이 아님(`catalog.published_cards`).
로컬 시드 환경은 공개 경로가 테스트 농가를 거르지 않지만(`_seed_demo_env`), 여기서는 운영과 같게
늘 거른다. 쓰기는 없다. 정지 풀기는 `farm_status.lift_suspension`.

목록은 농가 수와 상관없이 쿼리 여섯 번(농가+생산자, 상품 집계, 출하 전 주문 집계, 결정 이력,
숨김·복구 감사, 소식 수)으로 만든다. 소비자 이름·전화·주소와 메시지 본문은 내려 주지 않는다(N-05).
"""

from collections import defaultdict
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app.accounts.models import User
from app.accounts.schemas import KindFilter
from app.accounts.service import account_kind, kind_clause
from app.admin import operator_login
from app.admin.farm_status import (
    HIDE_EVENTS,
    PRE_SHIPMENT_STATUSES,
    HistoryKind,
    Refusal,
    SuspensionKind,
    _unsuspend_refusal,
    suspension_kind,
)
from app.admin.models import ManagerEvent
from app.admin.product_visibility import latest_hides
from app.catalog import service as catalog
from app.catalog.models import Product
from app.catalog.schemas import MyProductCardOption, ProductStatus
from app.core.db import get_db
from app.core.errors import not_found
from app.core.schemas import CamelModel
from app.core.security import Admin
from app.farms.models import Farm, ProducerDecisionHistory
from app.orders.models import Order

router = APIRouter(prefix="/admin/farms", tags=["admin"])
Db = Annotated[Session, Depends(get_db)]

FarmStatusFilter = Literal["ALL", "APPROVED", "SUSPENDED", "PENDING", "REJECTED"]
# 목록 순서: 손볼 것(정지) 먼저, 그다음 승인·확인 중·반려
STATUS_ORDER = {"SUSPENDED": 0, "APPROVED": 1, "PENDING": 2, "REJECTED": 3}
# 상품 순서는 사용자 상세(user_detail)·생산자 앱 목록과 같다
PRODUCT_ORDER = {"REJECTED": 0, "PENDING_APPROVAL": 1, "PUBLISHED": 2, "DRAFT": 3, "CLOSED": 4}

# 소비자에게서 농가를 가리는 이유. 앞의 셋은 농가 페이지 자체가 공개 경로에 없다
FarmBlock = Literal[
    "FARM_SUSPENDED",  # 정지(운영자 정지·테스트 숨김·탈퇴, 종류는 suspensionKind)
    "FARM_NOT_APPROVED",  # 확인 중·반려
    "TEST_ACCOUNT",  # 생산자 계정이 시드 테스트·운영 검증 계정(R-29)
    "NO_PUBLISHED_PRODUCT",  # 판매 중 상품이 없음
    "ALL_PRODUCTS_HIDDEN",  # 판매 중 상품이 있지만 모두 운영자가 숨김
]
# 상품 한 줄을 가리는 이유. 농가 쪽 이유는 그대로 물려받는다
ProductBlock = Literal[
    "FARM_SUSPENDED", "FARM_NOT_APPROVED", "TEST_ACCOUNT", "NOT_PUBLISHED", "HIDDEN"
]
FarmAction = Literal["suspend", "lift", "review"]


class ConsumerVisibility(CamelModel):
    # 농가 페이지와 판매 중 상품이 하나 이상 소비자에게 보인다
    visible: bool
    # 농가 페이지(공개 농가 목록·상세)가 보인다. 판매 중 상품이 없어도 참일 수 있다
    farm_page_visible: bool
    listed_product_count: int
    reasons: list[FarmBlock]


class ProductVisibility(CamelModel):
    visible: bool
    reasons: list[ProductBlock]


class LastChange(CamelModel):
    """농가 상태가 마지막으로 바뀐 일(보드 3 '바뀐 날'). 종류는 /history와 같다."""

    kind: HistoryKind
    at: datetime
    actor_id: str | None


class FarmRow(CamelModel):
    farm_id: str
    name: str
    region: str
    producer_id: str
    producer_name: str
    account_kind: Literal["REAL", "SEED_TEST", "OPS_TESTER"]
    withdrawn: bool
    status: str
    suspension_kind: SuspensionKind | None
    suspend_reason: str | None
    # 지금 정지가 걸린 때와 건 사람(운영자 정지는 결정 이력, 테스트 숨김은 감사, 탈퇴는 탈퇴 시각)
    suspended_at: datetime | None
    suspended_by: str | None
    reject_reason: str | None
    applied_at: datetime
    decided_at: datetime | None
    last_change: LastChange
    product_count: int
    # 농가가 지우지 않은 소식 수(운영자가 숨긴 소식 포함, DEV-602 AC-23-35). 목록은 /broadcasts
    broadcast_count: int
    open_order_count: int  # 출하 전 주문(정지를 막는 주문, AC-23-2와 같은 기준)
    consumer: ConsumerVisibility
    # 줄 끝에서 할 수 있는 일 하나: 정지·정지 풀기·가입 신청 보기. 탈퇴한 농가는 없음
    action: FarmAction | None
    # 그 일을 지금 하면 거부되는 이유(정지 풀기만 미리 본다. 정지는 suspend-preview)
    refusal: Refusal | None


class FarmStatusCounts(CamelModel):
    all: int
    approved: int
    suspended: int
    pending: int
    rejected: int


class FarmListPage(CamelModel):
    items: list[FarmRow]
    total: int
    # 상태 탭 숫자. 검색어·계정 필터는 적용하고 상태 필터는 적용하지 않는다
    counts: FarmStatusCounts


class AdminFarmProduct(CamelModel):
    product_id: str
    name: str
    status: ProductStatus
    is_hidden: bool
    # 숨김이면 가장 최근에 성공한 운영자 숨김 감사의 시각·운영자·사유(AC-23-27). 사유는 감사
    # 저장소에만 저장되고 여기서 읽는다(AC-23-14). 찾지 못하면 null
    hidden_at: datetime | None
    hidden_by: str | None
    hidden_reason: str | None
    version: int
    reject_reason: str | None
    options: list[MyProductCardOption]
    order_count: int
    open_order_count: int
    consumer: ProductVisibility
    updated_at: datetime


class OperatorLoginState(CamelModel):
    """대리 로그인(AC-23-22·23) 붙음 여부. 붙음 = 아이디 로그인이 있고 마지막 감사가 붙이기."""

    attached: bool
    username: str | None
    granted_at: datetime | None
    granted_by: str | None
    reason: str | None


class FarmAccount(CamelModel):
    user_id: str
    name: str
    # KAKAO(카카오 가입) · PASSWORD(아이디 가입) · SEED(시드).
    # 카카오 계정에 대리 로그인을 붙여도 KAKAO(아이디 로그인 여부는 has_id_login)
    signup: Literal["KAKAO", "PASSWORD", "SEED"]
    has_id_login: bool
    is_test_account: bool
    ops_tester: bool
    account_kind: Literal["REAL", "SEED_TEST", "OPS_TESTER"]
    withdrawn: bool
    open_order_count: int
    operator_login: OperatorLoginState


class FarmSupport(CamelModel):
    """farmclub 문의 대화방. 링크는 /admin/support/{farmId}/messages."""

    farm_id: str
    exists: bool
    unread_count: int
    waiting: bool
    last_at: datetime | None


class FarmDetail(FarmRow):
    intro: str
    photo: str | None
    products: list[AdminFarmProduct]
    account: FarmAccount
    support: FarmSupport


# ---------------- 소비자 노출 판단 ----------------


def _farm_blocks(farm: Farm, owner: User) -> list[FarmBlock]:
    """public_farm_clause를 실사용자 소비자 기준으로 본 것. 이 이유가 있으면 농가 페이지가 없다."""
    reasons: list[FarmBlock] = []
    if farm.approval_status == "SUSPENDED":
        reasons.append("FARM_SUSPENDED")
    elif farm.approval_status != "APPROVED":
        reasons.append("FARM_NOT_APPROVED")
    if account_kind(owner) != "REAL":
        reasons.append("TEST_ACCOUNT")
    return reasons


def product_listed(product: Product) -> bool:
    """catalog.published_cards와 같은 상품 조건."""
    return product.status == "PUBLISHED" and not product.is_hidden


def consumer_visibility(farm: Farm, owner: User, published: int, listed: int) -> ConsumerVisibility:
    reasons = _farm_blocks(farm, owner)
    page = not reasons
    if published == 0:
        reasons.append("NO_PUBLISHED_PRODUCT")
    elif listed == 0:
        reasons.append("ALL_PRODUCTS_HIDDEN")
    return ConsumerVisibility(
        visible=not reasons,
        farm_page_visible=page,
        listed_product_count=listed if page else 0,
        reasons=reasons,
    )


def product_visibility(farm: Farm, owner: User, product: Product) -> ProductVisibility:
    reasons: list[ProductBlock] = list(_farm_blocks(farm, owner))
    if product.status != "PUBLISHED":
        reasons.append("NOT_PUBLISHED")
    if product.is_hidden:
        reasons.append("HIDDEN")
    return ProductVisibility(visible=not reasons, reasons=reasons)


# ---------------- 목록 ----------------


def _filtered(q: str, kind: str):
    stmt = select(Farm, User).join(User, User.id == Farm.producer_id)
    clause = kind_clause(kind)
    if clause is not None:
        stmt = stmt.where(clause)
    q = q.strip()
    if q:
        stmt = stmt.where(
            or_(
                Farm.name.icontains(q, autoescape=True),
                Farm.id.icontains(q, autoescape=True),
                User.name.icontains(q, autoescape=True),
                User.id.icontains(q, autoescape=True),
            )
        )
    return stmt


def _product_counts(db: Session, farm_ids: list[str]) -> dict[str, tuple[int, int, int]]:
    """농가별 (상품 수, 판매 중 상품 수, 판매 중이며 숨기지 않은 상품 수)."""
    if not farm_ids:
        return {}
    published = Product.status == "PUBLISHED"
    rows = db.execute(
        select(
            Product.farm_id,
            func.count(),
            func.sum(case((published, 1), else_=0)),
            func.sum(case((published & Product.is_hidden.is_(False), 1), else_=0)),
        )
        .where(Product.farm_id.in_(farm_ids))
        .group_by(Product.farm_id)
    ).all()
    return {farm_id: (n, pub or 0, listed or 0) for farm_id, n, pub, listed in rows}


def _open_orders(db: Session, farm_ids: list[str]) -> dict[str, int]:
    if not farm_ids:
        return {}
    rows = db.execute(
        select(Product.farm_id, func.count())
        .join(Order, Order.product_id == Product.id)
        .where(Product.farm_id.in_(farm_ids), Order.status.in_(PRE_SHIPMENT_STATUSES))
        .group_by(Product.farm_id)
    ).all()
    return dict(rows)


def _broadcast_counts(db: Session, farm_ids: list[str]) -> dict[str, int]:
    """농가별 지우지 않은 소식 수(한 번 조회). 운영자가 숨긴 소식도 센다."""
    from app.messaging.models import Broadcast

    if not farm_ids:
        return {}
    rows = db.execute(
        select(Broadcast.farm_id, func.count())
        .where(Broadcast.farm_id.in_(farm_ids), Broadcast.deleted_at.is_(None))
        .group_by(Broadcast.farm_id)
    ).all()
    return dict(rows)


def _status_events(db: Session, farm_ids: list[str]) -> dict[str, list[tuple]]:
    """농가별 상태가 바뀐 일 (시각, 종류, 운영자). 결정 이력과 숨김·복구 감사를 한 번씩 읽는다."""
    out: dict[str, list[tuple]] = defaultdict(list)
    if not farm_ids:
        return out
    for d in db.scalars(
        select(ProducerDecisionHistory).where(ProducerDecisionHistory.farm_id.in_(farm_ids))
    ):
        out[d.farm_id].append((d.decided_at, d.decision, d.manager_id))
    for e in db.scalars(
        select(ManagerEvent).where(
            ManagerEvent.target_type == "farm",
            ManagerEvent.target_id.in_(farm_ids),
            ManagerEvent.event_type.in_(tuple(HIDE_EVENTS)),
            ManagerEvent.status.in_(("SUCCEEDED", "RECOVERED")),
        )
    ):
        out[e.target_id].append((e.created_at, HIDE_EVENTS[e.event_type], e.actor_id))
    return out


def _suspended(farm: Farm, owner: User, events: list[tuple]) -> tuple[datetime | None, str | None]:
    kind = suspension_kind(farm)
    if kind is None:
        return None, None
    if kind == "WITHDRAWN" and owner.deleted_at is not None:
        return owner.deleted_at, owner.id
    wanted = {"ADMIN": "SUSPENDED", "TEST_HIDDEN": "HIDDEN"}.get(kind)
    hits = [e for e in events if e[1] == wanted]
    if hits:
        at, _, actor = max(hits, key=lambda e: e[0])
        return at, actor
    # 시드처럼 기록 없이 정지된 농가
    return farm.decided_at, None


def _last_change(farm: Farm, owner: User, events: list[tuple]) -> LastChange:
    candidates = [(farm.applied_at, "APPLIED", farm.producer_id), *events]
    if owner.deleted_at is not None:
        candidates.append((owner.deleted_at, "WITHDRAWN", owner.id))
    at, kind, actor = max(candidates, key=lambda e: e[0])
    if farm.decided_at is not None and farm.decided_at > at:
        # 결정 행 없이 승인·반려·정지된 농가(시드)는 농가의 결정 시각을 쓴다
        kind = {"APPROVED": "APPROVED", "REJECTED": "REJECTED", "SUSPENDED": "SUSPENDED"}
        return LastChange(
            kind=kind.get(farm.approval_status, "APPLIED"), at=farm.decided_at, actor_id=None
        )
    return LastChange(kind=kind, at=at, actor_id=actor)


def _action(db: Session, farm: Farm) -> tuple[FarmAction | None, Refusal | None]:
    status = farm.approval_status
    if status == "APPROVED":
        return "suspend", None
    if status in ("PENDING", "REJECTED"):
        return "review", None
    if status == "SUSPENDED":
        refusal = _unsuspend_refusal(db, farm, any_kind=True)
        if refusal is not None and refusal.reason == "FARM_WITHDRAWN":
            return None, refusal
        return "lift", refusal
    return None, None


def _rows(db: Session, pairs: list[tuple[Farm, User]]) -> list[FarmRow]:
    ids = [farm.id for farm, _ in pairs]
    products = _product_counts(db, ids)
    orders = _open_orders(db, ids)
    events = _status_events(db, ids)
    broadcasts = _broadcast_counts(db, ids)
    rows = []
    for farm, owner in pairs:
        n, published, listed = products.get(farm.id, (0, 0, 0))
        mine = events.get(farm.id, [])
        suspended_at, suspended_by = _suspended(farm, owner, mine)
        action, refusal = _action(db, farm)
        rows.append(
            FarmRow(
                farm_id=farm.id,
                name=farm.name,
                region=farm.region,
                producer_id=owner.id,
                producer_name=owner.name,
                account_kind=account_kind(owner),
                withdrawn=owner.deleted_at is not None,
                status=farm.approval_status,
                suspension_kind=suspension_kind(farm),
                suspend_reason=farm.suspend_reason,
                suspended_at=suspended_at,
                suspended_by=suspended_by,
                reject_reason=farm.reject_reason,
                applied_at=farm.applied_at,
                decided_at=farm.decided_at,
                last_change=_last_change(farm, owner, mine),
                product_count=n,
                broadcast_count=broadcasts.get(farm.id, 0),
                open_order_count=orders.get(farm.id, 0),
                consumer=consumer_visibility(farm, owner, published, listed),
                action=action,
                refusal=refusal,
            )
        )
    return rows


@router.get("/overview", response_model=FarmListPage)
def list_all_farms(
    db: Db,
    _: Admin,
    q: str = "",
    status: Annotated[FarmStatusFilter, Query()] = "ALL",
    kind: Annotated[KindFilter, Query()] = "real",
):
    """모든 상태의 농가(AC-23-26). 기존 GET /admin/farms(테스트 농가 화면)는 그대로다.

    q는 농가 이름·농가 ID·생산자 이름·생산자 ID. kind는 생산자 계정 필터(기본 real, AC-23-12).
    status는 ALL(기본)·APPROVED·SUSPENDED·PENDING·REJECTED. 정지 → 승인 → 확인 중 → 반려, 이름순.
    """
    pairs = [tuple(r) for r in db.execute(_filtered(q, kind)).all()]
    counts = defaultdict(int)
    for farm, _owner in pairs:
        counts[farm.approval_status] += 1
    if status != "ALL":
        pairs = [p for p in pairs if p[0].approval_status == status]
    pairs.sort(key=lambda p: (STATUS_ORDER.get(p[0].approval_status, 9), p[0].name, p[0].id))
    items = _rows(db, pairs)
    return FarmListPage(
        items=items,
        total=len(items),
        counts=FarmStatusCounts(
            all=sum(counts.values()),
            approved=counts["APPROVED"],
            suspended=counts["SUSPENDED"],
            pending=counts["PENDING"],
            rejected=counts["REJECTED"],
        ),
    )


# ---------------- 상세 ----------------


def _products(db: Session, farm: Farm, owner: User) -> list[AdminFarmProduct]:
    products = list(db.scalars(select(Product).where(Product.farm_id == farm.id)))
    products.sort(key=lambda p: (PRODUCT_ORDER.get(p.status, 99), -p.updated_at.timestamp(), p.id))
    ids = [p.id for p in products]
    orders: dict[str, tuple[int, int]] = {}
    if ids:
        open_ = case((Order.status.in_(PRE_SHIPMENT_STATUSES), 1), else_=0)
        for pid, n, open_n in db.execute(
            select(Order.product_id, func.count(), func.sum(open_))
            .where(Order.product_id.in_(ids))
            .group_by(Order.product_id)
        ):
            orders[pid] = (n, open_n or 0)
    hidden = latest_hides(db, [p.id for p in products if p.is_hidden])
    # 사유는 생산자 상품 카드(AC-23-25)와 같은 함수로 읽는다. 시각·운영자는 같은 규칙의 latest_hides
    reasons = catalog.operator_hidden_reasons(db, products)
    rows = []
    for item in catalog.load_products(db, products):
        p = item.product
        n, open_n = orders.get(p.id, (0, 0))
        event = hidden.get(p.id) if p.is_hidden else None
        rows.append(
            AdminFarmProduct(
                product_id=p.id,
                name=p.name,
                status=p.status,
                is_hidden=p.is_hidden,
                hidden_at=event.created_at if event else None,
                hidden_by=event.actor_id if event else None,
                hidden_reason=reasons.get(p.id) if p.is_hidden else None,
                version=p.version,
                reject_reason=p.reject_reason,
                options=catalog.card_options(item, catalog.current_stage(item)),
                order_count=n,
                open_order_count=open_n,
                consumer=product_visibility(farm, owner, p),
                updated_at=p.updated_at,
            )
        )
    return rows


def _operator_login(db: Session, owner: User) -> OperatorLoginState:
    last = operator_login.last_event(db, owner.id)
    attached = (
        owner.username is not None
        and last is not None
        and last.event_type == operator_login.GRANTED
    )
    if not attached:
        return OperatorLoginState(
            attached=False, username=None, granted_at=None, granted_by=None, reason=None
        )
    summary = last.request_summary or {}
    return OperatorLoginState(
        attached=True,
        username=owner.username,
        granted_at=last.created_at,
        granted_by=last.actor_id,
        reason=summary.get("reason"),
    )


def _support(db: Session, farm: Farm) -> FarmSupport:
    from app.messaging import support
    from app.messaging.models import ThreadMessage
    from app.messaging.service import get_thread

    thread = get_thread(db, farm.id, support.SUPPORT_USER_ID)
    if thread is None:
        return FarmSupport(
            farm_id=farm.id, exists=False, unread_count=0, waiting=False, last_at=None
        )
    last = db.execute(
        select(ThreadMessage.sender_type, ThreadMessage.created_at)
        .where(ThreadMessage.thread_id == thread.id)
        .order_by(ThreadMessage.created_at.desc(), ThreadMessage.id.desc())
        .limit(1)
    ).first()
    return FarmSupport(
        farm_id=farm.id,
        exists=True,
        unread_count=support.operator_unread(db, thread),
        waiting=bool(last and last.sender_type == "PRODUCER"),
        last_at=last.created_at if last else thread.created_at,
    )


@router.get("/{farm_id}/detail", response_model=FarmDetail)
def farm_detail(db: Db, _: Admin, farm_id: str):
    """농가 상세(AC-23-27): 목록 한 줄 + 상품·계정·문의방. 소식은 수만(목록 /broadcasts)."""
    pair = db.execute(
        select(Farm, User).join(User, User.id == Farm.producer_id).where(Farm.id == farm_id)
    ).first()
    if pair is None:
        raise not_found("농가를 찾을 수 없어요.")
    farm, owner = pair
    row = _rows(db, [(farm, owner)])[0]
    return FarmDetail(
        **row.model_dump(),
        intro=farm.intro,
        photo=farm.photo,
        products=_products(db, farm, owner),
        account=FarmAccount(
            user_id=owner.id,
            name=owner.name,
            signup="KAKAO" if owner.kakao_id else "PASSWORD" if owner.username else "SEED",
            has_id_login=owner.username is not None,
            is_test_account=owner.is_test_account,
            ops_tester=owner.ops_tester,
            account_kind=account_kind(owner),
            withdrawn=owner.deleted_at is not None,
            open_order_count=row.open_order_count,
            operator_login=_operator_login(db, owner),
        ),
        support=_support(db, farm),
    )
