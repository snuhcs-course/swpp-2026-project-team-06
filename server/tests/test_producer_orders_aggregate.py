"""DEV-584: 생산자 주문 목록(GET /api/orders/producer)의 주문별 조회(N+1) 제거.

- 같은 데이터에서 옛 구현(주문마다 상품·환불을 읽던 코드, 아래 _legacy_*에 그대로 옮김)과
  새 구현의 응답·순서가 같다(상태·상품 필터, 페이지, 가림 규칙 R-15, ★·쪽지, 실행 취소 갈래).
- 조회 수가 주문 수와 상관없다(주문 3개와 50개에서 같다).
"""

from datetime import timedelta

import pytest
from sqlalchemy import event, select

from app.accounts.models import User
from app.catalog.models import ProductOption, Stage, StageAllocation
from app.core.clock import now
from app.core.db import get_engine, get_sessionmaker
from app.orders import service
from app.orders.models import FarmerNote, Order, Refund
from app.orders.schemas import FarmerNoteView, OrderView, ProducerOrder

FARM = "f-kang"
PRODUCER = "u-kang"

# ---------------- 옛 구현(DEV-584 전 service.py 그대로) ----------------


def _legacy_producer_order_view(db, order, undo_action, fan_number, farmer_note):
    from app.catalog import service as catalog
    from app.catalog.schemas import DateRange

    item = catalog.load_product(db, order.product_id)
    option = next((row for row in item.options if row.id == order.option_id), None)
    awaiting = order.status == "AWAITING_DEPOSIT"
    delivered = order.delivered_at is not None or order.status in ("DELIVERED", "COMPLETED")
    hide = delivered or order.paid_at is None
    return ProducerOrder(
        undo_action=undo_action,
        order_id=order.id,
        order_no=order.order_no,
        deposit_code=order.deposit_code,
        product_id=order.product_id,
        stage_id=order.stage_id,
        product_name=service._short_name(item.product.name),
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
        refund_settled_at=_legacy_refund_settled_at(db, order),
        deposit_issue=order.deposit_issue if awaiting else None,
        refund_issue=_legacy_refund_issue(db, order),
        recipient_name="○○○" if delivered else order.recipient_name,
        recipient_phone="" if hide else order.recipient_phone,
        postal_code="" if hide else order.postal_code,
        address="" if hide else order.address,
        address_detail="" if hide else order.address_detail,
        top_fan=fan_number is not None,
        fan_number=fan_number,
        farmer_note=farmer_note,
    )


def _legacy_refund_settled_at(db, o):
    if o.status != "REFUNDED":
        return None
    return db.scalar(
        select(Refund.settled_at)
        .where(Refund.order_id == o.id)
        .order_by(Refund.created_at.desc())
        .limit(1)
    )


def _legacy_refund_issue(db, o):
    if o.status != "REFUNDED" or o.refund_issue is None or _legacy_refund_settled_at(db, o):
        return None
    return o.refund_issue


def _legacy_producer_orders(db, farm_id, status, product_id):
    from app.admin.models import ManagerEvent
    from app.catalog import service as catalog
    from app.orders.undo import EVENT, current_actions

    if service.expire_overdue_deposits(db, farm_id=farm_id):
        db.commit()
    product_ids = [item.product.id for item in catalog.farm_products(db, farm_id)]
    if not product_ids:
        return []
    reversible = select(ManagerEvent.target_id).where(
        ManagerEvent.event_type == EVENT,
        ManagerEvent.status == "SUCCEEDED",
        ManagerEvent.scope == f"producer-order:{farm_id}",
    )
    query = select(Order).where(
        Order.product_id.in_(product_ids), service.PRODUCER_VISIBLE | Order.id.in_(reversible)
    )
    if status:
        query = query.where(Order.status == status)
    if product_id:
        if product_id not in product_ids:
            raise LookupError(product_id)
        query = query.where(Order.product_id == product_id)
    rows = list(db.scalars(query.order_by(Order.created_at.desc(), Order.id.desc())))
    undo = current_actions(db, rows)
    fans = service.top_fan_numbers(db, farm_id, [row.consumer_id for row in rows])
    notes = (
        dict(
            db.execute(
                select(FarmerNote.order_id, FarmerNote.body).where(
                    FarmerNote.order_id.in_([row.id for row in rows])
                )
            ).all()
        )
        if rows
        else {}
    )
    result = []
    for row in rows:
        view = _legacy_producer_order_view(
            db, row, undo[row.id], fans.get(row.consumer_id), notes.get(row.id)
        )
        if row.status == "CANCELED" and row.paid_at is None and view.undo_action is None:
            continue
        result.append(view)
    return result


def _legacy_order_view(db, o):
    from app.catalog import service as catalog
    from app.catalog.schemas import DateRange
    from app.farms import service as farms

    item = catalog.load_product(db, o.product_id)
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
        product_name=service._short_name(p.name),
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
        deposit_account=farms.deposit_account(farm) if farm and service.holds_stock(o) else None,
        seller_info=farms.seller_info(db, farm) if farm and service.holds_stock(o) else None,
        deposit_due_at=o.deposit_due_at,
        deposit_reported_at=o.deposit_reported_at,
        cancel_reason=o.cancel_reason,
        refund_settled_at=_legacy_refund_settled_at(db, o),
        deposit_issue=o.deposit_issue if o.status == "AWAITING_DEPOSIT" else None,
        refund_issue=_legacy_refund_issue(db, o),
        recipient_name=o.recipient_name,
        recipient_phone=o.recipient_phone,
        postal_code=o.postal_code,
        address=o.address,
        address_detail=o.address_detail,
        actions=service._actions(o),
        farmer_note=_legacy_consumer_farmer_note(db, o),
    )


def _legacy_consumer_farmer_note(db, order):
    if order.refunded_at is not None or order.status not in ("SHIPPED", *service.NOTE_OPEN):
        return None
    note = db.get(FarmerNote, order.id)
    if note is None:
        return None
    if order.status == "SHIPPED":
        return FarmerNoteView(state="SEALED")
    return FarmerNoteView(state="OPEN", body=note.body)


def _legacy_list_orders(db, consumer_id, product_id=None):
    if service.expire_overdue_deposits(db, consumer_id=consumer_id):
        db.commit()
    query = select(Order).where(Order.consumer_id == consumer_id, Order.status != "PENDING_PAYMENT")
    if product_id:
        query = query.where(Order.product_id == product_id)
    orders = list(db.scalars(query))
    orders.sort(
        key=lambda order: (
            "respondDeliveryWindow" in service._actions(order)
            or "confirm" in service._actions(order),
            order.created_at,
            order.id,
        ),
        reverse=True,
    )
    return [_legacy_order_view(db, order) for order in orders]


# ---------------- 데이터 ----------------


def _clone(row, **changes):
    values = {a.key: getattr(row, a.key) for a in row.__mapper__.column_attrs}
    return type(row)(**(values | changes))


class _Seeder:
    def __init__(self, session, tag):
        self.s = session
        self.tag = tag
        self.n = 0
        self.base = now() - timedelta(days=5)

    def _id(self, prefix):
        self.n += 1
        return f"{prefix}-d584{self.tag}-{self.n}"

    def user(self, uid):
        if self.s.get(User, uid) is None:
            self.s.add(User(id=uid, name="김테스트", role="CONSUMER", created_at=self.base))
            self.s.flush()
        return uid

    def order(
        self, consumer_id, product_id, status="PREPARING", paid=True, option_id=None, **extra
    ):
        """o-42를 복제한 주문. 옵션·단계는 그 상품의 첫 옵션·첫 단계."""
        oid = self._id("o")
        if option_id is None:
            option_id = self.s.scalar(
                select(ProductOption.id)
                .where(ProductOption.product_id == product_id)
                .order_by(ProductOption.sort_order)
                .limit(1)
            )
        stage_id = self.s.scalar(
            select(Stage.id).where(Stage.product_id == product_id).order_by(Stage.seq).limit(1)
        )
        self.s.add(
            _clone(
                self.s.get(Order, "o-42"),
                id=oid,
                order_no=oid,
                consumer_id=consumer_id,
                product_id=product_id,
                option_id=option_id,
                stage_id=stage_id,
                status=status,
                paid_at=self.base if paid else None,
                deposit_code=None,
                created_at=self.base + timedelta(minutes=self.n),
                **extra,
            )
        )
        self.s.flush()
        return oid

    def refund(self, order_id, minutes, settled=False):
        self.s.add(
            Refund(
                id=self._id("r"),
                order_id=order_id,
                amount=1000,
                reason="환불",
                actor="SYSTEM",
                created_at=self.base + timedelta(minutes=minutes),
                settled_at=self.base + timedelta(minutes=minutes + 1) if settled else None,
            )
        )
        self.s.flush()

    def hold(self, order_id):
        """입금 대기 주문이 잡은 물량을 기간 물량에 더한다(R-28, 취소 때 되돌릴 수 있게)."""
        order = self.s.get(Order, order_id)
        allocation = self.s.get(StageAllocation, (order.stage_id, order.option_id))
        allocation.reserved_count += order.quantity
        self.s.flush()
        return order_id

    def note(self, order_id, body):
        self.s.add(
            FarmerNote(order_id=order_id, body=body, created_at=self.base, updated_at=self.base)
        )
        self.s.flush()


PRODUCTS = ("p-house", "p-redhyang", "p-josaeng")


def _seed_branches(session):
    """producer_order_view의 갈래(상태·가림·환불 송금·사유·★·쪽지·옵션)를 하나씩 덮는다."""
    d = _Seeder(session, "b")
    a = d.user("u-d584-a")
    house, red, josaeng = PRODUCTS
    due = now() + timedelta(days=1)
    # 입금 대기(결제 전 → 주소 가림), 미승인 사유 있음·없음, 입금했어요 보냄
    d.order(a, house, "AWAITING_DEPOSIT", paid=False, deposit_due_at=due)
    d.order(
        "u-minji",
        red,
        "AWAITING_DEPOSIT",
        paid=False,
        deposit_due_at=due,
        deposit_issue="금액이 달라요",
        deposit_reported_at=d.base,
    )
    # 예약·배송 대기·출하(★ 팬이면 쪽지), 배송 완료·구매 확정(이름까지 가림)
    d.order(a, red, "RESERVED")
    prep = d.order("u-minji", house, "PREPARING")
    d.note(prep, "감사합니다")
    d.note(
        d.order(
            "u-minji", josaeng, "SHIPPED", shipped_at=d.base, carrier="CJ", tracking_number="123"
        ),
        "맛있게 드세요",
    )
    d.note(d.order(a, josaeng, "DELIVERED", delivered_at=d.base), "배송 완료 뒤 열림")
    d.note(d.order(a, house, "COMPLETED", delivered_at=d.base, completed_at=d.base), "확정")
    d.order("u-seojun", house, "COMPLETED", delivered_at=d.base, completed_at=d.base)
    # 환불: 송금 전 + 사유, 송금 완료 + 사유(사유 숨김), 환불 행 여러 개(마지막 행 기준), 행 없음
    r1 = d.order(a, house, "REFUNDED", refunded_at=d.base, refund_issue="계좌 확인 중")
    d.refund(r1, 10)
    r2 = d.order(a, red, "REFUNDED", refunded_at=d.base, refund_issue="지난 사유")
    d.refund(r2, 11, settled=True)
    r3 = d.order("u-minji", josaeng, "REFUNDED", refunded_at=d.base, refund_issue="두 번째")
    d.refund(r3, 12, settled=True)
    d.refund(r3, 20)
    d.order(a, red, "REFUNDED", refunded_at=d.base, refund_issue="이력 없음")
    # 배송 완료 뒤 환불(배송 정보는 계속 가림)
    r5 = d.order(a, house, "REFUNDED", refunded_at=d.base, delivered_at=d.base)
    d.refund(r5, 13, settled=True)
    # 돈 낸 뒤 취소(보임), 돈 없이 취소(안 보임), 결제 전(안 보임)
    d.order(a, josaeng, "CANCELED", paid=True, cancel_reason="소비자 취소")
    d.order(a, josaeng, "CANCELED", paid=False, cancel_reason="입금 기한 초과")
    d.order(a, josaeng, "PENDING_PAYMENT", paid=False)
    # 첫 옵션이 아닌 옵션(라벨이 다름)
    d.order(
        a,
        house,
        "PREPARING",
        option_id=session.scalar(
            select(ProductOption.id)
            .where(ProductOption.product_id == house)
            .order_by(ProductOption.sort_order.desc())
            .limit(1)
        ),
    )
    # 다른 농가 주문(생산자 목록엔 안 보임, 소비자 목록엔 보임), 출하+쪽지(봉함), 환불된 쪽지
    d.order(a, "p-noji", "PREPARING")
    d.note(d.order(a, "p-noji", "SHIPPED", shipped_at=d.base), "봉함")
    r6 = d.order(a, house, "REFUNDED", refunded_at=d.base, delivered_at=d.base)
    d.refund(r6, 14)
    d.note(r6, "환불 뒤엔 안 보임")
    return {
        "cancel": d.hold(d.order(a, red, "AWAITING_DEPOSIT", paid=False, deposit_due_at=due)),
        "confirm": d.hold(d.order(a, house, "AWAITING_DEPOSIT", paid=False, deposit_due_at=due)),
    }


@pytest.fixture
def branches(client, login):
    with get_sessionmaker()() as session, session.begin():
        targets = _seed_branches(session)
    headers = login(PRODUCER)
    # 실행 취소 갈래: 입금 확인(되돌리기 있음), 돈 없이 취소(되돌릴 수 있는 동안만 보임), 출하
    r = client.post(f"/api/orders/{targets['confirm']}/confirm-deposit", headers=headers)
    assert r.status_code == 200, r.text
    r = client.post(
        f"/api/orders/{targets['cancel']}/reject-deposit",
        json={"reason": "입금이 없어요", "cancel": True},
        headers=headers,
    )
    assert r.status_code == 200, r.text
    r = client.post(
        "/api/orders/o-42/ship", json={"trackingNumber": "555", "carrier": "CJ"}, headers=headers
    )
    assert r.status_code == 200, r.text
    return targets


FILTERS = [
    (None, None),
    *(
        (s, None)
        for s in (
            "AWAITING_DEPOSIT",
            "RESERVED",
            "PREPARING",
            "SHIPPED",
            "DELIVERED",
            "COMPLETED",
            "REFUNDED",
            "CANCELED",
            "PENDING_PAYMENT",
        )
    ),
    *((None, p) for p in PRODUCTS),
    ("REFUNDED", "p-house"),
    (None, "p-cheonhye"),
]


def _dump(items):
    return [item.model_dump(by_alias=True) for item in items]


# ---------------- 같은 결과 ----------------


@pytest.mark.parametrize(("status", "product_id"), FILTERS)
def test_AC_17_2_producer_orders_match_legacy(branches, status, product_id):
    with get_sessionmaker()() as db:
        new = _dump(service.producer_orders(db, FARM, status, product_id))
        old = _dump(_legacy_producer_orders(db, FARM, status, product_id))
    assert new == old


def test_producer_orders_api_pages_match_legacy(branches, client, login):
    """API 페이지(cursor·limit)를 이어 붙이면 옛 구현의 전체 목록과 같은 순서다."""
    headers = login(PRODUCER)
    with get_sessionmaker()() as db:
        old = [
            ProducerOrder.model_validate(row).model_dump(mode="json", by_alias=True)
            for row in _dump(_legacy_producer_orders(db, FARM, None, None))
        ]
    for limit in (1, 3, 50):
        got, cursor = [], None
        while True:
            params = {"limit": limit} | ({"cursor": cursor} if cursor else {})
            r = client.get("/api/orders/producer", params=params, headers=headers)
            assert r.status_code == 200, r.text
            got += r.json()["items"]
            cursor = r.json()["nextCursor"]
            if cursor is None:
                break
        assert got == old, limit


CONSUMERS = ("u-d584-a", "u-minji", "u-seojun")


@pytest.mark.parametrize("consumer_id", CONSUMERS)
@pytest.mark.parametrize("product_id", [None, "p-house", "p-noji", "p-josaeng"])
def test_AC_10_1_consumer_orders_match_legacy(branches, consumer_id, product_id):
    """소비자 내 주문(GET /api/orders)도 같은 묶음 조회로 바꿨다. 옛 구현과 같은 결과·순서."""
    with get_sessionmaker()() as db:
        new = _dump(service.list_orders(db, consumer_id, product_id))
        old = _dump(_legacy_list_orders(db, consumer_id, product_id))
    assert new == old


def test_consumer_dataset_really_covers_each_branch(branches):
    with get_sessionmaker()() as db:
        items = service.list_orders(db, "u-d584-a")
    states = {i.farmer_note.state for i in items if i.farmer_note}
    assert states == {"SEALED", "OPEN"}
    assert any(i.status == "REFUNDED" and i.farmer_note is None for i in items)
    assert any(i.refund_settled_at for i in items)
    assert any(i.refund_issue for i in items)
    assert any(i.deposit_account for i in items) and any(not i.deposit_account for i in items)
    assert len({i.farm_id for i in items}) >= 2


def test_branch_dataset_really_covers_each_branch(branches):
    """같은 결과 비교가 빈 값끼리의 비교가 아님을 확인한다."""
    with get_sessionmaker()() as db:
        items = service.producer_orders(db, FARM, None, None)
    ids = {i.order_id for i in items}
    assert branches["cancel"] in ids  # 돈 없이 취소됐지만 되돌릴 수 있어 보임
    assert any(i.undo_action for i in items)
    assert any(i.top_fan for i in items) and any(not i.top_fan for i in items)
    assert any(i.farmer_note for i in items)
    assert any(i.deposit_issue for i in items)
    refunded = [i for i in items if i.status == "REFUNDED"]
    assert any(i.refund_settled_at for i in refunded)
    assert any(i.refund_settled_at is None for i in refunded)
    assert any(i.refund_issue for i in refunded)
    assert any(i.recipient_name == "○○○" for i in items)
    assert any(i.address == "" for i in items) and any(i.address for i in items)
    assert len({i.option_label for i in items if i.product_id == "p-house"}) >= 2
    assert len({i.product_id for i in items}) >= 3


# ---------------- 조회 수 ----------------


class _QueryCounter:
    def __init__(self):
        self.count = 0

    def __call__(self, *args, **kwargs):
        self.count += 1

    def __enter__(self):
        event.listen(get_engine(), "before_cursor_execute", self)
        return self

    def __exit__(self, *exc):
        event.remove(get_engine(), "before_cursor_execute", self)


def _pad_orders(total):
    """농가 주문을 total개 더 만든다. 상품 셋에 고루, 셋에 하나는 환불(송금 전 사유)."""
    with get_sessionmaker()() as session, session.begin():
        d = _Seeder(session, f"n{total}")
        consumer = d.user("u-d584-n")
        for i in range(total):
            if i % 3 == 0:
                oid = d.order(
                    consumer, PRODUCTS[i % 3], "REFUNDED", refunded_at=d.base, refund_issue="사유"
                )
                d.refund(oid, i)
            else:
                d.order(consumer, PRODUCTS[i % 3], ("RESERVED", "PREPARING")[i % 2])


def _count(fn):
    with get_sessionmaker()() as db, _QueryCounter() as counter:
        items = fn(db)
    return counter.count, len(items)


def _api_count(client, headers):
    with _QueryCounter() as counter:
        r = client.get("/api/orders/producer", params={"limit": 50}, headers=headers)
    assert r.status_code == 200, r.text
    return counter.count


def test_producer_orders_query_count_does_not_grow_with_orders(client, login):
    headers = login(PRODUCER)
    _pad_orders(3)
    small, n_small = _count(lambda db: service.producer_orders(db, FARM, None, None))
    api_small = _api_count(client, headers)
    _pad_orders(47)
    large, n_large = _count(lambda db: service.producer_orders(db, FARM, None, None))
    api_large = _api_count(client, headers)
    print(
        f"DEV-584 queries: service {n_small} orders={small}, {n_large} orders={large}; "
        f"api limit=50 {api_small} / {api_large}"
    )
    assert n_large == n_small + 47
    assert large == small
    assert api_large == api_small


def test_consumer_orders_query_count_does_not_grow_with_orders():
    """소비자 한 명의 주문 3개와 50개(상품 셋·환불 섞임)에서 조회 수가 같다."""
    _pad_orders(3)
    small, n_small = _count(lambda db: service.list_orders(db, "u-d584-n"))
    _pad_orders(47)
    large, n_large = _count(lambda db: service.list_orders(db, "u-d584-n"))
    print(f"DEV-584 consumer queries: {n_small} orders={small}, {n_large} orders={large}")
    assert (n_small, n_large) == (3, 50)
    assert large == small
