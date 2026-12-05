"""orders 모듈 Pydantic 입출력 스키마 (screens.md 7.2 orders)."""

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from app.catalog.schemas import DateRange, SalesState
from app.core.schemas import CamelModel
from app.farms.schemas import DepositAccount, SellerInfo

OrderAction = Literal["cancel", "confirm", "respondDeliveryWindow", "reportDeposit"]
OrderStatus = Literal[
    "PENDING_PAYMENT",
    "AWAITING_DEPOSIT",
    "RESERVED",
    "PREPARING",
    "SHIPPED",
    "DELIVERED",
    "COMPLETED",
    "CANCELED",
    "REFUNDED",
    "PARTIALLY_REFUNDED",
]


class Consents(CamelModel):
    """결제 전 동의 4개(R-03, 정책 2장) + 개인정보 제3자 제공(판매자 농가, 제17조, DEV-120)."""

    delivery_window: bool = False
    delay_refund: bool = False
    shortage: bool = False
    cancel_policy: bool = False
    third_party: bool = False


class OrderInput(CamelModel):
    product_id: str
    option_id: str
    quantity: int
    recipient_name: str = Field(default="", max_length=100)
    recipient_phone: str = Field(default="", max_length=32)
    postal_code: str = Field(default="", max_length=16)
    address: str = Field(default="", max_length=300)
    address_detail: str = Field(default="", max_length=300)
    delivery_note: str | None = None
    consents: Consents = Field(default_factory=Consents)
    consent_version: str = Field(default="", max_length=32)
    save_address: bool = False
    # 주문서가 본 지금 기간·단가·옵션 중량(AC-08-8, DEV-216). 보내면 지금 값과 비교해 다르면
    # 409 STAGE_CHANGED. 이번에는 선택(오래된 앱 보호), 다음 이터레이션에 필수로 바꾼다
    expected_stage_id: str | None = Field(default=None, max_length=64)
    expected_unit_price: int | None = None
    expected_unit_weight_grams: int | None = None


class AdminRefundInput(CamelModel):
    reason: str = Field(min_length=1, max_length=500)
    amount: int | None = None


class RefundView(CamelModel):
    refund_id: str
    order_id: str
    amount: int
    reason: str
    actor: Literal["MANAGER", "CONSUMER", "SYSTEM"]
    actor_user_id: str | None
    manager_event_id: str | None
    created_at: datetime
    settled_at: datetime | None


class OrderView(CamelModel):
    unit_weight_grams: int
    released_quantity: int
    order_id: str
    order_no: str
    # 입금자명(짧은 입금 코드, DEV-342). 입금 안내 전 주문, 0034 때 입금 대기가 아니었거나
    # 이미 ‘입금했어요’를 보낸 주문은 null → 앱은 주문 번호를 보인다
    deposit_code: str | None
    product_id: str
    product_name: str
    farm_id: str
    farm_name: str
    photo: str | None
    option_id: str
    option_label: str
    quantity: int
    unit_price: int
    shipping_fee: int
    remote_area_fee: int
    total_amount: int
    status: str
    delivery_window: DateRange
    proposed_delivery_window: DateRange | None
    delivery_note: str | None
    carrier: str | None
    tracking_number: str | None
    created_at: datetime
    paid_at: datetime | None
    shipped_at: datetime | None
    delivered_at: datetime | None
    refunded_at: datetime | None
    refund_reason: str | None
    # 무통장 입금(DEV-68). 계좌·판매자 정보는 입금 안내 이후 본인 주문에서만
    deposit_account: DepositAccount | None
    seller_info: SellerInfo | None
    deposit_due_at: datetime | None
    deposit_reported_at: datetime | None
    cancel_reason: str | None
    refund_settled_at: datetime | None
    # 농가 미승인 사유(DEV-68). 입금 대기로 남은 주문·송금 보류 중인 환불에만
    deposit_issue: str | None
    refund_issue: str | None
    recipient_name: str
    recipient_phone: str
    postal_code: str
    address: str
    address_detail: str
    actions: list[OrderAction]
    # DEV-364 AC-FAN-3: 출하 뒤에는 있다는 것만(SEALED), 배송 완료 뒤 내용(OPEN)
    farmer_note: "FarmerNoteView | None" = None


class DeliveryWindowResponse(CamelModel):
    choice: Literal["accept", "refund"]


class RejectDepositInput(CamelModel):
    """입금 미승인(DEV-68). 사유는 필수이고 소비자에게 그대로 보인다. cancel이면 주문을 취소한다."""

    reason: str = Field(min_length=1, max_length=200)
    cancel: bool = False


class RefundIssueInput(CamelModel):
    """환불 미승인(DEV-68). 송금하지 못한 사유. 소비자에게 그대로 보인다."""

    reason: str = Field(min_length=1, max_length=200)


class HarvestStartInput(CamelModel):
    product_id: str
    # DEV-231: 예약 기간(단계) 하나만. 없으면 예전처럼 상품 전체
    stage_id: str | None = None


class HarvestStarted(CamelModel):
    changed: int
    stage_id: str | None
    order_ids: list[str]


class HarvestOrdersInput(CamelModel):
    """DEV-361: 주문·출하 화면 예약 탭에서 고른 주문을 한 번에 수확 시작한다."""

    # 주문 id 하나는 64자까지(다른 id 입력과 같음). 긴 문자열이 IN 절·멱등 해시로 흘러가지 않게
    order_ids: list[Annotated[str, Field(max_length=64)]] = Field(min_length=1, max_length=500)


class HarvestedOrders(CamelModel):
    """옮긴 주문만 센다. 그새 예약 완료가 아니게 된 주문은 건너뛴다(skipped)."""

    changed: int
    order_ids: list[str]
    skipped: int


class Changed(CamelModel):
    changed: int


class ShipInput(CamelModel):
    tracking_number: str | None = Field(default=None, max_length=50)
    carrier: Literal["CJ", "EPOST", "HANJIN", "LOTTE", "LOGEN", "ETC"] | None = None


class TrackingInput(CamelModel):
    version: int = Field(ge=1)
    carrier: Literal["CJ", "EPOST", "HANJIN", "LOTTE", "LOGEN", "ETC"]
    tracking_number: str | None = Field(default=None, max_length=50)


class ProducerOrderUndo(CamelModel):
    action_id: str
    label: str
    previous_status: OrderStatus
    created_at: datetime


class UndoOrderInput(CamelModel):
    action_id: str = Field(min_length=1, max_length=64)


class ProducerOrder(CamelModel):
    undo_action: ProducerOrderUndo | None = None
    tracking_version: int
    order_id: str
    order_no: str
    # 입금자명(DEV-342). 통장의 '받는 분 통장 표시'와 대조한다. 없으면(옛 주문) 앱은 주문 번호
    deposit_code: str | None
    product_id: str
    # DEV-231: 주문의 예약 기간. DEV-361부터 앱은 쓰지 않는다(예전 앱 호환으로 유지)
    stage_id: str
    product_name: str
    option_label: str
    quantity: int
    status: OrderStatus
    delivery_window: DateRange
    delivery_note: str | None
    carrier: str | None
    tracking_number: str | None
    created_at: datetime
    # DEV-551 AC-17-14: 출하 탭을 출하 시각 최신순으로 보인다. 출하 전·출하 실행 취소 뒤는 null
    shipped_at: datetime | None = None
    total_amount: int
    deposit_due_at: datetime | None
    deposit_reported_at: datetime | None
    refund_settled_at: datetime | None
    deposit_issue: str | None
    refund_issue: str | None
    recipient_name: str
    recipient_phone: str
    postal_code: str
    address: str
    address_detail: str
    # DEV-364 AC-FAN-2·3: ★ 우리 팬(지금 팔로우 중 + 손님 번호 ≤ 10)일 때만 번호를 보낸다
    top_fan: bool = False
    fan_number: int | None = None
    farmer_note: str | None = None


class HarvestTarget(CamelModel):
    """예약 완료 주문이 남은 예약 기간(DEV-231). closed는 예약 기간이 끝났는지(KST)."""

    product_id: str
    product_name: str
    stage_id: str
    stage_name: str
    ends_at: date
    count: int
    closed: bool


class DashboardTodo(CamelModel):
    # '답하지 않은 문의': AI 답변 확인 요청만 열린 대화는 빼고 센다(DEV-296)
    open_questions: int
    # 'AI 답변 확인 요청': 농가 전체의 열린 확인 요청 수(DEV-296)
    ai_check_requests: int = 0
    to_ship: int
    pending_products: int
    awaiting_deposit: int
    refunds_to_settle: int
    has_account: bool
    # DEV-361(PM 11/18): 농가의 모든 예약 완료 주문 수(예약 탭 '수확 시작 · n건'과 같음).
    # DEV-231에는 예약 기간이 끝난 기간만 셌다. harvestTargets(기간별)는 예전 앱 호환으로 남김
    to_harvest: int = 0
    harvest_targets: list[HarvestTarget] = []


class DashboardProduct(SalesState):
    product_id: str
    product_name: str
    reserved_count: int
    order_count: int


class DashboardStageOption(CamelModel):
    option_id: str
    label: str
    price: int
    reserved: int
    quantity: int


class DashboardStage(CamelModel):
    stage_name: str
    current: bool
    ends_at: date
    options: list[DashboardStageOption]


class RecentOrder(CamelModel):
    order_id: str
    buyer_name: str
    option_label: str
    quantity: int
    created_at: datetime
    region: str
    status: str


class Dashboard(CamelModel):
    todo: DashboardTodo
    product: DashboardProduct | None
    stages: list[DashboardStage]
    recent_orders: list[RecentOrder]


class FarmerNoteView(CamelModel):
    """DEV-364 AC-FAN-3: 소비자에게 보이는 쪽지. SEALED면 body 없음."""

    state: Literal["SEALED", "OPEN"]
    body: str | None = None


class FarmerNoteInput(CamelModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


OrderView.model_rebuild()
