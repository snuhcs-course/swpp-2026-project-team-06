"""DEV-542: 한 주문 상한 10박스(AC-08-11)와 남은 박스 수 안내(AC-08-12).

입금 안내부터 물량을 잡으므로(R-28) 한 사람이 남은 물량을 다 잡지 못하게 한 주문을 10박스로 막는다.
요청보다 적게 남았으면 '품절' 대신 남은 박스 수(NOT_ENOUGH_LEFT)를 알리고,
0박스일 때만 품절 사유를 쓴다.
"""

from sqlalchemy import update

from app.catalog.models import Product, StageAllocation
from app.core.db import get_sessionmaker
from tests.test_orders import allocation, deposit, key, order_body


def _set_reserved(reserved: int, stage_id: str = "st-house-1", option_id: str = "opt-5") -> None:
    with get_sessionmaker()() as session, session.begin():
        session.execute(
            update(StageAllocation)
            .where(StageAllocation.stage_id == stage_id, StageAllocation.option_id == option_id)
            .values(reserved_count=reserved)
        )


def _set_stock(quantity: int, stage_id: str = "st-house-1", option_id: str = "opt-5") -> None:
    with get_sessionmaker()() as session, session.begin():
        session.execute(
            update(StageAllocation)
            .where(StageAllocation.stage_id == stage_id, StageAllocation.option_id == option_id)
            .values(quantity=quantity)
        )


def _limit_total_boxes(client, login, boxes: int) -> None:
    """p-house의 총 판매 한도를 지금 사용량 + 5kg 상자 boxes개로 맞춘다."""
    producer = login("u-kang")
    product = client.get("/api/products/mine/p-house", headers=producer).json()
    committed = product["reservedGrams"] + product["shippedGrams"]
    response = client.put(
        "/api/products/p-house/sales-settings",
        headers=producer | key(),
        json={
            "salesLimitGrams": committed + boxes * 5_000,
            "salesPaused": False,
            "version": product["version"],
        },
    )
    assert response.status_code == 200, response.text


def test_AC_08_11_more_than_ten_boxes_is_rejected_with_its_own_reason(client, login):
    headers = login("u-seojun")
    _set_stock(allocation().reserved_count + 40)

    over = client.post("/api/orders", headers=headers | key(), json=order_body(quantity=11))

    assert over.status_code == 409
    details = over.json()["details"]
    assert details["reason"] == "QUANTITY_LIMIT"
    assert details["maxQuantity"] == 10
    assert details["optionId"] == "opt-5"
    assert "remainingQuantity" not in details


def test_AC_08_11_ten_boxes_can_be_ordered_and_held(client, login):
    headers = login("u-seojun")
    _set_stock(allocation().reserved_count + 40)
    before = allocation().reserved_count

    created = client.post("/api/orders", headers=headers | key(), json=order_body(quantity=10))
    assert created.status_code == 200, created.text
    held = deposit(client, headers, created.json()["orderId"])

    assert held.status_code == 200, held.text
    assert held.json()["status"] == "AWAITING_DEPOSIT"
    assert allocation().reserved_count == before + 10


def test_AC_08_11_cap_is_checked_before_sales_pause(client, login):
    with get_sessionmaker()() as session, session.begin():
        session.execute(update(Product).where(Product.id == "p-house").values(sales_paused=True))

    response = client.post(
        "/api/orders", headers=login("u-seojun") | key(), json=order_body(quantity=11)
    )

    assert response.status_code == 409
    assert response.json()["details"]["reason"] == "QUANTITY_LIMIT"


def test_AC_08_12_fewer_boxes_left_than_asked_returns_how_many_are_left(client, login):
    headers = login("u-seojun")
    _set_reserved(allocation().quantity - 2)

    short = client.post("/api/orders", headers=headers | key(), json=order_body(quantity=3))

    assert short.status_code == 409
    details = short.json()["details"]
    assert details["reason"] == "NOT_ENOUGH_LEFT"
    assert details["remainingQuantity"] == 2
    assert details["optionId"] == "opt-5"
    assert "2박스" in short.json()["message"]
    # 남은 수로 바꾸면 예약할 수 있다
    ok = client.post("/api/orders", headers=headers | key(), json=order_body(quantity=2))
    assert ok.status_code == 200, ok.text


def test_AC_08_12_total_weight_left_is_counted_in_boxes(client, login):
    _limit_total_boxes(client, login, 2)

    short = client.post(
        "/api/orders", headers=login("u-seojun") | key(), json=order_body(quantity=3)
    )

    assert short.status_code == 409
    assert short.json()["details"]["reason"] == "NOT_ENOUGH_LEFT"
    assert short.json()["details"]["remainingQuantity"] == 2


def test_AC_08_12_deposit_after_someone_else_bought_returns_how_many_are_left(client, login):
    first, second = login("u-seojun"), login("u-minji")
    _set_reserved(allocation().quantity - 4)
    mine = client.post("/api/orders", headers=first | key(), json=order_body(quantity=3)).json()
    theirs = client.post("/api/orders", headers=second | key(), json=order_body(quantity=3)).json()

    assert deposit(client, first, mine["orderId"]).status_code == 200
    late = deposit(client, second, theirs["orderId"])

    assert late.status_code == 409
    assert late.json()["details"]["reason"] == "NOT_ENOUGH_LEFT"
    assert late.json()["details"]["remainingQuantity"] == 1
    assert allocation().reserved_count == allocation().quantity - 1


def test_AC_08_12_sold_out_only_when_no_box_is_left(client, login):
    headers = login("u-seojun")
    _set_reserved(allocation().quantity)

    period = client.post("/api/orders", headers=headers | key(), json=order_body(quantity=2))
    assert period.status_code == 409
    assert period.json()["details"]["reason"] == "SOLD_OUT"
    assert period.json()["details"]["remainingQuantity"] == 0

    _set_reserved(0)
    _limit_total_boxes(client, login, 0)
    total = client.post("/api/orders", headers=headers | key(), json=order_body(quantity=1))
    assert total.status_code == 409
    assert total.json()["details"]["reason"] == "TOTAL_LIMIT_REACHED"
    assert total.json()["details"]["remainingQuantity"] == 0
