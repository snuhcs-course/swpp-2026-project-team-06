"""DEV-551 FEAT-17 AC-17-14: 생산자 주문 응답의 shippedAt(출하 탭 정렬 기준).

정렬 자체는 앱이 한다(목록을 cursor로 모두 받은 뒤 출하 탭만). 서버는 출하 시각을 싣고,
목록 순서(주문 시각순)는 바꾸지 않는다.
"""

from datetime import UTC, datetime

from app.core.db import get_sessionmaker
from app.orders.models import Order
from tests.test_producer_order_undo import action, ok, rows, token, undo, waiting


def shipped(client, login):
    oid, consumer, producer = waiting(client, login)
    action(client, producer, oid, "confirm-deposit")
    return oid, producer, action(client, producer, oid, "ship", {})


def test_AC_17_14_ship_response_and_list_carry_shipped_at(client, login):
    oid, producer, row = shipped(client, login)
    assert row["status"] == "SHIPPED"
    assert row["shippedAt"]
    with get_sessionmaker()() as db:
        stored = db.get(Order, oid).shipped_at
    assert datetime.fromisoformat(row["shippedAt"]) == stored
    listed = rows(client, producer)[oid]["shippedAt"]
    assert datetime.fromisoformat(listed) == datetime.fromisoformat(row["shippedAt"])


def test_AC_17_14_orders_before_shipping_have_null_shipped_at(client, login):
    oid, _, producer = waiting(client, login)
    assert rows(client, producer)[oid]["shippedAt"] is None
    preparing = action(client, producer, oid, "confirm-deposit")
    assert preparing["shippedAt"] is None


def test_AC_17_14_shipment_undo_clears_shipped_at(client, login):
    oid, producer, row = shipped(client, login)
    restored = ok(undo(client, producer, oid, token(row, "PREPARING")))
    assert restored["status"] == "PREPARING"
    assert restored["shippedAt"] is None
    assert rows(client, producer)[oid]["shippedAt"] is None


def test_AC_17_14_list_keeps_order_time_sort_and_exposes_each_shipped_at(client, login):
    first, producer, _ = shipped(client, login)
    second, _, _ = shipped(client, login)
    # 테스트 시계는 고정(FIXED_NOW)이라 시각을 직접 둔다: first는 먼저 주문하고 나중에 출하했다
    created = {
        first: datetime(2026, 12, 1, 9, 0, tzinfo=UTC),
        second: datetime(2026, 12, 1, 10, 0, tzinfo=UTC),
    }
    times = {
        first: datetime(2026, 12, 2, 15, 0, tzinfo=UTC),
        second: datetime(2026, 12, 2, 9, 0, tzinfo=UTC),
    }
    with get_sessionmaker()() as db, db.begin():
        for oid, at in times.items():
            order = db.get(Order, oid)
            order.created_at, order.shipped_at = created[oid], at
    url = "/api/orders/producer?limit=50&status=SHIPPED"
    items = ok(client.get(url, headers=producer))["items"]
    ids = [r["orderId"] for r in items]
    # 서버 목록은 주문 시각 최신순 그대로(나중에 만든 second가 앞)
    assert ids.index(second) < ids.index(first)
    by_id = {r["orderId"]: r for r in items}
    for oid, at in times.items():
        assert datetime.fromisoformat(by_id[oid]["shippedAt"]) == at
