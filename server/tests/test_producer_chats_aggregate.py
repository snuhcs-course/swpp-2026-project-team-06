"""DEV-577: 생산자 대화 목록·현황 '답하지 않은 문의'의 N+1 제거와 배지용 합계 API.

- 같은 데이터에서 옛 구현(대화마다 묻던 코드, 아래 _legacy_*에 그대로 옮김)과 새 구현의
  응답·순서·페이지·값이 같다.
- 조회 수가 대화 수와 상관없다(대화 3개와 50개에서 같다).
- `GET /api/messaging/producer/chats/summary`는 목록 모든 페이지의 합과 같고 권한은 목록과 같다.
"""

from datetime import timedelta

import pytest
from sqlalchemy import event, func, select

from app.accounts.models import User
from app.core.clock import now
from app.core.db import get_engine, get_sessionmaker
from app.core.pagination import decode_cursor
from app.farms.models import Farm
from app.messaging import service
from app.messaging.models import Escalation, OrderInquiry, Thread, ThreadMessage
from app.messaging.schemas import ProducerChatSummary
from app.messaging.support import SUPPORT_USER_ID

CHATS = "/api/messaging/producer/chats"
SUMMARY = "/api/messaging/producer/chats/summary"


# ---------------- 옛 구현(DEV-577 전 service.py 그대로) ----------------


def _legacy_needs_reply(db, t, checks=True):
    query = select(Escalation.id).where(Escalation.thread_id == t.id, Escalation.status == "OPEN")
    if not checks:
        query = query.where(Escalation.reported_message_id.is_(None))
    open_escalation = db.scalar(query.limit(1))
    open_inquiry = db.scalar(
        select(OrderInquiry.id)
        .where(OrderInquiry.thread_id == t.id, OrderInquiry.status == "OPEN")
        .limit(1)
    )
    if open_escalation or open_inquiry:
        return True
    last_producer = (
        db.scalar(
            select(func.max(ThreadMessage.seq)).where(
                ThreadMessage.thread_id == t.id, ThreadMessage.sender_type == "PRODUCER"
            )
        )
        or 0
    )
    waiting = db.scalar(
        select(ThreadMessage.id)
        .where(
            ThreadMessage.thread_id == t.id,
            ThreadMessage.sender_type == "CONSUMER",
            ThreadMessage.needs_human.is_(True),
            ThreadMessage.seq > last_producer,
        )
        .limit(1)
    )
    return waiting is not None


def _legacy_unread(db, t):
    # service._unread는 DEV-577에서 바뀌지 않았다(읽음 처리 응답이 계속 쓴다)
    return service._unread(db, t, producer=True)


def _legacy_ai_check_count(db, thread_id):
    return (
        db.scalar(
            select(func.count()).where(
                Escalation.thread_id == thread_id,
                Escalation.status == "OPEN",
                Escalation.reported_message_id.is_not(None),
            )
        )
        or 0
    )


def _legacy_producer_chats(db, farm, needs_reply, cursor, limit):
    from app.accounts import service as accounts
    from app.messaging.support import SUPPORT_NAME, is_support

    threads = list(db.scalars(select(Thread).where(Thread.farm_id == farm.id)))
    users = accounts.get_users(db, [t.consumer_id for t in threads])
    rows = []
    for t in threads:
        flagged = _legacy_needs_reply(db, t)
        if needs_reply and not flagged:
            continue
        last = db.scalar(
            select(ThreadMessage)
            .where(ThreadMessage.thread_id == t.id)
            .order_by(ThreadMessage.seq.desc())
            .limit(1)
        )
        user = users.get(t.consumer_id)
        rows.append(
            ProducerChatSummary(
                thread_id=t.id,
                consumer_id=t.consumer_id,
                consumer_name=SUPPORT_NAME if is_support(t) else accounts.public_name(user),
                last_message=last.body if last else "대화를 시작해 보세요",
                last_at=last.created_at if last else None,
                unread_count=_legacy_unread(db, t),
                needs_reply=flagged,
                ai_check_requests=_legacy_ai_check_count(db, t.id),
                ai_mode=service._effective_mode(t),
                is_support=is_support(t),
            )
        )
    rows.sort(key=lambda s: (s.last_at is not None, s.last_at or now()), reverse=True)
    return service._offset_page(rows, cursor, limit)


def _legacy_open_question_count(db, farm_id):
    threads = db.scalars(select(Thread).where(Thread.farm_id == farm_id))
    return sum(1 for t in threads if _legacy_needs_reply(db, t, checks=False))


# ---------------- 데이터 ----------------


class _Seeder:
    def __init__(self, session, farm_id):
        self.s = session
        self.farm_id = farm_id
        self.n = 0
        self.base = now() - timedelta(days=3)

    def user(self, uid, **extra):
        if self.s.get(User, uid) is None:
            fields = {"name": "김테스트", "role": "CONSUMER", "created_at": self.base}
            self.s.add(User(id=uid, **(fields | extra)))
            self.s.flush()
        return uid

    def thread(self, consumer_id=None, **extra):
        self.n += 1
        consumer_id = consumer_id or self.user(f"u-dev577-{self.farm_id}-{self.n}")
        t = Thread(
            id=f"t-dev577-{self.farm_id}-{self.n}",
            farm_id=self.farm_id,
            consumer_id=consumer_id,
            ai_mode=extra.pop("ai_mode", "AUTO"),
            version=1,
            created_at=self.base,
            **extra,
        )
        self.s.add(t)
        self.s.flush()
        return t

    def msg(self, t, sender, minutes, needs_human=False, body=None):
        self.n += 1
        m = ThreadMessage(
            id=f"m-dev577-{self.farm_id}-{self.n}",
            thread_id=t.id,
            sender_type=sender,
            body=body or f"{sender} {self.n}",
            photos=[],
            attachment_ids=[],
            source_refs=[],
            needs_human=needs_human,
            created_at=self.base + timedelta(minutes=minutes),
        )
        self.s.add(m)
        self.s.flush()  # seq(Identity)가 넣은 순서대로 붙는다
        return m

    def escalation(self, t, status="OPEN", reported=None):
        self.n += 1
        self.s.add(
            Escalation(
                id=f"e-dev577-{self.farm_id}-{self.n}",
                thread_id=t.id,
                reported_message_id=reported.id if reported else None,
                question="질문",
                reason="이유",
                status=status,
                created_at=self.base,
            )
        )
        self.s.flush()

    def inquiry(self, t, message, status="OPEN"):
        self.n += 1
        self.s.add(
            OrderInquiry(
                id=f"i-dev577-{self.farm_id}-{self.n}",
                order_id="o-42",
                thread_id=t.id,
                message_id=message.id,
                type="ETC",
                text="문의",
                attachment_ids=[],
                status=status,
                version=1,
                created_at=self.base,
            )
        )
        self.s.flush()


def _seed_branches(session, farm_id="f-kang"):
    """_needs_reply·_unread·_ai_check_count의 갈래를 하나씩 덮는 대화들."""
    d = _Seeder(session, farm_id)
    # 메시지 없는 대화 두 개(정렬에서 last_at=None끼리)
    d.thread()
    d.thread()
    # 열린 전달 질문(확인 요청 아님) → 답 필요, 현황 문의
    t = d.thread()
    d.msg(t, "CONSUMER", 10)
    d.escalation(t)
    # 열린 AI 답변 확인 요청만 → 목록 답 필요, 현황 문의 아님, 확인 요청 2
    t = d.thread()
    d.msg(t, "CONSUMER", 11)
    d.escalation(t, reported=d.msg(t, "AI", 12))
    d.escalation(t, reported=d.msg(t, "AI", 12))
    # 닫힌 전달 질문·닫힌 확인 요청만 → 답 필요 아님
    t = d.thread()
    ai = d.msg(t, "AI", 13)
    d.escalation(t, status="ANSWERED")
    d.escalation(t, status="ANSWERED", reported=ai)
    # 열린 주문 문의 → 답 필요
    t = d.thread()
    d.inquiry(t, d.msg(t, "CONSUMER", 14))
    d.msg(t, "PRODUCER", 15)
    # 해결된 주문 문의만 → 답 필요 아님
    t = d.thread()
    d.inquiry(t, d.msg(t, "CONSUMER", 16), status="RESOLVED")
    # 농가 답 뒤 needs_human 소비자 메시지 → 답 필요
    t = d.thread()
    d.msg(t, "CONSUMER", 17, needs_human=True)
    d.msg(t, "PRODUCER", 18)
    d.msg(t, "CONSUMER", 19, needs_human=True)
    # needs_human 메시지가 농가 답 앞 → 답 필요 아님
    t = d.thread()
    d.msg(t, "CONSUMER", 20, needs_human=True)
    d.msg(t, "PRODUCER", 21)
    # 농가 답이 없고 needs_human 소비자 메시지 → 답 필요
    t = d.thread()
    d.msg(t, "CONSUMER", 22, needs_human=True)
    # 농가 답 뒤 needs_human 아닌 소비자 메시지 → 답 필요 아님
    t = d.thread()
    d.msg(t, "PRODUCER", 23)
    d.msg(t, "CONSUMER", 24)
    # 읽음 위치가 중간: 그 뒤 소비자·운영팀만 센다(AI·농가 메시지는 안 셈)
    t = d.thread()
    d.msg(t, "CONSUMER", 25)
    mark = d.msg(t, "CONSUMER", 26)
    d.msg(t, "AI", 27)
    d.msg(t, "OPERATOR", 28)
    d.msg(t, "CONSUMER", 29)
    d.msg(t, "PRODUCER", 30)
    t.producer_last_read_message_id = mark.id
    # 읽음 위치가 마지막 메시지 → 0
    t = d.thread()
    d.msg(t, "CONSUMER", 31)
    t.producer_last_read_message_id = d.msg(t, "CONSUMER", 32).id
    # 읽음 위치 id를 찾을 수 없음 → 0부터 셈
    t = d.thread()
    d.msg(t, "CONSUMER", 33)
    t.producer_last_read_message_id = "m-missing"
    # 읽음 위치가 다른 대화의 (더 늦은) 메시지 → 그 seq 기준(옛 _seq_of와 같음)
    t = d.thread()
    d.msg(t, "CONSUMER", 34)
    other = d.thread()
    later = d.msg(other, "CONSUMER", 35)
    t.producer_last_read_message_id = later.id
    # 사람 응대 기한: 앞이면 HUMAN, 지났으면 AUTO
    t = d.thread(human_reply_until=now() + timedelta(hours=1))
    d.msg(t, "CONSUMER", 36)
    t = d.thread(human_reply_until=now() - timedelta(hours=1), ai_mode="HUMAN")
    d.msg(t, "CONSUMER", 37)
    t = d.thread(ai_mode="HUMAN")
    d.msg(t, "CONSUMER", 38)
    # 탈퇴한 소비자·닉네임 있는 소비자
    t = d.thread(consumer_id=d.user("u-dev577-gone", deleted_at=d.base))
    d.msg(t, "CONSUMER", 39)
    t = d.thread(consumer_id=d.user("u-dev577-nick", nickname="귤사랑"))
    d.msg(t, "CONSUMER", 40)
    # 같은 시각 마지막 메시지 두 대화(정렬 동률)
    for _ in range(2):
        t = d.thread()
        d.msg(t, "CONSUMER", 41)
    # farmclub 문의 대화방(DEV-111)
    if session.scalar(
        select(Thread.id).where(Thread.farm_id == farm_id, Thread.consumer_id == SUPPORT_USER_ID)
    ):
        return
    t = d.thread(consumer_id=SUPPORT_USER_ID)
    d.msg(t, "OPERATOR", 42)


def _all_pages(fn, db, farm, needs_reply, limit):
    pages, cursor = [], None
    while True:
        page = fn(db, farm, needs_reply, cursor, limit)
        after = page.next_cursor and decode_cursor(page.next_cursor)
        pages.append(([item.model_dump() for item in page.items], after))
        if page.next_cursor is None:
            return pages
        cursor = page.next_cursor


@pytest.fixture
def branches():
    with get_sessionmaker()() as session, session.begin():
        _seed_branches(session)


# ---------------- 같은 결과 ----------------


@pytest.mark.parametrize("farm_id", ["f-kang", "f-halla", "f-hyodon", "f-namwon", "f-wimi"])
def test_producer_chats_match_legacy_on_branch_dataset(branches, farm_id):
    with get_sessionmaker()() as db:
        farm = db.get(Farm, farm_id)
        for needs_reply in (False, True):
            for limit in (1, 3, 7, 50):
                new = _all_pages(service.producer_chats, db, farm, needs_reply, limit)
                old = _all_pages(_legacy_producer_chats, db, farm, needs_reply, limit)
                assert new == old, (farm_id, needs_reply, limit)


def test_branch_dataset_really_covers_each_branch(branches):
    """같은 결과 비교가 빈 값끼리의 비교가 아님을 확인한다."""
    with get_sessionmaker()() as db:
        farm = db.get(Farm, "f-kang")
        items = service.producer_chats(db, farm, False, None, 100).items
    assert len(items) >= 25
    assert {i.needs_reply for i in items} == {True, False}
    assert {i.ai_mode for i in items} == {"AUTO", "HUMAN"}
    assert any(i.ai_check_requests == 2 for i in items)
    assert any(i.is_support for i in items)
    assert any(i.last_at is None for i in items)
    assert sorted({i.unread_count for i in items})[:3] == [0, 1, 2]


def test_open_question_count_matches_legacy(branches):
    with get_sessionmaker()() as db:
        for farm_id in ("f-kang", "f-halla", "f-hyodon", "f-namwon", "f-wimi", "f-nothing"):
            assert service.open_question_count(db, farm_id) == _legacy_open_question_count(
                db, farm_id
            ), farm_id
        # 확인 요청만 열린 대화는 현황 문의에서 빠지고 목록 needsReply에는 들어간다(DEV-296)
        farm = db.get(Farm, "f-kang")
        flagged = service.producer_chats(db, farm, True, None, 100).items
        assert service.open_question_count(db, "f-kang") < len(flagged)


def test_last_messages_picks_highest_seq_per_thread():
    """DEV-586: 대화마다 LATERAL LIMIT 1로 읽어도 seq가 가장 큰 메시지 하나다. 다른 대화의 더 늦은
    메시지가 끼어도, 시각이 seq와 거꾸로여도 seq로 고르고, 메시지 없는 대화·없는 id는 빠진다."""
    with get_sessionmaker()() as session, session.begin():
        d = _Seeder(session, "f-hyodon")
        a, b, empty = d.thread(), d.thread(), d.thread()
        d.msg(a, "CONSUMER", 10)
        d.msg(b, "CONSUMER", 11)
        d.msg(a, "AI", 12)
        d.msg(b, "PRODUCER", 13)
        a_last = d.msg(a, "CONSUMER", 5)  # 시각은 더 이르지만 seq가 가장 크다
        b_last = d.msg(b, "OPERATOR", 14)
        ids = (a.id, b.id, empty.id, a_last.id, b_last.id)
    a_id, b_id, empty_id, a_last_id, b_last_id = ids
    with get_sessionmaker()() as db:
        found = service._last_messages(db, [a_id, b_id, empty_id, "t-missing"])
        assert {k: v.id for k, v in found.items()} == {a_id: a_last_id, b_id: b_last_id}
        assert service._last_messages(db, [b_id]).keys() == {b_id}
        assert service._last_messages(db, []) == {}


# ---------------- 조회 수 ----------------


class _QueryCounter:
    def __init__(self):
        self.count = 0

    def __call__(self, *args, **kwargs):
        self.count += 1

    def __enter__(self):
        event.listen(get_engine(), "before_cursor_execute", self)
        return self

    def __exit__(self, *exc):
        event.remove(get_engine(), "before_cursor_execute", self)


def _pad_threads(farm_id, total):
    with get_sessionmaker()() as session, session.begin():
        have = session.scalar(select(func.count()).where(Thread.farm_id == farm_id))
        d = _Seeder(session, farm_id)
        d.n = 1000 + have * 10
        for i in range(total - have):
            t = d.thread()
            d.msg(t, "CONSUMER", i, needs_human=i % 2 == 0)
            if i % 3 == 0:
                d.msg(t, "PRODUCER", i + 1)
            if i % 5 == 0:
                d.escalation(t)
        assert session.scalar(select(func.count()).where(Thread.farm_id == farm_id)) == total


def _count_queries(fn):
    with get_sessionmaker()() as db:
        farm = db.get(Farm, "f-namwon")
        with _QueryCounter() as counter:
            fn(db, farm)
    return counter.count


def _measure():
    return {
        "list": _count_queries(lambda db, f: service.producer_chats(db, f, False, None, 50)),
        "list_needs_reply": _count_queries(
            lambda db, f: service.producer_chats(db, f, True, None, 50)
        ),
        "open_questions": _count_queries(lambda db, f: service.open_question_count(db, f.id)),
        "summary": _count_queries(lambda db, f: service.producer_chats_summary(db, f)),
        "legacy_list": _count_queries(lambda db, f: _legacy_producer_chats(db, f, False, None, 50)),
    }


def test_query_count_does_not_grow_with_threads():
    _pad_threads("f-namwon", 3)
    small = _measure()
    _pad_threads("f-namwon", 50)
    large = _measure()

    for key in ("list", "list_needs_reply", "open_questions", "summary"):
        assert small[key] == large[key], (key, small, large)
    # 목록: 대화·소비자·대화별 값 3번·마지막 메시지
    assert large["list"] == 6
    assert large["open_questions"] == 3
    assert large["summary"] == 3
    # 옛 구현은 대화마다 늘었다(비교 기준이 실제로 N+1이었는지)
    assert large["legacy_list"] > small["legacy_list"] + 47 * 4


# ---------------- 배지용 합계 API ----------------


def _sum_list(client, headers):
    items, cursor = [], None
    while True:
        params = {"limit": 2} | ({"cursor": cursor} if cursor else {})
        body = client.get(CHATS, headers=headers, params=params).json()
        items += body["items"]
        cursor = body["nextCursor"]
        if not cursor:
            break
    return {
        "unreadCount": sum(i["unreadCount"] for i in items),
        "aiCheckRequests": sum(i["aiCheckRequests"] for i in items),
        "needsReplyCount": sum(1 for i in items if i["needsReply"]),
    }


def test_summary_equals_sum_of_every_list_page(client, login, branches):
    headers = login("u-kang")
    response = client.get(SUMMARY, headers=headers)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body == _sum_list(client, headers)
    assert body["unreadCount"] > 0 and body["aiCheckRequests"] > 0 and body["needsReplyCount"] > 0


def test_summary_only_counts_own_farm(client, login, branches, other_farm_headers):
    mine = client.get(SUMMARY, headers=login("u-kang")).json()
    other = client.get(SUMMARY, headers=other_farm_headers)

    assert other.status_code == 200, other.text
    assert other.json() == _sum_list(client, other_farm_headers)
    assert other.json() != mine


def test_summary_follows_read_marker(client, login):
    headers = login("u-kang")
    before = client.get(SUMMARY, headers=headers).json()
    chats = client.get(CHATS, headers=headers, params={"limit": 50}).json()["items"]
    target = next(c for c in chats if c["unreadCount"] > 0 and not c.get("isSupport"))
    page = client.get(f"{CHATS}/{target['consumerId']}/messages", headers=headers).json()
    read = client.put(
        f"{CHATS}/{target['consumerId']}/read",
        headers=headers,
        json={"lastReadMessageId": page["items"][-1]["messageId"]},
    )
    assert read.status_code == 200, read.text

    after = client.get(SUMMARY, headers=headers).json()
    assert after["unreadCount"] == before["unreadCount"] - target["unreadCount"]


def test_summary_permission_same_as_list(client, login):
    for headers in ({}, login("u-minji"), login("u-misook")):
        summary = client.get(SUMMARY, headers=headers)
        listed = client.get(CHATS, headers=headers)
        assert summary.status_code == listed.status_code, headers
        assert summary.status_code in (401, 403)
