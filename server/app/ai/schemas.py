"""ai 모듈 입출력 형식. 모델 출력은 이 형식으로만 받는다(ADR 0004)."""

from pydantic import BaseModel, Field


class DraftExtraction(BaseModel):
    """AI 초안 추출 결과. 가격 필드는 두지 않는다(M-12)."""

    name: str | None = Field(default=None, max_length=200)
    variety: str | None = Field(default=None, max_length=100)
    options: list[str] | None = None
    expected_brix: float | None = Field(default=None, ge=0, le=30)
    grade: str | None = Field(default=None, max_length=20)
    delivery_window: str | None = Field(default=None, max_length=100)
    description: str | None = Field(default=None, max_length=2000)


class FarmProduct(BaseModel):
    """방에 상품이 정해지지 않았을 때 근거로 쓰는 판매 중 상품 하나의 등록 사실(DEV-634)."""

    id: str
    name: str
    shipping_fee_type: str | None = None
    shipping_fee: int | None = None
    remote_area_fee: int | None = None
    delivery_window: tuple[str, str] | None = None
    measured_brix: float | None = None
    expected_brix: float | None = None
    # 등록 옵션 이름(예: "5kg 로얄과"). 금액이 적힌 이름은 답에 쓰지 않는다
    options: list[str] = Field(default_factory=list)
    # 질문이 이 상품 이름을 말해 근거를 이 상품으로 좁힐 때만 쓴다(상품 방과 같은 근거).
    # 좁히지 않은 방에서는 모델에 보내지 않는다
    page_modules: dict[str, str] = Field(default_factory=dict)
    option_weights: list[float] = Field(default_factory=list)


class Evidence(BaseModel):
    """AI 응답 근거. 개인정보(연락처·주소·이름)는 넣지 않는다(M-18)."""

    product_id: str | None = None
    product_name: str | None = None
    shipping_fee_type: str | None = None
    shipping_fee: int | None = None
    remote_area_fee: int | None = None
    delivery_window: tuple[str, str] | None = None
    measured_brix: float | None = None
    expected_brix: float | None = None
    order_id: str | None = None
    order_status: str | None = None
    order_delivery_window: tuple[str, str] | None = None
    faqs: list[dict] = Field(default_factory=list)
    small_order_policy: str = ""
    reservation_shipping_policy: str = ""
    handoff_topics: list[str] = Field(default_factory=list)
    # 공개 판매 페이지 글(DEV-510): 허용 섹션 ID → 그 섹션 글. 초안·숨긴 섹션·사진은 없다
    page_modules: dict[str, str] = Field(default_factory=dict)
    # 페이지 글과 견줄 등록 옵션 중량(kg, ProductOption.weight_kg).
    # 옵션 이름에 중량이 없어도 견준다. 모델에는 보내지 않는다
    option_weights: list[float] = Field(default_factory=list)
    # 주문·상품이 정해지지 않았고 판매 중 상품이 2개 이상일 때만 채운다(DEV-634)
    farm_products: list[FarmProduct] = Field(default_factory=list)
    # 판매 중 상품이 상한(10개)보다 많아 일부만 담았는가
    farm_products_truncated: bool = False


class AiAnswer(BaseModel):
    """ANSWER면 answer가 문자열, HANDOFF·DISABLED면 None(contracts-1.2 5장)."""

    action: str
    answer: str | None
    reason: str
    source_refs: list[str] = Field(default_factory=list)
