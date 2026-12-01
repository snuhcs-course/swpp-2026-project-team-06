"""DEV-364 AC-FAN-1: 팬 카드 — 손님 번호·★·배지 4개·받은 쪽지 (docs/spec/customer-engagement.md)."""

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.catalog.models import Product, Stage
from app.core.clock import now
from app.core.db import get_sessionmaker
from app.engagement.models import CustomerReview
from app.orders.models import FarmerNote, Order

CARD = "/api/engagement/farms/f-kang/fan-card"


@pytest.fixture
def minji(login):
    return login("u-minji")


def card(client, headers, url=CARD):
    response = client.get(url, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def badges(client, headers):
    body = card(client, headers)
    assert [b["id"] for b in body["badges"]] == [
        "first_reservation", "early_bird", "first_review", "regular",
    ]
    return {b["id"]: b["earned"] for b in body["badges"]}


@pytest.fixture
def kang_orders():
    """민지의 강씨네 주문을 모두 취소 상태로 두고, 쓸 주문 두 개(o-42, o-07)의 id를 돌려준다."""
    with get_sessionmaker()() as db, db.begin():
        farm_products = select(Product.id).where(Product.farm_id == "f-kang")
        for order in db.scalars(
            select(Order).where(Order.consumer_id == "u-minji", Order.product_id.in_(farm_products))
        ):
            order.status, order.refunded_at = "CANCELED", None
        stages = list(
            db.scalars(
                select(Stage)
                .where(Stage.product_id == db.get(Order, "o-42").product_id)
                .order_by(Stage.seq)
            )
        )
        if len(stages) == 1:
            first = stages[0]
            db.add(
                Stage(
                    id=f"{first.id}-later", product_id=first.product_id, seq=first.seq + 1,
                    name="2차", starts_at=first.ends_at + timedelta(days=1),
                    ends_at=first.ends_at + timedelta(days=30),
                )
            )
            stages.append(None)
        first_id = stages[0].id
        later_id = stages[1].id if stages[1] is not None else f"{first_id}-later"
    return {"first": first_id, "later": later_id}


def set_order(order_id, **fields):
    with get_sessionmaker()() as db, db.begin():
        order = db.get(Order, order_id)
        for key, value in fields.items():
            setattr(order, key, value)


def test_AC_FAN_1_card_shows_number_following_and_top_fan(client, minji):
    body = card(client, minji)
    assert body["farmId"] == "f-kang"
    assert body["fanNumber"] == 2 and body["following"] is True and body["topFan"] is True
    assert client.delete("/api/farms/f-kang/follow", headers=minji).status_code == 200
    body = card(client, minji)
    assert body["fanNumber"] == 2 and body["following"] is False and body["topFan"] is False


def test_AC_FAN_1_never_followed_farm_has_no_number(client, minji):
    body = card(client, minji, "/api/engagement/farms/f-namwon/fan-card")
    assert body["fanNumber"] is None and body["topFan"] is False
    assert len(body["badges"]) == 4 and body["notes"] == []


def test_AC_FAN_1_badges_follow_saved_records_and_reverse(client, minji, kang_orders):
    assert badges(client, minji) == dict.fromkeys(
        ["first_reservation", "early_bird", "first_review", "regular"], False
    )
    # 첫 판매 기간이 아닌 예약: 첫 예약만
    set_order("o-42", status="PREPARING", paid_at=now(), stage_id=kang_orders["later"])
    got = badges(client, minji)
    assert got["first_reservation"] is True and got["early_bird"] is False
    # 첫 판매 기간 예약: 얼리버드
    set_order("o-42", stage_id=kang_orders["first"])
    assert badges(client, minji)["early_bird"] is True

    set_order("o-42", status="COMPLETED", completed_at=now())
    got = badges(client, minji)
    assert got["regular"] is False and got["first_review"] is False
    with get_sessionmaker()() as db, db.begin():
        db.add(CustomerReview(order_id="o-42", stars=5, created_at=now(), updated_at=now()))
    assert badges(client, minji)["first_review"] is True

    set_order("o-07", status="COMPLETED", paid_at=now(), completed_at=now(), refunded_at=None)
    assert badges(client, minji)["regular"] is True

    # 환불되면 근거가 사라진다
    set_order("o-42", status="REFUNDED", refunded_at=now())
    got = badges(client, minji)
    assert got["regular"] is False and got["first_review"] is False
    assert got["first_reservation"] is True  # o-07 is still a valid reservation


def test_AC_FAN_1_received_notes_only_after_delivery(client, minji, kang_orders):
    with get_sessionmaker()() as db, db.begin():
        db.add(FarmerNote(order_id="o-07", body="고마워요", created_at=now(), updated_at=now()))
    set_order("o-07", status="SHIPPED", paid_at=now(), shipped_at=now())
    assert card(client, minji)["notes"] == []
    set_order("o-07", status="DELIVERED", delivered_at=now())
    notes = card(client, minji)["notes"]
    assert [(n["orderId"], n["body"]) for n in notes] == [("o-07", "고마워요")]
    assert notes[0]["productName"]
    set_order("o-07", status="REFUNDED", refunded_at=now())
    assert card(client, minji)["notes"] == []


def test_AC_FAN_1_own_card_only_and_hidden_farm(client, minji, login):
    seojun = card(client, login("u-seojun"))
    assert seojun["notes"] == [] and seojun["fanNumber"] != 2
    assert client.get(CARD, headers=login("u-kang")).status_code == 403
    assert client.get(CARD).status_code == 401
    assert client.get("/api/engagement/farms/f-none/fan-card", headers=minji).status_code == 404

