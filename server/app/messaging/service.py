"""messaging 모듈 업무 로직. 다른 모듈은 이 파일의 함수로만 부른다.

소식(방송)·좋아요, 소식방 답장, 1:1 대화, AI 응답·전달 (FEAT-12·13·15, contracts-1.2 4장).
"""

import re
import statistics
import time
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Literal

from sqlalchemy import and_, delete, false, func, or_, select, true
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased

from app.core import images, masking
from app.core.clock import now
from app.core.errors import ApiError, conflict, forbidden, invalid, not_found
from app.core.ids import new_id
from app.core.pagination import decode_cursor, encode_cursor
from app.core.schemas import Paged
from app.messaging.emoticons import message_text
from app.messaging.models import (
    Broadcast,
    Escalation,
    OrderInquiry,
    PrivateAttachment,
    Reaction,
    RoomRead,
    RoomReply,
    Thread,
    ThreadMessage,
    ThreadOrderContext,
)
from app.messaging.order_context import (
    PRODUCER,
    context_sources,
    eligible_order_ids,
    has_order_context,
    has_producer_context,
    require_paid_order,
)
from app.messaging.schemas import (
    AttachmentView,
    ChatMessage,
    ChatPage,
    ChatSummary,
    EscalationView,
    FanReply,
    FanReplyBroadcast,
    FanReplyPage,
    FarmReply,
    InquiryCreated,
    InquiryInput,
    InquiryView,
    LinkedOrder,
    NewsInput,
    NewsItem,
    NewsPosted,
    NewsRoomMessage,
    NewsRoomPage,
    NewsRoomSummary,
    ProducerChatsSummary,
    ProducerChatSummary,
    ProducerSendInput,
    ProducerSendResult,
    ReactionState,
    SendInput,
    SendResult,
    StartChatResult,
    ThreadView,
    UnreadState,
)

_VIDEO = re.compile(r"^data:video|\.(mp4|webm|mov)$", re.IGNORECASE)
# AI가 답하지 않고 농가에 넘길 때 저장하는 AI 메시지(M-06, 11/10 PM 문구 변경)
FORWARDED_TEXT = (
    "AI가 답하기 어려운 질문이라 농가에 답변을 요청했어요. 농가가 답하면 여기서 볼 수 있어요."
)
ATTACHMENT_TTL = timedelta(hours=24)
_REFUND_OR_COMPENSATION = re.compile(r"환불|보상|돈\s*돌려|refund|compensat", re.IGNORECASE)


@dataclass(frozen=True)
class ManagerRefundAlert:
    farm_id: str
    thread_id: str
    message_id: str


@dataclass(frozen=True)
class ConsumerSendOutcome:
    result: SendResult
    alert: ManagerRefundAlert | None = None


def mask(text: str) -> tuple[str, bool]:
    """전화번호·계좌번호를 가린다(M-16)."""
    return masking.mask(text)


# ---------------- 농가 공개 소식·팔로우 소식 (FEAT-15) ----------------


def _news_items(db: Session, rows: list[Broadcast], user_id: str | None) -> list[NewsItem]:
    from app.farms import service as farms

    found = farms.get_farms(db, list({b.farm_id for b in rows}))
    mine: set[str] = set()
    if user_id and rows:
        mine = set(
            db.scalars(
                select(Reaction.broadcast_id).where(
                    Reaction.user_id == user_id,
                    Reaction.broadcast_id.in_([b.id for b in rows]),
                )
            )
        )
    return [
        NewsItem(
            reply_to=b.reply_to,
            edited_at=b.edited_at,
            edit_version=b.edit_version,
            broadcast_id=b.id,
            farm_id=b.farm_id,
            farm_name=found[b.farm_id].name,
            farm_photo=found[b.farm_id].photo,
            created_at=b.created_at,
            body=b.body,
            emoticon_id=b.emoticon_id,
            photos=[*b.photos, *b.videos],
            visibility=b.visibility,
            reaction_count=b.reaction_count,
            my_reaction=b.id in mine,
        )
        for b in rows
    ]


# 생산자가 지운 소식은 모든 소비자·생산자 조회에서 뺀다(M-23, AC-12-14).
_LIVE = Broadcast.deleted_at.is_(None)
# 운영자가 숨긴 소식(DEV-602, AC-23-34)은 소비자·비로그인 조회에서도 뺀다. 소유 생산자 조회
# (자기 소식방, 팬 답장 시트, 수정·삭제)는 _LIVE만 본다
_SHOWN = and_(_LIVE, Broadcast.operator_hidden_at.is_(None))


def _older_than(column_at, column_id, cursor: list | None):
    if not cursor:
        return None
    at, rid = datetime.fromisoformat(cursor[0]), cursor[1]
    return or_(column_at < at, and_(column_at == at, column_id < rid))


def _news_page(db: Session, query, user_id: str | None, cursor: str | None, limit: int):
    condition = _older_than(Broadcast.created_at, Broadcast.id, decode_cursor(cursor))
    if condition is not None:
        query = query.where(condition)
    query = query.order_by(Broadcast.created_at.desc(), Broadcast.id.desc()).limit(limit + 1)
    rows = list(db.scalars(query))
    next_cursor = None
    if len(rows) > limit:
        rows = rows[:limit]
        next_cursor = encode_cursor([rows[-1].created_at.isoformat(), rows[-1].id])
    return Paged[NewsItem](items=_news_items(db, rows, user_id), next_cursor=next_cursor)


def farm_public_news(
    db: Session, farm, user_id: str | None, cursor: str | None, limit: int
) -> Paged[NewsItem]:
    """농가의 공개 소식(M-14, AC-15-1). 최신순, cursor = (createdAt, id)."""
    query = select(Broadcast).where(
        Broadcast.farm_id == farm.id, Broadcast.visibility == "PUBLIC", _SHOWN
    )
    return _news_page(db, query, user_id, cursor, limit)


def latest_public_news(db: Session, farm, user_id: str | None) -> NewsItem | None:
    page = farm_public_news(db, farm, user_id, None, 1)
    return page.items[0] if page.items else None


def followed_news(db: Session, consumer_id: str, cursor: str | None, limit: int) -> Paged[NewsItem]:
    """팔로우한 공개 농가의 소식(공개·팔로워 전용). 테스트 농가는 테스트 계정에게만(DEV-472)."""
    from app.farms import service as farms

    farm_ids = list(farms.public_farms(db, farms.followed_farm_ids(db, consumer_id), consumer_id))
    query = select(Broadcast).where(Broadcast.farm_id.in_(farm_ids), _SHOWN)
    return _news_page(db, query, consumer_id, cursor, limit)


def _visible_broadcast(db: Session, consumer_id: str, broadcast_id: str) -> Broadcast:
    """볼 수 있는 소식만: 공개, 또는 팔로우한 농가의 팔로워 전용(AC-15-5)."""
    from app.farms import service as farms

    b = db.scalar(select(Broadcast).where(Broadcast.id == broadcast_id).with_for_update())
    if b is not None and b.deleted_at is not None:
        raise not_found("삭제된 소식이에요.")
    if b is not None and b.operator_hidden_at is not None:
        raise not_found("볼 수 없는 소식이에요.")
    if b is None or farms.public_farm(db, b.farm_id, consumer_id) is None:
        raise not_found("볼 수 없는 소식이에요.")
    if b.visibility != "PUBLIC" and not farms.is_following(db, consumer_id, b.farm_id):
        raise not_found("볼 수 없는 소식이에요.")
    return b


def set_reaction(db: Session, consumer_id: str, broadcast_id: str, on: bool) -> ReactionState:
    b = _visible_broadcast(db, consumer_id, broadcast_id)
    existing = db.get(Reaction, (b.id, consumer_id))
    if on and existing is None:
        db.add(Reaction(broadcast_id=b.id, user_id=consumer_id, created_at=now()))
        b.reaction_count += 1
    elif not on and existing is not None:
        db.delete(existing)
        b.reaction_count = max(0, b.reaction_count - 1)
    db.flush()
    return ReactionState(reaction_count=b.reaction_count, my_reaction=on)


def post_news(db: Session, farm, body: NewsInput) -> NewsPosted:
    """소식 올리기(FEAT-12). 사진 5장·영상 1개까지, 연락처는 가려 저장한다(M-16)."""
    if not body.body.strip() and not body.photos and not body.videos and not body.emoticon_id:
        raise invalid({"body": "글이나 사진 중 하나는 넣어 주세요"})
    if len(body.body) > 2000:
        raise invalid({"body": "2,000자까지 입력해 주세요"})
    if len(body.photos) > 5 or len(body.videos) > 1:
        raise ApiError(413, "PAYLOAD_TOO_LARGE", "사진은 5장, 영상은 1개까지 올릴 수 있어요.")
    from app.farms import service as farms

    text, _ = mask(message_text(body.body.strip(), [*body.photos, *body.videos], body.emoticon_id))
    b = Broadcast(
        id=new_id("n"),
        farm_id=farm.id,
        body=text,
        emoticon_id=body.emoticon_id,
        photos=body.photos,
        videos=body.videos,
        visibility=body.visibility,
        reaction_count=0,
        created_at=now(),
    )
    db.add(b)
    db.flush()
    return NewsPosted(
        broadcast_id=b.id,
        created_at=b.created_at,
        recipient_count=len(farms.follower_ids(db, farm.id)),
    )


# ---------------- 소식방: 방송 + 본인 비공개 답장 (M-19) ----------------


def _room_access(db: Session, user, farm_id: str):
    """공개 읽기와 팔로워·소유 생산자의 답장 권한을 함께 계산한다."""
    from app.farms import service as farms

    if user is None:
        farm = farms.public_farm(db, farm_id, None)
        if farm is None:
            raise not_found("지금은 이 농가의 소식방을 열 수 없어요.")
        return farm, False
    if user.role == "PRODUCER":
        own = farms.get_farm_of_producer(db, user.id)
        if own is None or own.approval_status != "APPROVED":
            raise forbidden("승인된 농가만 소식방을 열 수 있어요.")
        if own.id != farm_id:
            raise not_found("내 농가의 소식방만 볼 수 있어요.")
        return own, True
    if user.role != "CONSUMER":
        raise forbidden()
    farm = farms.public_farm(db, farm_id, user)
    if farm is None:
        raise not_found("지금은 이 농가의 소식방을 열 수 없어요.")
    return farm, farms.is_following(db, user.id, farm_id)


def _room_rows(db: Session, user, farm, can_reply: bool, cursor: list | None, limit: int):
    """권한 필터를 먼저 걸고 (createdAt, id) 최신순으로 limit+1개를 합친다."""
    # 운영자가 숨긴 방송은 소유 생산자에게만 남는다(_room_access가 남의 농가 생산자를 막았다)
    owner = user is not None and user.role == "PRODUCER"
    broadcasts = select(Broadcast).where(Broadcast.farm_id == farm.id, _LIVE if owner else _SHOWN)
    replies = select(RoomReply).where(RoomReply.farm_id == farm.id)
    if not can_reply:
        broadcasts = broadcasts.where(Broadcast.visibility == "PUBLIC")
        # 팔로우를 끊은 소비자도 본인 답장은 계속 본다(DEV-230, AC-15-8).
        # 다른 소비자 답장은 없다(M-02)
        if user is not None and user.role == "CONSUMER":
            replies = replies.where(RoomReply.consumer_id == user.id)
        else:
            replies = replies.where(false())
    elif user.role == "CONSUMER":
        replies = replies.where(RoomReply.consumer_id == user.id)
    b_cond = _older_than(Broadcast.created_at, Broadcast.id, cursor)
    r_cond = _older_than(RoomReply.created_at, RoomReply.id, cursor)
    if b_cond is not None:
        broadcasts, replies = broadcasts.where(b_cond), replies.where(r_cond)
    rows = [
        *db.scalars(
            broadcasts.order_by(Broadcast.created_at.desc(), Broadcast.id.desc()).limit(limit + 1)
        ),
        *db.scalars(
            replies.order_by(RoomReply.created_at.desc(), RoomReply.id.desc()).limit(limit + 1)
        ),
    ]
    rows.sort(key=lambda r: (r.created_at, r.id), reverse=True)
    return rows[: limit + 1]


def _broadcast_counts(
    db: Session, broadcast_ids: list[str]
) -> tuple[dict[str, int], dict[str, int]]:
    """소식별 읽음 수와 연결된 답장 수(DEV-297).

    읽음 수는 그 농가 소비자의 읽음 위치 중 (작성 시각, id)가 그 소식 이상인 수다.
    한 사람은 위치가 하나라 같은 소식을 여러 번 열어도 1회로 센다.
    """
    reached = or_(
        RoomRead.last_read_at > Broadcast.created_at,
        and_(
            RoomRead.last_read_at == Broadcast.created_at,
            RoomRead.last_read_broadcast_id >= Broadcast.id,
        ),
    )
    reads = dict(
        db.execute(
            select(Broadcast.id, func.count(RoomRead.consumer_id))
            .join(RoomRead, and_(RoomRead.farm_id == Broadcast.farm_id, reached))
            .where(Broadcast.id.in_(broadcast_ids))
            .group_by(Broadcast.id)
        ).all()
    )
    replies = dict(
        db.execute(
            select(RoomReply.broadcast_id, func.count(RoomReply.id))
            .where(RoomReply.broadcast_id.in_(broadcast_ids))
            .group_by(RoomReply.broadcast_id)
        ).all()
    )
    return reads, replies


def _room_messages(db: Session, user, farm, rows: list) -> list[NewsRoomMessage]:
    from app.accounts import service as accounts

    names = accounts.get_users(db, [r.consumer_id for r in rows if isinstance(r, RoomReply)])
    mine: set[str] = set()
    broadcast_ids = [r.id for r in rows if isinstance(r, Broadcast)]
    if user is not None and broadcast_ids:
        mine = set(
            db.scalars(
                select(Reaction.broadcast_id).where(
                    Reaction.user_id == user.id, Reaction.broadcast_id.in_(broadcast_ids)
                )
            )
        )
    # 읽음·답장 수는 소유 생산자에게만(DEV-297). _room_access가 남의 농가 생산자를 이미 막았다
    owner = user is not None and user.role == "PRODUCER"
    reads, replies = _broadcast_counts(db, broadcast_ids) if owner and broadcast_ids else ({}, {})
    # 답장 사진은 그 답장을 볼 수 있는 사람(본인·그 농가 생산자)에게만 행과 함께 나간다(M-19)
    reply_photos = _room_reply_photos(db, [r.id for r in rows if isinstance(r, RoomReply)])
    result = []
    for r in rows:
        if isinstance(r, Broadcast):
            result.append(
                NewsRoomMessage(
                    edited_at=r.edited_at,
                    edit_version=r.edit_version,
                    message_id=r.id,
                    farm_id=farm.id,
                    sender_id=farm.producer_id,
                    sender_name=farm.name,
                    sender_role="PRODUCER",
                    body=r.body,
                    emoticon_id=r.emoticon_id,
                    photos=[p for p in r.photos if not _VIDEO.search(p)],
                    videos=[*r.videos, *(p for p in r.photos if _VIDEO.search(p))],
                    created_at=r.created_at,
                    broadcast_id=r.id,
                    reply_to=r.reply_to,
                    reaction_count=r.reaction_count,
                    my_reaction=r.id in mine,
                    visibility=r.visibility,
                    read_count=reads.get(r.id, 0) if owner else None,
                    reply_count=replies.get(r.id, 0) if owner else None,
                    # 소비자에게는 숨긴 방송이 오지 않으므로 늘 False·None이다(DEV-602)
                    operator_hidden=r.operator_hidden_at is not None,
                    operator_hidden_reason=r.operator_hidden_reason if owner else None,
                )
            )
        else:
            sender = names.get(r.consumer_id)
            result.append(
                NewsRoomMessage(
                    edited_at=r.edited_at,
                    edit_version=r.edit_version,
                    message_id=r.id,
                    farm_id=farm.id,
                    sender_id=r.consumer_id,
                    # 농가에는 닉네임(없으면 가린 이름), 본인에게는 자기 이름
                    sender_name=(
                        accounts.public_name(sender)
                        if user is not None and user.role == "PRODUCER"
                        else (sender.name if sender else "")
                    ),
                    sender_role="CONSUMER",
                    body=r.body,
                    emoticon_id=r.emoticon_id,
                    photos=[],
                    videos=[],
                    created_at=r.created_at,
                    broadcast_id=None,
                    reaction_count=0,
                    my_reaction=False,
                    attachment_ids=reply_photos.get(r.id, []),
                )
            )
    return result


def _room_summary(db: Session, user, farm, can_reply: bool) -> NewsRoomSummary:
    last = _room_rows(db, user, farm, can_reply, None, 0)
    last = last[0] if last else None
    preview = None
    if last is not None:
        preview = last.body or ("사진" if isinstance(last, RoomReply) else "사진·영상 소식")
    return NewsRoomSummary(
        can_reply=can_reply,
        farm_id=farm.id,
        farm_name=farm.name,
        farm_photo=farm.photo,
        last_message=preview,
        last_at=last.created_at if last else None,
    )


def delete_news(db: Session, farm, broadcast_id: str) -> None:
    """생산자가 자기 농가 소식을 지운다(M-23, AC-12-14·15). 소프트 삭제이고 다시 불러도 같다.

    다른 농가의 소식은 있는지도 알리지 않고 404. 좋아요·답장·첨부 행은 그대로 둔다.
    """
    b = db.scalar(select(Broadcast).where(Broadcast.id == broadcast_id).with_for_update())
    if b is None or b.farm_id != farm.id:
        raise not_found("찾을 수 없는 소식이에요.")
    if b.deleted_at is None:
        b.deleted_at = now()
        db.flush()


def rooms(db: Session, user, cursor: str | None, limit: int) -> Paged[NewsRoomSummary]:
    from app.farms import service as farms

    if user.role == "PRODUCER":
        farm, _ = _room_access(db, user, getattr(farms.get_farm_of_producer(db, user.id), "id", ""))
        found = [farm]
    else:
        found = list(farms.public_farms(db, farms.followed_farm_ids(db, user.id), user).values())
    summaries = [_room_summary(db, user, f, True) for f in found]
    summaries.sort(key=lambda s: (s.last_at is not None, s.last_at or now()), reverse=True)
    return _offset_page(summaries, cursor, limit)


def _scoped_cursor(scope: str, cursor: str | None) -> list | None:
    """cursor는 사용자·자원에 묶인다. 다른 대화의 cursor로 남의 메시지를 읽을 수 없다."""
    values = decode_cursor(cursor)
    if values is None:
        return None
    if len(values) != 3 or values[0] != scope:
        raise invalid({"cursor": "이 대화의 cursor가 아니에요"})
    return values[1:]


def room_page(db: Session, user, farm_id: str, cursor: str | None, limit: int) -> NewsRoomPage:
    farm, can_reply = _room_access(db, user, farm_id)
    viewer = user.id if user is not None else "anonymous"
    scope = f"{viewer}|room:{farm.id}|reply:{can_reply}"
    rows = _room_rows(db, user, farm, can_reply, _scoped_cursor(scope, cursor), limit)
    next_cursor = None
    if len(rows) > limit:
        rows = rows[:limit]
        next_cursor = encode_cursor([scope, rows[-1].created_at.isoformat(), rows[-1].id])
    items = _room_messages(db, user, farm, list(reversed(rows)))
    return NewsRoomPage(
        room=_room_summary(db, user, farm, can_reply), items=items, next_cursor=next_cursor
    )


def _broadcast_reply_text(value: str) -> str:
    # Private source text may contain email addresses even after contact masking.
    return re.sub(
        r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", "[이메일 가림]", mask(value)[0], flags=re.I
    )


def send_room(
    db: Session,
    user,
    farm_id: str,
    text: str,
    reply_to_message_id: str | None = None,
    reply_to_version: int | None = None,
    *,
    broadcast_id: str | None = None,
    attachment_ids: list[str] | None = None,
    emoticon_id: str | None = None,
) -> NewsRoomMessage:
    """생산자는 팔로워 전용 방송, 소비자는 본인과 농가만 보는 답장(글·비공개 사진).

    AI는 답하지 않는다.

    소비자는 답한 소식(broadcast_id)을 고를 수 있다(DEV-467). 없으면 보낸 순간의 가장 최근 소식.
    """
    from app.accounts import service as accounts

    attachment_ids = attachment_ids or []
    if user.role == "CONSUMER" and accounts.needs_onboarding(db, user):
        raise forbidden("가입을 마치면 쓸 수 있어요.", reason="ONBOARDING_REQUIRED")
    farm, can_reply = _room_access(db, user, farm_id)
    if not can_reply:
        raise forbidden("팔로우한 뒤 답장할 수 있어요.")
    if user.role == "PRODUCER" and (broadcast_id is not None or attachment_ids):
        # 생산자 방송의 사진은 공개 소식 미디어로 올린다(기존 계약). 답한 소식은 소비자 답장에만
        fields = {}
        if broadcast_id is not None:
            fields["broadcastId"] = "소비자 답장에만 쓸 수 있어요."
        if attachment_ids:
            fields["attachmentIds"] = "소비자 답장에만 쓸 수 있어요."
        raise invalid(fields)
    limit = 2000 if user.role == "PRODUCER" else 1000
    text = text.strip()
    if (not text and not attachment_ids and not emoticon_id) or len(text) > limit:
        raise invalid({"text": f"1~{limit:,}자로 적어 주세요."})
    body, _ = mask(message_text(text, attachment_ids, emoticon_id))
    quote = None
    if reply_to_message_id is not None:
        if user.role != "PRODUCER":
            raise forbidden("농가만 소식방 인용 답장을 보낼 수 있어요.")
        target = db.scalar(
            select(RoomReply)
            .where(RoomReply.id == reply_to_message_id, RoomReply.farm_id == farm.id)
            .with_for_update()
        )
        if target is None:
            raise not_found("이 소식방의 소비자 글에만 답장할 수 있어요.")
        if reply_to_version is not None and reply_to_version != target.edit_version:
            raise conflict(
                "STALE_VERSION", "원문이 수정됐어요. 답장을 취소하고 다시 선택해 주세요."
            )
        quote = {"senderType": "CONSUMER", "body": _broadcast_reply_text(target.body)}
        body = _broadcast_reply_text(body)
        # 모두에게 답했으면 생산자가 읽은 답장이다(DEV-297 팬 답장 '안 읽음')
        if target.producer_read_at is None:
            target.producer_read_at = now()
    if user.role == "PRODUCER":
        row = Broadcast(
            reply_to=quote,
            quoted_reply_id=reply_to_message_id if quote is not None else None,
            id=new_id("n"),
            farm_id=farm.id,
            body=body,
            emoticon_id=emoticon_id,
            photos=[],
            videos=[],
            visibility="FOLLOWERS",
            reaction_count=0,
            created_at=now(),
        )
    else:
        if broadcast_id is not None:
            # 소식 카드의 ‘농가에 답장’으로 고른 소식(DEV-467). 답장은 팔로워만 보내므로
            # 그 농가의 지우지 않고 숨기지 않은 소식이면 공개·팔로워 전용 모두 보이는 소식이다
            target_id = db.scalar(
                select(Broadcast.id).where(
                    Broadcast.id == broadcast_id, Broadcast.farm_id == farm.id, _SHOWN
                )
            )
            if target_id is None:
                # reason으로 앱이 고른 소식을 풀고 안내한다(삭제된 소식, DEV-467)
                raise ApiError(
                    404,
                    "NOT_FOUND",
                    "이 소식방의 소식에만 답장할 수 있어요.",
                    {"reason": "REPLY_TARGET_GONE"},
                )
        else:
            # 답한 소식 = 보낸 순간 그 농가의 가장 최근 지우지 않은 소식(DEV-297). 운영자가
            # 숨긴 소식은 소비자에게 안 보이므로 뺀다(DEV-602).
            # 고르지 않은 답장(옛 앱·입력칸에서 바로 보냄)의 기본값이다
            target_id = db.scalar(
                select(Broadcast.id)
                .where(Broadcast.farm_id == farm.id, _SHOWN)
                .order_by(Broadcast.created_at.desc(), Broadcast.id.desc())
                .limit(1)
            )
        photos = _bind_room_photos(db, user.id, attachment_ids, farm.id)
        row = RoomReply(
            id=new_id("reply"),
            farm_id=farm.id,
            consumer_id=user.id,
            body=body,
            emoticon_id=emoticon_id,
            created_at=now(),
            broadcast_id=target_id,
        )
        for i, a in enumerate(photos):
            a.thread_id = _ROOM_REPLY_SCOPE + row.id
            # 묶인 뒤에는 24시간 검사가 없어 보낸 순서를 시각으로 남긴다(정렬용)
            a.created_at = row.created_at + timedelta(microseconds=i)
    db.add(row)
    db.flush()
    return _room_messages(db, user, farm, [row])[0]


# 소식방 답장 사진(DEV-467): 1:1과 같은 PrivateAttachment에 담고, 새 칸 없이 thread_id 문자열에
# 자원 키를 둔다. 올릴 때는 그 농가 소식방, 답장에 묶이면 그 답장.
_ROOM_SCOPE = "room:"
_ROOM_REPLY_SCOPE = "roomreply:"


def _bind_room_photos(
    db: Session, uploader_id: str, ids: list[str], farm_id: str
) -> list[PrivateAttachment]:
    """업로더 본인의, 묶이지 않은, 같은 농가 소식방으로 올린 24시간 안의 사진만.

    bind_attachments와 같은 규칙이다.
    """
    if len(ids) > 3 or len(set(ids)) != len(ids):
        raise invalid({"attachmentIds": "사진은 서로 다른 3장까지 첨부해 주세요"})
    found = []
    for aid in ids:
        a = db.scalar(
            select(PrivateAttachment).where(PrivateAttachment.id == aid).with_for_update()
        )
        if (
            a is None
            or a.uploader_id != uploader_id
            or a.bound
            or now() - a.created_at > ATTACHMENT_TTL
            or a.order_id is not None
            or a.thread_id != _ROOM_SCOPE + farm_id
        ):
            # reason으로 앱이 쓸 수 없는 사진을 빼고 안내한다(24시간 지남 등, DEV-467)
            raise ApiError(
                404, "NOT_FOUND", "사용할 수 없는 첨부예요.", {"reason": "ATTACHMENT_UNUSABLE"}
            )
        found.append(a)
    for a in found:
        a.bound = True
    return found


def _room_reply_photos(db: Session, reply_ids: list[str]) -> dict[str, list[str]]:
    """답장 id → 비공개 사진 id(올린 순서)."""
    if not reply_ids:
        return {}
    keys = [_ROOM_REPLY_SCOPE + rid for rid in reply_ids]
    result: dict[str, list[str]] = {}
    for aid, key in db.execute(
        select(PrivateAttachment.id, PrivateAttachment.thread_id)
        .where(PrivateAttachment.thread_id.in_(keys), PrivateAttachment.bound.is_(True))
        .order_by(PrivateAttachment.created_at, PrivateAttachment.id)
    ):
        result.setdefault(key.removeprefix(_ROOM_REPLY_SCOPE), []).append(aid)
    return result


def read_room(db: Session, consumer, farm_id: str, broadcast_id: str) -> None:
    """팔로워가 소식방에서 이 소식이 보이는 위치까지 읽었다(DEV-297). 위치는 앞으로만 간다."""
    farm, following = _room_access(db, consumer, farm_id)
    # 생산자는 _room_access에서 (자기 농가, True)라 역할도 함께 본다
    if consumer.role != "CONSUMER" or not following:
        raise forbidden("팔로우한 농가의 소식방만 읽음이 남아요.")
    b = db.scalar(
        select(Broadcast).where(Broadcast.id == broadcast_id, Broadcast.farm_id == farm.id, _SHOWN)
    )
    if b is None:
        raise not_found("이 소식방의 소식이 아니에요.")
    stamp = now()
    statement = pg_insert(RoomRead).values(
        farm_id=farm.id,
        consumer_id=consumer.id,
        last_read_broadcast_id=b.id,
        last_read_at=b.created_at,
        updated_at=stamp,
    )
    newer = statement.excluded
    db.execute(
        statement.on_conflict_do_update(
            index_elements=[RoomRead.farm_id, RoomRead.consumer_id],
            set_={
                "last_read_broadcast_id": newer.last_read_broadcast_id,
                "last_read_at": newer.last_read_at,
                "updated_at": newer.updated_at,
            },
            where=or_(
                RoomRead.last_read_at < newer.last_read_at,
                and_(
                    RoomRead.last_read_at == newer.last_read_at,
                    RoomRead.last_read_broadcast_id < newer.last_read_broadcast_id,
                ),
            ),
        )
    )


def _own_broadcast(db: Session, farm, farm_id: str, broadcast_id: str) -> Broadcast:
    if farm.id != farm_id:
        raise not_found("내 농가의 소식방만 볼 수 있어요.")
    b = db.scalar(
        select(Broadcast).where(Broadcast.id == broadcast_id, Broadcast.farm_id == farm.id, _LIVE)
    )
    if b is None:
        raise not_found("찾을 수 없는 소식이에요.")
    return b


def fan_replies(
    db: Session,
    user,
    farm,
    farm_id: str,
    broadcast_id: str,
    unread_only: bool,
    cursor: str | None,
    limit: int,
) -> FanReplyPage:
    """소식 하나에 연결된 소비자 답장(DEV-297). 오래된 순, 생산자·소식·필터에 묶인 cursor."""
    from app.accounts import service as accounts
    from app.orders import service as orders

    b = _own_broadcast(db, farm, farm_id, broadcast_id)
    of_broadcast = RoomReply.broadcast_id == b.id
    unread = RoomReply.producer_read_at.is_(None)
    total = db.scalar(select(func.count(RoomReply.id)).where(of_broadcast)) or 0
    unread_count = db.scalar(select(func.count(RoomReply.id)).where(of_broadcast, unread)) or 0
    last_reply_id = db.scalar(
        select(RoomReply.id)
        .where(of_broadcast)
        .order_by(RoomReply.created_at.desc(), RoomReply.id.desc())
        .limit(1)
    )
    scope = f"{user.id}|replies:{b.id}|{'unread' if unread_only else 'all'}"
    after = _scoped_cursor(scope, cursor)
    query = select(RoomReply).where(of_broadcast)
    if unread_only:
        query = query.where(unread)
    if after:
        try:
            at, rid = datetime.fromisoformat(after[0]), str(after[1])
        except (TypeError, ValueError) as exc:
            raise invalid({"cursor": "잘못된 cursor예요"}) from exc
        query = query.where(
            or_(RoomReply.created_at > at, and_(RoomReply.created_at == at, RoomReply.id > rid))
        )
    rows = list(db.scalars(query.order_by(RoomReply.created_at, RoomReply.id).limit(limit + 1)))
    next_cursor = None
    if len(rows) > limit:
        rows = rows[:limit]
        next_cursor = encode_cursor([scope, rows[-1].created_at.isoformat(), rows[-1].id])
    consumer_ids = list({r.consumer_id for r in rows})
    names = accounts.get_users(db, consumer_ids)
    reserved = orders.paid_customer_ids(db, farm.id, consumer_ids)
    quoted = (
        set(
            db.scalars(
                select(Broadcast.quoted_reply_id).where(
                    Broadcast.quoted_reply_id.in_([r.id for r in rows]), _LIVE
                )
            )
        )
        if rows
        else set()
    )
    # 탈퇴한 회원은 끝난 주문이 남아 있어도 예약 고객으로 표시하지 않는다
    withdrawn = {cid for cid, u in names.items() if u.deleted_at is not None}
    photos = _room_reply_photos(db, [r.id for r in rows])
    return FanReplyPage(
        broadcast=FanReplyBroadcast(
            broadcast_id=b.id,
            body=b.body,
            media_count=len(b.photos or []) + len(b.videos or []),
            created_at=b.created_at,
        ),
        total=total,
        unread_count=unread_count,
        last_reply_id=last_reply_id,
        items=[
            FanReply(
                message_id=r.id,
                consumer_id=r.consumer_id,
                sender_name=accounts.public_name(names.get(r.consumer_id)),
                body=r.body,
                emoticon_id=r.emoticon_id,
                created_at=r.created_at,
                edit_version=r.edit_version,
                unread=r.producer_read_at is None,
                reserved_customer=r.consumer_id in reserved and r.consumer_id not in withdrawn,
                quoted=r.id in quoted,
                attachment_ids=photos.get(r.id, []),
            )
            for r in rows
        ],
        next_cursor=next_cursor,
    )


def read_fan_replies(
    db: Session, farm, farm_id: str, broadcast_id: str, message_id: str
) -> UnreadState:
    """시트에서 본 답장(그 소식의 message_id까지)을 생산자 읽음으로 바꾼다(DEV-297)."""
    b = _own_broadcast(db, farm, farm_id, broadcast_id)
    last = db.scalar(
        select(RoomReply).where(RoomReply.id == message_id, RoomReply.broadcast_id == b.id)
    )
    if last is None:
        raise not_found("이 소식의 답장이 아니에요.")
    of_broadcast = RoomReply.broadcast_id == b.id
    unread = RoomReply.producer_read_at.is_(None)
    db.execute(
        RoomReply.__table__.update()
        .where(
            of_broadcast,
            unread,
            or_(
                RoomReply.created_at < last.created_at,
                and_(RoomReply.created_at == last.created_at, RoomReply.id <= last.id),
            ),
        )
        .values(producer_read_at=now())
    )
    left = db.scalar(select(func.count(RoomReply.id)).where(of_broadcast, unread)) or 0
    return UnreadState(unread_count=left)


# ---------------- 소비자 본인 답장: 게시물별 '내 댓글'·예전 답장 (DEV-538) ----------------


def _my_replies_page(
    db: Session, consumer, farm, where, scope: str, cursor: str | None, limit: int
) -> Paged[NewsRoomMessage]:
    """그 농가에 보낸 본인 답장 중 where에 맞는 것. 오래된 순, 사용자·대상에 묶인 cursor."""
    after = _scoped_cursor(scope, cursor)
    query = select(RoomReply).where(
        RoomReply.farm_id == farm.id, RoomReply.consumer_id == consumer.id, where
    )
    if after:
        try:
            at, rid = datetime.fromisoformat(after[0]), str(after[1])
        except (TypeError, ValueError) as exc:
            raise invalid({"cursor": "잘못된 cursor예요"}) from exc
        query = query.where(
            or_(RoomReply.created_at > at, and_(RoomReply.created_at == at, RoomReply.id > rid))
        )
    rows = list(db.scalars(query.order_by(RoomReply.created_at, RoomReply.id).limit(limit + 1)))
    next_cursor = None
    if len(rows) > limit:
        rows = rows[:limit]
        next_cursor = encode_cursor([scope, rows[-1].created_at.isoformat(), rows[-1].id])
    # 소식방 말풍선과 같은 행(본인 이름·비공개 사진 id)
    return Paged(items=_room_messages(db, consumer, farm, rows), next_cursor=next_cursor)


def my_broadcast_replies(
    db: Session, consumer, farm_id: str, broadcast_id: str, cursor: str | None, limit: int
) -> Paged[NewsRoomMessage]:
    """소식 하나에 본인이 연결해 보낸 답장(게시물의 '내 댓글', DEV-538).

    소식방 권한 그대로(AC-15-1·8): 볼 수 없는 농가·다른 농가 소식·지운 소식·없는 소식,
    팔로우하지 않은 소비자의 팔로워 전용 소식은 404. 다른 소비자의 답장은 없다(M-19).
    """
    farm, following = _room_access(db, consumer, farm_id)
    b = db.scalar(
        select(Broadcast).where(Broadcast.id == broadcast_id, Broadcast.farm_id == farm.id, _SHOWN)
    )
    if b is None or (b.visibility != "PUBLIC" and not following):
        raise not_found("볼 수 없는 소식이에요.")
    scope = f"{consumer.id}|myreplies:{b.id}"
    return _my_replies_page(
        db, consumer, farm, RoomReply.broadcast_id == b.id, scope, cursor, limit
    )


def unlinked_room_replies(
    db: Session, consumer, farm_id: str, cursor: str | None, limit: int
) -> Paged[NewsRoomMessage]:
    """그 농가에 보낸 본인 답장 중 연결된 소식이 없는 것(소식이 없을 때 보낸 답장, DEV-538).

    앱의 '예전 답장'. 본인 답장이라 팔로우를 끊어도 보인다(AC-15-8).
    """
    farm, _ = _room_access(db, consumer, farm_id)
    scope = f"{consumer.id}|unlinked:{farm.id}"
    return _my_replies_page(
        db, consumer, farm, RoomReply.broadcast_id.is_(None), scope, cursor, limit
    )


# ---------------- 1:1 대화 (contracts-1.2 4장) ----------------


def _effective_mode(t: Thread) -> str:
    if t.human_reply_until is not None:
        return "HUMAN" if now() < t.human_reply_until else "AUTO"
    return t.ai_mode


def _reply_target(db: Session, thread: Thread, message_id: str | None):
    if message_id is None:
        return None
    target = db.get(ThreadMessage, message_id)
    if target is None or target.thread_id != thread.id:
        raise not_found("같은 대화의 메시지에만 답장할 수 있어요.")
    return target


def _quote(target):
    if target is None:
        return None
    return {
        "messageId": target.id,
        "senderType": target.sender_type,
        "body": target.body,
        "attachmentCount": len(target.attachment_ids or []),
    }


def _thread_view(t: Thread) -> ThreadView:
    return ThreadView(
        thread_id=t.id,
        farm_id=t.farm_id,
        consumer_id=t.consumer_id,
        ai_mode=_effective_mode(t),
        human_reply_until=t.human_reply_until,
        server_now=now(),
        version=t.version,
        consumer_last_read_message_id=t.consumer_last_read_message_id,
        producer_last_read_message_id=t.producer_last_read_message_id,
    )


def _message_view(
    m: ThreadMessage, reported: bool = False, check_state: str | None = None
) -> ChatMessage:
    return ChatMessage(
        edited_at=m.edited_at,
        edit_version=m.edit_version,
        reply_to_message_id=m.reply_to_message_id,
        reply_to=m.reply_to,
        message_id=m.id,
        sequence=m.seq,
        sender_type=m.sender_type,
        body=m.body,
        emoticon_id=m.emoticon_id,
        photos=m.photos,
        created_at=m.created_at,
        attachment_ids=m.attachment_ids,
        order_id=m.order_id,
        inquiry_id=m.inquiry_id,
        source_refs=m.source_refs,
        settings_version=m.settings_version,
        needs_human=m.needs_human,
        source_summary=None if m.handoff_status == "FORWARDED" else m.source_summary,
        handoff_status=m.handoff_status,
        masked=m.masked,
        reported=reported,
        check_state=check_state,
    )


def _check_state(e: Escalation) -> str | None:
    """확인 요청 깃발 상태(DEV-296). 0032 전에 닫힌 옛 행(resolution 없음)은 어떻게 닫혔는지
    모르므로 깃발을 붙이지 않는다(reported는 그대로 true)."""
    if e.status == "OPEN":
        return "REQUESTED"
    return e.resolution if e.resolution in ("CONFIRMED", "CORRECTED") else None


def _message_views(db: Session, rows: list[ThreadMessage]) -> list[ChatMessage]:
    ids = [m.id for m in rows if m.sender_type == "AI"]
    states = (
        {
            e.reported_message_id: _check_state(e)
            for e in db.scalars(select(Escalation).where(Escalation.reported_message_id.in_(ids)))
        }
        if ids
        else {}
    )
    question_ids = [m.id for m in rows if m.sender_type == "CONSUMER"]
    requested = (
        set(
            db.scalars(
                select(Escalation.thread_message_id).where(
                    Escalation.thread_message_id.in_(question_ids),
                    Escalation.reported_message_id.is_(None),
                    Escalation.status == "OPEN",
                )
            )
        )
        if question_ids
        else set()
    )
    views = [_message_view(m, m.id in states, states.get(m.id)) for m in rows]
    for view in views:
        view.reply_requested = view.message_id in requested
    return views


def _set_mode(t: Thread, mode: str) -> None:
    """실제로 바뀔 때만 version을 올린다."""
    if t.ai_mode != mode or t.human_reply_until is not None:
        t.human_reply_until = None
        t.ai_mode = mode
        t.version += 1


def _may_send_without_order(
    db: Session, consumer_id: str, thread: Thread, *, fresh: bool = False
) -> bool:
    """주문 없이 보내는 보통 메시지: 팔로우했거나, 생산자가 그 소비자의 주문으로 연 대화
    (DEV-342). `fresh`면 주문을 DB에서 다시 읽는다(저장 직전 재확인)."""
    from app.farms import service as farms

    return farms.is_following(db, consumer_id, thread.farm_id) or has_producer_context(
        db, thread, fresh=fresh
    )


def _has_inquiries(db: Session, thread_id: str) -> bool:
    """Compatibility name: current explicit order context or legitimate inquiry."""
    thread = db.get(Thread, thread_id)
    return thread is not None and has_order_context(db, thread)


def get_thread(db: Session, farm_id: str, consumer_id: str, lock: bool = False) -> Thread | None:
    query = select(Thread).where(Thread.farm_id == farm_id, Thread.consumer_id == consumer_id)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    return db.scalar(query)


def ensure_thread(db: Session, farm_id: str, consumer_id: str) -> Thread:
    thread = get_thread(db, farm_id, consumer_id)
    if thread is None:
        # The unique pair arbitrates concurrent starts, including different keys.
        statement = (
            pg_insert(Thread)
            .values(
                id=new_id("thread"),
                farm_id=farm_id,
                consumer_id=consumer_id,
                ai_mode="AUTO",
                version=1,
                created_at=now(),
            )
            .on_conflict_do_nothing(index_elements=["farm_id", "consumer_id"])
        )
        db.execute(statement)
        thread = get_thread(db, farm_id, consumer_id)
        assert thread is not None
    return thread


def _consumer_thread(db: Session, consumer_id: str, farm_id: str, lock: bool = False) -> Thread:
    """소비자는 팔로우한 공개 농가의 대화만. 결제 주문 문의가 있으면 팔로우 예외(1.2 2/2)."""
    from app.farms import service as farms

    if farms.public_farm(db, farm_id, consumer_id) is None:
        raise not_found("찾을 수 없는 농가예요.")
    thread = get_thread(db, farm_id, consumer_id, lock=lock)
    if thread is None:
        raise not_found("대화를 먼저 시작해 주세요.")
    if not farms.is_following(db, consumer_id, farm_id) and not _has_inquiries(db, thread.id):
        raise forbidden("팔로우한 농가와만 채팅할 수 있어요.")
    return thread


def _producer_thread(db: Session, farm, consumer_id: str, lock: bool = False) -> Thread:
    thread = get_thread(db, farm.id, consumer_id, lock=lock)
    if thread is None:
        raise not_found("찾을 수 없는 대화예요.")
    return thread


def _messages(db: Session, thread_id: str) -> list[ThreadMessage]:
    return list(
        db.scalars(
            select(ThreadMessage)
            .where(ThreadMessage.thread_id == thread_id)
            .order_by(ThreadMessage.seq)
        )
    )


def _seq_of(db: Session, message_id: str | None) -> int:
    if not message_id:
        return 0
    return db.scalar(select(ThreadMessage.seq).where(ThreadMessage.id == message_id)) or 0


def _unread(db: Session, t: Thread, producer: bool) -> int:
    last = _seq_of(
        db, t.producer_last_read_message_id if producer else t.consumer_last_read_message_id
    )
    query = select(func.count()).where(ThreadMessage.thread_id == t.id, ThreadMessage.seq > last)
    if producer:
        # 생산자는 소비자 메시지와 farmclub 운영팀 메시지(DEV-111)를 안 읽음으로 센다
        query = query.where(ThreadMessage.sender_type.in_(("CONSUMER", "OPERATOR")))
    else:
        query = query.where(ThreadMessage.sender_type != "CONSUMER")
    return db.scalar(query) or 0


@dataclass(frozen=True)
class _ProducerThreadState:
    """생산자 목록·현황이 대화마다 쓰는 값(DEV-577). 농가 전체를 몇 번의 묶음 조회로 채운다."""

    unread_count: int = 0
    ai_check_requests: int = 0
    # 열린 전달 질문(확인 요청 제외)·주문 문의·마지막 농가 답 뒤 직접 응대 대상 소비자 메시지
    open_question: bool = False
    # 위 + 열린 AI 답변 확인 요청(DEV-296). 목록 needsReply 필터
    needs_reply: bool = False


def _producer_thread_states(db: Session, farm_id: str) -> dict[str, _ProducerThreadState]:
    """농가의 모든 대화(메시지 없는 대화 포함)의 안 읽음·답 필요·확인 요청 수.

    대화 수와 상관없이 조회 3번이다(DEV-577: 대화마다 4~8번 묻던 N+1을 없앰).
    - 안 읽음: 생산자 읽음 위치(메시지 id, 없거나 못 찾으면 0) 뒤의 소비자·운영팀(DEV-111) 메시지 수
    - 답 필요: OPEN 전달 질문, OPEN 주문 문의, 또는 마지막 농가 답 뒤 needs_human 소비자 메시지.
      `open_question`은 AI 답변 확인 요청만 열린 대화를 빼고 본다(현황 '답하지 않은 문의', DEV-296)
    - 확인 요청 수: OPEN이고 reported_message_id가 있는 escalation 수
    """
    read_message = aliased(ThreadMessage)
    message = aliased(ThreadMessage)
    last_read = func.coalesce(read_message.seq, 0)
    rows = db.execute(
        select(
            Thread.id,
            func.max(message.seq).filter(message.sender_type == "PRODUCER"),
            func.max(message.seq).filter(
                message.sender_type == "CONSUMER", message.needs_human.is_(True)
            ),
            func.count(message.id).filter(
                message.sender_type.in_(("CONSUMER", "OPERATOR")), message.seq > last_read
            ),
        )
        .select_from(Thread)
        .outerjoin(read_message, read_message.id == Thread.producer_last_read_message_id)
        .outerjoin(message, message.thread_id == Thread.id)
        .where(Thread.farm_id == farm_id)
        .group_by(Thread.id, read_message.seq)
    ).all()
    farm_threads = select(Thread.id).where(Thread.farm_id == farm_id)
    escalations = {
        thread_id: (plain, checks)
        for thread_id, plain, checks in db.execute(
            select(
                Escalation.thread_id,
                func.count().filter(Escalation.reported_message_id.is_(None)),
                func.count().filter(Escalation.reported_message_id.is_not(None)),
            )
            .where(Escalation.thread_id.in_(farm_threads), Escalation.status == "OPEN")
            .group_by(Escalation.thread_id)
        )
    }
    inquiries = set(
        db.scalars(
            select(OrderInquiry.thread_id)
            .where(OrderInquiry.thread_id.in_(farm_threads), OrderInquiry.status == "OPEN")
            .distinct()
        )
    )
    states = {}
    for thread_id, last_producer, last_waiting, unread in rows:
        plain, checks = escalations.get(thread_id, (0, 0))
        waiting = last_waiting is not None and last_waiting > (last_producer or 0)
        open_question = plain > 0 or thread_id in inquiries or waiting
        states[thread_id] = _ProducerThreadState(
            unread_count=unread,
            ai_check_requests=checks,
            open_question=open_question,
            needs_reply=open_question or checks > 0,
        )
    return states


def _linked_orders(db: Session, t: Thread, messages: list[ThreadMessage]) -> list[LinkedOrder]:
    from app.orders import service as orders

    ids = sorted(
        {m.order_id for m in messages if m.order_id}
        | {i.order_id for i in _thread_inquiries(db, t.id)}
        | set(eligible_order_ids(db, t))
    )
    return [
        LinkedOrder(**o) for o in orders.linked_order_summaries(db, t.consumer_id, t.farm_id, ids)
    ]


def _escalation_view(db: Session, e: Escalation, t: Thread, with_thread: bool) -> EscalationView:
    from app.accounts import service as accounts

    user = accounts.get_user(db, t.consumer_id)
    return EscalationView(
        escalation_id=e.id,
        consumer_id=t.consumer_id,
        consumer_name=accounts.public_name(user),
        context=e.context,
        question=e.question,
        reason=e.reason,
        created_at=e.created_at,
        status=e.status,
        answer=e.answer,
        reported_message_id=e.reported_message_id,
        resolution=e.resolution if e.status == "ANSWERED" else None,
        thread=_message_views(db, _messages(db, t.id)) if with_thread else [],
    )


def _chat_page(
    db: Session, user, t: Thread, cursor: str | None, limit: int, producer: bool
) -> ChatPage:
    scope = f"{user.id}|thread:{t.id}"
    after = _scoped_cursor(scope, cursor)
    query = select(ThreadMessage).where(ThreadMessage.thread_id == t.id)
    if after:
        query = query.where(ThreadMessage.seq < int(after[0]))
    rows = list(db.scalars(query.order_by(ThreadMessage.seq.desc()).limit(limit + 1)))
    next_cursor = None
    if len(rows) > limit:
        rows = rows[:limit]
        next_cursor = encode_cursor([scope, rows[-1].seq, rows[-1].id])
    rows.reverse()
    escalations = None
    consumer_name = None
    if producer:
        from app.accounts import service as accounts
        from app.messaging.support import SUPPORT_NAME, is_support

        found = db.scalars(
            select(Escalation).where(Escalation.thread_id == t.id).order_by(Escalation.created_at)
        )
        escalations = [_escalation_view(db, e, t, False) for e in found]
        consumer_name = (
            SUPPORT_NAME
            if is_support(t)
            else accounts.public_name(accounts.get_user(db, t.consumer_id))
        )
    return ChatPage(
        items=_message_views(db, rows),
        next_cursor=next_cursor,
        thread=_thread_view(t),
        inquiries=[inquiry_view(db, i) for i in _thread_inquiries(db, t.id)],
        orders=_linked_orders(db, t, _messages(db, t.id)),
        escalations=escalations,
        consumer_name=consumer_name,
    )


def _offset_page(items: list, cursor: str | None, limit: int) -> Paged:
    values = decode_cursor(cursor)
    start = int(values[0]) if values else 0
    page = items[start : start + limit]
    more = start + limit < len(items)
    return Paged(items=page, next_cursor=encode_cursor([start + limit]) if more else None)


def _consumer_unread_counts(db: Session, consumer_id: str) -> dict[str, int]:
    """소비자의 모든 대화 안 읽음 수(조회 1번, DEV-580). `_unread(producer=False)`와 같다:
    소비자 읽음 위치(메시지 id로 찾은 seq, 없거나 못 찾으면 0) 뒤의 소비자 아닌 메시지 수."""
    read_message = aliased(ThreadMessage)
    message = aliased(ThreadMessage)
    last_read = func.coalesce(read_message.seq, 0)
    rows = db.execute(
        select(
            Thread.id,
            func.count(message.id).filter(
                message.sender_type != "CONSUMER", message.seq > last_read
            ),
        )
        .select_from(Thread)
        .outerjoin(read_message, read_message.id == Thread.consumer_last_read_message_id)
        .outerjoin(message, message.thread_id == Thread.id)
        .where(Thread.consumer_id == consumer_id)
        .group_by(Thread.id, read_message.seq)
    )
    return dict(rows.all())


def consumer_chats(db: Session, consumer, cursor: str | None, limit: int) -> Paged[ChatSummary]:
    """대화 수와 상관없이 조회 수가 같다(DEV-580): 대화·농가·팔로우·AI 설정·마지막 메시지·
    안 읽음·주문 문맥(팔로우하지 않은 대화가 있을 때) 묶음 조회와 farmclub 문의 대화방."""
    from app.farms import service as farms

    threads = list(db.scalars(select(Thread).where(Thread.consumer_id == consumer.id)))
    # 정지 농가처럼 테스트 농가(DEV-472)도 일반 소비자의 목록에서 빠진다
    found = farms.public_farms(db, [t.farm_id for t in threads], consumer)
    followed = set(farms.followed_farm_ids(db, consumer.id))
    # 응답 주체(DEV-538)용 농가 AI 설정은 대화마다 묻지 않고 한 번에 읽는다
    ai_enabled = _farm_ai_enabled(db, list(found))
    visible = [t for t in threads if t.farm_id in found]
    last_messages = _last_messages(db, [t.id for t in visible])
    unread = _consumer_unread_counts(db, consumer.id)
    # 팔로우하지 않은 농가 대화는 연결 주문(소비자 쪽 문맥·문의)이 있으면 올린다. 생산자 쪽
    # 문맥(PRODUCER)만 있으면 메시지가 하나라도 있을 때만 올린다: 생산자가 '채팅하기'만 누르고
    # 보내지 않은 빈 대화는 구매자 목록에 보이지 않는다(DEV-362, AC-12-18)
    sources = context_sources(db, [t for t in visible if t.farm_id not in followed])
    summaries = []
    for t in visible:
        farm = found[t.farm_id]
        last = last_messages.get(t.id)
        if t.farm_id not in followed:
            kinds = sources.get(t.id, set())
            if "CONSUMER" not in kinds and not (last is not None and PRODUCER in kinds):
                continue
        summaries.append(
            ChatSummary(
                farm_id=farm.id,
                farm_name=farm.name,
                farm_photo=farm.photo,
                last_message=last.body if last else "대화를 시작해 보세요",
                last_sender_type=last.sender_type if last else "PRODUCER",
                last_at=last.created_at if last else None,
                # 조회 사이에 새로 생긴 대화는 아직 값이 없으니 0으로 본다
                unread_count=unread.get(t.id, 0),
                farm_reply_mode=reply_mode(t, ai_enabled.get(t.farm_id, False)),
            )
        )
    # farmclub 문의 대화방(DEV-150). 고정하지 않고 최근 순으로 섞인다
    from app.messaging.support import consumer_chat_summary

    support = consumer_chat_summary(db, consumer.id)
    if support is not None:
        summaries.append(support)
    summaries.sort(key=lambda s: (s.last_at is not None, s.last_at or now()), reverse=True)
    return _offset_page(summaries, cursor, limit)


def authorize_chat_start(db: Session, consumer, farm_id: str, order_id: str | None = None) -> None:
    """Also run before an idempotent replay; GET never initializes a thread."""
    from app.farms import service as farms

    if farms.public_farm(db, farm_id, consumer) is None:
        raise not_found("찾을 수 없는 농가예요.")
    if order_id is not None:
        require_paid_order(db, consumer.id, farm_id, order_id)


def start_chat(db: Session, consumer, farm_id: str, order_id: str | None = None) -> StartChatResult:
    """General starts follow; explicit paid-order starts record context only."""
    from app.farms import service as farms

    authorize_chat_start(db, consumer, farm_id, order_id)
    ensure_thread(db, farm_id, consumer.id)
    thread = get_thread(db, farm_id, consumer.id, lock=True)
    if order_id is not None:
        # 소비자가 직접 연 결제 주문 진입은 연결 주문이다.
        # 생산자가 먼저 남긴 같은 주문 행은 소비자 쪽으로 바꾼다
        statement = pg_insert(ThreadOrderContext).values(
            thread_id=thread.id, order_id=order_id, created_at=now(), source="CONSUMER"
        )
        db.execute(
            statement.on_conflict_do_update(
                index_elements=["thread_id", "order_id"], set_={"source": "CONSUMER"}
            )
        )
        return StartChatResult(farm_id=farm_id, auto_followed=False)
    auto_followed = not farms.is_following(db, consumer.id, farm_id)
    if auto_followed:
        farms.set_follow(db, consumer.id, farm_id, True)
    return StartChatResult(farm_id=farm_id, auto_followed=auto_followed)


# 예상 답 시간(DEV-208, AC-13-10): 최근 30일 농가 답 대기시간 중앙값을 구간으로 올림한다
REPLY_WINDOW = timedelta(days=30)
REPLY_MIN_SAMPLES = 5
REPLY_BUCKETS = (1, 2, 3, 6, 12, 24, 48, 72)
REPLY_CACHE_SECONDS = 600
# 농가 id → (monotonic 시각, 값). 고정 시계(FIXED_NOW)에서도 만료되도록 monotonic을 쓴다
_reply_hours_cache: dict[str, tuple[float, int | None]] = {}


def typical_reply_hours(db: Session, farm_id: str) -> int | None:
    """그 농가의 보통 답 시간(시간). 5건 미만이거나 72시간을 넘으면 None.

    농가 메시지마다 같은 대화에서 직전 농가 메시지 이후 가장 먼저 온 소비자 메시지와의
    시간차를 잰다. 답할 소비자 메시지가 없던 농가 메시지(먼저 건 말)는 뺀다.
    소비자 화면이 2초마다 조회하므로 농가별로 10분 캐시한다.
    """
    tick = time.monotonic()
    cached = _reply_hours_cache.get(farm_id)
    if cached and tick - cached[0] < REPLY_CACHE_SECONDS:
        return cached[1]
    current = now()
    since = current - REPLY_WINDOW
    rows = db.execute(
        select(ThreadMessage.thread_id, ThreadMessage.sender_type, ThreadMessage.created_at)
        .join(Thread, Thread.id == ThreadMessage.thread_id)
        .where(
            Thread.farm_id == farm_id,
            ThreadMessage.sender_type.in_(("CONSUMER", "PRODUCER")),
            # 창 앞 30일까지만 읽는다(그보다 오래 기다린 답은 어차피 72시간 초과)
            ThreadMessage.created_at >= since - REPLY_WINDOW,
            ThreadMessage.created_at <= current,
        )
        .order_by(ThreadMessage.thread_id, ThreadMessage.seq)
    ).all()
    waits: list[float] = []
    pending: dict[str, datetime] = {}
    for thread_id, sender, created in rows:
        if sender == "CONSUMER":
            pending.setdefault(thread_id, created)
        elif thread_id in pending:
            asked = pending.pop(thread_id)
            if created >= since:
                waits.append((created - asked).total_seconds() / 3600)
    hours = None
    if len(waits) >= REPLY_MIN_SAMPLES:
        middle = statistics.median(waits)
        hours = next((b for b in REPLY_BUCKETS if middle <= b), None)
    _reply_hours_cache[farm_id] = (tick, hours)
    return hours


def reply_mode(thread: Thread, farm_ai_enabled: bool) -> Literal["AI", "FARM"]:
    """소비자에게 보이는 응답 주체(AC-13-9). 방 AUTO + 농가 AI ON일 때만 AI.

    대화 조회 `farmReply.mode`와 1:1 목록 `farmReplyMode`(DEV-538)가 같이 쓴다.
    """
    return "AI" if _effective_mode(thread) == "AUTO" and farm_ai_enabled else "FARM"


def _farm_ai_enabled(db: Session, farm_ids: list[str]) -> dict[str, bool]:
    """여러 농가의 AI ON/OFF를 쿼리 하나로(1:1 목록 N+1 방지, DEV-538).

    행이 없는 농가는 farms.ai_settings와 같이 기본값(켜짐)이다. 기본값은 모델 칸 기본값에서 읽는다.
    """
    from app.farms.models import FarmAiSettings

    if not farm_ids:
        return {}
    default = bool(FarmAiSettings.__table__.c.enabled.default.arg)
    rows = dict(
        db.execute(
            select(FarmAiSettings.farm_id, FarmAiSettings.enabled).where(
                FarmAiSettings.farm_id.in_(farm_ids)
            )
        ).all()
    )
    return {fid: rows.get(fid, default) for fid in farm_ids}


def farm_reply(db: Session, thread: Thread) -> FarmReply:
    from app.farms import service as farms

    return FarmReply(
        mode=reply_mode(thread, farms.ai_settings(db, thread.farm_id).enabled),
        typical_reply_hours=typical_reply_hours(db, thread.farm_id),
    )


def consumer_page(db: Session, consumer, farm_id: str, cursor: str | None, limit: int) -> ChatPage:
    thread = _consumer_thread(db, consumer.id, farm_id)
    page = _chat_page(db, consumer, thread, cursor, limit, producer=False)
    page.farm_reply = farm_reply(db, thread)
    return page


def report_ai_answer(db: Session, consumer, farm_id: str, message_id: str) -> EscalationView:
    """Report an AI answer as an open producer question (FEAT-13 AC-13-5)."""
    from app.orders import service as orders

    thread = _consumer_thread(db, consumer.id, farm_id, lock=True)
    message = db.scalar(
        select(ThreadMessage).where(
            ThreadMessage.id == message_id, ThreadMessage.thread_id == thread.id
        )
    )
    if message is None:
        raise not_found("찾을 수 없는 메시지예요.")
    if message.sender_type != "AI" or message.handoff_status == "FORWARDED":
        raise invalid({"messageId": "신고할 수 있는 AI 답변이 아니에요"})

    existing = db.scalar(select(Escalation).where(Escalation.reported_message_id == message.id))
    if existing:
        return _escalation_view(db, existing, thread, False)

    question = db.scalar(
        select(ThreadMessage)
        .where(
            ThreadMessage.thread_id == thread.id,
            ThreadMessage.sender_type == "CONSUMER",
            ThreadMessage.seq < message.seq,
        )
        .order_by(ThreadMessage.seq.desc())
        .limit(1)
    )
    if question is None:
        raise invalid({"messageId": "연결할 소비자 질문이 없어요"})
    context = None
    if question.order_id:
        order = orders.get_paid_order_of(db, consumer.id, question.order_id)
        if order is not None and orders.order_belongs_to_farm(db, order, farm_id):
            context = orders.order_context(db, order)

    escalation = Escalation(
        id=new_id("e"),
        thread_id=thread.id,
        thread_message_id=question.id,
        reported_message_id=message.id,
        context=context,
        question=question.body,
        reason="WRONG_ANSWER",
        status="OPEN",
        created_at=now(),
    )
    db.add(escalation)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        thread = _consumer_thread(db, consumer.id, farm_id)
        existing = db.scalar(select(Escalation).where(Escalation.reported_message_id == message_id))
        if existing is None:
            raise
        return _escalation_view(db, existing, thread, False)
    return _escalation_view(db, escalation, thread, False)


def bind_attachments(
    db: Session, uploader_id: str, ids: list[str], thread: Thread | None, order_id: str | None
) -> list[PrivateAttachment]:
    """업로더 본인의, 묶이지 않은, 같은 주문·대화로 올린 24시간 안의 사진만(contracts-1.2 6장)."""
    if len(ids) > 3 or len(set(ids)) != len(ids):
        raise invalid({"attachmentIds": "사진은 서로 다른 3장까지 첨부해 주세요"})
    found = []
    for aid in ids:
        a = db.scalar(
            select(PrivateAttachment).where(PrivateAttachment.id == aid).with_for_update()
        )
        if (
            a is None
            or a.uploader_id != uploader_id
            or a.bound
            or now() - a.created_at > ATTACHMENT_TTL
            or (
                a.order_id != order_id
                if a.order_id
                else (thread is None or a.thread_id != thread.id)
            )
        ):
            raise not_found("사용할 수 없는 첨부예요.")
        found.append(a)
    for a in found:
        a.bound = True
    return found


# 상품이 정해지지 않은 방에서 AI 근거로 담는 판매 중 상품 수 상한(DEV-634)
FARM_PRODUCTS_LIMIT = 10


def build_evidence(
    db: Session,
    farm_id: str,
    order_id: str | None,
    small_order_policy: str,
    reservation_shipping_policy: str,
    faqs: list[dict],
    handoff_topics: list[str],
    product_id: str | None = None,
):
    """AI 근거(M-18: 개인정보 없음). 주문 > 지정 상품 > 판매 중 상품이 하나뿐이면 그 상품.

    그 상품이 공개 중(게시·숨김 아님)이면 공개 판매 페이지의 허용 섹션 글도 담는다(DEV-510).
    상품을 정하지 못했고 판매 중 상품이 2개 이상이면 그 상품들의 등록 사실을 모두 담는다(DEV-634).
    """
    from app.ai import grounding
    from app.ai import service as ai
    from app.ai.schemas import Evidence, FarmProduct
    from app.catalog import service as catalog
    from app.catalog.models import ProductOption
    from app.orders import service as orders

    order = orders.get_any_order(db, order_id) if order_id else None
    published = catalog.published_products_of_farm(db, farm_id)
    product = None
    if order is not None:
        product = catalog.load_product(db, order.product_id).product
    elif product_id:
        item = catalog.load_product(db, product_id)
        product = item.product if item else None
    elif len(published) == 1:
        product = published[0]
    window = None
    if product and product.delivery_start and product.delivery_end:
        window = (product.delivery_start.isoformat(), product.delivery_end.isoformat())
    order_window = None
    if order is not None:
        order_window = (order.delivery_start.isoformat(), order.delivery_end.isoformat())
    page_modules: dict[str, str] = {}
    option_weights: list[float] = []
    if product and product.status == "PUBLISHED" and not product.is_hidden:
        # 소비자가 지금 보는 공개 페이지만 근거다. 초안·적용 전 자료 분석 후보는 읽지 않는다
        page_modules = grounding.page_module_texts(product.module_detail)
        if page_modules:
            # 옵션 이름("가정용 소과")에는 중량이 없을 수 있어 등록 중량 칸을 쓴다
            weights = select(ProductOption.weight_kg).where(ProductOption.product_id == product.id)
            option_weights = list(db.scalars(weights))
    farm_products: list[FarmProduct] = []
    if product is None and order is None and len(published) > 1:
        ids = [item.id for item in published[:FARM_PRODUCTS_LIMIT]]
        labels: dict[str, list[str]] = {}
        weights_by_product: dict[str, list[float]] = {}
        rows = db.execute(
            select(ProductOption.product_id, ProductOption.label, ProductOption.weight_kg)
            .where(ProductOption.product_id.in_(ids))
            .order_by(ProductOption.product_id, ProductOption.sort_order)
        )
        for product_key, label, weight in rows:
            labels.setdefault(product_key, []).append(label)
            weights_by_product.setdefault(product_key, []).append(weight)
        for item in published[:FARM_PRODUCTS_LIMIT]:
            delivery = None
            if item.delivery_start and item.delivery_end:
                delivery = (item.delivery_start.isoformat(), item.delivery_end.isoformat())
            farm_products.append(
                FarmProduct(
                    id=item.id,
                    name=ai.safe_product_name(item.name),
                    shipping_fee_type=item.shipping_fee_type,
                    shipping_fee=item.shipping_fee,
                    remote_area_fee=item.remote_area_fee,
                    delivery_window=delivery,
                    measured_brix=item.measured_brix,
                    expected_brix=item.expected_brix,
                    options=ai.safe_option_labels(labels.get(item.id, [])),
                    page_modules=grounding.page_module_texts(item.module_detail),
                    option_weights=weights_by_product.get(item.id, []),
                )
            )
        if len({p.name for p in farm_products}) < len(farm_products):
            # 금액을 지운 이름이 두 상품에 겹치면 상품별 줄을 구분할 수 없어 예전처럼 넣지 않는다
            farm_products = []
    return Evidence(
        product_id=product.id if product else None,
        product_name=product.name if product else None,
        shipping_fee_type=product.shipping_fee_type if product else None,
        shipping_fee=product.shipping_fee if product else None,
        remote_area_fee=product.remote_area_fee if product else None,
        delivery_window=window,
        measured_brix=product.measured_brix if product else None,
        expected_brix=product.expected_brix if product else None,
        order_id=order.id if order else None,
        order_status=order.status if order else None,
        order_delivery_window=order_window,
        faqs=faqs,
        small_order_policy=small_order_policy,
        reservation_shipping_policy=reservation_shipping_policy,
        handoff_topics=handoff_topics,
        page_modules=page_modules,
        option_weights=option_weights,
        farm_products=farm_products,
        farm_products_truncated=len(farm_products) < len(published) and bool(farm_products),
    )


def _evidence(
    db: Session, farm_id: str, order_id: str | None, settings, product_id: str | None = None
):
    return build_evidence(
        db,
        farm_id,
        order_id,
        settings.small_order_policy,
        settings.reservation_shipping_policy,
        settings.faqs,
        settings.handoff_topics,
        product_id=product_id,
    )


_HISTORY_SPEAKERS = {"CONSUMER": "소비자", "AI": "AI 안내", "PRODUCER": "농가"}


def _recent_history(
    db: Session, thread: Thread, limit: int, product_id: str | None = None
) -> list[dict]:
    """AI에 함께 보낼 같은 방의 앞선 대화(오래된 순, DEV-564). 글이 있는 메시지만 담는다.

    이모티콘, 사진만 보낸 메시지, 'AI가 답하기 어려운 질문이라…' 전달 안내는 뺀다.
    지금 묻는 상품과 다른 상품을 근거로 답한 AI 메시지가 있으면 그 메시지와 그 앞은 뺀다.
    다른 상품 이야기로 이번 질문을 다시 쓰지 않게 한다(리뷰 반영).
    """
    rows = db.scalars(
        select(ThreadMessage)
        .where(
            ThreadMessage.thread_id == thread.id,
            ThreadMessage.sender_type.in_(tuple(_HISTORY_SPEAKERS)),
            ThreadMessage.emoticon_id.is_(None),
            ThreadMessage.handoff_status.is_(None),
            ThreadMessage.body != "",
        )
        .order_by(ThreadMessage.seq.desc())
        .limit(limit)
    ).all()
    kept = []
    for row in rows:  # 최근 것부터
        if product_id and _cites_other_product(row, product_id):
            break
        kept.append(row)
    return [
        {"speaker": _HISTORY_SPEAKERS[row.sender_type], "text": row.body} for row in reversed(kept)
    ]


def _cites_other_product(row: ThreadMessage, product_id: str) -> bool:
    """AI 답의 근거(`product:{id}`, `product:{id}:page:…`)가 다른 상품을 가리키는가."""
    products = {ref.split(":")[1] for ref in row.source_refs or [] if ref.startswith("product:")}
    return row.sender_type == "AI" and bool(products - {product_id})


def authorize_chat_send(db: Session, consumer, farm_id: str, body: SendInput) -> None:
    """Revalidate access even when a committed send is replayed."""

    thread = _consumer_thread(db, consumer.id, farm_id)
    if body.order_id is not None:
        require_paid_order(db, consumer.id, farm_id, body.order_id)
    elif not _may_send_without_order(db, consumer.id, thread):
        raise forbidden("팔로우한 농가와만 채팅할 수 있어요. 주문 문의는 주문 상세에서 해 주세요.")


def consumer_send(db: Session, consumer, farm_id: str, body: SendInput) -> ConsumerSendOutcome:
    """소비자 질문(FEAT-12·13). 질문과 AI 답을 같은 트랜잭션에 저장한다(AC-13-6).

    농가 AI ON + 방 AUTO일 때만 AI가 답한다(M-05·M-20). HUMAN/OFF면 직접 응대 대상으로 남긴다.
    AI 호출 동안에는 대화 행을 잠그지 않는다(DEV-180): 시작할 때 모드·두 버전을 캡처하고,
    저장 직전에 행을 잠가 다시 확인한다. 그사이 생산자 답변·모드 변경·설정 변경이 있었으면
    이전 작업의 답을 저장하지 않고 직접 응대 대상으로 남긴다(contracts-1.2 5장).
    """
    from app.admin import service as admin
    from app.ai import service as ai
    from app.catalog import service as catalog
    from app.farms import service as farms
    from app.orders import service as orders

    # 잠그지 않고 읽는다. AI 호출이 끝난 뒤 저장 직전에 잠근다(DEV-180).
    thread = _consumer_thread(db, consumer.id, farm_id)
    text = body.text.strip()
    if (not text and not body.attachment_ids and not body.emoticon_id) or len(text) > 1000:
        raise invalid({"text": "본문 또는 사진을 넣고 글은 1,000자 이내로 적어 주세요"})
    context = None
    if body.order_id:
        order = orders.get_paid_order_of(db, consumer.id, body.order_id)
        if order is None or not orders.order_belongs_to_farm(db, order, farm_id):
            raise not_found("결제한 본인 주문만 문의할 수 있어요.")
        context = orders.order_context(db, order)
    elif not _may_send_without_order(db, consumer.id, thread):
        # 팔로우 해제 뒤에는 본인 결제 주문 문맥으로만 보낼 수 있다(contracts-1.2 4장).
        # 생산자가 그 소비자의 주문으로 연 대화는 예외(DEV-342)
        raise forbidden("팔로우한 농가와만 채팅할 수 있어요. 주문 문의는 주문 상세에서 해 주세요.")
    if body.product_id:
        # 판매 중인 그 농가 상품만 근거로 쓴다(DEV-97). 주문이 함께 오면 주문이 먼저다
        item = catalog.load_product(db, body.product_id)
        if (
            item is None
            or item.product.farm_id != farm_id
            or item.product.status != "PUBLISHED"
            or (item.product.is_hidden and not body.order_id)
        ):
            raise not_found("찾을 수 없는 상품이에요.")
    attachments = bind_attachments(db, consumer.id, body.attachment_ids, thread, body.order_id)
    reply_target = _reply_target(db, thread, body.reply_to_message_id)
    settings = farms.ai_settings(db, farm_id)
    captured = (_effective_mode(thread), thread.version, settings.enabled, settings.version)
    masked_text, was_masked = mask(message_text(text, body.attachment_ids, body.emoticon_id))
    created = now()
    answer = None
    if _effective_mode(thread) == "AUTO" and settings.enabled and text:
        evidence = _evidence(db, farm_id, body.order_id, settings, body.product_id)
        history = _recent_history(db, thread, ai.HISTORY_MESSAGES, evidence.product_id)
        answer = ai.answer_question(text, evidence, history=history)
        if not body.order_id and evidence.product_id:
            # AI 호출 중 숨김이 확정됐으면 답을 버린다. 명시 지정·자동 선택 모두 검사한다.
            # 상품 → 대화 순서로 잠가, 최종 저장 뒤까지 공개 제어와 순서를 보장한다.
            latest_product = catalog.load_product(db, evidence.product_id, for_update=True)
            if (
                latest_product is None
                or latest_product.product.is_hidden
                or latest_product.product.status != "PUBLISHED"
            ):
                answer = None
        elif not body.order_id and evidence.farm_products and answer is not None:
            # 상품 없는 방(DEV-634): 답이 인용한 판매 중 상품마다 같은 검사를 한다
            cited = sorted(
                {ref.split(":")[1] for ref in answer.source_refs if ref.startswith("product:")}
            )
            for product_key in cited:
                latest_product = catalog.load_product(db, product_key, for_update=True)
                if (
                    latest_product is None
                    or latest_product.product.is_hidden
                    or latest_product.product.status != "PUBLISHED"
                ):
                    answer = None
                    break
    # 저장 직전: 대화 행을 잠그고 최신 모드·버전·설정을 다시 읽는다(직접 답변·모드 변경과 직렬화)
    thread = _consumer_thread(db, consumer.id, farm_id, lock=True)
    latest = farms.ai_settings(db, farm_id, fresh=True)
    if body.order_id:
        # Do not commit with a stale order identity after an external AI call.
        require_paid_order(db, consumer.id, farm_id, body.order_id, fresh=True)
    elif not _may_send_without_order(db, consumer.id, thread, fresh=True):
        raise forbidden("팔로우한 농가와만 채팅할 수 있어요. 주문 문의는 주문 상세에서 해 주세요.")
    unchanged = (
        _effective_mode(thread),
        thread.version,
        latest.enabled,
        latest.version,
    ) == captured
    message = ThreadMessage(
        reply_to_message_id=body.reply_to_message_id,
        reply_to=_quote(reply_target),
        id=new_id("m"),
        thread_id=thread.id,
        sender_type="CONSUMER",
        body=masked_text,
        emoticon_id=body.emoticon_id,
        photos=[],
        attachment_ids=[a.id for a in attachments],
        order_id=body.order_id,
        source_refs=[],
        masked=was_masked,
        # AI 답이 저장되지 않는 질문은 모두 직접 응대 대상이다: HUMAN·OFF, 사진만 보낸 메시지(M-21),
        # 그리고 AI 작업 중 모드·설정이 바뀌어 답을 버린 경우(AC-13-6). 시작 때 HUMAN이었다가
        # 저장 전에 AUTO로 돌아온 질문도 AI 답이 없으므로 여기에 남는다.
        needs_human=not body.emoticon_id and not (answer is not None and unchanged),
        created_at=created,
    )
    db.add(message)
    db.flush()
    reply = None
    if answer is not None:
        if unchanged:
            forwarded = answer.action != "ANSWER"
            reply = ThreadMessage(
                id=new_id("m"),
                thread_id=thread.id,
                sender_type="AI",
                body=FORWARDED_TEXT if forwarded else (answer.answer or ""),
                photos=[],
                attachment_ids=[],
                source_summary=None if forwarded else answer.reason,
                source_refs=answer.source_refs,
                settings_version=latest.version,
                handoff_status="FORWARDED" if forwarded else None,
                masked=False,
                needs_human=False,
                created_at=created,
            )
            db.add(reply)
            db.flush()
            if forwarded:
                db.add(
                    Escalation(
                        id=new_id("e"),
                        thread_id=thread.id,
                        thread_message_id=message.id,
                        context=context,
                        question=masked_text,
                        reason=answer.reason,
                        status="OPEN",
                        created_at=created,
                    )
                )
        else:
            message.needs_human = True
    db.flush()
    result = SendResult(
        message=_message_views(db, [message])[0], reply=_message_view(reply) if reply else None
    )
    alert = None
    if text and _REFUND_OR_COMPENSATION.search(text):
        alert = ManagerRefundAlert(farm_id=farm_id, thread_id=thread.id, message_id=message.id)
        admin.record_refund_request(db, farm_id, thread.id, message.id)
    return ConsumerSendOutcome(result=result, alert=alert)


def mark_read(db: Session, thread: Thread, message_id: str, producer: bool) -> UnreadState:
    """읽음 위치는 그 대화에 보이는 메시지만, 뒤로 가지 않는다."""
    target = db.scalar(
        select(ThreadMessage).where(
            ThreadMessage.id == message_id, ThreadMessage.thread_id == thread.id
        )
    )
    if target is None:
        raise not_found("찾을 수 없는 메시지예요.")
    field = "producer_last_read_message_id" if producer else "consumer_last_read_message_id"
    if target.seq > _seq_of(db, getattr(thread, field)):
        setattr(thread, field, target.id)
    db.flush()
    return UnreadState(unread_count=_unread(db, thread, producer))


def consumer_read(db: Session, consumer, farm_id: str, message_id: str) -> UnreadState:
    return mark_read(db, _consumer_thread(db, consumer.id, farm_id, lock=True), message_id, False)


# ---------------- 생산자 1:1 (M-09) ----------------


def producer_chats(
    db: Session, farm, needs_reply: bool, cursor: str | None, limit: int
) -> Paged[ProducerChatSummary]:
    """대화 수와 상관없이 조회 수가 같다(DEV-577): 대화·소비자·대화별 값 3번·마지막 메시지."""
    from app.accounts import service as accounts
    from app.messaging.support import SUPPORT_NAME, is_support

    threads = list(db.scalars(select(Thread).where(Thread.farm_id == farm.id)))
    users = accounts.get_users(db, [t.consumer_id for t in threads])
    states = _producer_thread_states(db, farm.id)
    empty = _ProducerThreadState()
    # 조회 사이에 새로 생긴 대화는 아직 값이 없으니 0으로 본다
    kept = [t for t in threads if not needs_reply or states.get(t.id, empty).needs_reply]
    last_messages = _last_messages(db, [t.id for t in kept])
    rows = []
    for t in kept:
        state = states.get(t.id, empty)
        last = last_messages.get(t.id)
        user = users.get(t.consumer_id)
        rows.append(
            ProducerChatSummary(
                thread_id=t.id,
                consumer_id=t.consumer_id,
                consumer_name=SUPPORT_NAME if is_support(t) else accounts.public_name(user),
                last_message=last.body if last else "대화를 시작해 보세요",
                last_at=last.created_at if last else None,
                unread_count=state.unread_count,
                needs_reply=state.needs_reply,
                ai_check_requests=state.ai_check_requests,
                ai_mode=_effective_mode(t),
                is_support=is_support(t),
            )
        )
    rows.sort(key=lambda s: (s.last_at is not None, s.last_at or now()), reverse=True)
    return _offset_page(rows, cursor, limit)


def _last_messages(db: Session, thread_ids: list[str]) -> dict[str, ThreadMessage]:
    """대화마다 seq가 가장 큰 메시지 하나(조회 1번).

    대화마다 `LATERAL (… ORDER BY seq DESC LIMIT 1)`로 읽는다(DEV-586). DISTINCT ON은 대화의
    메시지를 모두 읽어 정렬했지만, 이 모양은 (thread_id, seq) 인덱스가 있으면 대화마다
    마지막 한 줄만 거꾸로 읽는다. 인덱스가 없으면 대화마다 thread_id 인덱스로 읽고 상위 1개만
    고른다(로컬 측정, `tasks/DEV-586.md`). 메시지 없는 대화는 결과에 없다.
    """
    if not thread_ids:
        return {}
    last = (
        select(ThreadMessage)
        .where(ThreadMessage.thread_id == Thread.id)
        .order_by(ThreadMessage.seq.desc())
        .limit(1)
        .lateral()
    )
    message = aliased(ThreadMessage, last)
    found = db.scalars(
        select(message).select_from(Thread).join(last, true()).where(Thread.id.in_(thread_ids))
    )
    return {m.thread_id: m for m in found}


def producer_chats_summary(db: Session, farm) -> ProducerChatsSummary:
    """생산자 탭 배지용 합계(DEV-577). 목록 전체(모든 페이지)를 더한 값과 같다."""
    states = _producer_thread_states(db, farm.id).values()
    return ProducerChatsSummary(
        unread_count=sum(s.unread_count for s in states),
        ai_check_requests=sum(s.ai_check_requests for s in states),
        needs_reply_count=sum(1 for s in states if s.needs_reply),
    )


def producer_start(
    db: Session,
    farm,
    consumer_id: str | None,
    room_reply_id: str | None,
    order_id: str | None = None,
) -> ThreadView:
    """기존 대화, 자기 소식방에 답장한 현재 팔로워, 또는 자기 농가 주문의 소비자(DEV-342)만
    대상이다.

    주문으로 시작하면 서버가 그 주문이 이 농가의 입금 대기 주문인지 확인하고
    소비자를 정한다. consumerId를 함께 보내면 그 주문의 소비자와 같아야 한다. 임의 고객 검색은 없다.
    """
    from app.accounts import service as accounts
    from app.farms import service as farms
    from app.orders import service as orders

    if order_id is not None:
        buyer = orders.buyer_of_farm_order(db, farm.id, order_id)
        user = accounts.get_user(db, buyer) if buyer else None
        if (
            buyer is None
            or (consumer_id is not None and consumer_id != buyer)
            or user is None
            or user.deleted_at is not None
        ):
            raise not_found("대화를 시작할 수 없는 주문이에요.")
        thread = ensure_thread(db, farm.id, buyer)
        # 생산자 쪽 주문 문맥(source PRODUCER)을 남긴다. 구매자는 팔로우와 상관없이 이 대화를
        # 보고 답한다. 연결 주문(주문 문의 모드)으로는 쓰지 않아 팔로워의 대화도 보통 대화
        # 그대로다(DEV-342)
        db.execute(
            pg_insert(ThreadOrderContext)
            .values(thread_id=thread.id, order_id=order_id, created_at=now(), source="PRODUCER")
            .on_conflict_do_nothing(index_elements=["thread_id", "order_id"])
        )
        return _thread_view(thread)
    if consumer_id is None:
        raise invalid({"consumerId": "대화할 소비자나 주문을 골라 주세요"})
    thread = get_thread(db, farm.id, consumer_id)
    if thread is None:
        reply = db.get(RoomReply, room_reply_id) if room_reply_id else None
        if (
            reply is None
            or reply.farm_id != farm.id
            or reply.consumer_id != consumer_id
            or not farms.is_following(db, consumer_id, farm.id)
        ):
            raise not_found("대화를 시작할 수 없는 소비자예요.")
        thread = ensure_thread(db, farm.id, consumer_id)
    return _thread_view(thread)


def producer_page(
    db: Session, user, farm, consumer_id: str, cursor: str | None, limit: int
) -> ChatPage:
    thread = _producer_thread(db, farm, consumer_id)
    return _chat_page(db, user, thread, cursor, limit, producer=True)


def _producer_reply(
    db: Session,
    thread: Thread,
    text: str,
    escalation_ids: list[str],
    attachment_ids: list[str] | None = None,
    uploader_id: str | None = None,
    reply_to_message_id: str | None = None,
    actor_id: str | None = None,
    emoticon_id: str | None = None,
) -> ThreadMessage:
    """생산자 답변. 저장과 HUMAN 전환을 같은 트랜잭션에서 한다(M-09).

    열린 AI 답변 확인 요청(DEV-296)을 닫는 답장은 바로잡기(CORRECTED)다. 인용 대상 없이
    확인 요청 하나만 닫으면 그 AI 답변을 인용해 저장해서 소비자가 무엇을 바로잡았는지 본다.
    '답이 맞아요'(CONFIRMED)로 이미 닫힌 AI 답변을 인용한 답장은 평범한 답장이라
    결과를 바꾸지 않는다.
    """
    text = text.strip()
    attachment_ids = attachment_ids or []
    if (not text and not attachment_ids and not emoticon_id) or len(text) > 1000:
        raise invalid({"text": "본문 또는 사진을 넣고 글은 1,000자 이내로 적어 주세요"})
    target = _reply_target(db, thread, reply_to_message_id)
    escalations = (
        list(
            db.scalars(
                select(Escalation).where(
                    Escalation.thread_id == thread.id,
                    Escalation.status == "OPEN",
                    or_(
                        # 전달 질문은 그 소비자 질문을 인용하면 닫힌다. 확인 요청은 AI 답변을
                        # 인용해야만 닫힌다(바로잡기 = AI 답변 인용 답장, DEV-296)
                        and_(
                            Escalation.thread_message_id == reply_to_message_id,
                            Escalation.reported_message_id.is_(None),
                        ),
                        Escalation.reported_message_id == reply_to_message_id,
                    ),
                )
            )
        )
        if target
        else []
    )
    for eid in escalation_ids:
        e = db.get(Escalation, eid)
        if e is None or e.thread_id != thread.id:
            raise not_found("찾을 수 없는 질문이에요.")
        if e.status == "OPEN" and e not in escalations:
            escalations.append(e)
    corrected = [e.reported_message_id for e in escalations if e.reported_message_id]
    if target is None and len(corrected) == 1:
        target = db.get(ThreadMessage, corrected[0])
        reply_to_message_id = target.id
    attachments = bind_attachments(db, uploader_id or "", attachment_ids, thread, None)
    masked_text, was_masked = mask(message_text(text, attachment_ids, emoticon_id))
    message = ThreadMessage(
        reply_to_message_id=reply_to_message_id,
        reply_to=_quote(target),
        id=new_id("m"),
        thread_id=thread.id,
        sender_type="PRODUCER",
        body=masked_text,
        emoticon_id=emoticon_id,
        photos=[],
        attachment_ids=[a.id for a in attachments],
        source_refs=[],
        masked=was_masked,
        needs_human=False,
        created_at=now(),
    )
    db.add(message)
    open_inquiry = db.scalar(
        select(OrderInquiry.id)
        .where(OrderInquiry.thread_id == thread.id, OrderInquiry.status == "OPEN")
        .limit(1)
    )
    from app.messaging.support import is_support

    thread.human_reply_until = (
        None if open_inquiry or is_support(thread) else message.created_at + timedelta(minutes=10)
    )
    thread.ai_mode = "HUMAN"
    thread.version += 1
    for e in escalations:
        e.status, e.answer, e.answered_at = "ANSWERED", masked_text, message.created_at
        e.resolved_by = actor_id
        if e.reported_message_id:
            e.resolution = "CORRECTED"
    db.flush()
    return message


def producer_send(
    db: Session, farm, consumer_id: str, body: ProducerSendInput
) -> ProducerSendResult:
    thread = _producer_thread(db, farm, consumer_id, lock=True)
    message = _producer_reply(
        db,
        thread,
        body.text,
        body.answer_to_escalation_ids,
        body.attachment_ids,
        farm.producer_id,
        body.reply_to_message_id,
        actor_id=farm.producer_id,
        emoticon_id=body.emoticon_id,
    )
    return ProducerSendResult(message=_message_view(message), thread=_thread_view(thread))


def set_ai_mode(db: Session, farm, consumer_id: str, mode: str, version: int) -> ThreadView:
    """AUTO는 이후 메시지부터 적용한다. 과거 질문은 다시 처리하지 않는다."""
    from app.messaging.support import is_support

    thread = _producer_thread(db, farm, consumer_id, lock=True)
    if is_support(thread):
        raise invalid({"mode": "farmclub 대화방은 AI 응답을 쓰지 않아요"})
    if thread.version != version:
        raise conflict(
            "STALE_VERSION", "최신 대화 상태를 다시 불러와 주세요.", version=thread.version
        )
    thread.human_reply_until = now() + timedelta(minutes=10) if mode == "HUMAN" else None
    thread.version += 1
    thread.ai_mode = mode
    db.flush()
    return _thread_view(thread)


def producer_read(db: Session, farm, consumer_id: str, message_id: str) -> UnreadState:
    return mark_read(db, _producer_thread(db, farm, consumer_id, lock=True), message_id, True)


def questions(
    db: Session, farm, status: str | None, cursor: str | None, limit: int
) -> Paged[EscalationView]:
    """질문함(1.1 계약 유지). 전달된 질문과 그 소비자 채팅."""
    query = (
        select(Escalation, Thread)
        .join(Thread, Thread.id == Escalation.thread_id)
        .where(Thread.farm_id == farm.id)
    )
    if status:
        query = query.where(Escalation.status == status)
    rows = db.execute(query.order_by(Escalation.created_at.desc(), Escalation.id.desc())).all()
    views = [_escalation_view(db, e, t, True) for e, t in rows]
    return _offset_page(views, cursor, limit)


def answer_question(db: Session, farm, escalation_id: str, text: str) -> EscalationView:
    e = db.get(Escalation, escalation_id)
    thread = db.get(Thread, e.thread_id) if e else None
    if e is None or thread is None or thread.farm_id != farm.id:
        raise not_found("찾을 수 없는 질문이에요.")
    thread = _producer_thread(db, farm, thread.consumer_id, lock=True)
    _producer_reply(db, thread, text, [e.id], actor_id=farm.producer_id)
    return _escalation_view(db, e, thread, True)


def confirm_ai_answer(db: Session, farm, consumer_id: str, message_id: str) -> ChatMessage:
    """농가가 확인 요청된 AI 답변에 '답이 맞아요'(DEV-296). 답장 없이 요청을 닫는다.

    멱등: 이미 확인했으면 그대로 돌려준다. 새 메시지·AI 모드·읽음 위치는 바꾸지 않는다.
    """
    thread = _producer_thread(db, farm, consumer_id, lock=True)
    message = db.scalar(
        select(ThreadMessage).where(
            ThreadMessage.id == message_id, ThreadMessage.thread_id == thread.id
        )
    )
    e = (
        db.scalar(select(Escalation).where(Escalation.reported_message_id == message.id))
        if message is not None
        else None
    )
    if message is None or e is None:
        raise not_found("확인 요청이 없는 답변이에요.")
    if e.status == "OPEN":
        e.status, e.resolution, e.resolved_by, e.answered_at = (
            "ANSWERED",
            "CONFIRMED",
            farm.producer_id,
            now(),
        )
        db.flush()
    elif e.resolution != "CONFIRMED":
        # 바로잡았거나(CORRECTED) 0032 전에 농가 답장으로 닫힌 옛 요청
        raise conflict("ALREADY_CORRECTED", "이미 농가가 답한 답변이에요.")
    return _message_view(message, True, _check_state(e))


def open_question_count(db: Session, farm_id: str) -> int:
    """현황의 '답하지 않은 문의' 수(FEAT-14): 답변이 필요한 대화 수.

    AI 답변 확인 요청만 열린 대화는 ai_check_request_count로 따로 센다(DEV-296).
    """
    return sum(1 for s in _producer_thread_states(db, farm_id).values() if s.open_question)


def ai_check_request_count(db: Session, farm_id: str) -> int:
    """현황의 'AI 답변 확인 요청' 수(DEV-296): 농가 전체의 열린 확인 요청 수."""
    return (
        db.scalar(
            select(func.count())
            .select_from(Escalation)
            .join(Thread, Thread.id == Escalation.thread_id)
            .where(
                Thread.farm_id == farm_id,
                Escalation.status == "OPEN",
                Escalation.reported_message_id.is_not(None),
            )
        )
        or 0
    )


# ---------------- 비공개 사진 (contracts-1.2 6장) ----------------


def _attachment_view(a: PrivateAttachment) -> AttachmentView:
    return AttachmentView(attachment_id=a.id, mime_type=a.mime_type, size=a.size)


def _check_resource(db: Session, user, order_id: str | None, thread_id: str | None) -> None:
    """주문 또는 대화 하나. 본인 결제 주문·자기 대화, 생산자는 자기 농가의 것만."""
    from app.farms import service as farms
    from app.orders import service as orders

    if bool(order_id) == bool(thread_id):
        raise invalid({"file": "주문 또는 대화를 하나 지정해 주세요"})
    if order_id:
        order = orders.get_any_order(db, order_id)
        if order is None or order.paid_at is None:
            raise not_found("결제한 본인 주문만 문의할 수 있어요.")
        if user.role == "CONSUMER":
            ok = order.consumer_id == user.id
        else:
            own = farms.get_farm_of_producer(db, user.id)
            ok = own is not None and orders.order_belongs_to_farm(db, order, own.id)
        if not ok:
            raise not_found("결제한 본인 주문만 문의할 수 있어요.")
        return
    thread = db.get(Thread, thread_id)
    if thread is None:
        raise not_found("찾을 수 없는 대화예요.")
    from app.messaging.support import SUPPORT_STATUSES, is_support

    if is_support(thread):
        # farmclub 방은 그 농가 생산자만, 정지·반려 상태에서도 쓴다(DEV-209, AC-34-9)
        own = farms.get_farm_of_producer(db, user.id) if user.role == "PRODUCER" else None
        if own is None or own.id != thread.farm_id or own.approval_status not in SUPPORT_STATUSES:
            raise not_found("찾을 수 없는 대화예요.")
        return
    if farms.public_farm(db, thread.farm_id, user) is None:
        raise not_found("찾을 수 없는 대화예요.")
    if user.role == "CONSUMER":
        if thread.consumer_id != user.id:
            raise not_found("찾을 수 없는 대화예요.")
        following = farms.is_following(db, user.id, thread.farm_id)
        if not following and not _has_inquiries(db, thread.id):
            raise not_found("찾을 수 없는 대화예요.")
    else:
        own = farms.get_farm_of_producer(db, user.id)
        if own is None or own.id != thread.farm_id:
            raise not_found("찾을 수 없는 대화예요.")


def upload_attachment(
    db: Session,
    user,
    data: bytes,
    declared: str | None,
    order_id: str | None,
    thread_id: str | None,
    room_farm_id: str | None = None,
) -> AttachmentView:
    """업로드한 사람만 보는 임시 파일. 실제 형식 확인·EXIF 제거, 24시간 지난 미연결 파일 정리."""
    if user.role not in ("CONSUMER", "PRODUCER"):
        raise forbidden()
    if room_farm_id is not None:
        # 소식방 비공개 답장 사진(DEV-467): 답장을 보낼 수 있는 소비자(팔로워)만
        if order_id or thread_id:
            raise invalid({"file": "주문 또는 대화를 하나 지정해 주세요"})
        if user.role != "CONSUMER":
            raise forbidden("소비자 답장에만 사진을 붙일 수 있어요.")
        from app.accounts import service as accounts

        if accounts.needs_onboarding(db, user):
            raise forbidden("가입을 마치면 쓸 수 있어요.", reason="ONBOARDING_REQUIRED")
        farm, can_reply = _room_access(db, user, room_farm_id)
        if not can_reply:
            raise forbidden("팔로우한 뒤 답장할 수 있어요.")
        thread_id = _ROOM_SCOPE + farm.id
    else:
        _check_resource(db, user, order_id, thread_id)
    mime, cleaned = images.sanitize(data, declared)
    db.execute(
        delete(PrivateAttachment).where(
            PrivateAttachment.bound.is_(False),
            PrivateAttachment.created_at < now() - ATTACHMENT_TTL,
        )
    )
    row = PrivateAttachment(
        id=new_id("att"),
        uploader_id=user.id,
        order_id=order_id,
        thread_id=thread_id,
        mime_type=mime,
        size=len(cleaned),
        data=cleaned,
        bound=False,
        created_at=now(),
    )
    db.add(row)
    db.flush()
    return _attachment_view(row)


def _may_see_room_reply(db: Session, user, reply_id: str) -> bool:
    from app.farms import service as farms

    reply = db.get(RoomReply, reply_id)
    if reply is None:
        return False
    if user.role == "CONSUMER":
        # 소식방이 열리는 농가에서만(R-29, DEV-472). 정지·테스트 농가는 소식방이 404라 사진도 404
        if reply.consumer_id != user.id:
            return False
        return farms.public_farm(db, reply.farm_id, user) is not None
    if user.role == "PRODUCER":
        own = farms.get_farm_of_producer(db, user.id)
        return own is not None and own.id == reply.farm_id
    return False


def read_attachment(db: Session, user, attachment_id: str) -> PrivateAttachment:
    """묶인 파일은 그 주문·대화 참여자, 임시 파일은 업로더만. 아니면 404."""
    a = db.get(PrivateAttachment, attachment_id)
    if a is None:
        raise not_found("찾을 수 없는 사진이에요.")
    if not a.bound:
        if a.uploader_id != user.id or now() - a.created_at > ATTACHMENT_TTL:
            raise not_found("찾을 수 없는 사진이에요.")
        return a
    if a.order_id is None and (a.thread_id or "").startswith(_ROOM_REPLY_SCOPE):
        # 소식방 답장 사진: 답장 쓴 소비자와 그 농가 생산자만(M-19, DEV-467)
        if not _may_see_room_reply(db, user, a.thread_id.removeprefix(_ROOM_REPLY_SCOPE)):
            raise not_found("찾을 수 없는 사진이에요.")
        return a
    try:
        _check_resource(db, user, a.order_id, None if a.order_id else a.thread_id)
    except ApiError as exc:
        raise not_found("찾을 수 없는 사진이에요.") from exc
    return a


# ---------------- 주문 문제 문의 (FEAT-33, M-21) ----------------


def _thread_inquiries(db: Session, thread_id: str) -> list[OrderInquiry]:
    return list(
        db.scalars(
            select(OrderInquiry)
            .where(OrderInquiry.thread_id == thread_id)
            .order_by(OrderInquiry.created_at, OrderInquiry.id)
        )
    )


def inquiry_view(db: Session, i: OrderInquiry) -> InquiryView:
    """첨부는 메타데이터만 돌려준다. 바이트는 GET /api/messaging/attachments/{id}."""
    attachments = []
    if i.attachment_ids:
        rows = {
            a.id: a
            for a in db.scalars(
                select(PrivateAttachment).where(PrivateAttachment.id.in_(i.attachment_ids))
            )
        }
        attachments = [_attachment_view(rows[a]) for a in i.attachment_ids if a in rows]
    return InquiryView(
        inquiry_id=i.id,
        order_id=i.order_id,
        thread_id=i.thread_id,
        type=i.type,
        text=i.text,
        attachments=attachments,
        status=i.status,
        version=i.version,
        created_at=i.created_at,
        resolved_at=i.resolved_at,
    )


def create_inquiry(db: Session, consumer, order_id: str, body: InquiryInput) -> InquiryCreated:
    """본인 결제 주문에서 접수(AC-33-1). 그 농가 대화에 주문 문맥과 함께 넣고 HUMAN으로."""
    from app.farms import service as farms
    from app.orders import service as orders

    order = orders.get_paid_order_of(db, consumer.id, order_id)
    if order is None:
        raise not_found("결제한 본인 주문만 문의할 수 있어요.")
    text = body.text.strip()
    if not text or len(text) > 1000:
        raise invalid({"text": "유형을 선택하고 설명을 1~1,000자로 적어 주세요"})
    farm_id = orders.order_farm_id(db, order)
    if farms.public_farm(db, farm_id, consumer) is None:
        raise not_found("지금은 이 농가에 문의할 수 없어요.")
    ensure_thread(db, farm_id, consumer.id)
    thread = get_thread(db, farm_id, consumer.id, lock=True)
    attachments = bind_attachments(db, consumer.id, body.attachment_ids, thread, order.id)
    masked_text, was_masked = mask(text)
    created = now()
    inquiry_id = new_id("inquiry")
    message = ThreadMessage(
        id=new_id("m"),
        thread_id=thread.id,
        sender_type="CONSUMER",
        body=masked_text,
        photos=[],
        attachment_ids=[a.id for a in attachments],
        order_id=order.id,
        inquiry_id=inquiry_id,
        source_refs=[],
        masked=was_masked,
        needs_human=True,
        created_at=created,
    )
    db.add(message)
    db.flush()
    inquiry = OrderInquiry(
        id=inquiry_id,
        order_id=order.id,
        thread_id=thread.id,
        message_id=message.id,
        type=body.type,
        text=masked_text,
        attachment_ids=[a.id for a in attachments],
        status="OPEN",
        version=1,
        created_at=created,
    )
    db.add(inquiry)
    # AI는 접수 안내만 할 수 있고 사진·책임을 판단하지 않는다 → 직접 응대(M-21)
    _set_mode(thread, "HUMAN")
    db.flush()
    return InquiryCreated(
        inquiry=inquiry_view(db, inquiry), message=_message_view(message), thread_id=thread.id
    )


def list_inquiries(db: Session, user, order_id: str, cursor: str | None, limit: int) -> Paged:
    """본인 소비자 또는 그 농가 생산자만(AC-33-2)."""
    _check_resource(db, user, order_id, None)
    rows = list(
        db.scalars(
            select(OrderInquiry)
            .where(OrderInquiry.order_id == order_id)
            .order_by(OrderInquiry.created_at, OrderInquiry.id)
        )
    )
    return _offset_page([inquiry_view(db, i) for i in rows], cursor, limit)


def set_inquiry_status(
    db: Session, farm, inquiry_id: str, status: str, version: int
) -> InquiryView:
    """해결·재열기. 주문 상태·환불액은 바꾸지 않는다(AC-33-3)."""
    inquiry = db.scalar(select(OrderInquiry).where(OrderInquiry.id == inquiry_id).with_for_update())
    thread = db.get(Thread, inquiry.thread_id) if inquiry else None
    if inquiry is None or thread is None or thread.farm_id != farm.id:
        raise not_found("찾을 수 없는 문의예요.")
    if inquiry.version != version:
        raise conflict(
            "STALE_VERSION", "최신 문의 상태를 다시 불러와 주세요.", version=inquiry.version
        )
    if inquiry.status != status:
        inquiry.status = status
        inquiry.version += 1
        inquiry.resolved_at = now() if status == "RESOLVED" else None
    db.flush()
    return inquiry_view(db, inquiry)


def _require_message_editor(db: Session, user) -> None:
    from app.accounts import service as accounts

    if user.role == "CONSUMER" and accounts.needs_onboarding(db, user):
        raise forbidden("가입을 마치면 쓸 수 있어요.", reason="ONBOARDING_REQUIRED")
    if user.role == "PRODUCER" and accounts.consent_required(db, user):
        raise forbidden("약관에 동의하면 쓸 수 있어요.", reason="CONSENT_REQUIRED")


def _edit_text(row, body, limit: int, has_photos: bool = False):
    if row.edit_version != body.version:
        raise conflict("STALE_VERSION", "다른 곳에서 수정됐어요. 닫고 다시 열어 주세요.")
    if getattr(row, "emoticon_id", None):
        raise invalid({"text": "이모티콘 메시지는 수정할 수 없어요."})
    value = body.text.strip()
    has_media = bool(
        has_photos
        or getattr(row, "photos", [])
        or getattr(row, "videos", [])
        or getattr(row, "attachment_ids", [])
    )
    if (not value and not has_media) or len(value) > limit:
        raise invalid({"text": f"본문을 {limit}자 이내로 적어 주세요."})
    value, was_masked = mask(value)
    if isinstance(row, Broadcast) and row.reply_to is not None:
        value = _broadcast_reply_text(value)
    if value != row.body:
        row.body = value
        if isinstance(row, ThreadMessage):
            row.masked = was_masked
        row.edited_at = now()
        row.edit_version += 1


def edit_chat_message(db: Session, user, message_id: str, body) -> ChatMessage:
    _require_message_editor(db, user)
    message = db.get(ThreadMessage, message_id)
    if message is None:
        raise not_found("메시지를 찾을 수 없어요.")
    thread = db.scalar(select(Thread).where(Thread.id == message.thread_id).with_for_update())
    if user.role == "CONSUMER":
        if thread.consumer_id != user.id or message.sender_type != "CONSUMER":
            raise not_found("본인이 보낸 메시지만 수정할 수 있어요.")
        _consumer_thread(db, user.id, thread.farm_id)
    elif user.role == "PRODUCER":
        from app.farms import service as farms

        farm = farms.get_farm_of_producer(db, user.id)
        if (
            farm is None
            or farm.approval_status != "APPROVED"
            or farm.id != thread.farm_id
            or message.sender_type != "PRODUCER"
        ):
            raise not_found("본인이 보낸 메시지만 수정할 수 있어요.")
    else:
        raise not_found("수정할 수 없는 메시지예요.")
    db.refresh(message, with_for_update=True)
    previous = message.edit_version
    _edit_text(message, body, 1000)
    if previous != message.edit_version:
        thread.version += 1  # invalidate an AI answer generated from stale question text
    db.flush()
    return _message_views(db, [message])[0]


def edit_room_message(db: Session, user, farm_id: str, message_id: str, body) -> NewsRoomMessage:
    _require_message_editor(db, user)
    farm, _ = _room_access(db, user, farm_id)
    if user.role == "PRODUCER":
        row = db.scalar(select(Broadcast).where(Broadcast.id == message_id).with_for_update())
        if (
            row is None
            or row.farm_id != farm.id
            or farm.producer_id != user.id
            or row.deleted_at is not None
        ):
            raise not_found("본인이 보낸 소식만 수정할 수 있어요.")
    elif user.role == "CONSUMER":
        row = db.scalar(select(RoomReply).where(RoomReply.id == message_id).with_for_update())
        if row is None or row.farm_id != farm.id or row.consumer_id != user.id:
            raise not_found("본인이 보낸 답장만 수정할 수 있어요.")
    else:
        raise not_found("수정할 수 없는 메시지예요.")
    # 사진 답장은 글을 비워도 된다(AC-15-13). 답장 사진은 칸이 아니라 비공개 사진 키로 찾는다
    photos = isinstance(row, RoomReply) and bool(_room_reply_photos(db, [row.id]))
    _edit_text(row, body, 2000 if user.role == "PRODUCER" else 1000, photos)
    db.flush()
    return _room_messages(db, user, farm, [row])[0]
