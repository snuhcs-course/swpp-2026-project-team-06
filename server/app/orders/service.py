"""orders 모듈 업무 로직. 다른 모듈은 이 파일의 함수로만 부른다."""

import re
import secrets
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.catalog.schemas import DateRange
from app.core.clock import now, today
from app.core.config import get_settings
from app.core.errors import conflict, invalid, not_found
from app.core.ids import new_id
from app.notifications import service as notifications
from app.orders.deposit_code import code_name, pick_code
from app.orders.models import FarmerNote, Order, Payment, Refund
from app.orders.schemas import (
    Dashboard,
    DashboardProduct,
    DashboardStage,
    DashboardStageOption,
    DashboardTodo,
    FarmerNoteView,
    HarvestedOrders,
    HarvestStarted,
    HarvestTarget,
    OrderInput,
    OrderView,
    ProducerOrder,
    RecentOrder,
    RefundView,
)

# 결제된 주문(예약한 사람 수·주문 수에 센다)
ACTIVE = ("RESERVED", "PREPARING", "SHIPPED", "DELIVERED", "COMPLETED")
# 생산자 화면에 보이는 주문(결제 전만 뺀다). 입금 대기는 물량을 잡고 있으므로 보인다(DEV-68)
VISIBLE = Order.status != "PENDING_PAYMENT"
# 생산자 목록: 돈을 낸 적 없이 끝난 취소(입금 기한 초과·입금 전 취소·입금 미승인 취소)는 뺀다(R-15)
PRODUCER_VISIBLE = VISIBLE & ~((Order.status == "CANCELED") & Order.paid_at.is_(None))
# 입금 대기 주문의 취소 사유(R-28)
DEPOSIT_EXPIRED = "입금 기한 초과"
# 돈 없이 취소된 주문의 입금자명을 다시 쓰지 않는 기간(입금 기한 끝부터, DEV-342)
DEPOSIT_CODE_HOLD_DAYS = 3
# 한 주문에 담을 수 있는 한 옵션의 최대 박스 수(R-23, DEV-542 PM 12/2). 모든 상품 고정,
# 농가 설정 없음. 입금 안내부터 물량을 잡으므로(R-28) 한 사람이 남은 물량을 다 잡고
# 입금하지 않으면 기한까지 다른 사람이 못 산다
ORDER_MAX_BOXES = 10


def _shortage(product_id: str, option_id: str, left: int, grams_left: int, unit_weight: int):
    """요청보다 남은 박스가 적을 때의 409(DEV-542). 1박스라도 남으면 NOT_ENOUGH_LEFT로
    남은 수를 알리고, 0박스면 예전 사유(중량으로 1박스도 못 사면 TOTAL_LIMIT_REACHED,
    기간 옵션 소진이면 SOLD_OUT)."""
    details = {"productId": product_id, "optionId": option_id, "remainingQuantity": left}
    if left > 0:
        return conflict("NOT_ENOUGH_LEFT", f"지금 {left}박스만 남았어요.", **details)
    if grams_left < unit_weight:
        return conflict("TOTAL_LIMIT_REACHED", "상품의 전체 예약 물량이 소진됐어요.", **details)
    return conflict("SOLD_OUT", "이 단계 물량이 다 팔렸어요.", **details)


def holds_stock(order: Order) -> bool:
    """물량을 잡고 있는 주문: 입금 대기(안내 시점 선점) 또는 입금 확인된 주문."""
    return order.status == "AWAITING_DEPOSIT" or order.paid_at is not None
# 도서산간(예시): 제주·울릉·옹진 우편번호 앞자리 또는 주소. 생산자 지역 설정은 후속(R-20)
_REMOTE_POSTAL = re.compile(r"^(63|40[0-2]|23[01])")
_REMOTE_ADDRESS = re.compile(r"(울릉|옹진|도서)")


def capacity_totals(db: Session, product_id: str) -> tuple[int, int, int]:
    reserved_grams = shipped_grams = sold_quantity = 0
    orders = db.scalars(select(Order).where(Order.product_id == product_id))
    for order in orders:
        if not holds_stock(order):
            continue
        allocated = max(0, order.quantity - order.released_quantity)
        sold_quantity += allocated
        grams = allocated * order.unit_weight_grams
        if order.shipped_at:
            shipped_grams += grams
        else:
            reserved_grams += grams
    return reserved_grams, shipped_grams, sold_quantity


# 받는 시기를 바꾸면 새 기간을 제안받는 주문(R-21)
DELIVERY_PROPOSAL_STATUSES = ("AWAITING_DEPOSIT", "RESERVED", "PREPARING")


def propose_delivery_window(
    db: Session, product_id: str, delivery_start, delivery_end
) -> None:
    orders = db.scalars(
        select(Order).where(
            Order.product_id == product_id,
            Order.status.in_(DELIVERY_PROPOSAL_STATUSES),
        )
    )
    for order in orders:
        order.proposed_delivery_start = delivery_start
        order.proposed_delivery_end = delivery_end


def delivery_proposal_people(db: Session, product_id: str) -> int:
    """받는 시기를 바꾸면 동의를 물을 사람 수(R-21, 같은 사람의 여러 주문은 한 명, DEV-361)."""
    return db.scalar(
        select(func.count(func.distinct(Order.consumer_id))).where(
            Order.product_id == product_id, Order.status.in_(DELIVERY_PROPOSAL_STATUSES)
        )
    ) or 0


def reserved_people(db: Session, product_ids: list[str]) -> dict[str, int]:
    """상품별 예약한 사람 수(reservedCount, 같은 사람의 여러 주문은 한 명)."""
    if not product_ids:
        return {}
    rows = db.execute(
        select(Order.product_id, func.count(func.distinct(Order.consumer_id)))
        .where(Order.product_id.in_(product_ids), Order.status.in_(ACTIVE))
        .group_by(Order.product_id)
    )
    return dict(rows.all())


def has_orders(db: Session, product_id: str, option_id: str | None = None) -> bool:
    query = select(Order.id).where(Order.product_id == product_id)
    if option_id is not None:
        query = query.where(Order.option_id == option_id)
    return db.scalar(query.limit(1)) is not None


def _actions(o: Order) -> list[str]:
    actions = []
    if o.status in ("AWAITING_DEPOSIT", "RESERVED", "PREPARING"):
        actions.append("cancel")
    if o.status == "AWAITING_DEPOSIT" and o.deposit_reported_at is None:
        actions.append("reportDeposit")
    if o.status == "DELIVERED":
        actions.append("confirm")
    if o.proposed_delivery_start and o.status in ("RESERVED", "PREPARING"):
        actions.append("respondDeliveryWindow")
    return actions


def _short_name(name: str) -> str:
    """'하우스 감귤 5kg / 10kg' → '하우스 감귤'. 옵션은 따로 보여준다."""
    return re.sub(r"\s\d+(\.\d+)?kg$", "", name.split(" / ")[0])


# 목록이 묶음으로 미리 읽은 값을 넘기지 않았다는 표시(None도 읽은 값이라 따로 둔다)
_UNREAD = object()


def order_view(
    db: Session, o: Order, *, item=None, refund_settled_at=_UNREAD, note=_UNREAD
) -> OrderView:
    """item·refund_settled_at·note를 넘기면(목록의 묶음 조회, DEV-584) 주문마다 다시 읽지 않는다."""
    from app.catalog import service as catalog
    from app.farms import service as farms

    if item is None:
        item = catalog.load_product(db, o.product_id)
    if refund_settled_at is _UNREAD:
        refund_settled_at = _refund_settled_at(db, o)
    p = item.product
    farm = farms.get_farm(db, p.farm_id)
    option = next((x for x in item.options if x.id == o.option_id), None)
    proposed = (
        DateRange(start=o.proposed_delivery_start, end=o.proposed_delivery_end)
        if o.proposed_delivery_start and o.proposed_delivery_end
        else None
    )
    return OrderView(
        order_id=o.id,
        order_no=o.order_no,
        deposit_code=o.deposit_code,
        product_id=p.id,
        product_name=_short_name(p.name),
        farm_id=p.farm_id,
        farm_name=farm.name if farm else "",
        photo=p.photos[0] if p.photos else None,
        option_id=o.option_id,
        option_label=option.label if option else "",
        quantity=o.quantity,
        unit_weight_grams=o.unit_weight_grams,
        released_quantity=o.released_quantity,
        unit_price=o.unit_price,
        shipping_fee=o.shipping_fee,
        remote_area_fee=o.remote_area_fee,
        total_amount=o.total_amount,
        status=o.status,
        delivery_window=DateRange(start=o.delivery_start, end=o.delivery_end),
        proposed_delivery_window=proposed,
        delivery_note=o.delivery_note,
        carrier=o.carrier,
        tracking_number=o.tracking_number,
        created_at=o.created_at,
        paid_at=o.paid_at,
        shipped_at=o.shipped_at,
        delivered_at=o.delivered_at,
        refunded_at=o.refunded_at,
        refund_reason=o.refund_reason,
        # 계좌·판매자 정보는 입금 안내 이후(물량을 잡은 뒤)에만 내려준다(DEV-68 결정 6)
        deposit_account=farms.deposit_account(farm) if farm and holds_stock(o) else None,
        seller_info=farms.seller_info(db, farm) if farm and holds_stock(o) else None,
        deposit_due_at=o.deposit_due_at,
        deposit_reported_at=o.deposit_reported_at,
        cancel_reason=o.cancel_reason,
        refund_settled_at=refund_settled_at,
        deposit_issue=o.deposit_issue if o.status == "AWAITING_DEPOSIT" else None,
        refund_issue=_unsettled_refund_issue(o, refund_settled_at),
        recipient_name=o.recipient_name,
        recipient_phone=o.recipient_phone,
        postal_code=o.postal_code,
        address=o.address,
        address_detail=o.address_detail,
        actions=_actions(o),
        farmer_note=(
            consumer_farmer_note(db, o) if note is _UNREAD else _farmer_note_view(o, note)
        ),
    )


def _refund_settled_at(db: Session, o: Order):
    """전액 환불된 주문의 농가 송금 완료 시각. 환불 행이 없거나 아직 송금 전이면 None."""
    if o.status != "REFUNDED":
        return None
    return db.scalar(
        select(Refund.settled_at)
        .where(Refund.order_id == o.id)
        .order_by(Refund.created_at.desc())
        .limit(1)
    )


def _refund_settled_map(db: Session, orders: list[Order]) -> dict:
    """목록용 _refund_settled_at: 전액 환불 주문마다 마지막 환불 행의 송금 시각을 한 번에 읽는다.

    없는 주문(환불 행 없음·환불 아님)은 빠지고, 쓰는 쪽은 .get으로 None을 받는다(DEV-584).
    """
    ids = [o.id for o in orders if o.status == "REFUNDED"]
    if not ids:
        return {}
    rows = db.execute(
        select(Refund.order_id, Refund.settled_at)
        .where(Refund.order_id.in_(ids))
        .order_by(Refund.order_id, Refund.created_at.desc())
        .ext(distinct_on(Refund.order_id))
    )
    return dict(rows.all())


def _refund_issue(db: Session, o: Order) -> str | None:
    """농가가 아직 송금하지 못한 사유(환불 미승인). 송금을 마쳤으면 None."""
    if o.status != "REFUNDED" or o.refund_issue is None or _refund_settled_at(db, o) is not None:
        return None
    return o.refund_issue


def _unsettled_refund_issue(o: Order, settled_at) -> str | None:
    """_refund_issue와 같은 규칙. 송금 시각(_refund_settled_at 값)을 이미 읽었을 때 쓴다."""
    if o.status != "REFUNDED" or o.refund_issue is None or settled_at is not None:
        return None
    return o.refund_issue


def _reason(text: str, field: str = "reason") -> str:
    reason = text.strip()
    if not reason:
        raise invalid({field: "사유를 적어 주세요"})
    return reason


def _new_order_no(db: Session) -> str:
    """주문 번호 `FC-MMDD-NNNN`. 입금자명은 따로 짧은 입금 코드를 쓴다(DEV-342, R-28).

    NNNN은 연번이 아니라 무작위 4자리다. 연번이면 소비자가 거래 건수를 셀 수 있어서다
    (2026-10-18 결정).
    같은 날 같은 번호가 이미 있으면 다시 뽑는다(order_no는 UNIQUE).
    """
    prefix = f"FC-{today():%m%d}-"
    for _ in range(50):
        candidate = f"{prefix}{secrets.randbelow(10000):04d}"
        if db.scalar(select(Order.id).where(Order.order_no == candidate)) is None:
            return candidate
    raise conflict("INVALID_TRANSITION", "주문 번호를 만들지 못했어요. 다시 시도해 주세요.")


def _stage_changed(item, option, stage, previous: dict, message: str, *, upcoming=True):
    """409 STAGE_CHANGED. details에 소비자가 본 값(previous)과 지금 값(current)을 싣는다
    (AC-08-8, contracts-1.2 1장). 지금 기간이 없으면 current는 null, 다음 기간 시작일을 준다."""
    from app.catalog import service as catalog

    current = None
    if stage is not None and option is not None:
        current = {
            "stageId": stage.id,
            "unitPrice": item.prices.get((stage.id, option.id)),
            "unitWeightGrams": catalog.weight_grams(option.weight_kg),
            "startsAt": stage.starts_at.isoformat(),
            "endsAt": stage.ends_at.isoformat(),
        }
    # 판매 중인 상품에서 지금 기간이 없을 때만 다음 기간 시작일을 알린다(내린 상품은 null)
    upcoming = catalog.next_stage(item) if stage is None and upcoming else None
    return conflict(
        "STAGE_CHANGED",
        message,
        productId=item.product.id,
        optionId=option.id if option is not None else None,
        previous=previous,
        current=current,
        nextStageStartsAt=upcoming.starts_at.isoformat() if upcoming else None,
    )


def create_order(db: Session, consumer, body: OrderInput) -> OrderView:
    """예약 주문(FEAT-08). 물량은 잡아두지 않고 결제 순간 선착순으로 확정한다(FQ-03)."""
    from app.accounts import service as accounts
    from app.accounts.schemas import AddressInput
    from app.catalog import service as catalog
    from app.farms import service as farms

    item = catalog.load_product(db, body.product_id, for_update=True)
    if (
        item is None
        or item.product.status != "PUBLISHED"
        or item.product.is_hidden
        # 공개 상품만(R-29, DEV-472): 일반 소비자가 테스트 농가 상품으로 주문하면 없는 상품과 같다
        or farms.public_farm(db, item.product.farm_id, consumer) is None
    ):
        raise not_found("판매 중이 아닌 상품이에요.")
    p = item.product
    fields = accounts.validate_recipient(
        body.recipient_name, body.recipient_phone, body.postal_code, body.address
    )
    if body.delivery_note and len(body.delivery_note) > 100:
        fields["deliveryNote"] = "배송 메모는 100자까지예요"
    c = body.consents
    if not (
        c.delivery_window and c.delay_refund and c.shortage and c.cancel_policy and c.third_party
    ):
        fields["consents"] = "예약 전 확인 5개에 모두 동의해 주세요"
    if not body.consent_version.strip():
        fields["consentVersion"] = "동의 문구 버전이 필요해요"
    option = next((o for o in item.options if o.id == body.option_id), None)
    if option is None:
        fields["optionId"] = "옵션을 골라 주세요"
    if fields:
        raise invalid(fields)
    if body.quantity < 1:
        raise invalid({"quantity": "1 이상의 정수로 입력해 주세요"})
    # 상한은 상품 상태와 무관한 요청 검사라 판매 중지보다 먼저 본다(DEV-542)
    if body.quantity > ORDER_MAX_BOXES:
        raise conflict(
            "QUANTITY_LIMIT",
            f"한 주문은 {ORDER_MAX_BOXES}박스까지예요. 더 필요하면 농가에 문의해 주세요.",
            productId=p.id,
            optionId=option.id,
            maxQuantity=ORDER_MAX_BOXES,
        )
    stage = catalog.current_stage(item)
    expected = {
        "stageId": body.expected_stage_id,
        "unitPrice": body.expected_unit_price,
        "unitWeightGrams": body.expected_unit_weight_grams,
    }
    # 검사 순서: 판매 중지 → 지금 기간 없음 → 전체 물량 → 기간 물량 → 본 값 비교(AC-08-9).
    # 못 사는 이유를 먼저 알려 '바뀐 금액으로 예약하기' 뒤에 곧바로 품절이 뜨지 않게 한다
    if p.sales_paused:
        raise conflict("SALES_PAUSED", "농가가 잠시 예약을 쉬고 있어요.", productId=p.id)
    if stage is None:
        raise _stage_changed(item, option, None, expected, "예약 기간이 바뀌었어요.")
    unit_weight = catalog.weight_grams(option.weight_kg)
    grams_left = catalog.sales_state(db, item).remaining_grams
    # 남은 박스 = 남은 총중량으로 살 수 있는 박스와 지금 기간 옵션 남은 박스 중 작은 값(AC-08-6)
    left = min(grams_left // unit_weight, item.remaining(stage, option.id))
    if left < body.quantity:
        raise _shortage(p.id, option.id, left, grams_left, unit_weight)

    unit_price = item.prices[(stage.id, option.id)]
    # 주문서가 본 값과 비교(AC-08-8, R-17). 보낸 값만 비교하고, 안 보내면 예전처럼 지금 값으로
    seen = (
        (body.expected_stage_id, stage.id),
        (body.expected_unit_price, unit_price),
        (body.expected_unit_weight_grams, unit_weight),
    )
    if any(sent is not None and sent != now_value for sent, now_value in seen):
        raise _stage_changed(item, option, stage, expected, "예약 기간 또는 가격이 바뀌었어요.")
    shipping_fee = p.shipping_fee if p.shipping_fee_type == "SEPARATE" else 0
    remote = bool(_REMOTE_POSTAL.match(body.postal_code) or _REMOTE_ADDRESS.search(body.address))
    remote_fee = p.remote_area_fee if remote else 0
    created = now()
    order = Order(
        id=new_id("o"),
        order_no=_new_order_no(db),
        consumer_id=consumer.id,
        product_id=p.id,
        option_id=option.id,
        stage_id=stage.id,
        quantity=body.quantity,
        unit_price=unit_price,
        unit_weight_grams=catalog.weight_grams(option.weight_kg),
        released_quantity=0,
        shipping_fee=shipping_fee,
        remote_area_fee=remote_fee,
        total_amount=unit_price * body.quantity + shipping_fee + remote_fee,
        status="PENDING_PAYMENT",
        delivery_start=p.delivery_start,
        delivery_end=p.delivery_end,
        recipient_name=body.recipient_name.strip(),
        recipient_phone=body.recipient_phone.strip(),
        postal_code=body.postal_code.strip(),
        address=body.address.strip(),
        address_detail=body.address_detail.strip(),
        delivery_note=(body.delivery_note or "").strip() or None,
        consent_at=created,
        consent_version=body.consent_version.strip(),
        created_at=created,
    )
    # 무작위 주문 번호가 동시에 같은 값을 뽑으면 UNIQUE 위반이 난다. 그때만 새 번호로 다시 넣는다
    for attempt in range(5):
        try:
            with db.begin_nested():
                db.add(order)
                db.flush()
            break
        except IntegrityError as exc:
            if attempt == 4 or "order_no" not in str(exc.orig):
                raise
            order.order_no = _new_order_no(db)
    if body.save_address:
        accounts.save_order_address(
            db,
            consumer.id,
            AddressInput(
                recipient_name=order.recipient_name,
                recipient_phone=order.recipient_phone,
                postal_code=order.postal_code,
                address=order.address,
                address_detail=order.address_detail,
            ),
        )
    db.flush()
    return order_view(db, order)


def _my_order(db: Session, consumer_id: str, order_id: str, lock: bool = False) -> Order:
    query = select(Order).where(Order.id == order_id)
    if lock:
        # 잠근 뒤 DB 값으로 다시 채운다. 잠그기 전에 같은 세션에서 읽은 주문 객체가 있으면
        # populate_existing 없이는 그 옛 값을 그대로 받아, 그사이 끝난 다른 전이를 못 본다(DEV-585)
        query = query.with_for_update().execution_options(populate_existing=True)
    order = db.scalar(query)
    if order is None or order.consumer_id != consumer_id:
        raise not_found("주문을 찾을 수 없어요.")
    return order


def get_order(db: Session, consumer_id: str, order_id: str) -> OrderView:
    """본인 주문만. 남의 주문은 404(AC-10, IA 예외 경로). 기한이 지난 입금 대기는 먼저 취소한다."""
    order = _my_order(db, consumer_id, order_id)
    if _expire_if_overdue(db, order):
        db.commit()
    return order_view(db, order)


def list_orders(
    db: Session, consumer_id: str, product_id: str | None = None
) -> list[OrderView]:
    if expire_overdue_deposits(db, consumer_id=consumer_id):
        db.commit()
    query = select(Order).where(
        Order.consumer_id == consumer_id, Order.status != "PENDING_PAYMENT"
    )
    # 상품 상세의 '이미 예약했어요'(DEV-379)는 이 상품 주문만 본다. 정렬·응답은 그대로
    if product_id:
        query = query.where(Order.product_id == product_id)
    orders = list(db.scalars(query))
    orders.sort(
        key=lambda order: (
            "respondDeliveryWindow" in _actions(order) or "confirm" in _actions(order),
            order.created_at,
            order.id,
        ),
        reverse=True,
    )
    # 상품·환불 송금·쪽지는 주문 수와 상관없이 한 번씩 읽는다(DEV-584)
    from app.catalog import service as catalog
    from app.catalog.models import Product

    product_ids = sorted({order.product_id for order in orders})
    products = (
        {
            item.product.id: item
            for item in catalog.load_products(
                db, list(db.scalars(select(Product).where(Product.id.in_(product_ids))))
            )
        }
        if product_ids
        else {}
    )
    # 농가와 판매자 계정도 한 번에 읽어 목록을 다 만들 때까지 붙잡아 둔다. order_view의
    # farms.get_farm·farms.seller_info는 db.get이라 세션에 살아 있는 행은 다시 묻지 않는다
    # (세션은 행을 약하게 참조해 붙잡지 않으면 주문마다 다시 읽는다)
    from app.accounts import service as accounts
    from app.farms import service as farms

    farm_rows = farms.get_farms(db, sorted({item.product.farm_id for item in products.values()}))
    owners = accounts.get_users(db, sorted({farm.producer_id for farm in farm_rows.values()}))
    settled = _refund_settled_map(db, orders)
    notes = (
        {
            note.order_id: note
            for note in db.scalars(
                select(FarmerNote).where(FarmerNote.order_id.in_([o.id for o in orders]))
            )
        }
        if orders
        else {}
    )
    views = [
        order_view(
            db,
            order,
            item=products[order.product_id],
            refund_settled_at=settled.get(order.id),
            note=notes.get(order.id),
        )
        for order in orders
    ]
    del farm_rows, owners
    return views


def _release_quantity(db: Session, order: Order, quantity: int) -> None:
    from app.catalog import service as catalog

    if order.shipped_at or not holds_stock(order):
        return
    releasable = max(0, order.quantity - order.released_quantity)
    released = min(max(quantity, 0), releasable)
    if released == 0:
        return
    allocation = catalog.lock_allocation(db, order.stage_id, order.option_id)
    if allocation.reserved_count < released:
        raise conflict("INVALID_TRANSITION", "예약 물량이 일치하지 않아요.")
    allocation.reserved_count -= released
    order.released_quantity += released


def _refund(
    db: Session,
    order: Order,
    reason: str,
    *,
    actor: str,
    actor_user_id: str | None,
    amount: int | None = None,
    manager_event_id: str | None = None,
) -> Refund | None:
    if order.status == "REFUNDED":
        return None
    payment = db.scalar(
        select(Payment).where(Payment.order_id == order.id).with_for_update()
    )
    if payment is None or payment.status == "REVERSED":
        raise conflict("INVALID_TRANSITION", "결제 내역이 없어 환불할 수 없어요.")
    refunded = db.scalar(
        select(func.coalesce(func.sum(Refund.amount), 0)).where(Refund.order_id == order.id)
    )
    remaining = payment.amount - int(refunded or 0)
    requested = remaining if amount is None else amount
    if requested <= 0:
        raise invalid({"amount": "환불 금액은 0보다 커야 해요"})
    if requested > remaining:
        raise invalid({"amount": "남은 결제 금액보다 많이 환불할 수 없어요"})

    refund = Refund(
        id=new_id("refund"),
        order_id=order.id,
        amount=requested,
        reason=reason,
        actor=actor,
        actor_user_id=actor_user_id,
        manager_event_id=manager_event_id,
        created_at=now(),
    )
    db.add(refund)
    if requested < remaining:
        payment.status = "PARTIALLY_REFUNDED"
        return refund

    _release_quantity(db, order, order.quantity - order.released_quantity)
    payment.status = "REFUNDED"
    order.status = "REFUNDED"
    order.refunded_at = now()
    order.refund_reason = reason
    return refund


def cancel_order(db: Session, consumer_id: str, order_id: str) -> OrderView:
    from app.catalog import service as catalog

    existing = _my_order(db, consumer_id, order_id)
    catalog.lock_product(db, existing.product_id)
    order = _my_order(db, consumer_id, order_id, lock=True)
    _expire_if_overdue(db, order)  # 기한이 지났으면 '입금 기한 초과'로 끝낸다(R-28)
    if order.status in ("REFUNDED", "CANCELED") and order.shipped_at is None:
        return order_view(db, order)
    if order.status == "AWAITING_DEPOSIT":
        # 입금 전 취소: 돈이 없으므로 환불 없이 끝내고 물량만 돌려준다(DEV-68 결정 5)
        current = today()
        _cancel_awaiting(db, order, f"{current.month}월 {current.day}일 직접 취소(입금 전)")
        db.flush()
        return order_view(db, order)
    if order.status not in ("RESERVED", "PREPARING"):
        raise conflict("INVALID_TRANSITION", "출하 후에는 취소할 수 없어요.")
    current = today()
    _refund(
        db,
        order,
        f"{current.month}월 {current.day}일 직접 취소(출하 전)",
        actor="CONSUMER",
        actor_user_id=consumer_id,
    )
    db.flush()
    return order_view(db, order)


def confirm_order(db: Session, consumer_id: str, order_id: str) -> OrderView:
    order = _my_order(db, consumer_id, order_id, lock=True)
    if order.status != "DELIVERED":
        raise conflict("INVALID_TRANSITION", "배송 완료 후에 구매 확정할 수 있어요.")
    order.status = "COMPLETED"
    order.completed_at = now()
    db.flush()
    return order_view(db, order)


def mark_delivered(db: Session, order_id: str) -> OrderView:
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order is None:
        raise not_found("주문을 찾을 수 없어요.")
    if order.status != "SHIPPED":
        raise conflict("INVALID_TRANSITION", "출하된 주문만 배송 완료로 바꿀 수 있어요.")
    order.status = "DELIVERED"
    order.delivered_at = now()
    db.flush()
    return order_view(db, order)


def admin_refund(
    db: Session,
    order_id: str,
    reason: str,
    amount: int | None,
    manager_id: str,
    manager_event_id: str | None = None,
) -> OrderView:
    from app.catalog import service as catalog

    refund_reason = reason.strip()
    if not refund_reason:
        raise invalid({"reason": "환불 사유를 적어 주세요"})

    existing = db.get(Order, order_id)
    if existing is None:
        raise not_found("주문을 찾을 수 없어요.")
    if existing.status in ("RESERVED", "PREPARING"):
        catalog.lock_product(db, existing.product_id)

    order = db.scalar(
        select(Order)
        .where(Order.id == order_id)
        .with_for_update()
        .execution_options(populate_existing=True)  # 잠근 뒤 DB 값으로(DEV-585)
    )
    if order.status not in ("RESERVED", "PREPARING", "SHIPPED", "DELIVERED"):
        raise conflict("INVALID_TRANSITION", "입금액을 모두 돌려드릴 수 없는 주문 상태예요.")
    _refund(
        db,
        order,
        refund_reason,
        actor="MANAGER",
        actor_user_id=manager_id,
        amount=amount,
        manager_event_id=manager_event_id,
    )
    db.flush()
    return order_view(db, order)


def respond_delivery_window(
    db: Session, consumer_id: str, order_id: str, choice: str
) -> OrderView:
    from app.catalog import service as catalog

    existing = _my_order(db, consumer_id, order_id)
    catalog.lock_product(db, existing.product_id)
    order = _my_order(db, consumer_id, order_id, lock=True)
    if not order.proposed_delivery_start or order.status not in ("RESERVED", "PREPARING"):
        raise conflict("INVALID_TRANSITION", "바뀐 받는 시기가 없어요.")
    if choice == "accept":
        order.delivery_start = order.proposed_delivery_start
        order.delivery_end = order.proposed_delivery_end
        order.proposed_delivery_start = None
        order.proposed_delivery_end = None
    else:
        order.proposed_delivery_start = None
        order.proposed_delivery_end = None
        _refund(
            db,
            order,
            "받는 시기 변경에 동의하지 않아 예약 취소",
            actor="CONSUMER",
            actor_user_id=consumer_id,
        )
    db.flush()
    return order_view(db, order)


def _cancel_awaiting(db: Session, order: Order, reason: str) -> None:
    """입금 대기 주문을 결제 없이 끝낸다. 잡아 둔 물량은 한 번만 돌려준다(R-28)."""
    _release_quantity(db, order, order.quantity - order.released_quantity)
    order.status = "CANCELED"
    order.cancel_reason = reason


def _expire_if_overdue(db: Session, order: Order) -> bool:
    """기한 지난 입금 대기를 취소한다. 소비자가 '입금했어요'를 보낸 주문은 취소하지 않는다.

    돈이 이미 농가 계좌에 들어갔을 수 있어서다. 운영자가 `GET /admin/orders/deposit-overdue`로 찾아
    생산자에게 연락한다(2026-10-18 박현 결정).
    """
    if (
        order.status != "AWAITING_DEPOSIT"
        or order.deposit_due_at is None
        or order.deposit_due_at > now()
        or order.deposit_reported_at is not None
    ):
        return False
    from app.catalog import service as catalog

    catalog.lock_product(db, order.product_id)
    # 잠근 뒤 행을 다시 읽는다. populate_existing이 없으면 세션에 이미 있는 주문 객체(잠그기 전
    # 값)를 그대로 돌려줘서, 동시에 들어온 조회가 이미 만료된 주문의 물량을 또 돌려줬다(DEV-582)
    locked = db.scalar(
        select(Order)
        .where(Order.id == order.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if (
        locked is None
        or locked.status != "AWAITING_DEPOSIT"
        or locked.deposit_reported_at is not None
    ):
        return False
    _cancel_awaiting(db, locked, DEPOSIT_EXPIRED)
    db.flush()
    return True


def reported_overdue_deposits(db: Session) -> list[Order]:
    """소비자는 입금했다고 알렸는데 기한까지 생산자가 확인하지 않은 주문(운영자가 연락할 대상)."""
    return list(
        db.scalars(
            select(Order)
            .where(
                Order.status == "AWAITING_DEPOSIT",
                Order.deposit_due_at <= now(),
                Order.deposit_reported_at.is_not(None),
            )
            .order_by(Order.deposit_due_at, Order.id)
        )
    )


def expire_overdue_deposits(
    db: Session, *, consumer_id: str | None = None, farm_id: str | None = None
) -> int:
    """기한이 지난 입금 대기 주문을 취소하고 물량을 돌려준다(R-28, AC-09-7).

    조회 시점 지연 검사와 운영자 일괄 API가 같이 쓴다. 바뀐 주문 수를 돌려준다.
    만료할 주문이 없으면 SELECT 한 번으로 끝난다. 생산자 현황·목록은 몇 초마다 다시 읽으므로
    농가 상품은 하위 쿼리로 거르고 상품 전체(옵션·기간·가격·물량)를 읽지 않는다(DEV-582).
    """
    query = select(Order).where(
        Order.status == "AWAITING_DEPOSIT",
        Order.deposit_due_at <= now(),
        Order.deposit_reported_at.is_(None),
    )
    if consumer_id:
        query = query.where(Order.consumer_id == consumer_id)
    if farm_id:
        from app.catalog.models import Product

        query = query.where(
            Order.product_id.in_(select(Product.id).where(Product.farm_id == farm_id))
        )
    changed = 0
    for order in list(db.scalars(query)):
        if _expire_if_overdue(db, order):
            changed += 1
    return changed


def request_deposit(db: Session, consumer_id: str, order_id: str) -> OrderView:
    """입금 안내(FEAT-09 개정). 상품 → 기간 물량 순서로 잠그고 박스·중량을 선점한 뒤
    입금 대기로 바꾼다.

    같은 멱등 키로 다시 오면 라우터가 처음 결과를 돌려준다(AC-09-3).
    이미 입금 대기·확인된 주문은 그대로 돌려준다.
    """
    from app.catalog import service as catalog
    from app.farms import service as farms

    existing = _my_order(db, consumer_id, order_id)
    item = catalog.lock_product(db, existing.product_id)
    order = _my_order(db, consumer_id, order_id, lock=True)
    if _expire_if_overdue(db, order):
        raise conflict("INVALID_TRANSITION", "입금 기한이 지나 취소된 주문이에요.")
    if order.status != "PENDING_PAYMENT":
        if holds_stock(order) and order.status in ("AWAITING_DEPOSIT", *ACTIVE):
            return order_view(db, order)
        raise conflict("INVALID_TRANSITION", "입금 안내를 받을 수 없는 주문이에요.")
    # 농가 행을 공유 잠금으로 읽는다. 운영자 정지(DEV-307)는 같은 행을 FOR UPDATE로 잠그고
    # 출하 전 주문을 센다. 둘이 겹쳐도 정지된 농가에 입금 대기 주문이 생기지 않는다.
    farm = farms.get_farm_shared(db, item.product.farm_id)
    if farm is None or farm.approval_status != "APPROVED":
        raise not_found("판매 중이 아닌 상품이에요.")
    if not farms.has_deposit_account(farm):
        raise conflict("NO_FARM_ACCOUNT", "농가가 아직 입금 계좌를 등록하지 않았어요.")
    if item.product.sales_paused:
        raise conflict("SALES_PAUSED", "판매가 잠시 중지됐어요.", productId=order.product_id)
    current = catalog.current_stage(item)
    option = next((row for row in item.options if row.id == order.option_id), None)
    # previous = 주문 스냅샷(주문 생성 때 소비자가 확인한 값). 모양은 주문 생성 409와 같다(AC-08-8)
    snapshot = {
        "stageId": order.stage_id,
        "unitPrice": order.unit_price,
        "unitWeightGrams": order.unit_weight_grams,
    }
    if item.product.status != "PUBLISHED" or current is None:
        raise _stage_changed(
            item,
            option,
            None,
            snapshot,
            "그사이 단계가 바뀌었어요.",
            upcoming=item.product.status == "PUBLISHED",
        )
    if current.id != order.stage_id:
        raise _stage_changed(item, option, current, snapshot, "그사이 단계가 바뀌었어요.")
    price = item.prices.get((order.stage_id, order.option_id))
    if (
        option is None
        or price != order.unit_price
        or catalog.weight_grams(option.weight_kg) != order.unit_weight_grams
    ):
        raise _stage_changed(item, option, current, snapshot, "가격이나 옵션이 바뀌었어요.")
    allocation = catalog.lock_allocation(db, order.stage_id, order.option_id)
    grams_left = catalog.sales_state(db, item).remaining_grams
    # 그사이 다른 사람이 잡았으면 남은 박스를 알려 그 수로 다시 예약하게 한다(DEV-542)
    left = max(
        0,
        min(
            allocation.quantity - allocation.reserved_count,
            grams_left // order.unit_weight_grams,
        ),
    )
    if left < order.quantity:
        raise _shortage(
            order.product_id, order.option_id, left, grams_left, order.unit_weight_grams
        )
    allocation.reserved_count += order.quantity
    order.deposit_code = _deposit_code(db, order, farm.id)
    order.status = "AWAITING_DEPOSIT"
    order.deposit_due_at = now() + timedelta(hours=get_settings().deposit_deadline_hours)
    db.flush()
    # 농가에 새 주문 알림(DEV-495). 같은 트랜잭션에 행만 넣고, 실패해도 주문은 그대로 간다
    notifications.order_awaiting_deposit(db, order, farm)
    return order_view(db, order)


def used_deposit_codes(db: Session, order: Order, farm_id: str) -> set[str]:
    """같은 농가 코드 할당과 실행 취소 복구를 직렬화한다(DEV-342/455)."""
    db.execute(
        select(func.pg_advisory_xact_lock(func.hashtextextended(f"deposit-code:{farm_id}", 0)))
    )
    return taken_deposit_codes(db, order, farm_id)


def deposit_code_owners(db: Session, farm_id: str) -> dict[str, set[str]]:
    """같은 농가에서 지금 쓰는 입금자명 → 그 주문 id들(잠금 없음, 소문자 비교).

    목록의 실행 취소 표시가 주문마다 다시 읽지 않도록 농가당 한 번 모은다(DEV-455).
    `taken_deposit_codes`와 같은 조건이다.
    """
    from app.catalog import service as catalog

    product_ids = catalog.farm_product_ids(db, farm_id)
    recently_canceled = (
        (Order.status == "CANCELED")
        & Order.paid_at.is_(None)
        & (Order.deposit_due_at > now() - timedelta(days=DEPOSIT_CODE_HOLD_DAYS))
    )
    owners: dict[str, set[str]] = {}
    for code, order_id in db.execute(select(Order.deposit_code, Order.id).where(
        Order.product_id.in_(product_ids),
        (Order.status == "AWAITING_DEPOSIT") | recently_canceled,
        Order.deposit_code.is_not(None),
    )):
        owners.setdefault(code.casefold(), set()).add(order_id)
    return owners


def taken_deposit_codes(db: Session, order: Order, farm_id: str) -> set[str]:
    """같은 농가에서 지금 쓰는 입금자명(잠금 없음). 실행 취소 가능 표시용 미리보기에도 쓴다."""
    from app.catalog import service as catalog

    product_ids = catalog.farm_product_ids(db, farm_id)
    recently_canceled = (
        (Order.status == "CANCELED")
        & Order.paid_at.is_(None)
        & (Order.deposit_due_at > now() - timedelta(days=DEPOSIT_CODE_HOLD_DAYS))
    )
    return set(db.scalars(select(Order.deposit_code).where(
        Order.product_id.in_(product_ids),
        (Order.status == "AWAITING_DEPOSIT") | recently_canceled,
        Order.deposit_code.is_not(None), Order.id != order.id,
    )))


def _deposit_code(db: Session, order: Order, farm_id: str) -> str:
    """입금자명(DEV-342, R-28): 닉네임 앞 3글자 + 숫자, 같은 농가 입금 대기 주문끼리 겹치지 않게.

    이름은 농가에 이미 보이는 가림 이름(`public_name`: 닉네임, 없으면 이름 앞 글자)이다(PM 11/17).
    계정 실명·받는 사람 이름은 쓰지 않는다. 남는 글자가 없으면 '주문'.
    입금 기한이 끝난 지 3일이 안 된 돈 없이 취소된 주문의 코드도 쓰는 중으로 본다
    (늦은 입금 혼동 방지).
    같은 농가의 입금 안내는 서로 다른 상품이면 상품 잠금으로 직렬화되지 않으므로, 농가별
    트랜잭션 advisory lock으로 '겹치는지 보고 정하기'를 한 번에 하나씩만 한다(커밋·롤백 때 풀린다).
    """
    from app.accounts import service as accounts
    taken = used_deposit_codes(db, order, farm_id)
    user = accounts.get_user(db, order.consumer_id)
    code = pick_code(code_name(accounts.public_name(user)), taken)
    if code is None:
        raise conflict(
            "INVALID_TRANSITION", "입금자명을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요."
        )
    return code


def report_deposit(db: Session, consumer_id: str, order_id: str) -> OrderView:
    """소비자 '입금했어요' 신호. 상태는 바꾸지 않고 생산자 줄의 힌트로만 쓴다(DEV-68 결정 4)."""
    # 잠금 순서는 다른 경로와 같게 상품 → 주문(만료 검사가 상품을 먼저 잠근다)
    if _expire_if_overdue(db, _my_order(db, consumer_id, order_id)):
        raise conflict("INVALID_TRANSITION", "입금 기한이 지나 취소된 주문이에요.")
    order = _my_order(db, consumer_id, order_id, lock=True)
    if order.status != "AWAITING_DEPOSIT":
        raise conflict("INVALID_TRANSITION", "입금 대기 주문이 아니에요.")
    if order.deposit_reported_at is None:
        order.deposit_reported_at = now()
        db.flush()
        # 농가에 입금 알림(DEV-495). 처음 채운 때만(미승인 뒤 다시 알리면 새 알림)
        notifications.deposit_reported(db, order)
    db.flush()
    return order_view(db, order)


def reject_deposit(
    db: Session, farm_id: str, order_id: str, reason: str, *, cancel: bool
) -> Order:
    """입금 미승인(DEV-68). 사유는 필수이고 소비자에게 그대로 보인다.

    cancel이면 주문을 취소하고 물량을 돌려준다(`cancel_reason="입금 미승인 · 사유"`).
    아니면 입금 대기로 두고 사유만 남긴다. 소비자가 다시 '입금했어요'를 누를 수 있게 신호를 지운다.
    """
    from app.catalog import service as catalog

    text = _reason(reason)
    existing = db.get(Order, order_id)
    if existing is None or not order_belongs_to_farm(db, existing, farm_id):
        raise not_found("주문을 찾을 수 없어요.")
    catalog.lock_product(db, existing.product_id)
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if _expire_if_overdue(db, order):
        raise conflict("INVALID_TRANSITION", "입금 기한이 지나 취소된 주문이에요.")
    if order.status != "AWAITING_DEPOSIT":
        raise conflict("INVALID_TRANSITION", "입금 대기 주문만 미승인할 수 있어요.")
    if cancel:
        _cancel_awaiting(db, order, f"입금 미승인 · {text}")
        order.deposit_issue = None
    else:
        order.deposit_issue = text
        order.deposit_reported_at = None
    order.deposit_issue_at = now()
    db.flush()
    return order


def confirm_deposit(
    db: Session, order_id: str, *, farm_id: str | None, confirmed_by: str
) -> Order:
    """입금 확인(AC-09-8). 생산자(자기 농가) 또는 운영자. 이미 확인됐으면 그대로 돌려준다(멱등).

    결제일(`paid_at`, R-13)은 확인 시각이다. 입금 대기가 아니면 409.
    """
    from app.catalog import service as catalog

    existing = db.get(Order, order_id)
    if existing is None or (farm_id and not order_belongs_to_farm(db, existing, farm_id)):
        raise not_found("주문을 찾을 수 없어요.")
    catalog.lock_product(db, existing.product_id)
    order = db.scalar(
        select(Order)
        .where(Order.id == order_id)
        .with_for_update()
        .execution_options(populate_existing=True)  # 잠근 뒤 DB 값으로(DEV-585)
    )
    if order.paid_at is not None and order.status in ACTIVE:
        return order
    if _expire_if_overdue(db, order):
        raise conflict("INVALID_TRANSITION", "입금 기한이 지나 취소된 주문이에요.")
    if order.status != "AWAITING_DEPOSIT":
        raise conflict("INVALID_TRANSITION", "입금 대기 주문만 확인할 수 있어요.")
    order.status = "PREPARING"
    order.paid_at = now()
    order.deposit_confirmed_by = confirmed_by
    order.deposit_issue = None
    payment = db.scalar(select(Payment).where(Payment.order_id == order.id).with_for_update())
    if payment is not None:
        if payment.status != "REVERSED":
            raise conflict("INVALID_TRANSITION", "기존 입금 기록을 먼저 확인해 주세요.")
        payment.status = "APPROVED"
        payment.approved_at = order.paid_at
    else:
        db.add(Payment(
            id=new_id("pay"),
            order_id=order.id,
            amount=order.total_amount,
            status="APPROVED",
            approved_at=order.paid_at,
        ))
    db.flush()
    return order


def settle_refund(db: Session, farm_id: str, order_id: str) -> ProducerOrder:
    """농가가 입금했던 계좌로 송금을 마쳤다고 표시한다(AC-17-7). 환불 행이 없으면 409."""
    order = db.get(Order, order_id)
    if order is None or not order_belongs_to_farm(db, order, farm_id):
        raise not_found("주문을 찾을 수 없어요.")
    if order.status != "REFUNDED":
        raise conflict("INVALID_TRANSITION", "환불할 주문이 아니에요.")
    refunds = list(
        db.scalars(select(Refund).where(Refund.order_id == order_id).with_for_update())
    )
    if not refunds:
        raise conflict("INVALID_TRANSITION", "환불 기록이 없어요.")
    for refund in refunds:
        if refund.settled_at is None:
            refund.settled_at = now()
    order.refund_issue = None
    db.flush()
    return producer_order_view(db, order)


def refund_issue(db: Session, farm_id: str, order_id: str, reason: str) -> ProducerOrder:
    """환불 미승인(DEV-68). 아직 송금하지 못한 사유를 남긴다. 환불 송금 대기는 그대로다."""
    text = _reason(reason)
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order is None or not order_belongs_to_farm(db, order, farm_id):
        raise not_found("주문을 찾을 수 없어요.")
    if order.status != "REFUNDED":
        raise conflict("INVALID_TRANSITION", "환불할 주문이 아니에요.")
    if _refund_settled_at(db, order) is not None:
        raise conflict("INVALID_TRANSITION", "이미 환불을 마친 주문이에요.")
    order.refund_issue = text
    order.refund_issue_at = now()
    db.flush()
    return producer_order_view(db, order)


def _masked_name(user) -> str:
    """농가에 보이는 소비자 이름(R-15): 닉네임, 없으면 이름 앞 글자 + ○○."""
    from app.accounts import service as accounts

    return accounts.public_name(user)


def dashboard(db: Session, farm) -> Dashboard:
    """생산자 현황(FEAT-14). 배송 정보는 넣지 않고 이름 앞 글자만(R-15)."""
    from app.accounts import service as accounts
    from app.catalog import service as catalog
    from app.farms import service as farms
    from app.messaging import service as messaging

    if expire_overdue_deposits(db, farm_id=farm.id):
        db.commit()
    products = catalog.farm_products(db, farm.id)
    ids = [p.product.id for p in products]
    farm_orders = (
        list(
            db.scalars(
                select(Order).where(Order.product_id.in_(ids), VISIBLE)
            )
        )
        if ids
        else []
    )
    unsettled = (
        set(
            db.scalars(
                select(Refund.order_id).where(
                    Refund.order_id.in_([o.id for o in farm_orders]), Refund.settled_at.is_(None)
                )
            )
        )
        if farm_orders
        else set()
    )
    live = [p for p in products if p.product.status == "PUBLISHED" and catalog.current_stage(p)]
    live.sort(key=lambda p: catalog.current_stage(p).ends_at)
    main = live[0] if live else None
    product = stages = None
    if main:
        mid = main.product.id
        cur = catalog.current_stage(main)
        product = DashboardProduct(
            **catalog.sales_state(db, main).model_dump(),
            product_id=mid,
            product_name=main.product.name,
            reserved_count=reserved_people(db, [mid]).get(mid, 0),
            order_count=sum(1 for o in farm_orders if o.product_id == mid and o.status in ACTIVE),
        )
        stages = [
            DashboardStage(
                stage_name=s.name,
                current=s.id == cur.id,
                ends_at=s.ends_at,
                options=[
                    DashboardStageOption(
                        option_id=o.id,
                        label=o.label,
                        price=v.price,
                        reserved=v.reserved_count,
                        quantity=v.quantity,
                    )
                    for o in main.options
                    if (v := main.stage_values(s).get(o.id))
                ],
            )
            for s in main.stages
        ]
    targets = harvest_targets(products, farm_orders)
    labels = {(p.product.id, o.id): o.label for p in products for o in p.options}
    recent = sorted(farm_orders, key=lambda o: o.created_at, reverse=True)[:3]
    buyers = accounts.get_users(db, [o.consumer_id for o in recent])
    return Dashboard(
        todo=DashboardTodo(
            open_questions=messaging.open_question_count(db, farm.id),
            ai_check_requests=messaging.ai_check_request_count(db, farm.id),
            to_ship=sum(1 for o in farm_orders if o.status == "PREPARING"),
            pending_products=sum(1 for p in products if p.product.status == "PENDING_APPROVAL"),
            awaiting_deposit=sum(1 for o in farm_orders if o.status == "AWAITING_DEPOSIT"),
            refunds_to_settle=sum(
                1 for o in farm_orders if o.status == "REFUNDED" and o.id in unsettled
            ),
            has_account=farms.has_deposit_account(farm),
            # DEV-361(PM 11/18): 예약 탭 '수확 시작 · n건'과 같은 수 = 농가의 모든 예약 완료 주문
            to_harvest=sum(1 for o in farm_orders if o.status == "RESERVED"),
            harvest_targets=targets,
        ),
        product=product,
        stages=stages or [],
        recent_orders=[
            RecentOrder(
                order_id=o.id,
                buyer_name=_masked_name(buyers.get(o.consumer_id)),
                option_label=labels.get((o.product_id, o.option_id), ""),
                quantity=o.quantity,
                created_at=o.created_at,
                region=" ".join(o.address.split(" ")[:2]),
                status=o.status,
            )
            for o in recent
        ],
    )


_UNDO_UNREAD = object()


def producer_order_view(
    db: Session,
    order: Order,
    undo_action=_UNDO_UNREAD,
    fan_number=_UNDO_UNREAD,
    farmer_note=_UNDO_UNREAD,
    *,
    item=None,
    refund_settled_at=_UNDO_UNREAD,
) -> ProducerOrder:
    """undo_action·fan_number·farmer_note·item·refund_settled_at을 넘기면(목록의 묶음 조회)
    주문마다 다시 읽지 않는다(DEV-584: 상품·환불 송금 시각)."""
    from app.catalog import service as catalog
    from app.orders.undo import current_action

    if item is None:
        item = catalog.load_product(db, order.product_id)
    if refund_settled_at is _UNDO_UNREAD:
        refund_settled_at = _refund_settled_at(db, order)
    option = next((row for row in item.options if row.id == order.option_id), None)
    awaiting = order.status == "AWAITING_DEPOSIT"
    # 배송 완료 뒤 환불돼 상태가 바뀌어도 배송 정보는 다시 노출하지 않는다(R-15).
    delivered = order.delivered_at is not None or order.status in ("DELIVERED", "COMPLETED")
    hide = delivered or order.paid_at is None
    if fan_number is _UNDO_UNREAD:
        fan_number = top_fan_numbers(db, item.product.farm_id, [order.consumer_id]).get(
            order.consumer_id
        )
    if farmer_note is _UNDO_UNREAD:
        note = db.get(FarmerNote, order.id)
        farmer_note = note.body if note else None
    return ProducerOrder(
        undo_action=current_action(db, order) if undo_action is _UNDO_UNREAD else undo_action,
        order_id=order.id,
        order_no=order.order_no,
        deposit_code=order.deposit_code,
        product_id=order.product_id,
        stage_id=order.stage_id,
        product_name=_short_name(item.product.name),
        option_label=option.label if option else "",
        quantity=order.quantity,
        status=order.status,
        delivery_window=DateRange(start=order.delivery_start, end=order.delivery_end),
        delivery_note=None if hide else order.delivery_note,
        carrier=order.carrier,
        tracking_number=order.tracking_number,
        tracking_version=order.tracking_version,
        created_at=order.created_at,
        shipped_at=order.shipped_at,
        total_amount=order.total_amount,
        deposit_due_at=order.deposit_due_at,
        deposit_reported_at=order.deposit_reported_at,
        refund_settled_at=refund_settled_at,
        deposit_issue=order.deposit_issue if awaiting else None,
        refund_issue=_unsettled_refund_issue(order, refund_settled_at),
        # 입금 대조용 이름은 유지하되 배송 완료 뒤에는 이름도 가린다.
        recipient_name="○○○" if delivered else order.recipient_name,
        recipient_phone="" if hide else order.recipient_phone,
        postal_code="" if hide else order.postal_code,
        address="" if hide else order.address,
        address_detail="" if hide else order.address_detail,
        top_fan=fan_number is not None,
        fan_number=fan_number,
        farmer_note=farmer_note,
    )


NOTE_OPEN = ("DELIVERED", "COMPLETED")


def top_fan_numbers(db: Session, farm_id: str, consumer_ids) -> dict[str, int]:
    """AC-FAN-2: 지금 팔로우 중이고 손님 번호가 10 이하인 소비자 → 번호. 나머지는 빠진다."""
    from app.engagement.models import TOP_FAN_LIMIT, FollowReceipt
    from app.farms.models import Follow

    ids = sorted(set(consumer_ids))
    if not ids:
        return {}
    rows = db.execute(
        select(FollowReceipt.consumer_id, FollowReceipt.fan_number)
        .join(
            Follow,
            (Follow.consumer_id == FollowReceipt.consumer_id)
            & (Follow.farm_id == FollowReceipt.farm_id),
        )
        .where(
            FollowReceipt.farm_id == farm_id,
            FollowReceipt.consumer_id.in_(ids),
            FollowReceipt.fan_number <= TOP_FAN_LIMIT,
        )
    )
    return {consumer_id: number for consumer_id, number in rows}


def consumer_farmer_note(db: Session, order: Order) -> FarmerNoteView | None:
    """AC-FAN-3: 출하 뒤 있음만, 배송 완료·구매 확정 뒤 내용. 그 밖(환불 포함)은 없음."""
    if order.refunded_at is not None or order.status not in ("SHIPPED", *NOTE_OPEN):
        return None
    return _farmer_note_view(order, db.get(FarmerNote, order.id))


def _farmer_note_view(order: Order, note: FarmerNote | None) -> FarmerNoteView | None:
    """consumer_farmer_note와 같은 규칙. 쪽지 행을 이미 읽었을 때(목록) 쓴다."""
    if order.refunded_at is not None or order.status not in ("SHIPPED", *NOTE_OPEN):
        return None
    if note is None:
        return None
    if order.status == "SHIPPED":
        return FarmerNoteView(state="SEALED")
    return FarmerNoteView(state="OPEN", body=note.body)


def _note_target(db: Session, farm_id: str, order_id: str) -> Order:
    existing = db.get(Order, order_id)
    if existing is None or not order_belongs_to_farm(db, existing, farm_id):
        raise not_found("주문을 찾을 수 없어요.")
    order = db.scalar(
        select(Order)
        .where(Order.id == order_id)
        .with_for_update()
        .execution_options(populate_existing=True)  # 잠근 뒤 DB 값으로(DEV-585)
    )
    if order.status != "PREPARING":
        raise conflict("INVALID_TRANSITION", "쪽지는 출하 전(배송 대기) 주문에만 쓸 수 있어요.")
    if order.consumer_id not in top_fan_numbers(db, farm_id, [order.consumer_id]):
        raise conflict("NOT_TOP_FAN", "쪽지는 ★ 우리 팬 주문에만 쓸 수 있어요.")
    return order


def save_farmer_note(db: Session, farm_id: str, order_id: str, body: str) -> Order:
    order = _note_target(db, farm_id, order_id)
    note = db.get(FarmerNote, order.id)
    at = now()
    if note is None:
        db.add(FarmerNote(order_id=order.id, body=body, created_at=at, updated_at=at))
    else:
        note.body = body
        note.updated_at = at
    db.flush()
    return order


def delete_farmer_note(db: Session, farm_id: str, order_id: str) -> Order:
    order = _note_target(db, farm_id, order_id)
    note = db.get(FarmerNote, order.id)
    if note is not None:
        db.delete(note)
        db.flush()
    return order


def producer_tracking_response(db: Session, farm_id: str, order_id: str, response: dict) -> dict:
    """캐시된 송장·버전은 유지하되 배송 정보에는 현재 R-15 가림을 적용한다."""
    order = db.get(Order, order_id)
    if order is None or not order_belongs_to_farm(db, order, farm_id):
        raise not_found("주문을 찾을 수 없어요.")
    shipping = producer_order_view(db, order).model_dump(
        by_alias=True,
        include={
            "recipient_name", "recipient_phone", "postal_code", "address", "address_detail",
            "delivery_note", "delivery_window",
        },
    )
    return response | shipping


def producer_orders(
    db: Session, farm_id: str, status: str | None, product_id: str | None
) -> list[ProducerOrder]:
    from app.admin.models import ManagerEvent
    from app.catalog import service as catalog
    from app.orders.undo import EVENT, current_actions

    if expire_overdue_deposits(db, farm_id=farm_id):
        db.commit()
    # 농가 상품은 여기서 한 번 읽고 주문마다 다시 읽지 않는다(DEV-584)
    products = {item.product.id: item for item in catalog.farm_products(db, farm_id)}
    product_ids = list(products)
    if not product_ids:
        return []
    reversible = select(ManagerEvent.target_id).where(
        ManagerEvent.event_type == EVENT, ManagerEvent.status == "SUCCEEDED",
        ManagerEvent.scope == f"producer-order:{farm_id}",
    )
    query = select(Order).where(Order.product_id.in_(product_ids),
                                PRODUCER_VISIBLE | Order.id.in_(reversible))
    if status:
        query = query.where(Order.status == status)
    if product_id:
        if product_id not in product_ids:
            raise not_found("찾을 수 없는 상품이에요.")
        query = query.where(Order.product_id == product_id)
    rows = list(db.scalars(query.order_by(Order.created_at.desc(), Order.id.desc())))
    undo = current_actions(db, rows)
    fans = top_fan_numbers(db, farm_id, [row.consumer_id for row in rows])
    notes = dict(
        db.execute(
            select(FarmerNote.order_id, FarmerNote.body).where(
                FarmerNote.order_id.in_([row.id for row in rows])
            )
        ).all()
    ) if rows else {}
    settled = _refund_settled_map(db, rows)
    result = []
    for row in rows:
        view = producer_order_view(
            db, row, undo[row.id], fans.get(row.consumer_id), notes.get(row.id),
            item=products[row.product_id], refund_settled_at=settled.get(row.id),
        )
        # 돈 없이 끝난 취소는 실행 취소할 수 있는 동안만 보인다(R-15, DEV-455)
        if row.status == "CANCELED" and row.paid_at is None and view.undo_action is None:
            continue
        result.append(view)
    return result


HARVESTED = ("PREPARING", "SHIPPED", "DELIVERED", "COMPLETED")


def harvest_targets(products, farm_orders) -> list[HarvestTarget]:
    """예약 완료 주문이 남은 예약 기간(DEV-231). 끝난 기간부터, 끝나는 날 순."""
    day = today()
    reserved: dict[str, int] = {}
    for o in farm_orders:
        if o.status == "RESERVED":
            reserved[o.stage_id] = reserved.get(o.stage_id, 0) + 1
    targets = [
        HarvestTarget(
            product_id=item.product.id,
            product_name=item.product.name,
            stage_id=s.id,
            stage_name=s.name,
            ends_at=s.ends_at,
            count=reserved[s.id],
            closed=s.ends_at < day,
        )
        for item in products
        for s in item.stages
        if reserved.get(s.id)
    ]
    return sorted(targets, key=lambda t: (t.ends_at, t.product_name, t.stage_name))


def stage_order_counts(db: Session, product_id: str) -> dict[str, dict[str, int]]:
    """기간별 상태별 주문 수(DEV-231, 생산자 예약 기간 화면)."""
    rows = db.execute(
        select(Order.stage_id, Order.status, func.count())
        .where(Order.product_id == product_id)
        .group_by(Order.stage_id, Order.status)
    )
    counts: dict[str, dict[str, int]] = {}
    for stage_id, status, n in rows:
        counts.setdefault(stage_id, {})[status] = n
    return counts


def harvest_start(
    db: Session, farm_id: str, actor_id: str, product_id: str, stage_id: str | None
) -> HarvestStarted:
    """수확 시작 = 출하 준비 시작(DEV-231, FEAT-17 AC-17-11).

    그 기간(없으면 상품 전체)의 예약 완료 주문만 출하 준비로 옮긴다. 입금 대기·환불·취소는 그대로.
    DEV-361부터 앱은 `harvest_orders`(고른 주문)를 쓴다. 이 함수는 예전 앱 빌드 호환으로 남긴다.
    """
    from app.admin.models import ManagerEvent
    from app.catalog import service as catalog

    item = catalog.load_my_product(db, farm_id, product_id)
    if stage_id is not None and all(s.id != stage_id for s in item.stages):
        raise not_found("찾을 수 없는 예약 기간이에요.")
    query = select(Order).where(Order.product_id == product_id, Order.status == "RESERVED")
    if stage_id is not None:
        query = query.where(Order.stage_id == stage_id)
    orders = list(db.scalars(query.order_by(Order.created_at, Order.id).with_for_update()))
    for order in orders:
        order.status = "PREPARING"
    order_ids = [o.id for o in orders]
    if orders:
        timestamp = now()
        db.add(
            ManagerEvent(
                id=new_id("manager-event"),
                event_type="orders.harvest_started",
                actor_id=actor_id,
                target_type="stage" if stage_id else "product",
                target_id=stage_id or product_id,
                request_summary={"productId": product_id, "stageId": stage_id},
                result={"changed": len(orders), "orderIds": order_ids},
                status="SUCCEEDED",
                retryable=False,
                attempts=1,
                created_at=timestamp,
                updated_at=timestamp,
            )
        )
    db.flush()
    return HarvestStarted(changed=len(orders), stage_id=stage_id, order_ids=order_ids)


def harvest_orders(
    db: Session, farm_id: str, actor_id: str, order_ids: list[str]
) -> HarvestedOrders:
    """고른 주문 수확 시작 = 출하 준비 시작(DEV-361, FEAT-17 AC-17-11).

    예약 기간과 상관없이 생산자가 주문·출하 화면 예약 탭에서 고른 자기 농가 주문 중 지금 예약 완료인
    것만 출하 준비로 옮긴다. 하나라도 없거나 다른 농가 주문이면 404이고 아무것도 바꾸지 않는다.
    그새 예약 완료가 아니게 된 주문(소비자 취소·이미 옮김 등)은 건너뛰고 옮긴 수만 센다.
    """
    from app.admin.models import ManagerEvent
    from app.catalog.models import Product

    wanted = list(dict.fromkeys(order_ids))
    own = set(
        db.scalars(
            select(Order.id)
            .join(Product, Product.id == Order.product_id)
            .where(Order.id.in_(wanted), Product.farm_id == farm_id, PRODUCER_VISIBLE)
        )
    )
    if len(own) != len(wanted):
        raise not_found("찾을 수 없는 주문이에요.")
    # 잠근 뒤 다시 본다: 그새 소비자가 취소했으면 RESERVED 조건에서 빠진다
    orders = list(
        db.scalars(
            select(Order)
            .where(Order.id.in_(wanted), Order.status == "RESERVED")
            .order_by(Order.created_at, Order.id)
            .with_for_update()
        )
    )
    for order in orders:
        order.status = "PREPARING"
    moved = [o.id for o in orders]
    if orders:
        timestamp = now()
        db.add(
            ManagerEvent(
                id=new_id("manager-event"),
                event_type="orders.harvest_started",
                actor_id=actor_id,
                target_type="farm",
                target_id=farm_id,
                request_summary={"orderIds": wanted},
                result={"changed": len(orders), "orderIds": moved},
                status="SUCCEEDED",
                retryable=False,
                attempts=1,
                created_at=timestamp,
                updated_at=timestamp,
            )
        )
    db.flush()
    return HarvestedOrders(changed=len(moved), order_ids=moved, skipped=len(wanted) - len(moved))


def ship_order(
    db: Session,
    farm_id: str,
    order_id: str,
    tracking_number: str | None,
    carrier: str | None,
) -> ProducerOrder:
    from app.catalog import service as catalog

    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order is None:
        raise not_found("주문을 찾을 수 없어요.")
    item = catalog.load_product(db, order.product_id)
    if item is None or item.product.farm_id != farm_id:
        raise not_found("주문을 찾을 수 없어요.")
    if order.status != "PREPARING":
        raise conflict("INVALID_TRANSITION", "출하 준비인 주문만 출하로 바꿀 수 있어요.")
    tracking_number = (tracking_number or "").strip() or None
    if tracking_number and not carrier:
        raise invalid({"carrier": "택배사를 골라 주세요"})
    order.status = "SHIPPED"
    order.shipped_at = now()
    order.tracking_number = tracking_number
    order.carrier = carrier
    db.flush()
    return producer_order_view(db, order)


def update_tracking(db: Session, farm_id: str, actor_id: str, order_id: str, body) -> ProducerOrder:
    from app.admin.models import ManagerEvent
    from app.catalog import service as catalog

    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order is None:
        raise not_found("주문을 찾을 수 없어요.")
    item = catalog.load_product(db, order.product_id)
    if item is None or item.product.farm_id != farm_id:
        raise not_found("주문을 찾을 수 없어요.")
    if order.status != "SHIPPED":
        raise conflict("INVALID_TRANSITION", "출하된 주문만 송장을 수정할 수 있어요.")
    if body.version != order.tracking_version:
        raise conflict(
            "VERSION_MISMATCH",
            "송장이 바뀌었어요. 최신 내용을 다시 확인해 주세요.",
            version=order.tracking_version,
        )
    tracking_number = (body.tracking_number or "").strip() or None
    if order.carrier != body.carrier or order.tracking_number != tracking_number:
        previous = {"carrier": order.carrier, "trackingNumber": order.tracking_number}
        order.carrier = body.carrier
        order.tracking_number = tracking_number
        order.tracking_version += 1
        timestamp = now()
        db.add(
            ManagerEvent(
                id=new_id("manager-event"),
                event_type="order.tracking_updated",
                actor_id=actor_id,
                target_type="order",
                target_id=order.id,
                request_summary={"previous": previous},
                result={
                    "carrier": order.carrier,
                    "trackingNumber": order.tracking_number,
                    "trackingVersion": order.tracking_version,
                },
                status="SUCCEEDED",
                retryable=False,
                attempts=1,
                created_at=timestamp,
                updated_at=timestamp,
            )
        )
    db.flush()
    return producer_order_view(db, order)


def get_any_order(db: Session, order_id: str) -> Order | None:
    return db.get(Order, order_id)


def refund_history(db: Session, order_id: str) -> list[RefundView]:
    if db.get(Order, order_id) is None:
        raise not_found("주문을 찾을 수 없어요.")
    rows = db.scalars(
        select(Refund)
        .where(Refund.order_id == order_id)
        .order_by(Refund.created_at.desc(), Refund.id.desc())
    )
    return [
        RefundView(
            refund_id=row.id,
            order_id=row.order_id,
            amount=row.amount,
            reason=row.reason,
            actor=row.actor,
            actor_user_id=row.actor_user_id,
            manager_event_id=row.manager_event_id,
            created_at=row.created_at,
            settled_at=row.settled_at,
        )
        for row in rows
    ]


def get_chat_order_of(db: Session, consumer_id: str, order_id: str) -> Order | None:
    """대화 주문 문맥으로 쓸 수 있는 본인 주문: 결제 이력이 있거나 입금 대기(DEV-342).

    입금 대기 주문 문맥은 생산자가 주문 현황 ‘채팅하기’로 연 대화에서만 생긴다(소비자의
    주문 문의 시작·문제 문의 접수는 계속 결제 이력 주문만, `get_paid_order_of`).
    """
    order = db.get(Order, order_id)
    if order is None or order.consumer_id != consumer_id:
        return None
    if order.paid_at is None and order.status != "AWAITING_DEPOSIT":
        return None
    return order


def get_paid_order_of(db: Session, consumer_id: str, order_id: str) -> Order | None:
    """결제 이력이 있는 본인 주문(contracts-1.2 4·6장)."""
    order = db.get(Order, order_id)
    if order is None or order.consumer_id != consumer_id or order.paid_at is None:
        return None
    return order


def paid_customer_ids(db: Session, farm_id: str, consumer_ids: list[str]) -> set[str]:
    """그 농가 상품에 결제된(ACTIVE) 주문이 있는 소비자(DEV-297 팬 답장 '예약 고객').

    취소·환불만 남은 소비자는 빠진다.
    """
    from app.catalog import service as catalog

    if not consumer_ids:
        return set()
    product_ids = [item.product.id for item in catalog.farm_products(db, farm_id)]
    if not product_ids:
        return set()
    return set(
        db.scalars(
            select(Order.consumer_id)
            .where(
                Order.product_id.in_(product_ids),
                Order.consumer_id.in_(consumer_ids),
                Order.paid_at.is_not(None),
                Order.status.in_(ACTIVE),
            )
            .distinct()
        )
    )


def buyer_of_farm_order(db: Session, farm_id: str, order_id: str) -> str | None:
    """생산자가 주문 현황 입금 대기 줄 ‘채팅하기’로 대화를 시작할 때(DEV-342) 그 주문의 소비자 ID.

    자기 농가의 입금 대기(`AWAITING_DEPOSIT`) 주문만. 지난 구매자에게 연락하는 길로 쓰이지 않게
    PM 결정(입금 대기 주문의 버튼)대로 좁힌다. 아니면 None.
    """
    order = db.scalar(
        select(Order).where(Order.id == order_id, Order.status == "AWAITING_DEPOSIT")
    )
    if order is None or not order_belongs_to_farm(db, order, farm_id):
        return None
    return order.consumer_id


def order_belongs_to_farm(db: Session, order: Order, farm_id: str) -> bool:
    from app.catalog import service as catalog

    item = catalog.load_product(db, order.product_id)
    return item is not None and item.product.farm_id == farm_id


def order_context(db: Session, order: Order) -> str:
    """전달 질문의 관련 예약 한 줄(예: '하우스 감귤 5kg 예약')."""
    from app.catalog import service as catalog

    item = catalog.load_product(db, order.product_id)
    option = next((o for o in item.options if o.id == order.option_id), None)
    return f"{_short_name(item.product.name)} {option.label if option else ''} 예약".replace(
        "  ", " "
    )


def linked_order_summaries(
    db: Session, consumer_id: str, farm_id: str, order_ids: list[str]
) -> list[dict]:
    """대화에 연결된 본인 결제 주문 요약(contracts-1.2 4장 orders)."""
    from app.catalog import service as catalog

    result = []
    for oid in order_ids:
        order = get_paid_order_of(db, consumer_id, oid)
        if order is None or not order_belongs_to_farm(db, order, farm_id):
            continue
        item = catalog.load_product(db, order.product_id)
        option = next((o for o in item.options if o.id == order.option_id), None)
        result.append(
            {
                "order_id": order.id,
                "product_name": item.product.name,
                "option_label": option.label if option else "",
                "quantity": order.quantity,
                "status": order.status,
            }
        )
    return result


def order_farm_id(db: Session, order: Order) -> str:
    from app.catalog import service as catalog

    return catalog.load_product(db, order.product_id).product.farm_id
