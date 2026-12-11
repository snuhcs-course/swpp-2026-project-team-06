"""운영자 소식 숨기기·다시 보이기와 농가별 관리자 소식 목록(DEV-602, FEAT-23 AC-23-31~34).

관리자 웹 농가 상세의 '소식' 절(DEV-600 보드 4·5D)이 쓴다.
- 숨김 상태와 지금 사유는 소식 행(`broadcasts.operator_hidden_*`)에 둔다. 소비자 조회는 이 칸으로
  거르고, 관리자 목록·생산자 소식방은 이 칸을 그대로 읽는다. 지난 숨기기·다시 보이기의 사유는
  감사 원 요청 본문에 남고 농가 이력(`/history`)만 읽는다(`farm_status._broadcast_history`).
- 농가가 지운 소식은 목록에 보이지만 바꿀 수 없다(복구 API 없음, 대표 결정 Q5 ⓐ).
- 소비자 답장은 수만 준다. 답장 본문·이름·전화·주소와 인용한 답장 스냅샷은 내려 주지 않는다(N-05).
"""

from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header
from pydantic import Field, StrictBool, StrictInt, field_validator
from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.orm import Session

from app.admin.service import run_manager_action
from app.core.clock import now
from app.core.db import get_db
from app.core.errors import conflict, invalid, not_found
from app.core.pagination import decode_cursor, encode_cursor, page_limit
from app.core.schemas import CamelModel
from app.core.security import Admin
from app.farms.models import Farm
from app.messaging.models import Broadcast, RoomReply

router = APIRouter(prefix="/admin", tags=["admin"])
Db = Annotated[Session, Depends(get_db)]
Limit = Annotated[int, Depends(page_limit)]
IdempotencyKey = Annotated[str | None, Header(alias="Idempotency-Key")]

BroadcastStatus = Literal["VISIBLE", "OPERATOR_HIDDEN", "FARM_DELETED"]


class BroadcastVisibilityInput(CamelModel):
    is_hidden: StrictBool
    # 운영자가 본 소식 본문의 버전(`editVersion`, 0부터). 그 사이 농가가 고쳤으면 409
    version: StrictInt = Field(ge=0)
    reason: str = Field(min_length=1, max_length=500)

    @field_validator("reason")
    @classmethod
    def meaningful_reason(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("변경 사유를 적어 주세요.")
        return value.strip()


class BroadcastVisibilityView(CamelModel):
    broadcast_id: str
    farm_id: str
    is_hidden: bool
    version: int
    hidden_at: datetime | None
    hidden_by: str | None
    hidden_reason: str | None


class AdminBroadcast(CamelModel):
    broadcast_id: str
    created_at: datetime
    edited_at: datetime | None
    # 농가가 쓴 소식 본문(저장할 때 연락처를 가림, M-16). 소비자 답장 본문은 아니다
    body: str
    emoticon_id: str | None
    visibility: Literal["PUBLIC", "FOLLOWERS"]
    photo_count: int
    video_count: int
    reaction_count: int
    # 이 소식에 연결된 소비자 답장 수. 답장 본문·보낸 사람은 주지 않는다(N-05)
    reply_count: int
    # 소비자 답장을 인용해 '모두에게 답장'한 소식인지. 인용한 답장 글은 주지 않는다(N-05)
    quotes_reply: bool
    # 숨기기·다시 보이기에 보낼 버전(본문 수정 버전)
    version: int
    status: BroadcastStatus
    hidden_at: datetime | None
    hidden_by: str | None
    hidden_reason: str | None
    deleted_at: datetime | None


class AdminBroadcastCounts(CamelModel):
    all: int
    visible: int
    hidden: int
    deleted: int


class AdminBroadcastPage(CamelModel):
    farm_id: str
    counts: AdminBroadcastCounts
    items: list[AdminBroadcast]
    next_cursor: str | None


def _view(b: Broadcast) -> BroadcastVisibilityView:
    return BroadcastVisibilityView(
        broadcast_id=b.id,
        farm_id=b.farm_id,
        is_hidden=b.operator_hidden_at is not None,
        version=b.edit_version,
        hidden_at=b.operator_hidden_at,
        hidden_by=b.operator_hidden_by,
        hidden_reason=b.operator_hidden_reason,
    )


def set_visibility(
    db: Session, admin_id: str, broadcast_id: str, body: BroadcastVisibilityInput, key: str | None
) -> BroadcastVisibilityView:
    def run(_: str) -> BroadcastVisibilityView:
        b = db.scalar(
            select(Broadcast)
            .where(Broadcast.id == broadcast_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if b is None:
            raise not_found("소식을 찾을 수 없어요.")
        if b.deleted_at is not None:
            raise conflict("BROADCAST_DELETED", "농가가 지운 소식은 보기만 할 수 있어요.")
        if b.edit_version != body.version:
            raise conflict("VERSION_MISMATCH", "소식이 수정됐어요. 새로고침 후 다시 확인해 주세요.")
        hidden = b.operator_hidden_at is not None
        if body.is_hidden and not hidden:
            b.operator_hidden_at = now()
            b.operator_hidden_by = admin_id
            b.operator_hidden_reason = body.reason
        elif not body.is_hidden and hidden:
            b.operator_hidden_at = None
            b.operator_hidden_by = None
            b.operator_hidden_reason = None
        db.flush()
        return _view(b)

    return run_manager_action(
        db,
        actor_id=admin_id,
        action="broadcast.hide" if body.is_hidden else "broadcast.restore",
        target_type="broadcast",
        target_id=broadcast_id,
        scope=f"broadcast-visibility:{broadcast_id}",
        key=key,
        body=body.model_dump(by_alias=True),
        run=run,
    )


@router.post("/broadcasts/{broadcast_id}/visibility", response_model=BroadcastVisibilityView)
def broadcast_visibility(
    db: Db,
    admin: Admin,
    broadcast_id: str,
    body: BroadcastVisibilityInput,
    key: IdempotencyKey = None,
):
    """소식 숨기기·다시 보이기(AC-23-31·32). 사유·Idempotency-Key 필수, 감사 broadcast.hide·restore.

    없는 소식 404, 농가가 지운 소식 409 BROADCAST_DELETED, 버전이 다르면 409 VERSION_MISMATCH.
    """
    return set_visibility(db, admin.id, broadcast_id, body, key)


def status_of(b: Broadcast) -> BroadcastStatus:
    if b.deleted_at is not None:
        return "FARM_DELETED"
    if b.operator_hidden_at is not None:
        return "OPERATOR_HIDDEN"
    return "VISIBLE"


def _counts(db: Session, farm_id: str) -> AdminBroadcastCounts:
    deleted = Broadcast.deleted_at.is_not(None)
    hidden = and_(Broadcast.deleted_at.is_(None), Broadcast.operator_hidden_at.is_not(None))
    total, n_deleted, n_hidden = db.execute(
        select(
            func.count(),
            func.coalesce(func.sum(case((deleted, 1), else_=0)), 0),
            func.coalesce(func.sum(case((hidden, 1), else_=0)), 0),
        ).where(Broadcast.farm_id == farm_id)
    ).one()
    return AdminBroadcastCounts(
        all=total, visible=total - n_deleted - n_hidden, hidden=n_hidden, deleted=n_deleted
    )


@router.get("/farms/{farm_id}/broadcasts", response_model=AdminBroadcastPage)
def farm_broadcasts(db: Db, _: Admin, farm_id: str, limit: Limit, cursor: str | None = None):
    """농가의 모든 소식(AC-23-33), 올린 순 최신부터. 농가가 지운 소식도 보이고 바꿀 수 없다."""
    from app.messaging.service import _VIDEO

    if db.get(Farm, farm_id) is None:
        raise not_found("농가를 찾을 수 없어요.")
    query = select(Broadcast).where(Broadcast.farm_id == farm_id)
    after = decode_cursor(cursor)
    if after:
        try:
            at, bid = datetime.fromisoformat(after[0]), str(after[1])
        except (IndexError, TypeError, ValueError) as exc:
            raise invalid({"cursor": "잘못된 cursor예요"}) from exc
        query = query.where(
            or_(Broadcast.created_at < at, and_(Broadcast.created_at == at, Broadcast.id < bid))
        )
    rows = list(
        db.scalars(
            query.order_by(Broadcast.created_at.desc(), Broadcast.id.desc()).limit(limit + 1)
        )
    )
    next_cursor = None
    if len(rows) > limit:
        rows = rows[:limit]
        next_cursor = encode_cursor([rows[-1].created_at.isoformat(), rows[-1].id])
    replies: dict[str, int] = {}
    if rows:
        replies = dict(
            db.execute(
                select(RoomReply.broadcast_id, func.count(RoomReply.id))
                .where(RoomReply.broadcast_id.in_([b.id for b in rows]))
                .group_by(RoomReply.broadcast_id)
            ).all()
        )
    items = []
    for b in rows:
        photos = b.photos or []
        videos = [*(b.videos or []), *(p for p in photos if _VIDEO.search(p))]
        items.append(
            AdminBroadcast(
                broadcast_id=b.id,
                created_at=b.created_at,
                edited_at=b.edited_at,
                body=b.body,
                emoticon_id=b.emoticon_id,
                visibility=b.visibility,
                photo_count=len([p for p in photos if not _VIDEO.search(p)]),
                video_count=len(videos),
                reaction_count=b.reaction_count,
                reply_count=replies.get(b.id, 0),
                quotes_reply=b.reply_to is not None,
                version=b.edit_version,
                status=status_of(b),
                hidden_at=b.operator_hidden_at,
                hidden_by=b.operator_hidden_by,
                hidden_reason=b.operator_hidden_reason,
                deleted_at=b.deleted_at,
            )
        )
    return AdminBroadcastPage(
        farm_id=farm_id, counts=_counts(db, farm_id), items=items, next_cursor=next_cursor
    )
