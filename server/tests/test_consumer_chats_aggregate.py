"""DEV-580: 소비자 1:1 대화 목록(consumer_chats)의 대화별 조회(N+1) 제거.

- 같은 데이터에서 옛 구현(대화마다 묻던 코드, 아래 _legacy_*에 그대로 옮김)과 새 구현의
  응답·순서·페이지가 같다(팔로우하지 않은 농가 대화의 주문 문맥 규칙 갈래 포함, AC-12-18).
- 조회 수가 대화 수와 상관없다(대화 3개와 50개에서 같다).
"""

from datetime import timedelta

import pytest
from sqlalchemy import event, func, select

from app.accounts.models import User
from app.catalog.models import Product, ProductOption
from app.core.clock import now
from app.core.db import get_engine, get_sessionmaker
from app.core.pagination import decode_cursor
from app.farms.models import Farm, FarmAiSettings, Follow
from app.messaging import service
from app.messaging.models import (
    OrderInquiry,
    SupportMessage,
    SupportThread,
    Thread,
    ThreadMessage,
    ThreadOrderContext,
)
from app.messaging.order_context import eligible_order_ids, has_producer_context
from app.messaging.schemas import ChatSummary
from app.orders.models import Order

# ---------------- 옛 구현(DEV-580 전 service.py 그대로) ----------------


def _legacy_listed_without_follow(db, thread, has_messages):
    if eligible_order_ids(db, thread):
        return True
    return has_messages and has_producer_context(db, thread)


def _legacy_consumer_chats(db, consumer, cursor, limit):
    from app.farms import service as farms

    threads = list(db.scalars(select(Thread).where(Thread.consumer_id == consumer.id)))
    found = farms.public_farms(db, [t.farm_id for t in threads], consumer)
    followed = set(farms.followed_farm_ids(db, consumer.id))
    ai_enabled = service._farm_ai_enabled(db, list(found))
    summaries = []
    for t in threads:
        farm = found.get(t.farm_id)
        if farm is None:
            continue
        last = db.scalar(
            select(ThreadMessage)
            .where(ThreadMessage.thread_id == t.id)
            .order_by(ThreadMessage.seq.desc())
            .limit(1)
        )
        if t.farm_id not in followed and not _legacy_listed_without_follow(db, t, last is not None):
            continue
        summaries.append(
            ChatSummary(
                farm_id=farm.id,
                farm_name=farm.name,
                farm_photo=farm.photo,
                last_message=last.body if last else "대화를 시작해 보세요",
                last_sender_type=last.sender_type if last else "PRODUCER",
                last_at=last.created_at if last else None,
                # service._unread는 DEV-580에서 바뀌지 않았다(읽음 처리 응답이 계속 쓴다)
                unread_count=service._unread(db, t, producer=False),
                farm_reply_mode=service.reply_mode(t, ai_enabled.get(t.farm_id, False)),
            )
        )
    from app.messaging.support import consumer_chat_summary

    support = consumer_chat_summary(db, consumer.id)
    if support is not None:
        summaries.append(support)
    summaries.sort(key=lambda s: (s.last_at is not None, s.last_at or now()), reverse=True)
    return service._offset_page(summaries, cursor, limit)


# ---------------- 데이터 ----------------


def _clone(row, **changes):
    values = {a.key: getattr(row, a.key) for a in row.__mapper__.column_attrs}
    return type(row)(**(values | changes))


class _Seeder:
    def __init__(self, session, tag):
        self.s = session
        self.tag = tag
        self.n = 0
        self.base = now() - timedelta(days=3)

    def _id(self, prefix):
        self.n += 1
        return f"{prefix}-dev580-{self.tag}-{self.n}"

    def user(self, uid, role="CONSUMER", **extra):
        if self.s.get(User, uid) is None:
            fields = {"name": "김테스트", "role": role, "created_at": self.base}
            self.s.add(User(id=uid, **(fields | extra)))
            self.s.flush()
        return uid

    def follow(self, consumer_id, farm_id):
        self.s.add(Follow(consumer_id=consumer_id, farm_id=farm_id, created_at=self.base))
        self.s.flush()

    def farm(self, like="f-namwon"):
        """승인된 실제(테스트 계정 아님) 농가 하나와 그 농가 상품·옵션 하나."""
        fid = self._id("f")
        producer = self.user(f"u-{fid}", role="PRODUCER")
        self.s.add(_clone(self.s.get(Farm, like), id=fid, producer_id=producer, name=fid))
        self.s.flush()
        self.product(fid)
        return fid

    def product(self, farm_id):
        pid = f"p-{farm_id}"
        if self.s.get(Product, pid) is None:
            self.s.add(_clone(self.s.get(Product, "p-house"), id=pid, farm_id=farm_id))
            self.s.flush()
            option = self.s.get(ProductOption, ("p-house", "opt-5"))
            self.s.add(_clone(option, product_id=pid))
            self.s.flush()
        return pid

    def order(self, consumer_id, product_id, status="PREPARING", paid=True):
        """o-42를 복제한 주문. product_id의 농가 주문이 된다."""
        oid = self._id("o")
        self.s.add(
            _clone(
                self.s.get(Order, "o-42"),
                id=oid,
                order_no=oid,
                consumer_id=consumer_id,
                product_id=product_id,
                option_id="opt-5",
                status=status,
                paid_at=self.base if paid else None,
                deposit_code=None,
            )
        )
        self.s.flush()
        return oid

    def thread(self, farm_id, consumer_id, **extra):
        t = Thread(
            id=self._id("t"),
            farm_id=farm_id,
            consumer_id=consumer_id,
            ai_mode=extra.pop("ai_mode", "AUTO"),
            version=1,
            created_at=self.base,
            **extra,
        )
        self.s.add(t)
        self.s.flush()
        return t

    def msg(self, t, sender, minutes):
        m = ThreadMessage(
            id=self._id("m"),
            thread_id=t.id,
            sender_type=sender,
            body=f"{sender} {self.n}",
            photos=[],
            attachment_ids=[],
            source_refs=[],
            needs_human=False,
            created_at=self.base + timedelta(minutes=minutes),
        )
        self.s.add(m)
        self.s.flush()  # seq(Identity)가 넣은 순서대로 붙는다
        return m

    def context(self, t, order_id, source="CONSUMER"):
        self.s.add(
            ThreadOrderContext(
                thread_id=t.id, order_id=order_id, source=source, created_at=self.base
            )
        )
        self.s.flush()

    def inquiry(self, t, order_id, minutes):
        message = self.msg(t, "CONSUMER", minutes)
        self.s.add(
            OrderInquiry(
                id=self._id("i"),
                order_id=order_id,
                thread_id=t.id,
                message_id=message.id,
                type="OTHER",
                text="문의",
                attachment_ids=[],
                status="OPEN",
                version=1,
                created_at=self.base,
            )
        )
        self.s.flush()

    def support(self, consumer_id, minutes):
        thread = SupportThread(id=self._id("st"), user_id=consumer_id, created_at=self.base)
        self.s.add(thread)
        self.s.flush()
        self.s.add(
            SupportMessage(
                id=self._id("sm"),
                thread_id=thread.id,
                sender_type="OPERATOR",
                body="안내",
                created_at=self.base + timedelta(minutes=minutes),
            )
        )
        self.s.flush()


CONSUMERS = ("u-dev580-a", "u-dev580-b", "u-dev580-c", "u-minji", "u-seojun")


def _seed_branches(session):
    """_listed_without_follow·_unread·reply_mode·정렬의 갈래를 하나씩 덮는 대화들.

    시드 농가: f-kang(p-house)·f-halla·f-hyodon·f-namwon은 승인, f-wimi는 승인 전, f-stop은 정지.
    """
    d = _Seeder(session, "b")
    kang = "p-house"
    halla = d.product("f-halla")
    hyodon = d.product("f-hyodon")

    # A: 팔로우 없음
    a = d.user("u-dev580-a")
    # 본인 결제 주문(그 농가) 소비자 쪽 문맥 → 올림. 읽음 위치 없음: 농가·AI 메시지를 셈
    t = d.thread("f-kang", a)
    d.context(t, d.order(a, kang))
    d.msg(t, "CONSUMER", 10)
    d.msg(t, "PRODUCER", 11)
    d.msg(t, "AI", 12)
    # 생산자 쪽 문맥(입금 대기, 결제 전) + 메시지 → 올림. 읽음 위치가 중간
    t = d.thread("f-halla", a, ai_mode="HUMAN")
    d.context(t, d.order(a, halla, status="AWAITING_DEPOSIT", paid=False), source="PRODUCER")
    d.msg(t, "PRODUCER", 13)
    mark = d.msg(t, "CONSUMER", 14)
    d.msg(t, "PRODUCER", 15)
    d.msg(t, "OPERATOR", 16)
    t.consumer_last_read_message_id = mark.id
    # 생산자 쪽 문맥만, 메시지 없음 → 내림(AC-12-18)
    t = d.thread("f-hyodon", a)
    d.context(t, d.order(a, hyodon, status="AWAITING_DEPOSIT", paid=False), source="PRODUCER")
    # 다른 농가 주문 문맥 → 내림
    t = d.thread("f-namwon", a)
    d.context(t, d.order(a, kang))
    d.msg(t, "CONSUMER", 17)
    # 공개되지 않은 농가(승인 전·정지) → 내림
    d.follow(a, "f-wimi")
    d.msg(d.thread("f-wimi", a), "PRODUCER", 18)
    d.msg(d.thread("f-stop", a), "PRODUCER", 19)

    # B
    b = d.user("u-dev580-b")
    # 다른 소비자 주문 문맥 → 내림
    t = d.thread("f-kang", b)
    d.context(t, "o-42")
    d.msg(t, "PRODUCER", 20)
    # 본인 결제 주문 문의만(문맥 없음) → 올림
    t = d.thread("f-halla", b)
    d.inquiry(t, d.order(b, halla), 21)
    d.msg(t, "AI", 22)
    # 팔로우, 메시지 없음 → '대화를 시작해 보세요'
    d.follow(b, "f-hyodon")
    d.thread("f-hyodon", b)
    # 팔로우, 읽음 위치 id를 찾을 수 없음 → 0부터. 농가 AI 끔 → FARM
    d.follow(b, "f-namwon")
    t = d.thread("f-namwon", b, consumer_last_read_message_id="m-missing")
    d.msg(t, "PRODUCER", 23)
    d.msg(t, "CONSUMER", 24)
    d.msg(t, "AI", 25)
    session.merge(FarmAiSettings(farm_id="f-namwon", enabled=False, version=2, updated_at=d.base))
    # farmclub 문의 대화방(DEV-150)
    d.support(b, 26)

    # C
    c = d.user("u-dev580-c")
    # 결제 전·입금 대기 아님(소비자 쪽 문맥) → 내림
    t = d.thread("f-kang", c)
    d.context(t, d.order(c, kang, status="RESERVED", paid=False))
    d.msg(t, "PRODUCER", 27)
    # 결제 이력이 있는 환불 주문 + 생산자 쪽 문맥(남의 주문) → 소비자 쪽으로 올림
    t = d.thread("f-halla", c)
    d.context(t, d.order(c, halla, status="REFUNDED"))
    d.context(t, "o-11", source="PRODUCER")
    d.msg(t, "PRODUCER", 28)
    # 팔로우, 읽음 위치가 다른 대화의 (더 늦은) 메시지 → 그 seq 기준(옛 _seq_of와 같음)
    d.follow(c, "f-hyodon")
    t = d.thread("f-hyodon", c, ai_mode="HUMAN")
    d.msg(t, "PRODUCER", 29)
    d.msg(t, "PRODUCER", 30)
    # 같은 시각 마지막 메시지(정렬 동률), 사람 응대 기한이 앞
    d.follow(c, "f-namwon")
    other = d.thread("f-namwon", c, human_reply_until=now() + timedelta(hours=1))
    d.msg(other, "PRODUCER", 30)
    t.consumer_last_read_message_id = d.msg(other, "AI", 31).id


def _all_pages(fn, db, consumer, limit):
    pages, cursor = [], None
    while True:
        page = fn(db, consumer, cursor, limit)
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


@pytest.mark.parametrize("consumer_id", CONSUMERS)
def test_AC_12_18_consumer_chats_match_legacy_on_branch_dataset(branches, consumer_id):
    with get_sessionmaker()() as db:
        consumer = db.get(User, consumer_id)
        for limit in (1, 2, 3, 50):
            new = _all_pages(service.consumer_chats, db, consumer, limit)
            old = _all_pages(_legacy_consumer_chats, db, consumer, limit)
            assert new == old, (consumer_id, limit)


def test_branch_dataset_really_covers_each_branch(branches):
    """같은 결과 비교가 빈 값끼리의 비교가 아님을 확인한다."""
    with get_sessionmaker()() as db:
        listed = {
            cid: service.consumer_chats(db, db.get(User, cid), None, 100).items
            for cid in ("u-dev580-a", "u-dev580-b", "u-dev580-c")
        }
    farms = {cid: [i.farm_id for i in items] for cid, items in listed.items()}
    # 팔로우 없이 올라온 대화(소비자 쪽 문맥·생산자 쪽 문맥+메시지·문의)와 내려간 대화
    assert sorted(farms["u-dev580-a"]) == ["f-halla", "f-kang"]
    assert sorted(farms["u-dev580-b"]) == ["f-halla", "f-hyodon", "f-namwon", "u-farmclub"]
    assert sorted(farms["u-dev580-c"]) == ["f-halla", "f-hyodon", "f-namwon"]
    items = [i for group in listed.values() for i in group]
    assert {i.farm_reply_mode for i in items if not i.is_support} == {"AI", "FARM"}
    assert any(i.last_at is None for i in items)
    assert any(i.is_support for i in items)
    assert sorted({i.unread_count for i in items})[:3] == [0, 1, 2]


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


CONSUMER = "u-dev580-n"


def _pad_threads(total):
    """소비자 한 명의 대화를 total개로 늘린다. 홀수 번째는 팔로우, 짝수 번째는 팔로우 없이
    본인 결제 주문 문맥(그 농가)이 있어 목록에 오른다. 셋에 하나는 생산자 쪽 문맥도 둔다."""
    with get_sessionmaker()() as session, session.begin():
        d = _Seeder(session, "n")
        consumer = d.user(CONSUMER)
        have = session.scalar(select(func.count()).where(Thread.consumer_id == consumer))
        d.n = 1000 + have * 20
        for i in range(have, total):
            farm_id = d.farm()
            t = d.thread(farm_id, consumer)
            d.msg(t, "PRODUCER", i)
            d.msg(t, "CONSUMER", i + 1)
            if i % 2:
                d.follow(consumer, farm_id)
            else:
                d.context(t, d.order(consumer, f"p-{farm_id}"))
            if i % 3 == 0:
                d.context(t, d.order(consumer, f"p-{farm_id}"), source="PRODUCER")
        assert session.scalar(select(func.count()).where(Thread.consumer_id == consumer)) == total


def _count_queries(fn):
    with get_sessionmaker()() as db:
        consumer = db.get(User, CONSUMER)
        with _QueryCounter() as counter:
            page = fn(db, consumer, None, 50)
    return counter.count, len(page.items)


def test_query_count_does_not_grow_with_threads():
    _pad_threads(3)
    small, small_items = _count_queries(service.consumer_chats)
    legacy_small, _ = _count_queries(_legacy_consumer_chats)
    _pad_threads(50)
    large, large_items = _count_queries(service.consumer_chats)
    legacy_large, _ = _count_queries(_legacy_consumer_chats)
    print(f"consumer_chats queries: 3={small} 50={large} legacy 3={legacy_small} 50={legacy_large}")

    assert (small_items, large_items) == (3, 50)
    assert small == large, (small, large)
    # 대화·농가·팔로우·AI 설정·마지막 메시지·안 읽음·주문 문맥·farmclub 문의 대화방(없음)
    assert large == 8
    # 옛 구현은 대화마다 늘었다(비교 기준이 실제로 N+1이었는지)
    assert legacy_large > legacy_small + 47 * 2
