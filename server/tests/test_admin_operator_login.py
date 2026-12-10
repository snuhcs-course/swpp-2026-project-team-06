"""DEV-597 운영자 대리 로그인(AC-23-22·23)."""

from sqlalchemy import select

from app.accounts.models import User
from app.admin.models import ManagerEvent
from app.core.db import get_sessionmaker

USER = "u-kang"
URL = f"/admin/users/{USER}/operator-login"
REASON = "농가가 옵션·가격·물량을 보내 와 대신 등록"


def _kakao(user_id=USER):
    """실제 카카오 가입 생산자처럼: 테스트 계정이 아니고 지금 버전 필수 약관에 동의함."""
    from fastapi.testclient import TestClient

    from app.accounts.schemas import CONSENT_VERSION, REQUIRED_PRODUCER_CONSENTS
    from app.accounts.service import list_consents
    from app.core.security import issue_token
    from app.main import app

    with get_sessionmaker()() as db, db.begin():
        user = db.get(User, user_id)
        user.kakao_id = f"kakao-{user_id}"
        user.is_test_account = False
        role = user.role
    if role == "PRODUCER":
        with get_sessionmaker()() as db:
            done = {c.kind for c in list_consents(db, user_id) if c.agreed}
        consents = [
            {"kind": k, "version": CONSENT_VERSION}
            for k in REQUIRED_PRODUCER_CONSENTS
            if k not in done
        ]
        headers = {"Authorization": f"Bearer {issue_token(user_id, 'PRODUCER')}"}
        saved = TestClient(app).post(
            "/api/auth/me/consents", json={"consents": consents}, headers=headers
        )
        assert saved.status_code == 200, saved.text


def _user(user_id=USER) -> User:
    with get_sessionmaker()() as db:
        user = db.get(User, user_id)
        db.expunge(user)
        return user


def _kakao_session(user_id=USER) -> dict:
    """카카오 로그인으로 받은 것과 같은 토큰(지금 token_version)."""
    from app.core.security import issue_token

    token = issue_token(user_id, "PRODUCER", _user(user_id).token_version)
    return {"Authorization": f"Bearer {token}"}


def _login(client, username, password):
    return client.post(
        "/api/auth/login", json={"app": "producer", "username": username, "password": password}
    )


def _support(client, admin_headers):
    page = client.get("/admin/support/f-kang/messages", headers=admin_headers).json()
    return [m["body"] for m in page["items"]]


def _grant(client, admin_headers, username="bussi01"):
    return client.post(URL, headers=admin_headers, json={"username": username, "reason": REASON})


def test_AC_23_22_grant_lets_operator_use_producer_app_and_keeps_kakao(
    client, admin_headers, login
):
    _kakao()
    kakao = _kakao_session()
    res = _grant(client, admin_headers)
    assert res.status_code == 200, res.text
    assert res.headers["cache-control"] == "no-store"
    body = res.json()
    assert body["username"] == "bussi01" and body["mustChangePassword"] is False
    # 운영자: 생산자 앱 로그인 → 상품 API 사용
    logged = _login(client, "bussi01", body["temporaryPassword"])
    assert logged.status_code == 200, logged.text
    operator = {"Authorization": f"Bearer {logged.json()['accessToken']}"}
    mine = client.get("/api/products/mine", headers=operator)
    assert mine.status_code == 200, mine.text
    # 생산자의 카카오 세션은 끊기지 않는다
    assert client.get("/api/products/mine", headers=kakao).status_code == 200
    assert _user().kakao_id == f"kakao-{USER}"
    assert any("상품 등록을 돕기 위해" in t for t in _support(client, admin_headers))
    with get_sessionmaker()() as db:
        event = db.scalars(
            select(ManagerEvent).where(ManagerEvent.event_type == "user.operator_login_granted")
        ).one()
        assert event.actor_id == "u-admin" and event.request_summary["reason"] == REASON
        assert body["temporaryPassword"] not in str(event.request_summary)


def test_AC_23_22_rejects_ineligible_accounts_and_bad_input(client, admin_headers, login):
    # 카카오 가입이 아닌 계정
    res = _grant(client, admin_headers)
    assert res.status_code == 409 and res.json()["details"]["reason"] == "NOT_ELIGIBLE_PRODUCER"
    _kakao()
    _kakao("u-minji")  # 소비자
    res = client.post(
        "/admin/users/u-minji/operator-login",
        headers=admin_headers,
        json={"username": "minji01", "reason": REASON},
    )
    assert res.status_code == 409
    assert (
        client.post(
            "/admin/users/nope/operator-login",
            headers=admin_headers,
            json={"username": "x1234", "reason": REASON},
        ).status_code
        == 404
    )
    for bad in ({"username": "a", "reason": REASON}, {"username": "bussi01", "reason": " "}):
        assert client.post(URL, headers=admin_headers, json=bad).status_code == 400
    # 생산자는 못 부른다
    res = client.post(URL, headers=_kakao_session(), json={"username": "bussi01", "reason": REASON})
    assert res.status_code == 403
    # 이미 붙였으면 409
    assert _grant(client, admin_headers).status_code == 200
    res = _grant(client, admin_headers, "bussi02")
    assert res.status_code == 409
    assert res.json()["details"]["reason"] == "ID_CREDENTIALS_ALREADY_PROVISIONED"


def test_AC_23_23_revoke_removes_login_and_ends_sessions(client, admin_headers, login):
    _kakao()
    granted = _grant(client, admin_headers).json()
    logged = _login(client, "bussi01", granted["temporaryPassword"])
    operator = {"Authorization": f"Bearer {logged.json()['accessToken']}"}
    res = client.post(f"{URL}/revoke", headers=admin_headers, json={"reason": "등록 끝"})
    assert res.status_code == 200, res.text
    assert res.json() == {"userId": USER, "revoked": True}
    user = _user()
    assert user.username is None and user.password_hash is None
    assert client.get("/api/products/mine", headers=operator).status_code == 401
    assert _login(client, "bussi01", granted["temporaryPassword"]).status_code == 401
    # 카카오 로그인으로 다시 들어오면 쓸 수 있다
    assert client.get("/api/products/mine", headers=_kakao_session()).status_code == 200
    assert any("도움이 끝났어요" in t for t in _support(client, admin_headers))
    # 두 번 떼면 409, 다시 붙일 수 있다
    again = client.post(f"{URL}/revoke", headers=admin_headers, json={"reason": "x"})
    assert again.status_code == 409
    assert _grant(client, admin_headers, "bussi03").status_code == 200


def test_AC_23_23_revoke_refuses_logins_not_added_by_operator(client, admin_headers):
    _kakao()
    with get_sessionmaker()() as db, db.begin():
        db.get(User, USER).username = "ownlogin"
    res = client.post(f"{URL}/revoke", headers=admin_headers, json={"reason": "x"})
    assert res.status_code == 409
    assert res.json()["details"]["reason"] == "OPERATOR_LOGIN_NOT_GRANTED"
    assert _user().username == "ownlogin"
