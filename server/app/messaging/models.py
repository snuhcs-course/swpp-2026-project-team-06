"""messaging 모듈 모델: 소식·좋아요, 소식방 답장, 1:1 대화, 전달 질문 (contracts-1.2 4장)."""

from datetime import datetime

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Broadcast(Base):
    """화면 이름은 '소식'. visibility는 PUBLIC · FOLLOWERS(M-14)."""

    __tablename__ = "broadcasts"

    emoticon_id: Mapped[str | None] = mapped_column(String(64), nullable=True)

    reply_to: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    # 인용한 소비자 답장 id(DEV-297). 서버 전용: 응답·소비자에게 내보내지 않고
    # 팬 답장 시트의 '모두에게 답장함'에만 쓴다. 익명 스냅샷은 reply_to 그대로.
    # room_replies.broadcast_id와 서로 가리키는 FK 고리를 만들지 않으려고 FK 없이 둔다
    quoted_reply_id: Mapped[str | None] = mapped_column(String(64), index=True)

    edited_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    edit_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    farm_id: Mapped[str] = mapped_column(ForeignKey("farms.id"), index=True)
    body: Mapped[str] = mapped_column(Text, default="")
    photos: Mapped[list[str]] = mapped_column(JSON, default=list)
    videos: Mapped[list[str]] = mapped_column(JSON, default=list, server_default=text("'[]'"))
    visibility: Mapped[str] = mapped_column(String(16))
    # 좋아요 수. 좋아요 켬·끔 때 같은 트랜잭션에서 바꾼다.
    reaction_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    # 생산자가 지운 시각(M-23, DEV-210). 소프트 삭제: 행은 남고 소비자·생산자 조회에서 빠진다.
    # 운영자는 관리자 소식 목록에서 보기만 한다(복구 없음, DEV-602)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # 운영자가 숨긴 시각·운영자·사유(DEV-602, AC-23-31). 숨기면 소비자 쪽 모든 조회에서 빠지고
    # 소유 생산자에게는 남는다. 다시 보이면 셋 다 비운다. 지난 사유는 운영자 감사 기록에 남는다
    operator_hidden_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    operator_hidden_by: Mapped[str | None] = mapped_column(String(64))
    operator_hidden_reason: Mapped[str | None] = mapped_column(Text)


class Reaction(Base):
    """좋아요. 한 사람이 한 소식에 한 번(FEAT-15)."""

    __tablename__ = "reactions"

    broadcast_id: Mapped[str] = mapped_column(ForeignKey("broadcasts.id"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class RoomReply(Base):
    """소식방의 소비자 비공개 답장. 본인과 그 농가만 본다(M-19). AI는 답하지 않는다."""

    __tablename__ = "room_replies"

    emoticon_id: Mapped[str | None] = mapped_column(String(64), nullable=True)

    edited_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    edit_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    farm_id: Mapped[str] = mapped_column(ForeignKey("farms.id"), index=True)
    consumer_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    # 답한 소식(DEV-297): 보낸 순간 그 농가의 가장 최근 지우지 않은 소식. 없으면 None. 바꾸지 않는다
    broadcast_id: Mapped[str | None] = mapped_column(ForeignKey("broadcasts.id"), index=True)
    # 생산자가 읽은 시각(DEV-297). None이면 팬 답장 시트에서 '안 읽음'
    producer_read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class RoomRead(Base):
    """소비자의 소식방 읽음 위치(DEV-297). (농가, 소비자)당 하나이고 앞으로만 옮긴다.

    소식 하나의 읽음 수 = 이 위치가 그 소식의 (작성 시각, id) 이상인 행 수.
    """

    __tablename__ = "room_reads"

    farm_id: Mapped[str] = mapped_column(ForeignKey("farms.id"), primary_key=True)
    consumer_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    last_read_broadcast_id: Mapped[str] = mapped_column(ForeignKey("broadcasts.id"))
    # 마지막으로 읽은 소식의 작성 시각(비교용 사본)
    last_read_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Thread(Base):
    """1:1 대화. (농가, 소비자)당 하나. version은 AI 모드가 실제로 바뀔 때만 올린다."""

    __tablename__ = "threads"
    __table_args__ = (UniqueConstraint("farm_id", "consumer_id"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    farm_id: Mapped[str] = mapped_column(ForeignKey("farms.id"), index=True)
    consumer_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    human_reply_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # AUTO · HUMAN
    ai_mode: Mapped[str] = mapped_column(String(8), default="AUTO")
    version: Mapped[int] = mapped_column(Integer, default=1)
    consumer_last_read_message_id: Mapped[str | None] = mapped_column(String(64))
    producer_last_read_message_id: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class ThreadOrderContext(Base):
    """Explicit order entry without submitting an inquiry (M-04): a consumer's paid-order entry
    (source CONSUMER), or a producer's '채팅하기' from an awaiting-deposit order (source PRODUCER,
    DEV-342: visibility only, not a linked order)."""

    __tablename__ = "thread_order_contexts"

    thread_id: Mapped[str] = mapped_column(
        ForeignKey("threads.id", ondelete="CASCADE"), primary_key=True
    )
    order_id: Mapped[str] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # CONSUMER: 소비자 결제 주문 진입(연결 주문). PRODUCER: 생산자 ‘채팅하기’(보기만, DEV-342)
    source: Mapped[str] = mapped_column(String(16), default="CONSUMER", server_default="CONSUMER")


class ThreadMessage(Base):
    """1:1 대화의 메시지. senderType은 CONSUMER · PRODUCER · AI(M-08).

    farmclub 문의 대화방(DEV-111)의 운영팀 메시지는 OPERATOR다(M-22).
    """

    __tablename__ = "thread_messages"
    # 대화마다 최근 메시지(seq 큰 순) 조회용(DEV-581): 소비자 목록 마지막 메시지(LIMIT 1),
    # 생산자 목록 DISTINCT ON, 안 읽음 수(seq >), 메시지 페이지(seq <)
    __table_args__ = (Index("ix_thread_messages_thread_id_seq", "thread_id", "seq"),)

    emoticon_id: Mapped[str | None] = mapped_column(String(64), nullable=True)

    edited_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    edit_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    reply_to_message_id: Mapped[str | None] = mapped_column(ForeignKey("thread_messages.id"))
    reply_to: Mapped[dict | None] = mapped_column(JSON)
    # 같은 시각에 저장된 질문과 AI 답의 순서를 지키는 일련번호
    seq: Mapped[int] = mapped_column(BigInteger, Identity(), unique=True)
    thread_id: Mapped[str] = mapped_column(ForeignKey("threads.id"), index=True)
    sender_type: Mapped[str] = mapped_column(String(16))
    body: Mapped[str] = mapped_column(Text, default="")
    photos: Mapped[list[str]] = mapped_column(JSON, default=list)
    attachment_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    order_id: Mapped[str | None] = mapped_column(String(64))
    inquiry_id: Mapped[str | None] = mapped_column(String(64))
    source_summary: Mapped[str | None] = mapped_column(Text)
    source_refs: Mapped[list[str]] = mapped_column(JSON, default=list)
    settings_version: Mapped[int | None] = mapped_column(Integer)
    handoff_status: Mapped[str | None] = mapped_column(String(16))
    masked: Mapped[bool] = mapped_column(Boolean, default=False)
    # 받을 때 HUMAN 또는 농가 AI OFF였으면 직접 응대 대상(contracts-1.2 4장)
    needs_human: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class Escalation(Base):
    """AI가 답하지 않고 농가에 넘긴 질문(전달, M-06·M-07)."""

    __tablename__ = "escalations"
    __table_args__ = (UniqueConstraint("reported_message_id"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    thread_id: Mapped[str] = mapped_column(ForeignKey("threads.id"), index=True)
    thread_message_id: Mapped[str | None] = mapped_column(ForeignKey("thread_messages.id"))
    # AI answer reported by the consumer; one escalation per reported answer.
    reported_message_id: Mapped[str | None] = mapped_column(ForeignKey("thread_messages.id"))
    context: Mapped[str | None] = mapped_column(String(200))
    question: Mapped[str] = mapped_column(Text)
    reason: Mapped[str] = mapped_column(String(200))
    # OPEN · ANSWERED
    status: Mapped[str] = mapped_column(String(16), default="OPEN")
    answer: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # 확인 요청(reported_message_id)을 닫은 방법(DEV-296). CONFIRMED = 농가가 '답이 맞아요',
    # CORRECTED = 농가가 그 AI 답변을 인용해 바로잡음. 전달 질문·옛 행은 null
    resolution: Mapped[str | None] = mapped_column(String(16))
    # 닫은 사람(농가 주인). answered_at이 닫은 시각
    resolved_by: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", name="fk_escalations_resolved_by_users")
    )


class PrivateAttachment(Base):
    """주문 문의·1:1 대화의 비공개 사진(contracts-1.2 6장). 공개 소식 미디어와 분리한다.

    I1은 바이트를 DB에 둔다. 업로더만 보는 임시 파일은 접수·전송에 성공하면 자원에 묶인다.
    """

    __tablename__ = "private_attachments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    uploader_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    order_id: Mapped[str | None] = mapped_column(String(64))
    thread_id: Mapped[str | None] = mapped_column(String(64))
    mime_type: Mapped[str] = mapped_column(String(32))
    size: Mapped[int] = mapped_column(Integer)
    data: Mapped[bytes] = mapped_column(LargeBinary)
    bound: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class OrderInquiry(Base):
    """주문 문제 문의(FEAT-33). RESOLVED는 대화 처리 표시일 뿐 환불·보상 승인이 아니다(M-21)."""

    __tablename__ = "order_inquiries"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), index=True)
    thread_id: Mapped[str] = mapped_column(ForeignKey("threads.id"), index=True)
    message_id: Mapped[str] = mapped_column(ForeignKey("thread_messages.id"))
    # DAMAGE · CONDITION · TASTE · OTHER
    type: Mapped[str] = mapped_column(String(16))
    text: Mapped[str] = mapped_column(Text)
    attachment_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    # OPEN · RESOLVED
    status: Mapped[str] = mapped_column(String(16), default="OPEN")
    version: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class SupportThread(Base):
    """소비자 farmclub 문의 대화방(DEV-150, FEAT-34, M-22). 사용자당 하나.

    소비자 1:1(Thread)은 농가가 필수라 따로 둔다. 생산자 방은 Thread(상대 u-farmclub)에 있다.
    """

    __tablename__ = "support_threads"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), unique=True)
    user_last_read_message_id: Mapped[str | None] = mapped_column(String(64))
    operator_last_read_message_id: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class SupportMessage(Base):
    """소비자 문의 대화방의 메시지. senderType은 CONSUMER · OPERATOR(운영팀, AI 아님)."""

    __tablename__ = "support_messages"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    seq: Mapped[int] = mapped_column(BigInteger, Identity(), unique=True)
    thread_id: Mapped[str] = mapped_column(ForeignKey("support_threads.id"), index=True)
    sender_type: Mapped[str] = mapped_column(String(16))
    body: Mapped[str] = mapped_column(Text, default="")
    masked: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
