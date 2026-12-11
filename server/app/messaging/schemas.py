"""messaging 모듈 Pydantic 입출력 스키마 (screens.md 7.2 messaging, contracts-1.2 4장)."""

from datetime import datetime
from typing import Literal

from pydantic import Field

from app.core.detail import MediaUri
from app.core.schemas import CamelModel
from app.messaging.emoticons import EmoticonId

# OPERATOR는 farmclub 문의 대화방의 운영팀 메시지(DEV-111, M-22)
SenderType = Literal["CONSUMER", "PRODUCER", "AI", "OPERATOR"]


class NewsItem(CamelModel):
    emoticon_id: EmoticonId | None = None
    reply_to: dict | None = None
    edited_at: datetime | None = None
    edit_version: int = 0
    broadcast_id: str
    farm_id: str
    farm_name: str
    farm_photo: str | None
    created_at: datetime
    body: str
    photos: list[str]
    visibility: Literal["PUBLIC", "FOLLOWERS"]
    reaction_count: int
    my_reaction: bool


class NewsInput(CamelModel):
    emoticon_id: EmoticonId | None = None
    body: str = ""
    photos: list[MediaUri] = Field(default_factory=list)
    videos: list[MediaUri] = Field(default_factory=list)
    visibility: Literal["PUBLIC", "FOLLOWERS"] = "FOLLOWERS"


class NewsPosted(CamelModel):
    broadcast_id: str
    created_at: datetime
    recipient_count: int


class ReactionState(CamelModel):
    reaction_count: int
    my_reaction: bool


class NewsRoomSummary(CamelModel):
    can_reply: bool
    farm_id: str
    farm_name: str
    farm_photo: str | None
    last_message: str | None
    last_at: datetime | None


class NewsRoomMessage(CamelModel):
    emoticon_id: EmoticonId | None = None
    reply_to: dict | None = None
    edited_at: datetime | None = None
    edit_version: int = 0
    message_id: str
    farm_id: str
    sender_id: str
    sender_name: str
    sender_role: Literal["CONSUMER", "PRODUCER"]
    body: str
    photos: list[str]
    videos: list[str]
    created_at: datetime
    broadcast_id: str | None
    reaction_count: int
    my_reaction: bool
    # 방송의 공개 범위(M-14). 소비자 답장은 None. 생산자 삭제 시트 안내에 쓴다(DEV-210)
    visibility: Literal["PUBLIC", "FOLLOWERS"] | None = None
    # 소유 생산자의 방송에만 숫자(DEV-297). 소비자·비로그인과 답장 행은 None
    read_count: int | None = None
    reply_count: int | None = None
    # 소비자 답장의 비공개 사진(DEV-467). 답장 쓴 소비자와 그 농가 생산자만 받는다. 방송은 빈 배열
    attachment_ids: list[str] = []
    # 운영자가 숨긴 방송(DEV-602, AC-23-34). 숨긴 방송은 소유 생산자에게만 오므로 소비자·비로그인과
    # 답장 행은 늘 False·None. 사유는 운영자가 적은 그대로(상품 operatorHidden·Reason과 같은 이름)
    operator_hidden: bool = False
    operator_hidden_reason: str | None = None


class NewsRoomPage(CamelModel):
    room: NewsRoomSummary
    items: list[NewsRoomMessage]
    next_cursor: str | None


class FanReplyBroadcast(CamelModel):
    """팬 답장 시트 머리의 소식 인용(DEV-297)."""

    broadcast_id: str
    body: str
    media_count: int
    created_at: datetime


class FanReply(CamelModel):
    emoticon_id: EmoticonId | None = None
    """소식 하나에 연결된 소비자 답장 한 줄(DEV-297). 이름은 생산자 방과 같은 가린 이름."""

    message_id: str
    consumer_id: str
    sender_name: str
    body: str
    created_at: datetime
    edit_version: int
    # 생산자가 아직 읽지 않음
    unread: bool
    # 그 농가에 결제된 주문이 있는 소비자
    reserved_customer: bool
    # 이 답장을 인용한 소식(모두에게 답장)이 있음
    quoted: bool
    # 비공개 사진(DEV-467)
    attachment_ids: list[str] = []


class FanReplyPage(CamelModel):
    broadcast: FanReplyBroadcast
    total: int
    unread_count: int
    # 이 소식의 가장 최근 답장(필터·페이지와 무관). 시트가 끝까지 불러오면 여기까지 읽음 처리
    last_reply_id: str | None
    items: list[FanReply]
    next_cursor: str | None


class RoomSendInput(CamelModel):
    emoticon_id: EmoticonId | None = None
    text: str = ""
    reply_to_message_id: str | None = None
    reply_to_version: int | None = Field(default=None, ge=0)
    # 소비자 답장이 답한 소식(DEV-467). 없으면 보낸 순간의 가장 최근 소식(AC-15-10)
    broadcast_id: str | None = None
    # 소비자 답장의 비공개 사진(DEV-467). 1:1 대화와 같은 업로드, 3장까지
    attachment_ids: list[str] = Field(default_factory=list)


class TextInput(CamelModel):
    text: str = ""


class ChatMessage(CamelModel):
    emoticon_id: EmoticonId | None = None
    edited_at: datetime | None = None
    edit_version: int = 0
    reply_to: dict | None = None
    reply_to_message_id: str | None = None
    sequence: int
    message_id: str
    sender_type: SenderType
    body: str
    photos: list[str]
    created_at: datetime
    attachment_ids: list[str]
    order_id: str | None
    inquiry_id: str | None
    source_refs: list[str]
    settings_version: int | None
    needs_human: bool
    source_summary: str | None
    handoff_status: Literal["FORWARDED"] | None
    masked: bool
    reported: bool = False
    # 자동 전달된 원래 소비자 질문의 미답변 요청. 기존 Escalation 상태로 계산한다.
    reply_requested: bool = False
    # 소비자 확인 요청 깃발(DEV-296). REQUESTED = 농가 확인 전, CONFIRMED = 농가가 '답이 맞아요',
    # CORRECTED = 농가가 이 답변을 인용해 바로잡음. 확인 요청이 없는 메시지는 null
    check_state: Literal["REQUESTED", "CONFIRMED", "CORRECTED"] | None = None


class ThreadView(CamelModel):
    human_reply_until: datetime | None = None
    server_now: datetime | None = None
    thread_id: str
    farm_id: str
    consumer_id: str
    ai_mode: Literal["AUTO", "HUMAN"]
    version: int
    consumer_last_read_message_id: str | None
    producer_last_read_message_id: str | None


class LinkedOrder(CamelModel):
    order_id: str
    product_name: str
    option_label: str
    quantity: int
    status: str


class EscalationView(CamelModel):
    escalation_id: str
    consumer_id: str
    consumer_name: str
    context: str | None
    question: str
    reason: str
    created_at: datetime
    status: Literal["OPEN", "ANSWERED"]
    answer: str | None
    reported_message_id: str | None = None
    # 확인 요청을 닫은 방법(DEV-296). 열려 있거나 전달 질문이면 null
    resolution: Literal["CONFIRMED", "CORRECTED"] | None = None
    thread: list[ChatMessage]


class AttachmentView(CamelModel):
    attachment_id: str
    mime_type: str
    size: int


class InquiryView(CamelModel):
    inquiry_id: str
    order_id: str
    thread_id: str
    type: Literal["DAMAGE", "CONDITION", "TASTE", "OTHER"]
    text: str
    attachments: list[AttachmentView]
    status: Literal["OPEN", "RESOLVED"]
    version: int
    created_at: datetime
    resolved_at: datetime | None


class InquiryInput(CamelModel):
    type: Literal["DAMAGE", "CONDITION", "TASTE", "OTHER"]
    text: str = ""
    attachment_ids: list[str] = Field(default_factory=list)


class InquiryCreated(CamelModel):
    inquiry: InquiryView
    message: "ChatMessage"
    thread_id: str


class InquiryStatusInput(CamelModel):
    status: Literal["OPEN", "RESOLVED"]
    version: int


class FarmReply(CamelModel):
    """소비자에게 보이는 응답 주체와 예상 답 시간(DEV-208, AC-13-9·13-10).

    mode는 방 AUTO + 농가 AI ON일 때만 AI. typical_reply_hours는 근거가 부족하면 None.
    """

    mode: Literal["AI", "FARM"]
    typical_reply_hours: int | None


class ChatPage(CamelModel):
    items: list[ChatMessage]
    next_cursor: str | None
    thread: ThreadView
    inquiries: list[InquiryView]
    orders: list[LinkedOrder]
    escalations: list[EscalationView] | None = None
    # 소비자 조회에만 채운다. 생산자 조회는 None(DEV-208)
    farm_reply: FarmReply | None = None
    # 생산자 조회에만 채운다. 목록과 같은 가림 이름(김○○), 문의 방은 'farmclub'.
    # 새로고침·직접 링크에도 머리 이름이 보이게 한다(DEV-232). 소비자 조회는 None
    consumer_name: str | None = None


class ChatSummary(CamelModel):
    farm_id: str
    farm_name: str
    farm_photo: str | None
    last_message: str
    last_sender_type: SenderType
    last_at: datetime | None
    unread_count: int
    # 그 방의 응답 주체(DEV-538). 대화 조회 farmReply.mode와 같은 규칙(AC-13-9):
    # 방 AUTO + 농가 AI ON일 때만 AI. farmclub 문의 행은 AI가 답하지 않아 FARM
    farm_reply_mode: Literal["AI", "FARM"] = "FARM"
    # farmclub 문의 대화방(DEV-150). farm_id는 u-farmclub(SUPPORT_USER_ID),
    # 대화는 /api/messaging/support로 연다
    is_support: bool = False


class ProducerChatSummary(CamelModel):
    thread_id: str
    consumer_id: str
    consumer_name: str
    last_message: str
    last_at: datetime | None
    unread_count: int
    needs_reply: bool
    # 이 대화의 열린 AI 답변 확인 요청 수(DEV-296). needsReply와 따로 센다
    ai_check_requests: int = 0
    ai_mode: Literal["AUTO", "HUMAN"]
    # farmclub 문의 대화방(DEV-111). 다른 대화와 같이 최근 순으로 섞이고, 로고로 구분한다
    is_support: bool = False


class ProducerChatsSummary(CamelModel):
    """생산자 탭 배지용 합계(DEV-577). `GET /producer/chats` 모든 페이지를 더한 값과 같다.

    배지 수 = unread_count + ai_check_requests.
    """

    unread_count: int
    ai_check_requests: int
    # needsReply가 true인 대화 수
    needs_reply_count: int


class StartChatInput(CamelModel):
    farm_id: str
    order_id: str | None = None


class StartChatResult(CamelModel):
    farm_id: str
    auto_followed: bool


class ProducerStartInput(CamelModel):
    """기존 대화·소식방 답장(consumerId+roomReplyId) 또는 자기 농가 주문(orderId, DEV-342)."""

    consumer_id: str | None = None
    room_reply_id: str | None = None
    order_id: str | None = None


class SendInput(CamelModel):
    emoticon_id: EmoticonId | None = None
    reply_to_message_id: str | None = None
    text: str = ""
    attachment_ids: list[str] = Field(default_factory=list)
    order_id: str | None = None
    # 상품 페이지에서 연 채팅의 상품. AI 근거로만 쓰고 저장하지 않는다(DEV-97)
    product_id: str | None = None


class SendResult(CamelModel):
    message: ChatMessage
    reply: ChatMessage | None


class ProducerSendInput(CamelModel):
    emoticon_id: EmoticonId | None = None
    reply_to_message_id: str | None = None
    text: str = ""
    attachment_ids: list[str] = Field(default_factory=list)
    answer_to_escalation_ids: list[str] = Field(default_factory=list)


class SupportProducerSendInput(CamelModel):
    """생산자 farmclub 문의(DEV-209). 질문함 답변 연결이 없어 글·사진만 받는다."""

    text: str = ""
    attachment_ids: list[str] = Field(default_factory=list)


class ProducerSendResult(CamelModel):
    message: ChatMessage
    thread: ThreadView


class AiModeInput(CamelModel):
    mode: Literal["AUTO", "HUMAN"]
    version: int


class ReadInput(CamelModel):
    last_read_message_id: str


class UnreadState(CamelModel):
    unread_count: int


class SupportPage(CamelModel):
    """소비자 farmclub 문의 대화방 메시지(DEV-150). 짧아서 한 번에 내려 준다."""

    items: list[ChatMessage]
    next_cursor: str | None = None


class SupportSendInput(CamelModel):
    text: str


class MessageEditInput(CamelModel):
    text: str
    version: int = Field(ge=0)
