"""DEV-601 관리자 농가 목록·상세, 종류 상관없는 정지 풀기, 이력의 상품 숨김(FEAT-23 AC-23-26~30).

시드: 실사용자 생산자 농가는 f-halla(판매 중 p-noji)·f-hyodon(판매 중 p-hyodon)·f-namwon(상품 없음).
시드 테스트 계정 농가는 f-kang(승인)·f-wimi(확인 중)·f-reject(반려)·f-stop(운영자 정지).
"""

import json
import uuid
from datetime import datetime

from sqlalchemy import event, select, update

from app.accounts.models import User
from app.accounts.service import FARM_WITHDRAWN_REASON
from app.admin.models import ManagerEvent
from app.admin.retire_test_farm import RETIRE_REASON
from app.core.clock import now
from app.core.db import get_engine, get_sessionmaker
from app.core.ids import new_id
from app.farms.models import Farm, ProducerDecisionHistory
from app.messaging.models import ThreadMessage
from app.orders.models import Order
from tests.test_admin_operator_login import _grant, _kakao
from tests.test_test_farm_visibility import production  # noqa: F401  fixture

LIFT_REASON = {"reason": "대표 확인, 다시 판매해요"}


def at(value: str) -> datetime:
    """DB 세션 시간대(CI는 UTC, 로컬은 KST일 수 있음)와 상관없이 같은 순간인지 본다."""
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def key() -> dict[str, str]:
    return {"Idempotency-Key": str(uuid.uuid4())}


def overview(client, admin_headers, **params):
    response = client.get("/admin/farms/overview", headers=admin_headers, params=params)
    assert response.status_code == 200, response.text
    return response.json()


def rows(client, admin_headers, **params) -> dict[str, dict]:
    return {r["farmId"]: r for r in overview(client, admin_headers, **params)["items"]}


def detail(client, admin_headers, farm_id: str) -> dict:
    response = client.get(f"/admin/farms/{farm_id}/detail", headers=admin_headers)
    assert response.status_code == 200, response.text
    return response.json()


def lift(client, admin_headers, farm_id: str, body=None, headers=None):
    return client.post(
        f"/admin/farms/{farm_id}/lift-suspension",
        headers=admin_headers | (headers or key()),
        json=LIFT_REASON if body is None else body,
    )


def hide(
    client, admin_headers, product_id: str, hidden: bool = True, reason="사진에 전화번호가 보여요"
):
    with get_sessionmaker()() as session:
        from app.catalog.models import Product

        version = session.get(Product, product_id).version
    response = client.post(
        f"/admin/products/{product_id}/visibility",
        headers=admin_headers | key(),
        json={"isHidden": hidden, "version": version, "reason": reason},
    )
    assert response.status_code == 200, response.text


def set_farm(farm_id: str, **values) -> None:
    with get_sessionmaker()() as session, session.begin():
        session.execute(update(Farm).where(Farm.id == farm_id).values(**values))


def farm_row(farm_id: str) -> Farm:
    with get_sessionmaker()() as session:
        farm = session.get(Farm, farm_id)
        session.expunge(farm)
        return farm


def decisions(farm_id: str) -> list[ProducerDecisionHistory]:
    with get_sessionmaker()() as session:
        found = list(
            session.scalars(
                select(ProducerDecisionHistory).where(ProducerDecisionHistory.farm_id == farm_id)
            )
        )
        for d in found:
            session.expunge(d)
        return found


def events(farm_id: str, event_type: str) -> list[str]:
    with get_sessionmaker()() as session:
        return list(
            session.scalars(
                select(ManagerEvent.status).where(
                    ManagerEvent.target_id == farm_id, ManagerEvent.event_type == event_type
                )
            )
        )


# ---------------- 권한 ----------------


def test_AC_23_26_admin_only(client, login):
    producer = login("u-kang")
    for path in ("/admin/farms/overview", "/admin/farms/f-kang/detail"):
        assert client.get(path).status_code == 401
        assert client.get(path, headers=producer).status_code == 403
    assert (
        client.post(
            "/admin/farms/f-stop/lift-suspension", headers=producer | key(), json=LIFT_REASON
        ).status_code
        == 403
    )


# ---------------- 목록 ----------------


def test_AC_23_26_lists_every_status_with_filters_and_counts(client, admin_headers):
    body = overview(client, admin_headers, kind="all")
    ids = [r["farmId"] for r in body["items"]]
    # 정지 → 승인(이름순) → 확인 중 → 반려
    assert ids[0] == "f-stop"
    assert set(ids) == {"f-kang", "f-halla", "f-hyodon", "f-namwon", "f-wimi", "f-reject", "f-stop"}
    assert ids.index("f-wimi") < ids.index("f-reject")
    assert body["total"] == 7
    assert body["counts"] == {
        "all": 7,
        "approved": 4,
        "suspended": 1,
        "pending": 1,
        "rejected": 1,
    }

    # 기본 계정 필터는 실사용자(AC-23-12와 같음)
    real = overview(client, admin_headers)
    assert {r["farmId"] for r in real["items"]} == {"f-halla", "f-hyodon", "f-namwon"}
    assert all(r["accountKind"] == "REAL" for r in real["items"])
    test = overview(client, admin_headers, kind="test")
    assert {r["accountKind"] for r in test["items"]} == {"SEED_TEST"}

    suspended = overview(client, admin_headers, kind="all", status="SUSPENDED")
    assert [r["farmId"] for r in suspended["items"]] == ["f-stop"]
    # 탭 숫자는 상태 필터와 상관없다
    assert suspended["counts"]["all"] == 7

    by_farm_id = overview(client, admin_headers, kind="all", q="f-hal")
    assert [r["farmId"] for r in by_farm_id["items"]] == ["f-halla"]
    by_producer = overview(client, admin_headers, kind="all", q="u-taeho")
    assert [r["farmId"] for r in by_producer["items"]] == ["f-stop"]

    assert client.get(
        "/admin/farms/overview", headers=admin_headers, params={"status": "GONE"}
    ).status_code in (400, 422)
    assert client.get(
        "/admin/farms/overview", headers=admin_headers, params={"kind": "nobody"}
    ).status_code in (400, 422)
    # 기존 테스트 농가 목록은 그대로
    assert isinstance(client.get("/admin/farms", headers=admin_headers).json(), list)


def test_AC_23_26_row_shows_suspension_kind_reason_time_and_action(
    client, admin_headers, monkeypatch
):
    from app.core.config import get_settings

    by_id = rows(client, admin_headers, kind="all")
    stop = by_id["f-stop"]
    assert stop["status"] == "SUSPENDED"
    assert stop["suspensionKind"] == "ADMIN"
    assert stop["suspendReason"].startswith("메시지에 연락처")
    assert stop["action"] == "lift"
    assert stop["refusal"] is None
    assert by_id["f-wimi"]["action"] == "review"
    assert by_id["f-reject"]["action"] == "review"
    assert by_id["f-reject"]["rejectReason"]
    assert by_id["f-halla"]["action"] == "suspend"
    assert by_id["f-halla"]["suspensionKind"] is None
    assert by_id["f-halla"]["suspendedAt"] is None

    # 운영자가 정지하면 정지 시각·운영자는 결정 이력에서
    monkeypatch.setattr(get_settings(), "fixed_now", "2026-10-07T11:00:00+09:00")
    suspended = client.post(
        "/admin/farms/f-namwon/suspend",
        headers=admin_headers | key(),
        json={"reason": "허위 정보가 확인됐어요"},
    )
    assert suspended.status_code == 200, suspended.text
    namwon = rows(client, admin_headers)["f-namwon"]
    assert namwon["suspensionKind"] == "ADMIN"
    assert at(namwon["suspendedAt"]) == at("2026-10-07T11:00:00+09:00")
    assert namwon["suspendedBy"] == "u-admin"
    assert namwon["lastChange"]["kind"] == "SUSPENDED"
    assert namwon["lastChange"]["actorId"] == "u-admin"

    # 테스트 숨김은 숨김 감사에서
    monkeypatch.setattr(get_settings(), "fixed_now", "2026-10-07T12:00:00+09:00")
    assert client.post("/admin/farms/f-halla/retire", headers=admin_headers | key()).is_success
    halla = rows(client, admin_headers)["f-halla"]
    assert halla["suspensionKind"] == "TEST_HIDDEN"
    assert halla["suspendReason"] == RETIRE_REASON
    assert at(halla["suspendedAt"]) == at("2026-10-07T12:00:00+09:00")
    assert halla["lastChange"]["kind"] == "HIDDEN"
    assert halla["action"] == "lift"

    # 탈퇴는 풀 수 없다: 할 일 없음 + 거부 이유
    set_farm("f-hyodon", approval_status="SUSPENDED", suspend_reason=FARM_WITHDRAWN_REASON)
    hyodon = rows(client, admin_headers)["f-hyodon"]
    assert hyodon["suspensionKind"] == "WITHDRAWN"
    assert hyodon["action"] is None
    assert hyodon["refusal"]["reason"] == "FARM_WITHDRAWN"


def test_AC_23_26_open_order_count_matches_suspend_refusal(client, admin_headers):
    by_id = rows(client, admin_headers, kind="all")
    for farm_id in ("f-kang", "f-halla", "f-namwon"):
        preview = client.get(f"/admin/farms/{farm_id}/suspend-preview", headers=admin_headers)
        assert by_id[farm_id]["openOrderCount"] == len(preview.json()["blockingOrders"])
    assert by_id["f-kang"]["openOrderCount"] > 0
    assert by_id["f-namwon"]["openOrderCount"] == 0
    assert by_id["f-kang"]["productCount"] == 6


# ---------------- 소비자에게 보이나요 ----------------


def test_AC_23_28_visibility_reasons_for_each_case(client, admin_headers):
    hide(client, admin_headers, "p-hyodon")
    by_id = rows(client, admin_headers, kind="all")

    assert by_id["f-halla"]["consumer"] == {
        "visible": True,
        "farmPageVisible": True,
        "listedProductCount": 1,
        "reasons": [],
    }
    assert by_id["f-namwon"]["consumer"]["reasons"] == ["NO_PUBLISHED_PRODUCT"]
    assert by_id["f-namwon"]["consumer"]["farmPageVisible"] is True
    assert by_id["f-hyodon"]["consumer"]["reasons"] == ["ALL_PRODUCTS_HIDDEN"]
    assert by_id["f-hyodon"]["consumer"]["visible"] is False
    assert by_id["f-kang"]["consumer"]["reasons"] == ["TEST_ACCOUNT"]
    assert by_id["f-kang"]["consumer"]["listedProductCount"] == 0
    assert by_id["f-stop"]["consumer"]["reasons"] == [
        "FARM_SUSPENDED",
        "TEST_ACCOUNT",
        "NO_PUBLISHED_PRODUCT",
    ]
    assert by_id["f-wimi"]["consumer"]["reasons"][0] == "FARM_NOT_APPROVED"

    # 운영 검증 표시도 테스트 계정이다(R-29)
    with get_sessionmaker()() as session, session.begin():
        session.execute(update(User).where(User.id == "u-halla").values(ops_tester=True))
    halla = rows(client, admin_headers, kind="all")["f-halla"]
    assert halla["consumer"]["reasons"] == ["TEST_ACCOUNT"]
    assert halla["accountKind"] == "OPS_TESTER"


def test_AC_23_28_judgement_matches_public_paths(client, admin_headers, production):  # noqa: F811
    """운영과 같은 조건(시드 선택 로그인 꺼짐)에서 비로그인 소비자가 실제로 보는 것과 같다."""
    hide(client, admin_headers, "p-hyodon")
    with get_sessionmaker()() as session, session.begin():
        session.execute(update(User).where(User.id == "u-halla").values(ops_tester=True))
    for farm_id in ("f-kang", "f-halla", "f-hyodon", "f-namwon", "f-wimi", "f-reject", "f-stop"):
        body = detail(client, admin_headers, farm_id)
        page = client.get(f"/api/farms/{farm_id}").status_code == 200
        assert body["consumer"]["farmPageVisible"] is page, farm_id
        for product in body["products"]:
            shown = client.get(f"/api/products/{product['productId']}").status_code == 200
            assert product["consumer"]["visible"] is shown, product["productId"]


def test_AC_23_26_list_queries_do_not_grow_with_farms(client, admin_headers):
    def count_queries() -> int:
        seen = []

        def before(*_args):
            seen.append(1)

        engine = get_engine()
        event.listen(engine, "before_cursor_execute", before)
        try:
            overview(client, admin_headers, kind="all")
        finally:
            event.remove(engine, "before_cursor_execute", before)
        return len(seen)

    first = count_queries()
    with get_sessionmaker()() as session, session.begin():
        for i in range(5):
            user = User(id=f"u-extra-{i}", name=f"추가{i}", role="PRODUCER", created_at=now())
            session.add(user)
            session.flush()
            session.add(
                Farm(
                    id=f"f-extra-{i}",
                    producer_id=user.id,
                    name=f"추가 농가 {i}",
                    region="제주",
                    approval_status="SUSPENDED" if i % 2 else "APPROVED",
                    suspend_reason="허위 정보" if i % 2 else None,
                    applied_at=now(),
                )
            )
    assert rows(client, admin_headers, kind="all")["f-extra-1"]["suspensionKind"] == "ADMIN"
    assert count_queries() == first


# ---------------- 상세 ----------------


def test_AC_23_27_detail_has_products_account_and_support(client, admin_headers):
    hide(client, admin_headers, "p-redhyang")
    body = detail(client, admin_headers, "f-kang")
    assert body["farmId"] == "f-kang"
    assert body["consumer"]["reasons"] == ["TEST_ACCOUNT"]
    products = {p["productId"]: p for p in body["products"]}
    assert len(products) == 6
    # 손볼 것 먼저(반려 → 승인 대기 → 판매 중 → 작성 중 → 종료)
    assert [p["status"] for p in body["products"]][0] == "REJECTED"
    assert [p["status"] for p in body["products"]][-1] == "CLOSED"
    red = products["p-redhyang"]
    assert red["isHidden"] is True
    assert red["hiddenBy"] == "u-admin"
    assert red["hiddenAt"]
    assert red["hiddenReason"] == "사진에 전화번호가 보여요"
    assert red["consumer"]["reasons"] == ["TEST_ACCOUNT", "HIDDEN"]
    assert products["p-hallabong"]["consumer"]["reasons"] == ["TEST_ACCOUNT", "NOT_PUBLISHED"]
    assert products["p-house"]["hiddenAt"] is None
    assert products["p-house"]["hiddenReason"] is None
    assert products["p-house"]["options"]
    assert sum(p["openOrderCount"] for p in body["products"]) == body["openOrderCount"]
    assert products["p-house"]["orderCount"] >= products["p-house"]["openOrderCount"]

    account = body["account"]
    assert account["userId"] == "u-kang"
    assert account["signup"] == "SEED"
    assert account["isTestAccount"] is True
    assert account["accountKind"] == "SEED_TEST"
    assert account["openOrderCount"] == body["openOrderCount"]
    assert account["operatorLogin"] == {
        "attached": False,
        "username": None,
        "grantedAt": None,
        "grantedBy": None,
        "reason": None,
    }
    assert body["support"]["farmId"] == "f-kang"
    assert body["support"]["exists"] is True

    assert client.get("/admin/farms/f-404/detail", headers=admin_headers).status_code == 404


def test_AC_23_27_detail_shows_operator_login_attached_and_removed(client, admin_headers):
    _kakao("u-kang")
    granted = _grant(client, admin_headers, username="kanghelp")
    assert granted.status_code == 200, granted.text
    login = detail(client, admin_headers, "f-kang")["account"]
    assert login["signup"] == "KAKAO"
    assert login["hasIdLogin"] is True
    state = login["operatorLogin"]
    assert state["attached"] is True
    assert state["username"] == "kanghelp"
    assert state["grantedBy"] == "u-admin"
    assert state["grantedAt"]
    assert state["reason"]
    # 비밀번호는 어디에도 없다
    assert granted.json()["temporaryPassword"] not in json.dumps(
        detail(client, admin_headers, "f-kang")
    )

    revoked = client.post(
        "/admin/users/u-kang/operator-login/revoke",
        headers=admin_headers,
        json={"reason": "등록을 마침"},
    )
    assert revoked.status_code == 200, revoked.text
    after = detail(client, admin_headers, "f-kang")["account"]
    assert after["operatorLogin"]["attached"] is False
    assert after["hasIdLogin"] is False


def test_N_05_farm_overview_and_detail_have_no_consumer_personal_data(client, admin_headers):
    with get_sessionmaker()() as session:
        secrets = set()
        for o in session.scalars(select(Order)):
            secrets |= {o.recipient_name, o.recipient_phone, o.address, o.address_detail}
        for u in session.scalars(select(User).where(User.role == "CONSUMER")):
            secrets |= {u.name, u.phone, u.email if hasattr(u, "email") else None}
        for m in session.scalars(
            select(ThreadMessage).where(ThreadMessage.sender_type == "CONSUMER")
        ):
            secrets.add(m.body)
    secrets = {s for s in secrets if s and len(s) >= 2}
    assert secrets
    texts = [json.dumps(overview(client, admin_headers, kind="all"), ensure_ascii=False)]
    for farm_id in ("f-kang", "f-halla", "f-hyodon", "f-stop"):
        texts.append(json.dumps(detail(client, admin_headers, farm_id), ensure_ascii=False))
    for text in texts:
        leaked = [s for s in secrets if s in text]
        assert leaked == []


# ---------------- 정지 풀기 하나 ----------------


def test_AC_23_29_lift_admin_suspension(client, admin_headers):
    response = lift(client, admin_headers, "f-stop")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["status"] == "APPROVED"
    assert body["liftedKind"] == "ADMIN"
    assert body["suspendReason"] is None
    farm = farm_row("f-stop")
    assert (farm.approval_status, farm.suspend_reason) == ("APPROVED", None)
    [row] = decisions("f-stop")
    assert (row.decision, row.reason, row.manager_id) == (
        "UNSUSPENDED",
        LIFT_REASON["reason"],
        "u-admin",
    )
    assert events("f-stop", "farm.lift") == ["SUCCEEDED"]
    # 문의방이 없던 정지 농가도 방이 열린다(AC-23-4와 같음)
    assert client.get("/admin/support/f-stop/messages", headers=admin_headers).status_code == 200


def test_AC_23_29_lift_test_hidden_farm(client, admin_headers, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "fixed_now", "2026-10-07T10:00:01+09:00")
    assert client.post("/admin/farms/f-halla/retire", headers=admin_headers | key()).is_success
    # 기존 정지 풀기는 여전히 테스트 숨김을 거부한다(AC-23-5)
    old = client.post(
        "/admin/farms/f-halla/unsuspend", headers=admin_headers | key(), json=LIFT_REASON
    )
    assert old.status_code == 409
    assert old.json()["details"]["reason"] == "TEST_FARM_HIDDEN"

    monkeypatch.setattr(get_settings(), "fixed_now", "2026-10-07T10:00:02+09:00")
    response = lift(client, admin_headers, "f-halla")
    assert response.status_code == 200, response.text
    assert response.json()["liftedKind"] == "TEST_HIDDEN"
    assert farm_row("f-halla").approval_status == "APPROVED"
    assert client.get("/api/products/p-noji").status_code == 200
    assert [d.decision for d in decisions("f-halla")] == ["UNSUSPENDED"]

    history = client.get("/admin/farms/f-halla/history", headers=admin_headers).json()
    tail = [(i["kind"], i["reason"]) for i in history["items"]][-2:]
    assert tail == [("HIDDEN", RETIRE_REASON), ("UNSUSPENDED", LIFT_REASON["reason"])]


def test_AC_23_29_lift_refuses_withdrawn_and_not_suspended(client, admin_headers):
    not_suspended = lift(client, admin_headers, "f-halla")
    assert not_suspended.status_code == 409
    assert not_suspended.json()["details"]["reason"] == "INVALID_TRANSITION"

    set_farm("f-stop", suspend_reason=FARM_WITHDRAWN_REASON)
    withdrawn = lift(client, admin_headers, "f-stop")
    assert withdrawn.status_code == 409
    assert withdrawn.json()["details"]["reason"] == "FARM_WITHDRAWN"
    assert farm_row("f-stop").approval_status == "SUSPENDED"

    # 생산자 계정이 탈퇴한 경우도
    set_farm("f-stop", suspend_reason="운영자 정지")
    with get_sessionmaker()() as session, session.begin():
        session.execute(update(User).where(User.id == "u-taeho").values(deleted_at=now()))
    assert lift(client, admin_headers, "f-stop").json()["details"]["reason"] == "FARM_WITHDRAWN"
    assert decisions("f-stop") == []
    assert set(events("f-stop", "farm.lift")) == {"REJECTED"}
    assert lift(client, admin_headers, "f-404").status_code == 404


def test_AC_23_29_lift_needs_reason_and_idempotency_key(client, admin_headers):
    for body in ({}, {"reason": "   "}, {"reason": RETIRE_REASON}, {"reason": "가" * 501}):
        response = lift(client, admin_headers, "f-stop", body=body)
        assert response.status_code in (400, 422), body
    missing = client.post(
        "/admin/farms/f-stop/lift-suspension", headers=admin_headers, json=LIFT_REASON
    )
    assert missing.status_code == 400
    assert farm_row("f-stop").approval_status == "SUSPENDED"

    same = key()
    first = lift(client, admin_headers, "f-stop", headers=same)
    again = lift(client, admin_headers, "f-stop", headers=same)
    assert first.status_code == again.status_code == 200
    assert first.json() == again.json()
    assert len(decisions("f-stop")) == 1


# ---------------- 이력에 상품 숨김 ----------------


def test_AC_23_30_history_includes_product_hide_and_restore(client, admin_headers, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "fixed_now", "2026-10-07T10:00:01+09:00")
    hide(client, admin_headers, "p-noji")
    monkeypatch.setattr(get_settings(), "fixed_now", "2026-10-07T10:00:02+09:00")
    hide(client, admin_headers, "p-noji", hidden=False)
    # 다른 농가 상품 숨김은 들어가지 않는다
    hide(client, admin_headers, "p-hyodon")

    items = client.get("/admin/farms/f-halla/history", headers=admin_headers).json()["items"]
    product_items = [i for i in items if i["kind"].startswith("PRODUCT_")]
    assert [i["kind"] for i in product_items] == ["PRODUCT_HIDDEN", "PRODUCT_RESTORED"]
    for item in product_items:
        assert item["productId"] == "p-noji"
        assert item["productName"]
        assert item["actorId"] == "u-admin"
        assert item["source"] == "manager_event"
    # 사유는 감사에 저장된 본문에서 읽는다(AC-23-14·30)
    assert [i["reason"] for i in product_items] == ["사진에 전화번호가 보여요"] * 2
    assert [i["at"] for i in items] == sorted(i["at"] for i in items)

    # 활동 로그는 상품을 따로 보여 주므로 농가 이력에 상품 줄을 넣지 않는다
    activity = client.get("/admin/users/u-halla/activity", headers=admin_headers).json()
    assert not any("PRODUCT_HIDDEN" in a["kind"] for a in activity["items"])


def test_AC_23_30_rejected_product_hide_is_not_in_history(client, admin_headers):
    with get_sessionmaker()() as session, session.begin():
        session.add(
            ManagerEvent(
                id=new_id("manager-event"),
                event_type="product.hide",
                actor_id="u-admin",
                target_type="product",
                target_id="p-noji",
                scope="product-visibility:p-noji",
                idempotency_key="k",
                original_body={},
                request_summary={},
                status="REJECTED",
                retryable=False,
                attempts=1,
                created_at=now(),
                updated_at=now(),
            )
        )
    items = client.get("/admin/farms/f-halla/history", headers=admin_headers).json()["items"]
    assert not any(i["kind"].startswith("PRODUCT_") for i in items)


def test_AC_23_27_hidden_reason_is_latest_successful_hide(client, admin_headers, monkeypatch):
    """숨김 사유는 가장 최근에 성공한 숨기기(버전이 큰 것)의 사유. 다시 공개하면 없고, 거부된
    시도의 사유는 쓰지 않는다(생산자 카드 AC-23-25와 같은 규칙)."""
    from app.core.config import get_settings

    # 고정 시계라 감사 시각이 같아도 버전으로 순서가 정해진다
    monkeypatch.setattr(get_settings(), "fixed_now", "2026-10-07T10:00:01+09:00")
    hide(client, admin_headers, "p-noji", reason="  처음 숨긴 사유  ")
    hide(client, admin_headers, "p-noji", hidden=False, reason="확인 끝")
    hide(client, admin_headers, "p-noji", reason="두 번째 숨긴 사유")
    stale = client.post(
        "/admin/products/p-noji/visibility",
        headers=admin_headers | key(),
        json={"isHidden": True, "version": 1, "reason": "버전이 낡은 시도"},
    )
    assert stale.status_code == 409
    product = detail(client, admin_headers, "f-halla")["products"][0]
    assert product["productId"] == "p-noji"
    assert product["hiddenReason"] == "두 번째 숨긴 사유"
    assert product["hiddenBy"] == "u-admin"

    items = client.get("/admin/farms/f-halla/history", headers=admin_headers).json()["items"]
    reasons = [(i["kind"], i["reason"]) for i in items if i["kind"].startswith("PRODUCT_")]
    assert reasons == [
        ("PRODUCT_HIDDEN", "처음 숨긴 사유"),
        ("PRODUCT_RESTORED", "확인 끝"),
        ("PRODUCT_HIDDEN", "두 번째 숨긴 사유"),
    ]

    hide(client, admin_headers, "p-noji", hidden=False, reason="다시 공개")
    after = detail(client, admin_headers, "f-halla")["products"][0]
    assert (after["isHidden"], after["hiddenReason"], after["hiddenAt"]) == (False, None, None)
