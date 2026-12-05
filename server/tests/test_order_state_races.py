"""DEV-585: 동시에 들어온 주문 상태 전이(R-28, AC-09-2·8·9, AC-17-5, AC-11-3).

주문을 잠그기 전에 한 번 읽고, 상품·주문을 잠근 뒤 다시 읽는 경로는 다시 읽을 때 세션의 옛 객체를
그대로 받으면(SQLAlchemy identity map) 그사이 다른 요청이 바꾼 상태를 못 본다.
테스트는 '문' 세션으로 상품(또는 주문) 행을 먼저 잠가 두고, 두 요청이 모두 첫 조회를 마치고
잠금을 기다리는 것을 `pg_stat_activity`로 확인한 뒤 문을 연다. 먼저 보낸 요청이 먼저 잠금을 얻는다.
그래서 결과는 타이밍에 기대지 않는다.

확인하는 불변식: 마지막 상태가 한 요청씩 차례로 했을 때 나올 수 있는 결과 중 하나이고,
물량은 한 번만 움직이고, 결제·환불 행은 한 번만 생긴다.
"""

import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager

from sqlalchemy import func, select, text

from app.catalog.models import Product, StageAllocation
from app.core.db import get_sessionmaker
from app.notifications.models import Notification
from app.orders.models import Order, Payment, Refund
from tests.test_orders import deposit, key, order_body, reserve

KANG_NOTE_ORDER = "o-42"  # 시드: u-minji, 강 농가 p-house, 배송 대기, ★ 우리 팬
PROPOSED_ORDER = "o-11"  # 시드: u-minji, 한라 농가 p-noji, 배송 대기, 받는 시기 변경 제안


def _waiting() -> int:
    with get_sessionmaker()() as session:
        return session.scalar(
            text(
                "select count(*) from pg_stat_activity where datname = current_database()"
                " and wait_event_type = 'Lock' and pid <> pg_backend_pid()"
            )
        )


@contextmanager
def _gate(order_id: str, *, product: bool = True, order: bool = False):
    """상품(기본)·주문 행을 잠가 둔 세션. 블록을 나오면 롤백해 잠금을 푼다."""
    session = get_sessionmaker()()
    try:
        product_id = session.scalar(select(Order.product_id).where(Order.id == order_id))
        if product:
            session.execute(select(Product.id).where(Product.id == product_id).with_for_update())
        if order:
            session.execute(select(Order.id).where(Order.id == order_id).with_for_update())
        yield
    finally:
        session.rollback()
        session.close()


def race(order_id: str, calls: list[Callable], *, product: bool = True, order: bool = False):
    """calls를 차례로 보내 각각 잠금에서 기다리게 한 뒤 한꺼번에 푼다.

    응답은 보낸 순서로 돌려준다.
    """
    base = _waiting()
    with ThreadPoolExecutor(max_workers=len(calls)) as pool:
        futures = []
        with _gate(order_id, product=product, order=order):
            for i, call in enumerate(calls, start=1):
                futures.append(pool.submit(call))
                deadline = time.monotonic() + 10
                while _waiting() < base + i:
                    assert time.monotonic() < deadline, "요청이 잠금에서 기다리지 않았다"
                    time.sleep(0.01)
        return [f.result(timeout=30) for f in futures]


def state(order_id: str) -> dict:
    with get_sessionmaker()() as session:
        o = session.get(Order, order_id)
        payment = session.scalar(select(Payment).where(Payment.order_id == order_id))
        refunds = list(session.scalars(select(Refund).where(Refund.order_id == order_id)))
        reserved = session.scalar(
            select(StageAllocation.reserved_count).where(
                StageAllocation.stage_id == o.stage_id, StageAllocation.option_id == o.option_id
            )
        )
        return {
            "status": o.status,
            "quantity": o.quantity,
            "released": o.released_quantity,
            "paid_at": o.paid_at,
            "shipped_at": o.shipped_at,
            "deposit_reported_at": o.deposit_reported_at,
            "payment": payment.status if payment else None,
            "payment_amount": payment.amount if payment else None,
            "refunds": [(r.amount, r.actor) for r in refunds],
            "reserved": reserved,
        }


def _awaiting(client, login) -> str:
    consumer = login("u-seojun")
    order = client.post("/api/orders", headers=consumer | key(), json=order_body()).json()
    assert deposit(client, consumer, order["orderId"]).status_code == 200
    return order["orderId"]


def _paid(client, login) -> str:
    consumer = login("u-seojun")
    order = client.post("/api/orders", headers=consumer | key(), json=order_body()).json()
    reserve(client, consumer, order["orderId"], login=login)
    return order["orderId"]


def _cancel(client, headers, order_id):
    return lambda: client.post(f"/api/orders/{order_id}/cancel", headers=headers)


def _confirm(client, headers, order_id):
    return lambda: client.post(f"/api/orders/{order_id}/confirm-deposit", headers=headers)


def _admin_confirm(client, headers, order_id):
    return lambda: client.post(
        f"/admin/orders/{order_id}/confirm-deposit", headers=headers | key()
    )


def _ship(client, headers, order_id):
    return lambda: client.post(
        f"/api/orders/{order_id}/ship",
        headers=headers,
        json={"trackingNumber": "1234", "carrier": "CJ"},
    )


def assert_canceled_once(s: dict, before_reserved: int):
    """입금 전 취소: 돈 없이 끝나고 잡아 둔 물량을 한 번만 돌려준다."""
    assert s["status"] == "CANCELED", s
    assert (s["paid_at"], s["payment"], s["refunds"]) == (None, None, []), s
    assert s["released"] == s["quantity"], s
    assert s["reserved"] == before_reserved - s["quantity"], s


def assert_refunded_once(s: dict, before_reserved: int, actor: str):
    """출하 전 환불: 결제 전액 환불 행 하나, 물량 한 번 반환."""
    assert s["status"] == "REFUNDED", s
    assert s["payment"] == "REFUNDED", s
    assert s["refunds"] == [(s["payment_amount"], actor)], s
    assert s["shipped_at"] is None, s
    assert s["released"] == s["quantity"], s
    assert s["reserved"] == before_reserved - s["quantity"], s


def assert_paid_untouched(s: dict, before_reserved: int, status: str = "PREPARING"):
    assert s["status"] == status, s
    assert s["paid_at"] is not None and s["payment"] == "APPROVED", s
    assert (s["refunds"], s["released"], s["reserved"]) == ([], 0, before_reserved), s


# 입금 대기 주문 ----------------------------------------------------------------------------


def test_AC_09_2_double_cancel_before_deposit_releases_stock_once(client, login):
    order_id = _awaiting(client, login)
    consumer = login("u-seojun")
    before = state(order_id)["reserved"]

    results = race(order_id, [_cancel(client, consumer, order_id)] * 2)

    assert [r.status_code for r in results] == [200, 200], [r.text for r in results]
    assert_canceled_once(state(order_id), before)


def test_AC_09_8_producer_confirm_then_consumer_cancel_refunds_paid_order(client, login):
    """확인이 먼저 끝나면 취소는 결제된 주문의 취소(환불)다.

    돈 받은 주문이 환불 없이 CANCELED면 안 된다.
    """
    order_id = _awaiting(client, login)
    consumer, producer = login("u-seojun"), login("u-kang")
    before = state(order_id)["reserved"]

    confirmed, canceled = race(
        order_id, [_confirm(client, producer, order_id), _cancel(client, consumer, order_id)]
    )

    assert confirmed.status_code == 200, confirmed.text
    assert canceled.status_code == 200, canceled.text
    assert_refunded_once(state(order_id), before, "CONSUMER")


def test_AC_09_8_consumer_cancel_then_producer_confirm_is_rejected(client, login):
    order_id = _awaiting(client, login)
    consumer, producer = login("u-seojun"), login("u-kang")
    before = state(order_id)["reserved"]

    canceled, confirmed = race(
        order_id, [_cancel(client, consumer, order_id), _confirm(client, producer, order_id)]
    )

    assert canceled.status_code == 200, canceled.text
    assert confirmed.status_code == 409, confirmed.text
    assert_canceled_once(state(order_id), before)


def test_AC_09_8_admin_confirm_then_consumer_cancel_refunds_paid_order(
    client, login, admin_headers
):
    order_id = _awaiting(client, login)
    consumer = login("u-seojun")
    before = state(order_id)["reserved"]

    confirmed, canceled = race(
        order_id,
        [_admin_confirm(client, admin_headers, order_id), _cancel(client, consumer, order_id)],
    )

    assert confirmed.status_code == 200, confirmed.text
    assert canceled.status_code == 200, canceled.text
    assert_refunded_once(state(order_id), before, "CONSUMER")


def test_AC_09_8_consumer_cancel_then_admin_confirm_is_rejected(client, login, admin_headers):
    """취소가 먼저 끝나면 운영자 입금 확인은 409. 취소된 주문이 배송 대기로 살아나면 안 된다."""
    order_id = _awaiting(client, login)
    consumer = login("u-seojun")
    before = state(order_id)["reserved"]

    canceled, confirmed = race(
        order_id,
        [_cancel(client, consumer, order_id), _admin_confirm(client, admin_headers, order_id)],
    )

    assert canceled.status_code == 200, canceled.text
    assert confirmed.status_code == 409, confirmed.text
    assert_canceled_once(state(order_id), before)


def test_AC_09_9_producer_reject_cancel_then_consumer_cancel_releases_once(client, login):
    order_id = _awaiting(client, login)
    consumer, producer = login("u-seojun"), login("u-kang")
    before = state(order_id)["reserved"]

    rejected, canceled = race(
        order_id,
        [
            lambda: client.post(
                f"/api/orders/{order_id}/reject-deposit",
                headers=producer,
                json={"reason": "입금 확인이 안 돼요", "cancel": True},
            ),
            _cancel(client, consumer, order_id),
        ],
    )

    assert rejected.status_code == 200, rejected.text
    assert canceled.status_code == 200, canceled.text
    assert_canceled_once(state(order_id), before)
    with get_sessionmaker()() as session:
        reason = session.get(Order, order_id).cancel_reason
    assert reason.startswith("입금 미승인"), reason


def test_AC_09_3_concurrent_deposit_requests_reserve_once(client, login):
    """멱등 키가 다른 입금 안내 두 번(앱 재시도·두 기기)도 물량은 한 번만 잡는다."""
    consumer = login("u-seojun")
    order_id = client.post("/api/orders", headers=consumer | key(), json=order_body()).json()[
        "orderId"
    ]
    with get_sessionmaker()() as session:
        o = session.get(Order, order_id)
        before = session.scalar(
            select(StageAllocation.reserved_count).where(
                StageAllocation.stage_id == o.stage_id, StageAllocation.option_id == o.option_id
            )
        )
        notified = session.scalar(select(func.count()).select_from(Notification))

    results = race(order_id, [lambda: deposit(client, consumer, order_id)] * 2)

    assert [r.status_code for r in results] == [200, 200], [r.text for r in results]
    assert results[0].json()["depositCode"] == results[1].json()["depositCode"]
    s = state(order_id)
    assert (s["status"], s["reserved"]) == ("AWAITING_DEPOSIT", before + s["quantity"]), s
    with get_sessionmaker()() as session:
        # 농가 새 주문 알림도 한 번(DEV-495)
        assert session.scalar(select(func.count()).select_from(Notification)) <= notified + 1


def test_AC_09_8_confirm_then_deposit_report_is_rejected(client, login):
    """확인이 먼저 끝나면 '입금했어요'는 409(한 요청씩일 때와 같음).

    확인된 주문에 신호가 남지 않는다.
    """
    order_id = _awaiting(client, login)
    consumer, producer = login("u-seojun"), login("u-kang")

    confirmed, reported = race(
        order_id,
        [
            _confirm(client, producer, order_id),
            lambda: client.post(f"/api/orders/{order_id}/deposit-reported", headers=consumer),
        ],
        product=False,
        order=True,
    )

    assert confirmed.status_code == 200, confirmed.text
    assert reported.status_code == 409, reported.text
    s = state(order_id)
    assert (s["status"], s["deposit_reported_at"]) == ("PREPARING", None), s


# 결제된 주문 -------------------------------------------------------------------------------


def test_AC_09_2_double_cancel_after_payment_refunds_once(client, login):
    order_id = _paid(client, login)
    consumer = login("u-seojun")
    before = state(order_id)["reserved"]

    results = race(order_id, [_cancel(client, consumer, order_id)] * 2)

    assert [r.status_code for r in results] == [200, 200], [r.text for r in results]
    assert_refunded_once(state(order_id), before, "CONSUMER")


def test_AC_17_5_ship_then_consumer_cancel_is_rejected(client, login):
    """출하가 먼저 끝나면 소비자 취소는 409. 출하된 주문이 환불·물량 반환되면 안 된다."""
    order_id = _paid(client, login)
    consumer, producer = login("u-seojun"), login("u-kang")
    before = state(order_id)["reserved"]

    shipped, canceled = race(
        order_id, [_ship(client, producer, order_id), _cancel(client, consumer, order_id)]
    )

    assert shipped.status_code == 200, shipped.text
    assert canceled.status_code == 409, canceled.text
    s = state(order_id)
    assert s["shipped_at"] is not None, s
    assert_paid_untouched(s, before, status="SHIPPED")


def test_AC_17_5_consumer_cancel_then_ship_is_rejected(client, login):
    order_id = _paid(client, login)
    consumer, producer = login("u-seojun"), login("u-kang")
    before = state(order_id)["reserved"]

    canceled, shipped = race(
        order_id, [_cancel(client, consumer, order_id), _ship(client, producer, order_id)]
    )

    assert canceled.status_code == 200, canceled.text
    assert shipped.status_code == 409, shipped.text
    assert_refunded_once(state(order_id), before, "CONSUMER")


def test_AC_11_3_consumer_cancel_then_admin_refund_is_rejected(client, login, admin_headers):
    order_id = _paid(client, login)
    consumer = login("u-seojun")
    before = state(order_id)["reserved"]

    canceled, refunded = race(
        order_id,
        [
            _cancel(client, consumer, order_id),
            lambda: client.post(
                f"/admin/orders/{order_id}/refund",
                headers=admin_headers | key(),
                json={"reason": "운영자 환불"},
            ),
        ],
    )

    assert canceled.status_code == 200, canceled.text
    assert refunded.status_code == 409, refunded.text  # 이미 환불된 주문 = 한 요청씩일 때와 같음
    assert_refunded_once(state(order_id), before, "CONSUMER")


def test_AC_11_3_delivery_window_refund_and_cancel_refund_once(client, login):
    minji = login("u-minji")
    before = state(PROPOSED_ORDER)["reserved"]

    declined, canceled = race(
        PROPOSED_ORDER,
        [
            lambda: client.post(
                f"/api/orders/{PROPOSED_ORDER}/delivery-window-response",
                headers=minji,
                json={"choice": "refund"},
            ),
            _cancel(client, minji, PROPOSED_ORDER),
        ],
    )

    assert declined.status_code == 200, declined.text
    assert canceled.status_code == 200, canceled.text
    assert_refunded_once(state(PROPOSED_ORDER), before, "CONSUMER")


def test_AC_17_11_harvest_and_cancel_end_in_one_legal_state(client, login):
    """수확 시작은 잠그는 SELECT가 첫 조회이고, WHERE status='RESERVED'를 잠근 뒤 다시 본다."""
    from tests.test_harvest_start import _new_reserved

    for first in ("harvest", "cancel"):
        consumer, producer = login("u-seojun"), login("u-kang")
        order_id = _new_reserved(client, login)
        before = state(order_id)["reserved"]
        calls = [
            lambda producer=producer, order_id=order_id: client.post(
                "/api/orders/producer/harvest-orders",
                headers=producer | key(),
                json={"orderIds": [order_id]},
            ),
            _cancel(client, consumer, order_id),
        ]
        if first == "cancel":
            calls.reverse()
        results = race(order_id, calls, product=False, order=True)
        assert all(r.status_code == 200 for r in results), [r.text for r in results]
        assert_refunded_once(state(order_id), before, "CONSUMER")


def test_AC_FAN_3_ship_then_farmer_note_is_rejected(client, login):
    kang = login("u-kang")
    shipped, noted = race(
        KANG_NOTE_ORDER,
        [
            _ship(client, kang, KANG_NOTE_ORDER),
            lambda: client.put(
                f"/api/orders/{KANG_NOTE_ORDER}/farmer-note",
                headers=kang,
                json={"body": "고마워요"},
            ),
        ],
        product=False,
        order=True,
    )

    assert shipped.status_code == 200, shipped.text
    assert noted.status_code == 409, noted.text

