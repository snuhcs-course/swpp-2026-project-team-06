"""DEV-582: 조회 때 도는 입금 기한 만료 검사(R-28, AC-09-7).

- 기한 지난 입금 대기는 다음 조회에서 바로 '입금 기한 초과'로 보인다.
- 만료의 부수 효과(물량 반환·상태·사유)는 여러 번·동시에 읽어도 한 번만 일어난다.
- 만료할 주문이 없는 조회는 쓰기를 하지 않고, 생산자 조회의 만료 검사는 SELECT 한 번이다.
"""

from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager

from sqlalchemy import event, func, select

from app.admin.models import ManagerEvent
from app.core.db import get_engine, get_sessionmaker
from app.notifications.models import Notification
from app.orders.models import Order
from tests.test_orders import allocation, deposit, key, order_body

DUE_PASSED = "2026-10-08T10:00:01+09:00"
TODAY = "2026-10-07T10:00:00+09:00"
READS = (
    ("producer", "/api/orders/producer/dashboard"),
    ("producer", "/api/orders/producer"),
    ("consumer", "/api/orders"),
)


@contextmanager
def captured():
    statements: list[str] = []

    def before(conn, cursor, statement, params, context, executemany):
        statements.append(" ".join(statement.split()))

    engine = get_engine()
    event.listen(engine, "before_cursor_execute", before)
    try:
        yield statements
    finally:
        event.remove(engine, "before_cursor_execute", before)


def writes(statements: list[str]) -> list[str]:
    return [s for s in statements if s.split(" ", 1)[0].upper() in ("INSERT", "UPDATE", "DELETE")]


@contextmanager
def clock(value: str):
    from app.core import config

    config.get_settings().fixed_now = value
    try:
        yield
    finally:
        config.get_settings().fixed_now = TODAY


def stored(order_id: str) -> Order:
    with get_sessionmaker()() as session:
        return session.get(Order, order_id)


def counts() -> tuple[int, int]:
    with get_sessionmaker()() as session:
        return (
            session.scalar(select(func.count()).select_from(Notification)),
            session.scalar(select(func.count()).select_from(ManagerEvent)),
        )


def awaiting(client, login) -> tuple[dict, str]:
    headers = login("u-seojun")
    order = client.post("/api/orders", headers=headers | key(), json=order_body()).json()
    assert deposit(client, headers, order["orderId"]).status_code == 200
    assert allocation().reserved_count == 39
    return headers, order["orderId"]


def test_AC_09_7_overdue_deposit_expires_on_next_producer_read_once(client, login):
    consumer, order_id = awaiting(client, login)
    producer = login("u-kang")
    before = counts()
    with clock(DUE_PASSED):
        # 생산자 현황을 먼저 읽어도 만료되고, 다른 조회를 여러 번 해도 물량은 한 번만 돌아온다
        for _ in range(2):
            for who, url in READS:
                response = client.get(url, headers=producer if who == "producer" else consumer)
                assert response.status_code == 200, (url, response.text)
        detail = client.get(f"/api/orders/{order_id}", headers=consumer).json()
    assert detail["status"] == "CANCELED"
    assert detail["cancelReason"] == "입금 기한 초과"
    order = stored(order_id)
    assert (order.status, order.released_quantity) == ("CANCELED", order.quantity)
    assert allocation().reserved_count == 38
    # 만료는 알림·운영자 감사 기록을 만들지 않는다(지금 동작 그대로)
    assert counts() == before


def test_AC_09_7_overdue_deposit_expires_on_consumer_detail_read(client, login):
    consumer, order_id = awaiting(client, login)
    with clock(DUE_PASSED):
        first = client.get(f"/api/orders/{order_id}", headers=consumer).json()
        again = client.get(f"/api/orders/{order_id}", headers=consumer).json()
    assert first["status"] == again["status"] == "CANCELED"
    assert allocation().reserved_count == 38


def test_AC_09_7_concurrent_reads_release_stock_once(client, login):
    consumer, order_id = awaiting(client, login)
    producer = login("u-kang")
    calls = [
        ("/api/orders/producer/dashboard", producer),
        ("/api/orders/producer", producer),
        ("/api/orders", consumer),
        (f"/api/orders/{order_id}", consumer),
    ] * 3

    with clock(DUE_PASSED), ThreadPoolExecutor(max_workers=len(calls)) as pool:
        results = list(pool.map(lambda call: client.get(call[0], headers=call[1]), calls))

    assert [r.status_code for r in results] == [200] * len(calls)
    order = stored(order_id)
    assert (order.status, order.released_quantity) == ("CANCELED", order.quantity)
    assert allocation().reserved_count == 38


def test_AC_09_7_producer_read_leaves_other_farms_orders(client, login, other_farm_headers):
    """농가 범위: 다른 농가 생산자의 조회는 이 농가 주문을 만료하지 않는다."""
    _, order_id = awaiting(client, login)
    with clock(DUE_PASSED):
        for url in ("/api/orders/producer/dashboard", "/api/orders/producer"):
            assert client.get(url, headers=other_farm_headers).status_code == 200
    assert stored(order_id).status == "AWAITING_DEPOSIT"
    assert allocation().reserved_count == 39


def test_AC_09_7_reads_with_nothing_to_expire_do_not_write(client, login):
    consumer, order_id = awaiting(client, login)
    producer = login("u-kang")
    for who, url in (*READS, ("consumer", f"/api/orders/{order_id}")):
        headers = producer if who == "producer" else consumer
        client.get(url, headers=headers)  # 첫 조회의 준비 쓰기(있다면)는 빼고 잰다
        with captured() as statements:
            assert client.get(url, headers=headers).status_code == 200
        assert writes(statements) == [], url
        assert not any("FOR UPDATE" in s for s in statements), url
    assert stored(order_id).status == "AWAITING_DEPOSIT"


def test_AC_09_7_producer_expiry_check_is_one_select(client, login):
    """생산자 현황·목록의 만료 검사는 농가 상품을 하위 쿼리로 거른 SELECT 한 번이다.

    예전에는 상품 전체(상품·옵션·기간·가격·물량 5개 쿼리)를 먼저 읽었다.
    """
    awaiting(client, login)
    producer = login("u-kang")
    for url in ("/api/orders/producer/dashboard", "/api/orders/producer"):
        with captured() as statements:
            assert client.get(url, headers=producer).status_code == 200
        candidates = [
            i for i, s in enumerate(statements)
            if s.startswith("SELECT orders.") and "orders.deposit_reported_at IS NULL" in s
        ]
        assert len(candidates) == 1, url
        check = statements[candidates[0]]
        assert "FROM products WHERE products.farm_id" in check, check
        # 만료 검사 앞에는 인증(사용자·농가)만 있고 상품을 읽지 않는다
        assert not any(
            "FROM product_options" in s for s in statements[: candidates[0]]
        ), url
