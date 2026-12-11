"""DEV-602 운영자 소식 숨기기·다시 보이기와 관리자 소식 목록(FEAT-23 AC-23-31~35, M-23, N-05).

시드: f-kang 소식 n-1(팔로워 전용, 답장 reply-1·reply-2가 연결됨)·n-2(공개), 생산자 u-kang,
팔로워 소비자 u-minji·u-seojun. 로컬 시드 환경이라 테스트 계정 농가도 공개 경로에 보인다.
"""

import json
import uuid
from datetime import datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.admin.models import ManagerEvent
from app.core.clock import now
from app.core.config import get_settings
from app.core.db import get_sessionmaker
from app.messaging.models import Broadcast, RoomReply

FARM = "f-kang"
REASON = "사진에 전화번호가 보여요"


def at(value: str) -> datetime:
    """DB 세션 시간대와 상관없이 같은 순간인지 본다."""
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def key() -> dict[str, str]:
    return {"Idempotency-Key": str(uuid.uuid4())}


def row(broadcast_id: str) -> Broadcast:
    with get_sessionmaker()() as session:
        b = session.get(Broadcast, broadcast_id)
        session.expunge(b)
        return b


def visibility(client, admin_headers, broadcast_id, hidden=True, version=None, headers=None, **kw):
    body = {
        "isHidden": hidden,
        "version": row(broadcast_id).edit_version if version is None else version,
        "reason": REASON,
        **kw,
    }
    return client.post(
        f"/admin/broadcasts/{broadcast_id}/visibility",
        headers=admin_headers | (headers if headers is not None else key()),
        json=body,
    )


def hide(client, admin_headers, broadcast_id, hidden=True, reason=REASON) -> dict:
    response = visibility(client, admin_headers, broadcast_id, hidden, reason=reason)
    assert response.status_code == 200, response.text
    return response.json()


def admin_list(client, admin_headers, farm_id=FARM, **params) -> dict:
    response = client.get(
        f"/admin/farms/{farm_id}/broadcasts", headers=admin_headers, params=params
    )
    assert response.status_code == 200, response.text
    return response.json()


def events(broadcast_id: str) -> list[ManagerEvent]:
    with get_sessionmaker()() as session:
        rows = list(
            session.scalars(
                select(ManagerEvent)
                .where(
                    ManagerEvent.target_type == "broadcast", ManagerEvent.target_id == broadcast_id
                )
                .order_by(ManagerEvent.created_at, ManagerEvent.id)
            )
        )
        for e in rows:
            session.expunge(e)
        return rows


def room_ids(client, headers=None) -> list[str]:
    response = client.get(f"/api/messaging/rooms/{FARM}/messages", headers=headers or {})
    assert response.status_code == 200, response.text
    return [m["broadcastId"] for m in response.json()["items"] if m["broadcastId"]]


# ---------------- 숨기기·다시 보이기 ----------------


def test_AC_23_31_hide_and_restore_store_reason_on_row_and_audit_once(client, admin_headers):
    before = row("n-2")
    same = key()
    hidden = visibility(client, admin_headers, "n-2", headers=same)
    assert hidden.status_code == 200, hidden.text
    body = hidden.json()
    assert body["broadcastId"] == "n-2" and body["farmId"] == FARM
    assert body["isHidden"] is True and body["version"] == before.edit_version
    assert body["hiddenBy"] == "u-admin" and body["hiddenReason"] == REASON
    assert body["hiddenAt"] is not None
    # 같은 키로 다시 보내면 처음 결과, 실행은 한 번
    again = visibility(client, admin_headers, "n-2", headers=same)
    assert again.json() == body  # 저장된 처음 응답을 그대로 돌려준다
    assert [e.event_type for e in events("n-2")] == ["broadcast.hide"]
    # 같은 상태로 다시 숨겨도 성공하고 처음 사유·시각을 바꾸지 않는다
    second = hide(client, admin_headers, "n-2", reason="다른 사유")
    assert second["hiddenReason"] == REASON and at(second["hiddenAt"]) == at(body["hiddenAt"])
    after = row("n-2")
    # 본문·공개 범위·좋아요·수정 버전·삭제 시각은 그대로
    for column in (
        "body",
        "visibility",
        "reaction_count",
        "edit_version",
        "edited_at",
        "deleted_at",
    ):
        assert getattr(after, column) == getattr(before, column)
    # 감사 요약에는 사유 원문이 없고 제공 여부만
    first = events("n-2")[0]
    assert first.status == "SUCCEEDED" and first.actor_id == "u-admin"
    assert first.request_summary == {
        "version": before.edit_version,
        "isHidden": True,
        "reasonProvided": True,
    }
    assert REASON not in json.dumps(first.request_summary, ensure_ascii=False)
    assert first.result["broadcastId"] == "n-2" and first.result["isHidden"] is True

    restored = hide(client, admin_headers, "n-2", hidden=False, reason="번호를 가렸어요")
    assert restored["isHidden"] is False
    assert restored["hiddenAt"] is None and restored["hiddenBy"] is None
    assert restored["hiddenReason"] is None
    assert row("n-2").operator_hidden_at is None
    # 고정 시계라 같은 시각의 감사끼리 순서는 보지 않는다
    assert sorted(e.event_type for e in events("n-2")) == [
        "broadcast.hide",
        "broadcast.hide",
        "broadcast.restore",
    ]


@pytest.mark.parametrize(
    "patch",
    [
        {"isHidden": "true"},
        {"version": -1},
        {"version": "zero"},
        {"reason": ""},
        {"reason": " \n\t "},
        {"reason": "가" * 501},
        {"reason": None},
    ],
)
def test_AC_23_32_invalid_body_is_400_without_change(client, admin_headers, patch):
    response = visibility(client, admin_headers, "n-2", **patch)
    assert response.status_code == 400, response.text
    assert row("n-2").operator_hidden_at is None
    assert events("n-2") == []


def test_AC_23_32_key_auth_missing_stale_and_deleted(client, admin_headers, login):
    payload = {"isHidden": True, "version": row("n-2").edit_version, "reason": REASON}
    url = "/admin/broadcasts/n-2/visibility"
    # Idempotency-Key 없음
    assert client.post(url, headers=admin_headers, json=payload).status_code == 400
    # 운영자만
    for user in ("u-minji", "u-kang"):
        denied = client.post(url, headers=login(user) | key(), json=payload)
        assert denied.status_code in (401, 403), denied.text
    assert client.post(url, json=payload, headers=key()).status_code == 401
    # 없는 소식
    missing = client.post(
        "/admin/broadcasts/n-missing/visibility", headers=admin_headers | key(), json=payload
    )
    assert missing.status_code == 404, missing.text
    # 그 사이 농가가 본문을 고쳤으면(수정 버전이 다르면) 409
    stale = visibility(client, admin_headers, "n-2", version=row("n-2").edit_version + 1)
    assert stale.status_code == 409 and stale.json()["details"]["reason"] == "VERSION_MISMATCH"
    assert row("n-2").operator_hidden_at is None
    # 농가가 지운 소식은 보기만: 숨기기·다시 보이기 모두 409, 복구 API는 없다(Q5 ⓐ)
    deleted = client.delete("/api/messaging/news/n-2", headers=login("u-kang"))
    assert deleted.status_code == 204, deleted.text
    for hidden in (True, False):
        refused = visibility(client, admin_headers, "n-2", hidden)
        assert refused.status_code == 409, refused.text
        assert refused.json()["details"]["reason"] == "BROADCAST_DELETED"
    assert row("n-2").deleted_at is not None and row("n-2").operator_hidden_at is None
    assert client.post(
        "/admin/broadcasts/n-2/restore", headers=admin_headers | key()
    ).status_code in (
        404,
        405,
    )
    # 거부된 시도는 감사에 REJECTED로만 남는다
    assert {e.status for e in events("n-2")} == {"REJECTED"}


# ---------------- 소비자 조회에서 빠짐 ----------------


def test_AC_23_34_hidden_broadcast_leaves_every_consumer_read_path(client, admin_headers, login):
    minji = login("u-minji")
    producer = login("u-kang")
    # 고르지 않은 소비자 답장의 기본 대상이 숨긴 소식이 되지 않는지 보려고 가장 최근 소식을 숨긴다
    newest = max(
        (b for b in admin_list(client, admin_headers)["items"] if b["status"] == "VISIBLE"),
        key=lambda b: b["createdAt"],
    )["broadcastId"]
    hide(client, admin_headers, "n-2")
    hide(client, admin_headers, "n-1")
    if newest not in ("n-1", "n-2"):
        hide(client, admin_headers, newest)
    gone = {"n-1", "n-2", newest}

    # 농가 공개 소식(비로그인·소비자), 팔로우 소식
    for headers in ({}, minji):
        news = client.get(f"/api/messaging/farms/{FARM}/news", headers=headers).json()["items"]
        assert gone.isdisjoint(n["broadcastId"] for n in news)
    followed = client.get("/api/messaging/news", headers=minji).json()["items"]
    assert gone.isdisjoint(n["broadcastId"] for n in followed)
    # 소식방(비로그인·팔로워), 채팅 목록의 소식방 미리보기
    for headers in (None, minji):
        assert gone.isdisjoint(room_ids(client, headers))
    rooms = client.get("/api/messaging/rooms", headers=minji).json()["items"]
    kang = next(r for r in rooms if r["farmId"] == FARM)
    assert kang["lastMessage"] not in {row(b).body for b in gone}
    # 좋아요·읽음·게시물의 내 댓글은 없는 소식처럼 404
    assert client.put("/api/messaging/news/n-2/reaction", headers=minji).status_code == 404
    assert client.delete("/api/messaging/news/n-2/reaction", headers=minji).status_code == 404
    read = client.put(
        f"/api/messaging/rooms/{FARM}/read", headers=minji, json={"lastReadMessageId": "n-1"}
    )
    assert read.status_code == 404, read.text
    mine = client.get(f"/api/messaging/rooms/{FARM}/broadcasts/n-1/my-replies", headers=minji)
    assert mine.status_code == 404, mine.text
    # 숨긴 소식을 골라 답장하면 404, 고르지 않은 답장은 숨긴 소식에 연결되지 않는다
    picked = client.post(
        f"/api/messaging/rooms/{FARM}/messages",
        headers=minji | key(),
        json={"text": "답장", "broadcastId": "n-1"},
    )
    assert picked.status_code == 404 and picked.json()["details"]["reason"] == "REPLY_TARGET_GONE"
    plain = client.post(
        f"/api/messaging/rooms/{FARM}/messages", headers=minji | key(), json={"text": "그냥 답장"}
    )
    assert plain.status_code == 200, plain.text
    with get_sessionmaker()() as session:
        linked = session.get(RoomReply, plain.json()["messageId"]).broadcast_id
    assert linked not in gone

    # 생산자 본인 소식방에는 남고 숨김 여부·사유를 받는다(화면은 이번에 바꾸지 않음)
    own = client.get(f"/api/messaging/rooms/{FARM}/messages", headers=producer).json()["items"]
    by_id = {m["broadcastId"]: m for m in own if m["broadcastId"]}
    assert by_id["n-1"]["operatorHidden"] is True
    assert by_id["n-1"]["operatorHiddenReason"] == REASON
    # 팬 답장 시트도 그대로 열린다
    replies = client.get(f"/api/messaging/rooms/{FARM}/broadcasts/n-1/replies", headers=producer)
    assert replies.status_code == 200, replies.text

    # 다시 보이면 소비자에게 돌아오고 생산자 표시는 꺼진다
    hide(client, admin_headers, "n-2", hidden=False)
    news = client.get(f"/api/messaging/farms/{FARM}/news").json()["items"]
    assert "n-2" in {n["broadcastId"] for n in news}
    own = client.get(f"/api/messaging/rooms/{FARM}/messages", headers=producer).json()["items"]
    shown = next(m for m in own if m["broadcastId"] == "n-2")
    assert shown["operatorHidden"] is False and shown["operatorHiddenReason"] is None
    assert client.put("/api/messaging/news/n-2/reaction", headers=minji).status_code == 200


def test_AC_23_34_hidden_broadcast_does_not_count_for_farm_temperature(client, admin_headers):
    with get_sessionmaker()() as session, session.begin():
        session.execute(
            update(Broadcast)
            .where(Broadcast.farm_id == FARM)
            .values(created_at=now() - timedelta(days=1))
        )
    before = client.get(f"/api/farms/{FARM}/temperature").json()["contributions"]["P"]
    assert before >= 1
    public = [
        b["broadcastId"]
        for b in admin_list(client, admin_headers)["items"]
        if b["visibility"] == "PUBLIC"
    ]
    for bid in public:
        hide(client, admin_headers, bid)
    assert client.get(f"/api/farms/{FARM}/temperature").json()["contributions"]["P"] == 0


# ---------------- 관리자 목록·상세·이력 ----------------


def test_AC_23_33_admin_list_shows_status_counts_and_no_consumer_content(
    client, admin_headers, login
):
    producer = login("u-kang")
    # 소비자 답장을 인용한 '모두에게 답장' 소식(인용 스냅샷에 소비자 글이 든다)
    with get_sessionmaker()() as session:
        reply = session.get(RoomReply, "reply-1")
        reply_body = reply.body
    quoted = client.post(
        f"/api/messaging/rooms/{FARM}/messages",
        headers=producer | key(),
        json={"text": "모두 고마워요", "replyToMessageId": "reply-1"},
    )
    assert quoted.status_code == 200, quoted.text
    quoted_id = quoted.json()["broadcastId"]
    hide(client, admin_headers, "n-1")
    assert client.delete("/api/messaging/news/n-2", headers=producer).status_code == 204

    page = admin_list(client, admin_headers)
    items = {b["broadcastId"]: b for b in page["items"]}
    assert {"n-1", "n-2", quoted_id} <= set(items)
    n1, n2 = items["n-1"], items["n-2"]
    assert n1["status"] == "OPERATOR_HIDDEN" and n1["hiddenReason"] == REASON
    assert n1["hiddenBy"] == "u-admin" and n1["hiddenAt"] is not None
    assert n1["visibility"] == "FOLLOWERS" and n1["photoCount"] == 1 and n1["videoCount"] == 0
    with get_sessionmaker()() as session:
        replies = len(
            list(session.scalars(select(RoomReply.id).where(RoomReply.broadcast_id == "n-1")))
        )
    assert n1["replyCount"] == replies and replies >= 1
    assert n1["reactionCount"] == row("n-1").reaction_count
    assert n1["version"] == row("n-1").edit_version
    assert n2["status"] == "FARM_DELETED" and n2["deletedAt"] is not None
    assert n2["visibility"] == "PUBLIC"
    assert items[quoted_id]["quotesReply"] is True and items[quoted_id]["status"] == "VISIBLE"
    statuses = [b["status"] for b in page["items"]]
    assert page["counts"] == {
        "all": len(statuses),
        "visible": statuses.count("VISIBLE"),
        "hidden": statuses.count("OPERATOR_HIDDEN"),
        "deleted": statuses.count("FARM_DELETED"),
    }
    # 최신순
    created = [b["createdAt"] for b in page["items"]]
    assert created == sorted(created, reverse=True)
    # N-05: 소비자 답장 본문·이름·인용 스냅샷이 없다
    text = json.dumps(page, ensure_ascii=False)
    assert reply_body not in text
    assert "replyTo" not in text
    for name in ("u-minji", "u-seojun", "민지", "서준"):
        assert name not in text


def test_AC_23_33_admin_list_pages_and_rejects_bad_input(client, admin_headers, login):
    full = admin_list(client, admin_headers)["items"]
    assert len(full) >= 2
    first = admin_list(client, admin_headers, limit=1)
    assert len(first["items"]) == 1 and first["nextCursor"]
    rest = admin_list(client, admin_headers, limit=50, cursor=first["nextCursor"])
    assert [b["broadcastId"] for b in first["items"] + rest["items"]] == [
        b["broadcastId"] for b in full
    ]
    assert rest["nextCursor"] is None
    missing = client.get("/admin/farms/f-missing/broadcasts", headers=admin_headers)
    assert missing.status_code == 404
    bad = client.get(
        f"/admin/farms/{FARM}/broadcasts", headers=admin_headers, params={"cursor": "x"}
    )
    assert bad.status_code == 400
    denied = client.get(f"/admin/farms/{FARM}/broadcasts", headers=login("u-kang"))
    assert denied.status_code in (401, 403)


def test_AC_23_35_overview_counts_broadcasts_and_history_has_hide_lines(
    client, admin_headers, login, monkeypatch
):
    def farm_row():
        response = client.get(
            "/admin/farms/overview", headers=admin_headers, params={"kind": "all"}
        )
        assert response.status_code == 200, response.text
        return next(r for r in response.json()["items"] if r["farmId"] == FARM)

    live = [b for b in admin_list(client, admin_headers)["items"] if b["status"] != "FARM_DELETED"]
    assert farm_row()["broadcastCount"] == len(live)
    # 운영자가 숨긴 소식은 세고, 농가가 지운 소식은 세지 않는다
    hide(client, admin_headers, "n-1")
    assert client.delete("/api/messaging/news/n-2", headers=login("u-kang")).status_code == 204
    assert farm_row()["broadcastCount"] == len(live) - 1
    detail = client.get(f"/admin/farms/{FARM}/detail", headers=admin_headers).json()
    assert detail["broadcastCount"] == len(live) - 1

    # 고정 시계에서 같은 시각끼리 순서를 비교하지 않게 다시 보이기는 1초 뒤에 한다
    monkeypatch.setattr(get_settings(), "fixed_now", "2026-10-07T10:00:01+09:00")
    hide(client, admin_headers, "n-1", hidden=False, reason="농가가 사진을 고쳤어요")
    # 거부된 시도(지운 소식)는 이력에 없다
    assert visibility(client, admin_headers, "n-2").status_code == 409
    history = client.get(f"/admin/farms/{FARM}/history", headers=admin_headers).json()["items"]
    lines = [h for h in history if h["kind"].startswith("BROADCAST_")]
    assert [(h["kind"], h["broadcastId"], h["reason"]) for h in lines] == [
        ("BROADCAST_HIDDEN", "n-1", REASON),
        ("BROADCAST_RESTORED", "n-1", "농가가 사진을 고쳤어요"),
    ]
    assert all(h["actorId"] == "u-admin" and h["broadcastCreatedAt"] for h in lines)
    # 사용자 활동 로그의 농가 이력에는 넣지 않는다(상품 줄과 같음)
    activity = client.get("/admin/users/u-kang/activity", headers=admin_headers)
    assert activity.status_code == 200, activity.text
    assert "BROADCAST_" not in activity.text
