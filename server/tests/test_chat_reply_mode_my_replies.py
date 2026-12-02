"""1:1 목록 응답 주체와 게시물별 '내 댓글'·예전 답장 조회 (DEV-538, AC-12-24·15-16·15-17) HTTP 계약.

- 목록 `farmReplyMode`는 대화 조회 `farmReply.mode`와 같은 규칙(FEAT-13 AC-13-9)
- 내 댓글은 소식방 답장 권한 그대로(FEAT-15 AC-15-1·8·12, M-19)
"""

from datetime import timedelta
from uuid import uuid4

from sqlalchemy import event, update

from app.core.db import get_engine, get_sessionmaker
from app.farms.models import FarmAiSettings
from app.messaging.models import RoomReply, Thread

ROOM = "/api/messaging/rooms/f-kang"


def _key():
    return {"Idempotency-Key": str(uuid4())}


def _ok(response):
    assert response.status_code == 200, response.text
    return response.json()


def _chats(client, headers):
    return {
        c["farmId"]: c for c in _ok(client.get("/api/messaging/chats", headers=headers))["items"]
    }


def _room_mode(client, headers, farm_id):
    page = _ok(client.get(f"/api/messaging/chats/{farm_id}/messages", headers=headers))
    return page["farmReply"]["mode"]


def _ai_off(farm_id):
    from app.core.clock import now

    with get_sessionmaker()() as session, session.begin():
        session.merge(
            FarmAiSettings(
                farm_id=farm_id,
                enabled=False,
                version=2,
                small_order_policy="",
                reservation_shipping_policy="",
                faqs=[],
                handoff_topics=[],
                updated_at=now(),
            )
        )


def _reply(client, headers, text, broadcast_id=None):
    body = {"text": text} | ({"broadcastId": broadcast_id} if broadcast_id else {})
    return _ok(client.post(f"{ROOM}/messages", headers=headers | _key(), json=body))["messageId"]


def _mine(client, headers, broadcast_id, farm="f-kang", **params):
    return client.get(
        f"/api/messaging/rooms/{farm}/broadcasts/{broadcast_id}/my-replies",
        headers=headers,
        params=params,
    )


def _unlinked(client, headers, farm="f-kang", **params):
    return client.get(
        f"/api/messaging/rooms/{farm}/unlinked-replies", headers=headers, params=params
    )


def _ids(response):
    return [m["messageId"] for m in _ok(response)["items"]]


def _unlinked_row(rid, consumer, minutes):
    """소식이 하나도 없을 때 보낸 답장(연결 소식 없음). 지금 API로는 소식이 있으면 만들 수 없다."""
    from app.core.clock import now

    with get_sessionmaker()() as session, session.begin():
        session.add(
            RoomReply(
                id=rid,
                farm_id="f-kang",
                consumer_id=consumer,
                body=f"예전 답장 {rid}",
                created_at=now() - timedelta(days=30, minutes=-minutes),
                broadcast_id=None,
            )
        )


# ---------------- 1:1 목록 응답 주체 (AC-12-24, AC-13-9 규칙) ----------------


def test_AC_12_24_chat_list_reply_mode_matches_room_farm_reply(client, login):
    for user in ("u-minji", "u-seojun"):
        headers = login(user)
        chats = {k: v for k, v in _chats(client, headers).items() if not v["isSupport"]}
        assert chats
        for farm_id, summary in chats.items():
            assert summary["farmReplyMode"] == _room_mode(client, headers, farm_id), farm_id
    # 시드: 서준-강씨네는 AUTO + AI ON, 민지-강씨네는 농가가 답한 HUMAN 방
    assert _chats(client, login("u-seojun"))["f-kang"]["farmReplyMode"] == "AI"
    assert _chats(client, login("u-minji"))["f-kang"]["farmReplyMode"] == "FARM"


def test_AC_12_24_chat_list_reply_mode_farm_when_ai_off_or_room_human(client, login):
    seojun, kang = login("u-seojun"), login("u-kang")
    # 방이 HUMAN이면 농가 AI가 켜져 있어도 FARM
    view = _ok(client.get("/api/messaging/producer/chats/u-seojun/messages", headers=kang))
    _ok(
        client.put(
            "/api/messaging/producer/chats/u-seojun/ai-mode",
            headers=kang | _key(),
            json={"mode": "HUMAN", "version": view["thread"]["version"]},
        )
    )
    assert _chats(client, seojun)["f-kang"]["farmReplyMode"] == "FARM"
    assert _room_mode(client, seojun, "f-kang") == "FARM"

    # 방을 AUTO로 되돌려도 농가 AI가 꺼져 있으면 FARM
    with get_sessionmaker()() as session, session.begin():
        session.execute(
            update(Thread)
            .where(Thread.farm_id == "f-kang", Thread.consumer_id == "u-seojun")
            .values(ai_mode="AUTO", human_reply_until=None)
        )
    assert _chats(client, seojun)["f-kang"]["farmReplyMode"] == "AI"
    _ai_off("f-kang")
    assert _chats(client, seojun)["f-kang"]["farmReplyMode"] == "FARM"
    assert _room_mode(client, seojun, "f-kang") == "FARM"


def test_AC_12_24_chat_list_support_row_is_farm_mode(client, login):
    minji = login("u-minji")
    _ok(
        client.post(
            "/api/messaging/support/messages", headers=minji | _key(), json={"text": "문의"}
        )
    )
    support = [c for c in _chats(client, minji).values() if c["isSupport"]]
    assert len(support) == 1 and support[0]["farmReplyMode"] == "FARM"


def test_AC_12_24_chat_list_reads_farm_ai_settings_once(client, login):
    """대화 수와 관계없이 농가 AI 설정은 쿼리 하나(N+1 없음)."""
    minji = login("u-minji")
    assert len([c for c in _chats(client, minji).values() if not c["isSupport"]]) >= 2
    statements = []

    def count(conn, cursor, statement, *args):
        if "farm_ai_settings" in statement:
            statements.append(statement)

    engine = get_engine()
    event.listen(engine, "before_cursor_execute", count)
    try:
        _chats(client, minji)
    finally:
        event.remove(engine, "before_cursor_execute", count)
    assert len(statements) == 1, statements


# ---------------- 게시물별 내 댓글 (AC-15-16, AC-15-1·8·12) ----------------


def test_AC_15_16_my_replies_returns_only_my_replies_linked_to_that_post(client, login):
    seojun, minji = login("u-seojun"), login("u-minji")
    on_n2 = _reply(client, seojun, "공개 소식에 답장", "n-2")
    latest = _reply(client, seojun, "고르지 않은 답장")  # 가장 최근 소식 n-1에 붙는다(AC-15-10)
    minji_n2 = _reply(client, minji, "민지의 답장", "n-2")

    assert _ids(_mine(client, seojun, "n-2")) == [on_n2]
    assert _ids(_mine(client, seojun, "n-1")) == ["reply-2", latest]
    # 다른 소비자의 답장은 없다(M-19)
    assert _ids(_mine(client, minji, "n-2")) == [minji_n2]
    assert _ids(_mine(client, minji, "n-1")) == ["reply-1"]
    item = _ok(_mine(client, seojun, "n-2"))["items"][0]
    assert item["senderRole"] == "CONSUMER" and item["senderId"] == "u-seojun"
    assert item["body"] == "공개 소식에 답장" and item["attachmentIds"] == []


def test_AC_15_16_my_replies_404_for_other_farm_deleted_or_missing_post(client, login):
    seojun, producer = login("u-seojun"), login("u-kang")
    assert _mine(client, seojun, "n-3").status_code == 404  # 다른 농가(한라) 소식
    assert _mine(client, seojun, "n-404").status_code == 404
    assert _mine(client, seojun, "reply-2").status_code == 404  # 답장 id는 소식이 아님
    assert _mine(client, seojun, "n-1", farm="f-404").status_code == 404
    assert client.delete("/api/messaging/news/n-2", headers=producer).status_code == 204
    assert _mine(client, seojun, "n-2").status_code == 404


def test_AC_15_16_my_replies_hide_followers_only_post_from_non_follower(client, login):
    seojun = login("u-seojun")
    on_n2 = _reply(client, seojun, "공개 소식에 답장", "n-2")
    assert client.delete("/api/farms/f-kang/follow", headers=seojun).status_code in (200, 204)
    # 팔로워 전용 소식은 소식방에서처럼 없는 소식(AC-15-1)
    assert _mine(client, seojun, "n-1").status_code == 404
    # 공개 소식의 본인 답장은 팔로우를 끊어도 보인다(AC-15-8)
    assert _ids(_mine(client, seojun, "n-2")) == [on_n2]


def test_AC_15_16_my_replies_are_consumer_only(client, login, other_farm_headers):
    assert _mine(client, None, "n-1").status_code == 401
    assert _mine(client, login("u-kang"), "n-1").status_code == 403
    assert _mine(client, other_farm_headers, "n-1").status_code == 403
    assert _unlinked(client, None).status_code == 401
    assert _unlinked(client, login("u-kang")).status_code == 403


def test_AC_15_16_my_replies_pages_follow_scoped_cursor(client, login):
    seojun = login("u-seojun")
    sent = [_reply(client, seojun, f"답장 {i}", "n-2") for i in range(3)]
    seen, cursor = [], None
    while True:
        page = _ok(_mine(client, seojun, "n-2", limit=2, **({"cursor": cursor} if cursor else {})))
        seen += [m["messageId"] for m in page["items"]]
        cursor = page["nextCursor"]
        if not cursor:
            break
    # 고정 시계라 보낸 시각이 같고, 같은 시각은 id 순이다
    assert seen == sorted(sent)
    # 다른 소식·다른 사용자의 cursor는 쓸 수 없다
    first = _ok(_mine(client, seojun, "n-2", limit=1))
    assert _mine(client, seojun, "n-1", cursor=first["nextCursor"]).status_code == 400
    assert _mine(client, login("u-minji"), "n-2", cursor=first["nextCursor"]).status_code == 400


# ---------------- 예전 답장: 연결 소식 없는 본인 답장 (AC-15-17, AC-15-8) ----------------


def test_AC_15_17_unlinked_replies_return_only_my_replies_without_post(client, login):
    seojun, minji = login("u-seojun"), login("u-minji")
    _unlinked_row("reply-old-1", "u-seojun", 0)
    _unlinked_row("reply-old-2", "u-seojun", 5)
    _unlinked_row("reply-old-minji", "u-minji", 1)
    _reply(client, seojun, "연결된 답장", "n-2")

    assert _ids(_unlinked(client, seojun)) == ["reply-old-1", "reply-old-2"]
    assert _ids(_unlinked(client, minji)) == ["reply-old-minji"]
    # 연결 없는 답장은 어느 게시물의 내 댓글에도 없다
    assert "reply-old-1" not in _ids(_mine(client, seojun, "n-1"))
    # 팔로우를 끊어도 본인 답장은 보인다(AC-15-8)
    client.delete("/api/farms/f-kang/follow", headers=seojun)
    assert _ids(_unlinked(client, seojun)) == ["reply-old-1", "reply-old-2"]
    page = _ok(_unlinked(client, seojun, limit=1))
    assert _ids(_unlinked(client, seojun, limit=1, cursor=page["nextCursor"])) == ["reply-old-2"]


def test_AC_15_17_unlinked_replies_empty_or_404_by_farm(client, login):
    minji = login("u-minji")
    assert _ids(_unlinked(client, minji, farm="f-halla")) == []
    assert _unlinked(client, minji, farm="f-404").status_code == 404
