"""catalog 모듈 Pydantic 입출력 스키마 (screens.md 7.2 catalog)."""

import math
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, ConfigDict, Field, StrictInt, field_validator, model_validator
from pydantic.alias_generators import to_camel
from pydantic_core import PydanticCustomError

from app.accounts.schemas import AccountKind
from app.core.detail import DetailContent, MediaUri
from app.core.schemas import CamelModel

ProductStatus = Literal["DRAFT", "PENDING_APPROVAL", "REJECTED", "PUBLISHED", "CLOSED"]
ShippingFeeType = Literal["FREE", "SEPARATE"]


class DateRange(CamelModel):
    start: date
    end: date


class ProductOptionView(CamelModel):
    option_id: str
    label: str
    weight_kg: float
    note: str | None = None


class StageOptionValue(CamelModel):
    price: int
    quantity: int
    reserved_count: int


class StageView(CamelModel):
    stage_id: str
    seq: int
    name: str
    starts_at: date
    ends_at: date
    options: dict[str, StageOptionValue]


class MyStageView(StageView):
    """생산자 예약 기간 화면용(DEV-231). 주문 수는 박스가 아니라 주문 건수다."""

    has_orders: bool = False
    reserved_order_count: int = 0
    awaiting_order_count: int = 0
    preparing_order_count: int = 0
    harvest_started: bool = False


class ProductInfo(CamelModel):
    origin: str = ""
    producer: str = ""
    size: str = ""
    packed_at: str = ""
    storage: str = ""
    contact: str = ""


class PublicationInformationInput(CamelModel):
    """Only producer-editable facts; no policy/audit/verification fields from clients."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")
    category_code: Literal["CITRUS", "SWEET_POTATO", "OTHER"] | None = None
    category_other_label: str | None = Field(default=None, max_length=100)
    quality_summary: str | None = Field(default=None, max_length=1000)
    packaging_summary: str | None = Field(default=None, max_length=1000)
    measured_brix_on: str | None = Field(default=None, max_length=10)
    confirm: bool = Field(default=False, strict=True)


class PublicationInformationView(CamelModel):
    category_code: str | None = None
    category_other_label: str | None = None
    quality_summary: str | None = None
    packaging_summary: str | None = None
    measured_brix_on: str | None = Field(default=None, max_length=10)
    requires_v1: bool = False
    contract_version: int = 0
    confirmed: bool = False


class SalesState(CamelModel):
    approved_supply_grams: int
    sales_limit_grams: int
    reserved_grams: int
    shipped_grams: int
    sold_quantity: int
    remaining_grams: int
    sales_paused: bool
    availability: Literal[
        "PAUSED", "ENDED", "NOT_OPEN", "TOTAL_SOLD_OUT", "PERIOD_SOLD_OUT", "AVAILABLE"
    ]
    version: int


class CapacityRequestView(CamelModel):
    request_id: str
    product_id: str
    kind: Literal["INITIAL", "INCREASE"]
    requested_total_grams: int
    status: Literal["PENDING", "APPROVED", "REJECTED", "WITHDRAWN"]
    reason: str | None
    created_at: datetime
    decided_at: datetime | None
    version: int


CapacityFilter = Literal["PENDING", "APPROVED", "REJECTED", "WITHDRAWN", "ALL"]


class AdminCapacityRequest(CapacityRequestView):
    """운영자 공급 물량 신청 목록 한 줄(DEV-87). 상품·농가와 현재 승인량을 함께 준다."""

    product_name: str
    product_variety: str
    product_info: ProductInfo
    product_photos: list[str]
    product_expected_brix: float | None
    product_measured_brix: float | None
    publication_information: PublicationInformationView
    product_status: ProductStatus
    farm_id: str
    farm_name: str
    approved_supply_grams: int
    sales_limit_grams: int
    # 농가 주인 계정 종류(REAL · SEED_TEST · OPS_TESTER)와 탈퇴 여부(DEV-307)
    producer_id: str
    account_kind: AccountKind
    withdrawn: bool
    # 신청부터 결정까지(심사 중이면 지금까지) 생산자가 '상품에 반영'한 횟수(DEV-361, 승인 대기
    # 상품은 다시 승인받지 않는다)
    changes_since_request: int = 0


class ProductChange(CamelModel):
    """바뀐 칸 하나(DEV-361). before·after는 사람이 읽는 요약 문구, 없으면 None."""

    field: str
    label: str
    before: str | None = None
    after: str | None = None


class ProductChangeEventView(CamelModel):
    """운영자에게만 보이는 상품 변경 기록 한 줄(DEV-361)."""

    event_id: str
    product_id: str
    product_status: ProductStatus
    actor_user_id: str | None
    changes: list[ProductChange]
    page_changed: bool
    delivery_window_proposed: bool
    reserved_count: int
    created_at: datetime


class ProductCard(SalesState):
    product_id: str
    name: str
    farm_id: str
    farm_name: str
    photo: str | None
    current_price: int | None
    next_price: int | None
    stage_ends_at: date | None
    d_day: int | None
    delivery_window: DateRange | None
    sold_out: bool
    next_stage_starts_at: date | None
    # DEV-541: 예약 기간이 모두 끝난 상품(ENDED)의 마지막 예약 마감일. 다른 상태에서는 None.
    sales_ended_at: date | None = None
    reserved_count: int
    expected_brix: float | None


class ProductDetail(ProductCard):
    publication_information: PublicationInformationView = Field(
        default_factory=PublicationInformationView
    )
    variety: str
    description: str
    detail_content: DetailContent | None = Field(
        default=None, exclude_if=lambda value: value is None
    )
    module_detail: dict | None = Field(default=None, exclude_if=lambda value: value is None)
    grade: str | None
    measured_brix: float | None
    measured_brix_at: datetime | None
    brix_record_count: int
    farmer_note: str
    farm_region: str
    farm_photo: str | None
    options: list[ProductOptionView]
    stages: list[StageView]
    current_stage_id: str | None
    shipping_fee_type: ShippingFeeType
    shipping_fee: int
    remote_area_fee: int
    max_quantity_per_order: int
    max_delay_until: date | None
    info: ProductInfo
    status: ProductStatus


class MyProduct(SalesState):
    publication_information: PublicationInformationView = Field(
        default_factory=PublicationInformationView
    )
    product_id: str
    farm_id: str
    name: str
    photo: str | None
    photos: list[str]
    variety: str
    description: str
    detail_content: DetailContent | None = Field(
        default=None, exclude_if=lambda value: value is None
    )
    module_detail: dict | None = Field(default=None, exclude_if=lambda value: value is None)
    grade: str | None
    expected_brix: float | None
    measured_brix: float | None
    measured_brix_at: datetime | None
    options: list[ProductOptionView]
    stages: list[MyStageView]
    # 지금 판매 기간(DEV-300). 판매 설정 옵션 표 가격이 목록 카드와 같은 기간을 쓰게 서버가 고른다
    current_stage_id: str | None
    shipping_fee_type: ShippingFeeType
    shipping_fee: int
    remote_area_fee: int
    max_quantity_per_order: int
    delivery_window: DateRange | None
    max_delay_until: date | None
    info: ProductInfo
    status: ProductStatus
    reject_reason: str | None
    pending_capacity_request: CapacityRequestView | None
    missing_fields: list[str]
    reserved_count: int


class MyProductCardOption(CamelModel):
    """상품 목록 카드의 중량 옵션 한 줄(DEV-300).

    박스는 모든 기간 합, 가격은 지금 판매 기간의 박스당 가격(없으면 None).
    """

    option_id: str
    label: str
    weight_kg: float
    reserved: int
    quantity: int
    price: int | None


class MyProductCard(SalesState):
    product_id: str
    name: str
    photo: str | None
    status: ProductStatus
    reject_reason: str | None
    pending_capacity_request: CapacityRequestView | None
    reserved_count: int
    current_stage_label: str | None
    updated_at: datetime
    options: list[MyProductCardOption]
    # DEV-361 PR C: 구매자에게 보이는 상품(판매 중·승인 대기)에 '상품에 반영'하지 않은
    # 비공개 수정이 있다(상품 초안, 예전 편집기 수정본, 반영한 것과 내용이 다른 composer 초안)
    has_unapplied_changes: bool = False
    # DEV-604: 운영자가 숨긴 상품(AC-23-13~15, 상품 상태와 별개).
    # 사유는 운영자 감사 기록의 가장 최근 숨기기 요청에서 읽고, 못 찾으면 None(AC-23-25)
    operator_hidden: bool = False
    operator_hidden_reason: str | None = None


# DEV-361 PM 11/18: a product has at most 10 photos, cover included (1 + 9).
MAX_PRODUCT_PHOTOS = 10
PHOTO_LIMIT_MESSAGE = f"사진은 대표사진 포함 {MAX_PRODUCT_PHOTOS}장까지예요."


def _photo_count(photos: list[str]) -> list[str]:
    if len(photos) > MAX_PRODUCT_PHOTOS:
        raise PydanticCustomError("too_many_photos", PHOTO_LIMIT_MESSAGE)
    return photos


ProductPhotos = Annotated[list[MediaUri], AfterValidator(_photo_count)]


class ProductOptionInput(CamelModel):
    option_id: str | None = None
    label: str = Field(min_length=1, max_length=50)
    weight_kg: float = Field(gt=0)

    @field_validator("weight_kg", mode="before")
    @classmethod
    def finite_weight(cls, value):
        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
        ):
            raise ValueError("중량은 유한한 숫자로 적어 주세요.")
        return value

    note: str | None = Field(default=None, max_length=100)


class ProductPatch(CamelModel):
    stages: list["StageInput"] | None = None
    publication_information: PublicationInformationInput | None = None
    version: int
    name: str | None = Field(default=None, max_length=200)
    variety: str | None = Field(default=None, max_length=100)
    description: str | None = None
    grade: str | None = Field(default=None, max_length=20)
    expected_brix: float | None = None
    measured_brix: float | None = None
    options: list[ProductOptionInput] | None = None
    max_quantity_per_order: int | None = Field(default=None, ge=1)
    delivery_window: DateRange | None = None
    max_delay_until: date | None = None
    shipping_fee_type: ShippingFeeType | None = None
    shipping_fee: int | None = Field(default=None, ge=0)
    remote_area_fee: int | None = Field(default=None, ge=0)
    photos: ProductPhotos | None = None
    info: ProductInfo | None = None
    detail_content: DetailContent | None = None

    @field_validator("expected_brix", "measured_brix", mode="before")
    @classmethod
    def finite_brix(cls, value):
        if value is not None and (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
            or not 0 <= value <= 100
        ):
            raise ValueError("당도는 0~100 사이의 숫자로 적어 주세요.")
        return value

    @field_validator("shipping_fee", "remote_area_fee", mode="before")
    @classmethod
    def integer_fee(cls, value):
        if value is not None and type(value) is not int:
            raise ValueError("운임은 0 이상의 정수 금액으로 적어 주세요.")
        return value

    @model_validator(mode="before")
    @classmethod
    def reject_null_detail(cls, data):
        if isinstance(data, dict) and any(
            key in data and data[key] is None for key in ("detailContent", "detail_content")
        ):
            raise ValueError("detailContent는 null 대신 빈 blocks를 사용해 주세요")
        return data


class StageOptionInput(CamelModel):
    price: StrictInt
    quantity: StrictInt


class StageInput(CamelModel):
    stage_id: str | None = None
    name: str = ""
    starts_at: date
    ends_at: date
    options: dict[str, StageOptionInput]


class StagesInput(CamelModel):
    stages: list[StageInput]
    version: int


class StagesResult(CamelModel):
    version: int
    stages: list[StageView]


class SalesInput(CamelModel):
    sales_limit_grams: int = Field(ge=0)
    max_quantity_per_order: int | None = Field(default=None, ge=1)
    sales_paused: bool
    version: int


class SalePageInput(CamelModel):
    draft_id: str = Field(min_length=1, max_length=64)
    draft_version: int = Field(ge=1)


class CapacityRequestInput(CamelModel):
    requested_total_grams: StrictInt = Field(gt=0)
    version: int
    page: SalePageInput | None = None


class VersionInput(CamelModel):
    version: int


class CapacityDecisionInput(VersionInput):
    reason: str | None = None


class StagePreset(CamelModel):
    preset_id: str
    label: str
    stage_count: int
    step_price: int


class DraftInput(CamelModel):
    input_text: str = ""


class DraftFields(CamelModel):
    name: str | None = None
    variety: str | None = None
    options: list[str] | None = None
    expected_brix: float | None = None
    grade: str | None = None
    delivery_window: str | None = None
    description: str | None = None


class Draft(CamelModel):
    draft_id: str
    input_text: str
    extracted: DraftFields
    missing_fields: list[str]
    failed: bool
    price_mentioned: str | None


class CreateProductInput(CamelModel):
    draft_id: str | None = None
