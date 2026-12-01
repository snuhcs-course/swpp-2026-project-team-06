"""DEV-364 AC-FAN-2·3: ★ 우리 팬 표시와 농부님의 쪽지 (docs/spec/customer-engagement.md)."""

import pytest
from sqlalchemy import update

from app.core.clock import now
from app.core.db import get_sessionmaker
from app.engagement.models import FollowReceipt
from app.orders.models import FarmerNote, Order

NOTE = "/api/orders/o-42/farmer-note"


def set_order(order_id: str, **fields):
    with get_sessionmaker()() as db, db.begin():
        order = db.get(Order, order_id)
        for key, value in fields.items():
            setattr(order, key, value)


def set_fan_number(consumer_id: str, farm_id: str, number: int):
    with get_sessionmaker()() as db, db.begin():
        db.execute(
            update(FollowReceipt)
            .where(FollowReceipt.consumer_id == consumer_id, FollowReceipt.farm_id == farm_id)
            .values(fan_number=number)
        )


def producer_order(client, headers, order_id="o-42"):
    response = client.get("/api/orders/producer?limit=50", headers=headers)
    assert response.status_code == 200, response.text
    return next(o for o in response.json()["items"] if o["orderId"] == order_id)


def consumer_note(client, headers, order_id="o-42"):
    response = client.get(f"/api/orders/{order_id}", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()["farmerNote"]


@pytest.fixture
def kang(login):
    return login("u-kang")


@pytest.fixture
def minji(login):
    return login("u-minji")


def test_AC_FAN_2_top_fan_follows_number_and_current_follow(client, kang, minji):
    row = producer_order(client, kang)
    assert row["topFan"] is True and row["fanNumber"] == 2  # seed receipt, following
    others = [
        o for o in client.get("/api/orders/producer?limit=50", headers=kang).json()["items"]
        if o["orderId"] != "o-42" and not o["topFan"]
    ]
    assert others and all(o["fanNumber"] is None for o in others)

    assert client.delete("/api/farms/f-kang/follow", headers=minji).status_code == 200
    row = producer_order(client, kang)
    assert row["topFan"] is False and row["fanNumber"] is None
    assert client.put("/api/farms/f-kang/follow", headers=minji).status_code == 200
    assert producer_order(client, kang)["fanNumber"] == 2  # same number comes back


@pytest.mark.parametrize("number, top", [(9, True), (10, True), (11, False)])
def test_AC_FAN_2_top_fan_boundary(client, kang, number, top):
    set_fan_number("u-minji", "f-kang", number)  # seed f-kang has fewer than 9 receipts
    row = producer_order(client, kang)
    assert row["topFan"] is top
    assert row["fanNumber"] == (number if top else None)


@pytest.mark.parametrize(
    "body, status",
    [("", 400), ("   \n ", 400), ("귤" * 200, 200), ("귤" * 201, 400), ("  고마워요  ", 200)],
)
def test_AC_FAN_3_note_length_and_whitespace(client, kang, body, status):
    response = client.put(NOTE, headers=kang, json={"body": body})
    assert response.status_code == status, response.text
    if status == 200:
        assert response.json()["farmerNote"] == body.strip()


def test_AC_FAN_3_note_replaces_and_deletes(client, kang):
    assert client.put(NOTE, headers=kang, json={"body": "첫 쪽지"}).status_code == 200
    replaced = client.put(NOTE, headers=kang, json={"body": "고친 쪽지"})
    assert replaced.json()["farmerNote"] == "고친 쪽지"
    assert producer_order(client, kang)["farmerNote"] == "고친 쪽지"
    deleted = client.delete(NOTE, headers=kang)
    assert deleted.status_code == 200 and deleted.json()["farmerNote"] is None
    with get_sessionmaker()() as db:
        assert db.get(FarmerNote, "o-42") is None


def test_AC_FAN_3_note_only_for_top_fan_preparing_and_own_farm(
    client, kang, minji, other_farm_headers
):
    set_fan_number("u-minji", "f-kang", 50)
    refused = client.put(NOTE, headers=kang, json={"body": "안녕하세요"})
    assert refused.status_code == 409 and refused.json()["details"]["reason"] == "NOT_TOP_FAN"
    set_fan_number("u-minji", "f-kang", 2)

    assert client.put(NOTE, headers=kang, json={"body": "안녕하세요"}).status_code == 200
    set_order("o-42", status="SHIPPED", shipped_at=now())
    for call in (
        lambda: client.put(NOTE, headers=kang, json={"body": "다시"}),
        lambda: client.delete(NOTE, headers=kang),
    ):
        locked = call()
        assert locked.status_code == 409
        assert locked.json()["details"]["reason"] == "INVALID_TRANSITION"
    # 출하 되돌리기(DEV-455)처럼 배송 대기로 돌아오면 다시 고칠 수 있다
    set_order("o-42", status="PREPARING", shipped_at=None)
    assert client.put(NOTE, headers=kang, json={"body": "다시"}).status_code == 200

    assert client.put(NOTE, headers=other_farm_headers, json={"body": "남"}).status_code == 404
    assert client.put(NOTE, headers=minji, json={"body": "소비자"}).status_code == 403


def test_AC_FAN_3_consumer_sees_nothing_then_sealed_then_open(client, kang, minji, login):
    assert client.put(NOTE, headers=kang, json={"body": "제일 단 걸로 담았어요"}).status_code == 200
    assert consumer_note(client, minji) is None  # PREPARING

    set_order("o-42", status="SHIPPED", shipped_at=now())
    assert consumer_note(client, minji) == {"state": "SEALED", "body": None}

    set_order("o-42", status="DELIVERED", delivered_at=now())
    assert consumer_note(client, minji) == {"state": "OPEN", "body": "제일 단 걸로 담았어요"}
    set_order("o-42", status="COMPLETED", completed_at=now())
    assert consumer_note(client, minji)["state"] == "OPEN"

    set_order("o-42", status="REFUNDED", refunded_at=now())
    assert consumer_note(client, minji) is None

    assert client.get("/api/orders/o-42", headers=login("u-seojun")).status_code == 404
