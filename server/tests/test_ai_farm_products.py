"""DEV-634: a chat opened without a product (chat list, farm news) on a farm with two or more
on-sale products answers from every on-sale product's registered facts (AC-13-22) instead of
handing every product question to the farmer. The model is a stub here."""

import json
from types import SimpleNamespace

import pytest

from app.ai import grounding
from app.ai import service as ai
from app.ai.schemas import Evidence, FarmProduct

HOUSE = FarmProduct(
    id="p-a",
    name="시설하우스 황금향",
    shipping_fee_type="FREE",
    shipping_fee=0,
    remote_area_fee=3000,
    measured_brix=12.5,
    expected_brix=12.5,
    options=["3kg 가정용", "5kg 선물용"],
)
PLAIN = FarmProduct(
    id="p-b",
    name="황금향",
    shipping_fee_type="FREE",
    shipping_fee=0,
    remote_area_fee=3000,
    measured_brix=12.0,
    expected_brix=12.0,
    options=["5kg"],
)
FARM = Evidence(farm_products=[HOUSE, PLAIN])


@pytest.fixture
def claude(monkeypatch):
    """A stub model. Set `claude.reply` to a dict (sent as JSON)."""
    state = SimpleNamespace(reply=None, calls=[])

    class Messages:
        def create(self, *, system, messages, **kwargs):
            state.calls.append({"system": system, "content": messages[0]["content"]})
            return SimpleNamespace(
                content=[SimpleNamespace(type="text", text=json.dumps(state.reply))]
            )

    monkeypatch.setattr(ai, "_client", lambda timeout: SimpleNamespace(messages=Messages()))
    monkeypatch.setattr(ai.get_settings(), "anthropic_api_key", "test-key")
    return state


@pytest.fixture
def no_model(monkeypatch):
    monkeypatch.setattr(ai.get_settings(), "anthropic_api_key", "")


@pytest.mark.parametrize(
    "text",
    [
        "판매 품목 알려주세요",
        "상품명 알려주세요",
        "뭐 팔아요?",
        "귤 크기 알려주세요",
        "몇 kg짜리 있어요?",
    ],
)
def test_AC_13_22_product_list_names_every_on_sale_product(no_model, text):
    result = ai.answer_question(text, FARM)

    assert result.action == "ANSWER"
    assert "시설하우스 황금향: 3kg 가정용, 5kg 선물용" in result.answer
    assert "황금향: 5kg" in result.answer
    assert result.source_refs == ["product:p-a", "product:p-b"]


@pytest.mark.parametrize("text", ["당도 알려줘", "당도가 얼마에요?", "얼마나 달아요?"])
def test_AC_13_22_brix_is_answered_per_product(no_model, text):
    result = ai.answer_question(text, FARM)

    assert result.action == "ANSWER"
    assert result.answer.splitlines() == [
        "- 시설하우스 황금향: 등록된 실측 당도는 12.5Brix예요.",
        "- 황금향: 등록된 실측 당도는 12.0Brix예요.",
    ]
    assert result.source_refs == ["product:p-a", "product:p-b"]


def test_AC_13_22_product_facts_are_always_per_product_lines(no_model):
    """같은 배송비여도 상품별 줄로 답한다. 이름 없이 합치면 목록에 없는 상품 값처럼 읽힌다(스캔)."""
    result = ai.answer_question("배송비 얼마예요?", FARM)

    assert result.answer.splitlines() == [
        "- 시설하우스 황금향: 무료배송이에요. 도서산간은 추가 운임 3,000원이 붙어요.",
        "- 황금향: 무료배송이에요. 도서산간은 추가 운임 3,000원이 붙어요.",
    ]
    assert result.source_refs == ["product:p-a", "product:p-b"]


def test_AC_13_22_farm_level_answers_are_said_once(no_model):
    farm = FARM.model_copy(update={"small_order_policy": "1박스부터 주문할 수 있어요."})

    result = ai.answer_question("소량 주문 되나요?", farm)

    assert result.answer == "1박스부터 주문할 수 있어요."
    assert result.source_refs == ["farm:smallOrderPolicy"]


def test_AC_13_22_an_unlisted_product_name_is_not_answered_per_product(no_model):
    """판매 목록에 없는 상품("한라봉")을 물으면 짧은 질문 꼴이 아니므로 예전 흐름(전달)이다."""
    assert ai.answer_question("한라봉 당도 알려줘", FARM).action == "HANDOFF"


def test_AC_13_22_a_narrowed_answer_names_its_product(no_model):
    result = ai.answer_question("황금향 당도 알려줘", FARM)

    assert result.answer == "황금향: 등록된 실측 당도는 12.0Brix예요."


def test_AC_13_22_truncated_farms_say_more_products_are_on_sale(no_model):
    farm = FARM.model_copy(update={"farm_products_truncated": True})

    assert ai.answer_question("당도 알려줘", farm).answer.endswith(
        "이 밖에도 등록된 상품이 더 있어요."
    )


def test_AC_13_22_excluding_every_product_hands_off_without_asking_the_model(claude):
    result = ai.answer_question("시설하우스 황금향 말고 황금향 빼고 뭐 팔아요?", FARM)

    assert result.action == "HANDOFF"
    assert claude.calls == []


@pytest.mark.parametrize(
    "text",
    [
        "선물하기 좋은 게 뭐예요?",
        "황금향 말고 선물로 괜찮은 거 있어요?",
        "선물용으로 보낼 거 있어요?",
    ],
)
def test_AC_13_22_other_questions_reach_the_model_without_product_facts(claude, text):
    """짧은 질문 꼴이 아니면 예전 흐름이다. 모델은 여러 상품의 사실을 받지 않는다."""
    claude.reply = {
        "action": "HANDOFF",
        "answer": None,
        "reason": "x",
        "sourceRefs": [],
        "facts": [],
    }

    assert ai.answer_question(text, FARM).action == "HANDOFF"
    assert all('"product:' not in call["content"] for call in claude.calls)


@pytest.mark.parametrize(
    "text", ["어떤 과일이 제철이에요?", "어느 귤이 더 커요?", "크기 되게 커요?"]
)
def test_AC_13_22_judgement_questions_are_not_answered_with_the_list(no_model, text):
    assert ai.answer_question(text, FARM).action == "HANDOFF"


def test_AC_13_22_a_product_without_the_fact_says_so(no_model):
    farm = Evidence(
        farm_products=[
            HOUSE,
            PLAIN.model_copy(update={"measured_brix": None, "expected_brix": None}),
        ]
    )

    result = ai.answer_question("당도 알려줘", farm)

    assert result.answer.splitlines() == [
        "- 시설하우스 황금향: 등록된 실측 당도는 12.5Brix예요.",
        "- 황금향: 등록된 정보가 없어요.",
    ]
    assert result.source_refs == ["product:p-a"]


@pytest.mark.parametrize(
    ("text", "brix"),
    [("황금향 당도 알려줘", "12.0"), ("시설하우스 황금향 당도는요?", "12.5")],
)
def test_AC_13_22_naming_a_product_answers_for_that_product_only(no_model, text, brix):
    result = ai.answer_question(text, FARM)

    assert result.action == "ANSWER"
    assert result.answer.endswith(f": 등록된 실측 당도는 {brix}Brix예요.")
    assert len(result.source_refs) == 1


@pytest.mark.parametrize("text", ["환불해 주세요", "배송비 좀 빼줘", "30박스 주문할게요"])
def test_AC_13_22_handoff_topics_still_go_to_the_farmer(no_model, text):
    assert ai.answer_question(text, FARM).action == "HANDOFF"


def test_AC_13_22_taste_questions_are_not_answered_from_the_product_list(no_model):
    """맛 질문은 상품 목록·당도 규칙 답을 내지 않는다(DEV-607). 모델이 없으면 전달한다."""
    assert ai.answer_question("당도 높고 맛있어요?", FARM).action == "HANDOFF"


def test_AC_13_22_destination_fee_questions_are_not_guessed(no_model):
    """받는 곳만 말한 배송비 질문은 도서산간인지 모르므로 규칙 답을 내지 않는다(AC-13-17)."""
    assert ai.answer_question("제주 배송비 얼마예요?", FARM).action == "HANDOFF"


def test_AC_13_22_a_single_product_room_is_unchanged(no_model):
    """상품이 정해진 방은 farm_products가 비어 있고 지금처럼 그 상품으로만 답한다."""
    one = Evidence(product_id="p-a", product_name="시설하우스 황금향", measured_brix=12.5)

    assert ai.answer_question("당도 알려줘", one).answer == "등록된 실측 당도는 12.5Brix예요."
    assert ai.answer_question("판매 품목 알려주세요", one).action == "HANDOFF"


# ---------------- 근거 조립(build_evidence) ----------------


def test_AC_13_22_evidence_lists_on_sale_products_only_when_no_product_is_chosen():
    from app.catalog import service as catalog
    from app.catalog.models import Product
    from app.core.db import get_sessionmaker
    from app.messaging import service as messaging

    with get_sessionmaker()() as session:
        published = catalog.published_products_of_farm(session, "f-kang")
        assert len(published) > 1

        def build(product_id=None):
            return messaging.build_evidence(
                session, "f-kang", None, "", "", [], [], product_id=product_id
            )

        room = build()
        assert room.product_id is None
        assert [p.id for p in room.farm_products] == [p.id for p in published][
            : messaging.FARM_PRODUCTS_LIMIT
        ]
        house = next(p for p in room.farm_products if p.id == "p-house")
        assert house.options and all(isinstance(label, str) for label in house.options)

        assert build("p-house").farm_products == []

        hidden = session.get(Product, "p-house")
        hidden.is_hidden = True
        session.flush()
        assert "p-house" not in [p.id for p in build().farm_products]
        session.rollback()


def test_AC_13_22_products_whose_cleaned_names_collide_are_not_listed():
    """금액을 지운 이름이 겹치면 상품별 줄을 구분할 수 없으므로 예전처럼 근거에 넣지 않는다."""
    from app.catalog import service as catalog
    from app.core.db import get_sessionmaker
    from app.messaging import service as messaging

    with get_sessionmaker()() as session:
        first, second = catalog.published_products_of_farm(session, "f-kang")[:2]
        first.name, second.name = "레드향 3kg 29,900원", "레드향 3kg 25,000원"
        session.flush()

        room = messaging.build_evidence(session, "f-kang", None, "", "", [], [])

        assert room.farm_products == []
        session.rollback()


# ---------------- 리뷰 반영 ----------------


@pytest.mark.parametrize(
    "text",
    [
        "귤 크기가 너무 작아요 교환해주세요",
        "받은 상자 무게가 2kg이나 모자라요",
        "옵션 잘못 골랐는데 바꿔주세요",
        "주문한 거 크기 바꿀 수 있나요?",
        "5kg 몇 과 들어있어요?",
        "크기가 균일한가요?",
        "가격이랑 크기 알려주세요",
        "몇 키로에 얼마예요?",
        "옵션 뭐 있어요? 가격도요",
        "크기는 어떻게 되나요? 몇 과 들어가요?",
    ],
)
def test_AC_13_22_complaints_and_changes_are_not_answered_with_the_list(no_model, text):
    assert ai.answer_question(text, FARM).action == "HANDOFF"


def test_AC_13_22_naming_a_product_lists_that_products_options(no_model):
    result = ai.answer_question("황금향 크기 알려주세요", FARM)

    assert result.answer == "농가에 등록된 상품이에요.\n- 황금향: 5kg"
    assert result.source_refs == ["product:p-b"]


def test_AC_13_22_farm_faq_wins_over_the_list(no_model):
    farm = FARM.model_copy(
        update={"faqs": [{"question": "어떤 상품 파세요?", "answer": "황금향만 키워요."}]}
    )

    assert ai.answer_question("어떤 상품 파세요?", farm).answer == "황금향만 키워요."


def test_AC_13_22_option_labels_with_prices_are_left_out():
    assert ai.safe_option_labels(["5kg (29,000원)", "3kg", "만원 특가", ""]) == ["3kg"]


def test_AC_13_22_destination_fee_question_is_not_answered_per_product(no_model):
    """받는 곳만 말한 배송비 질문은 상품을 모르면 추가 운임을 정할 수 없다(예전 흐름)."""
    assert ai.answer_question("제주 배송비 얼마예요?", FARM).action == "HANDOFF"


def test_AC_13_22_excluding_a_product_does_not_narrow_to_it(no_model):
    """'황금향 말고'는 제목에 황금향이 든 상품(시설하우스 황금향 포함)을 모두 뺀다. 남는 상품이
    없으므로 전달한다(뺀 품종을 답하지 않는다)."""
    assert ai.answer_question("황금향 말고 뭐 팔아요?", FARM).action == "HANDOFF"

    third = FarmProduct(id="p-c", name="천혜향", options=["3kg"])
    result = ai.answer_question(
        "황금향 말고 뭐 팔아요?", Evidence(farm_products=[HOUSE, PLAIN, third])
    )
    assert result.answer == "농가에 등록된 상품이에요.\n- 천혜향: 3kg"


def test_AC_13_22_farm_faq_answers_the_same_question_first(no_model):
    """상품 없는 방에서 같은 질문의 FAQ는 예전처럼 FAQ로 답한다(상품별 규칙 답과 견주지 않음)."""
    dated = [
        p.model_copy(update={"delivery_window": ("2026-12-20", "2026-12-31")})
        for p in FARM.farm_products
    ]
    farm = Evidence(
        farm_products=dated,
        faqs=[{"question": "배송 언제 와요?", "answer": "주문 후 3일 안에 보내드려요."}],
    )

    assert ai.answer_question("배송 언제 와요?", farm).answer == "주문 후 3일 안에 보내드려요."


# ---------------- 세 번째 스캔: 겹치는 이름 ----------------


@pytest.mark.parametrize(
    "text", ["시설하우스 황금향 말고 뭐 팔아요?", "시설하우스황금향 말고 뭐 팔아요?"]
)
def test_AC_13_22_excluding_the_longer_name_keeps_the_shorter_one(no_model, text):
    result = ai.answer_question(text, FARM)

    assert result.answer == "농가에 등록된 상품이에요.\n- 황금향: 5kg"
    assert result.source_refs == ["product:p-b"]


def test_AC_13_22_excluding_every_product_hands_off(no_model):
    assert (
        ai.answer_question("시설하우스 황금향 말고 황금향 빼고 뭐 팔아요?", FARM).action
        == "HANDOFF"
    )


def test_AC_13_22_naming_both_overlapping_products_answers_both(no_model):
    result = ai.answer_question("시설하우스 황금향이랑 황금향 당도 알려줘", FARM)

    assert result.answer.splitlines() == [
        "- 시설하우스 황금향: 등록된 실측 당도는 12.5Brix예요.",
        "- 황금향: 등록된 실측 당도는 12.0Brix예요.",
    ]


def test_AC_13_22_excluding_one_and_naming_the_other_narrows(no_model):
    result = ai.answer_question("시설하우스 황금향 말고 황금향 당도는요?", FARM)

    assert result.answer == "황금향: 등록된 실측 당도는 12.0Brix예요."
    assert result.source_refs == ["product:p-b"]


def test_AC_13_22_recommendations_are_not_answered_with_the_list(no_model):
    assert ai.answer_question("어떤 상품이 선물용으로 좋아요?", FARM).action == "HANDOFF"


def test_AC_13_22_list_says_when_more_products_are_on_sale(no_model):
    farm = FARM.model_copy(update={"farm_products_truncated": True})

    assert ai.answer_question("판매 품목 알려주세요", farm).answer.endswith(
        "이 밖에도 등록된 상품이 더 있어요."
    )


# ---------------- 다섯 번째 스캔: 모델 경로 ----------------


def _reply(answer, refs, facts=(), question=None):
    reply = {
        "action": "ANSWER",
        "answer": answer,
        "reason": "근거",
        "sourceRefs": list(refs),
        "facts": list(facts),
    }
    if question:
        reply["question"] = question
    return reply


def test_AC_13_22_named_products_do_not_say_more_are_on_sale(no_model):
    farm = FARM.model_copy(update={"farm_products_truncated": True})

    result = ai.answer_question("시설하우스 황금향이랑 황금향 당도 알려줘", farm)

    assert "더 있어요" not in result.answer


# ---------------- 여섯 번째 스캔: 목록은 목록만 묻는 말에 ----------------


@pytest.mark.parametrize(
    "text",
    [
        "어떤 귤이 씨가 없어요?",
        "어떤 상품이 껍질이 얇아요?",
        "어떤 과일 보관 방법 알려주세요",
        "무슨 품종이 수확 언제 해요?",
        "어떤 귤이 껍질 잘 까져요?",
        "무슨 상품이 선물용이에요?",
        "상품명 알려주시고 보관법도 알려주세요",
    ],
)
def test_AC_13_22_other_questions_are_not_answered_with_the_list(no_model, text):
    assert ai.answer_question(text, FARM).action == "HANDOFF"


@pytest.mark.parametrize(
    "text",
    ["판매 품목 알려주세요", "상품명 달려주세요", "무슨 상품 팔아요?", "뭐 파세요?", "상품 목록"],
)
def test_AC_13_22_short_list_questions_get_the_list(no_model, text):
    assert ai.answer_question(text, FARM).answer.startswith("농가에 등록된 상품이에요.")


PRICED = FarmProduct(id="p-c", name="레드향", options=["3kg 32,000원", "5kg 50,000원"])


def test_AC_13_22_size_question_without_usable_options_is_not_listed(no_model):
    """옵션 이름에 금액만 있으면 크기로 보여 줄 게 없다. 이름만 답하지 않고 넘긴다."""
    assert (
        ai.answer_question("레드향 크기 알려주세요", Evidence(farm_products=[HOUSE, PRICED])).action
        == "HANDOFF"
    )

    result = ai.answer_question("귤 크기 알려주세요", Evidence(farm_products=[HOUSE, PRICED]))

    assert "- 레드향: 등록된 정보가 없어요." in result.answer.splitlines()


TITLED = Evidence(
    farm_products=[
        FarmProduct(id="p-r", name="[제주] 서귀포 레드향 3kg", measured_brix=13.0, options=["3kg"]),
        FarmProduct(id="p-h", name="하우스 한라봉 5kg / 10kg", measured_brix=12.0, options=["5kg"]),
        FarmProduct(id="p-j", name="조생 감귤 5kg", measured_brix=11.0),
        FarmProduct(id="p-k", name="하우스 감귤 5kg", measured_brix=11.5),
    ]
)


def test_AC_13_22_short_names_match_sales_page_titles(no_model):
    assert ai.answer_question("레드향 당도 알려줘", TITLED).answer == (
        "[제주] 서귀포 레드향 3kg: 등록된 실측 당도는 13.0Brix예요."
    )
    listed = ai.answer_question("레드향 말고 뭐 팔아요?", TITLED).answer
    assert "레드향" not in listed and "한라봉" in listed


def test_AC_13_22_a_short_name_shared_by_two_titles_does_not_narrow(no_model):
    """'감귤'은 두 제목에 겹쳐 하나로 좁히지 않고, '감귤'이 든 두 상품만 답한다."""
    lines = ai.answer_question("감귤 당도 알려줘", TITLED).answer.splitlines()

    assert [line.split(":")[0] for line in lines] == ["- 조생 감귤 5kg", "- 하우스 감귤 5kg"]


# ---------------- 일곱 번째 스캔: 다른 제목 안에 든 별칭 ----------------


@pytest.mark.parametrize(
    ("products", "text"),
    [
        (
            [
                FarmProduct(id="p-1", name="제주 노지감귤 5kg 무료배송", shipping_fee_type="FREE"),
                FarmProduct(
                    id="p-2", name="서귀포 레드향 3kg", shipping_fee_type="PAID", shipping_fee=4000
                ),
            ],
            "무료배송인가요?",
        ),
        (
            [
                FarmProduct(id="p-1", name="레드향 3kg", measured_brix=13.0, options=["3kg"]),
                FarmProduct(
                    id="p-2", name="레드향 가정용 5kg", measured_brix=11.5, options=["5kg"]
                ),
            ],
            "레드향 당도 알려줘",
        ),
        (
            [
                FarmProduct(id="p-1", name="레드향 3kg", options=["3kg"]),
                FarmProduct(id="p-2", name="레드향 가정용 5kg", options=["5kg"]),
            ],
            "레드향 크기 알려주세요",
        ),
    ],
)
def test_AC_13_22_shared_words_do_not_narrow_to_one_product(no_model, products, text):
    result = ai.answer_question(text, Evidence(farm_products=products))

    assert result.action == "ANSWER"
    assert all(p.name in result.answer for p in products)


def test_AC_13_22_unique_core_name_still_narrows(no_model):
    products = [
        FarmProduct(id="p-1", name="한라봉 선물세트", measured_brix=13.0),
        FarmProduct(id="p-2", name="감귤 선물세트 특대", measured_brix=11.0),
    ]

    result = ai.answer_question("한라봉 당도 알려줘", Evidence(farm_products=products))

    assert result.answer == "한라봉 선물세트: 등록된 실측 당도는 13.0Brix예요."


# ---------------- 여덟 번째 스캔: FAQ 속 상품 이름, 추가금 옵션 ----------------


@pytest.mark.parametrize("label", ["10kg 로얄과 (+5,000)", "5kg +3000", "3kg (29,000)"])
def test_AC_13_22_surcharge_option_names_are_not_listed(no_model, label):
    product = FarmProduct(id="p-g", name="노지 감귤 10kg", options=[label, "10kg 가정용"])

    result = ai.answer_question("감귤 크기 알려주세요", Evidence(farm_products=[product, PLAIN]))

    assert label not in result.answer
    assert "- 노지 감귤 10kg: 10kg 가정용" in result.answer.splitlines()


# ---------------- 아홉 번째 스캔: 허용 목록 ----------------


@pytest.mark.parametrize("label", ["5kg (29000)", "3kg 1만9천", "10kg 2만원", "5kg 32,000"])
def test_AC_13_22_option_names_with_any_other_number_are_not_shown(no_model, label):
    product = FarmProduct(id="p-g", name="한라봉 5kg", options=[label, "3kg(15~20과)"])

    assert ai.safe_option_labels(product.options) == ["3kg(15~20과)"]
    answer = ai.answer_question(
        "판매 품목 알려주세요", Evidence(farm_products=[product, PLAIN])
    ).answer
    assert label not in answer


def test_AC_13_22_exact_faq_question_with_a_product_name_answers_from_the_faq(no_model):
    farm = Evidence(
        farm_products=[
            FarmProduct(id="p-r", name="레드향", delivery_window=("2026-12-20", "2026-12-24")),
            FarmProduct(id="p-c", name="천혜향", delivery_window=("2027-01-05", "2027-01-10")),
        ],
        faqs=[
            {
                "question": "천혜향 언제 받을 수 있어요?",
                "answer": "1월 5일부터 10일 사이에 받으실 수 있어요.",
            }
        ],
    )

    result = ai.answer_question("천혜향 언제 받을 수 있어요?", farm)

    assert result.answer == "1월 5일부터 10일 사이에 받으실 수 있어요."


def test_AC_13_22_sales_words_in_titles_are_not_product_names(no_model):
    farm = Evidence(
        farm_products=[
            FarmProduct(
                id="p-r", name="레드향 3kg 택배", shipping_fee_type="PAID", shipping_fee=4000
            ),
            FarmProduct(id="p-c", name="천혜향 5kg", shipping_fee_type="FREE"),
        ]
    )

    lines = ai.answer_question("택배비 얼마예요?", farm).answer.splitlines()

    assert any(line.startswith("- 레드향 3kg 택배:") for line in lines)
    assert any(line.startswith("- 천혜향 5kg:") for line in lines)


def test_AC_13_22_two_products_with_the_same_title_are_both_answered(no_model):
    farm = Evidence(
        farm_products=[
            FarmProduct(id="p-a", name="레드향 3kg", measured_brix=13.0),
            FarmProduct(id="p-b", name="레드향 3kg", measured_brix=11.0),
        ]
    )

    answer = ai.answer_question("레드향 3kg 당도 알려줘", farm).answer

    assert "13.0" in answer and "11.0" in answer


# ---------------- 열 번째 스캔: 초안 비교 함수, 제목 속 금액 ----------------


def test_AC_13_22_draft_option_and_variety_checks_still_normalize():
    """상품 이름 맞추기용 함수가 초안 근거 확인(grounding._compact)을 덮어쓰지 않는다."""
    assert grounding._compact("가정용-소과") == grounding._compact("가정용 소과")
    assert grounding._compact("Shine Muscat") == "shinemuscat"


@pytest.mark.parametrize(
    ("title", "shown"),
    [
        ("레드향 3kg 29,900원", "레드향 3kg"),
        ("천혜향 5kg (35,000)", "천혜향 5kg"),
        ("한라봉 3만원 특가", "한라봉 특가"),
        ("[제주] 서귀포 레드향 3kg", "[제주] 서귀포 레드향 3kg"),
        ("[특가 19900] 레드향 3kg", "레드향 3kg"),
        ("천혜향 5kg 32900", "천혜향 5kg"),
        ("레드향 3kg 3만", "레드향 3kg"),
        ("레드향 3kg 이만구천원", "레드향 3kg"),
        ("레드향 3kg 2.9만원", "레드향 3kg"),
        ("레드향 3kg (2만원대)", "레드향 3kg"),
        ("노지감귤 3kg(15~20과)", "노지감귤 3kg(15~20과)"),
    ],
)
def test_AC_13_22_prices_in_titles_are_not_shown(title, shown):
    assert ai.safe_product_name(title) == shown


# ---------------- 열한 번째 스캔: 상품을 인용한 답의 FAQ 예외 ----------------


# ---------------- 열두 번째 스캔: 크기 등급 ----------------


@pytest.mark.parametrize(
    "title", ["노지감귤 5kg 2~3번과", "천혜향 3kg 2L", "레드향 3kg×2", "감귤 2S 5kg"]
)
def test_AC_13_22_size_grades_stay_in_product_names(title):
    assert ai.safe_product_name(title) == title


def test_AC_13_22_size_grade_options_are_listed():
    assert ai.safe_option_labels(["10kg 만오천", "로얄과 5kg 특가 삼만"]) == []
    assert ai.safe_option_labels(["2L 5kg", "5kg 1박스", "3kg x 2", "3kg x 29900"]) == [
        "2L 5kg",
        "5kg 1박스",
        "3kg x 2",
    ]


def test_AC_13_22_excluding_with_object_particle(no_model):
    answer = ai.answer_question("시설하우스 황금향을 빼고 뭐 팔아요?", FARM).answer

    assert "시설하우스" not in answer and "- 황금향" in answer


# ---------------- 열네 번째 스캔: 받은 주문 이야기는 전달 ----------------


@pytest.mark.parametrize(
    "text",
    [
        "주문한 귤 배송이 아직 안 왔어요",
        "어제 받은 귤 당도가 너무 낮아요",
        "배송지 변경하고 싶어요",
        "배송이 너무 늦어요",
        "받는 사람 바꿔주세요",
        "배송 날짜 바꿀 수 있나요?",
        "당도가 표시랑 달라요",
        "레드향 배송이 안 와요",
        "시설하우스 황금향 상했어요",
    ],
)
def test_AC_13_22_order_issues_are_not_answered_per_product(no_model, text):
    assert ai.answer_question(text, FARM).action == "HANDOFF"


@pytest.mark.parametrize("text", ["당도 알려줘", "판매 품목 알려주세요", "배송비 얼마예요?"])
def test_AC_13_22_plain_fact_questions_are_still_answered(no_model, text):
    assert ai.answer_question(text, FARM).action == "ANSWER"


# ---------------- 열다섯 번째 스캔: 짧은 질문 꼴만 상품별로 ----------------


@pytest.mark.parametrize(
    "text",
    [
        "레드향이 외관은 어때요? 당도는요?",
        "시설하우스 황금향이 외관상 흠이 있어도 당도는 높나요?",
        "황금향이 외국에도 배송되나요?",
        "주문 넣었는데 언제 와요?",
        "어제 샀는데 언제 와요?",
        "입금했는데 언제 배송돼요?",
        "배송 출발했나요?",
        "당도가 표시된 거랑 다른 것 같은데요?",
        "당도 13 맞아요? 하나도 안 단데",
        "보내주신 귤 당도가 원래 이래요?",
    ],
)
def test_AC_13_22_anything_but_a_short_fact_question_takes_the_old_flow(no_model, text):
    assert ai.answer_question(text, FARM).action == "HANDOFF"


@pytest.mark.parametrize(
    "text",
    [
        "귤 당도 알려줘",
        "귤은 당도 어때요?",
        "이 귤 당도 몇이에요?",
        "배송비는요?",
        "얼마나 달아요?",
    ],
)
def test_AC_13_22_short_fact_questions_are_answered_per_product(no_model, text):
    assert ai.answer_question(text, FARM).action == "ANSWER"


# ---------------- 열여섯 번째 스캔: 이어서 뺀 상품들 ----------------


@pytest.mark.parametrize(
    "text",
    [
        "시설하우스 황금향이랑 황금향 말고 당도 알려줘",
        "시설하우스 황금향이랑 황금향 말고 뭐 팔아요?",
        "시설하우스 황금향, 황금향 말고 뭐 팔아요?",
        "시설하우스 황금향하고 황금향 빼고 뭐 팔아요?",
        "시설하우스 황금향 황금향 외에 뭐 팔아요?",
    ],
)
def test_AC_13_22_names_joined_before_an_exclusion_are_all_excluded(no_model, text):
    assert ai.answer_question(text, FARM).action == "HANDOFF"


def test_AC_13_22_joined_exclusion_keeps_the_remaining_product():
    third = FarmProduct(id="p-c", name="천혜향", measured_brix=13.0)
    farm = Evidence(farm_products=[HOUSE, PLAIN, third])

    named, excluded, _ = grounding.mentioned_names(
        "시설하우스 황금향이랑 황금향 말고 뭐 팔아요?", farm.farm_products
    )

    assert named == [] and excluded == [HOUSE, PLAIN]
    answer = ai.answer_question("시설하우스 황금향이랑 황금향 말고 뭐 팔아요?", farm).answer
    assert answer.splitlines()[1:] == ["- 천혜향"]


# ---------------- 열일곱 번째 스캔: 받는 시기, 겹치는 품종 ----------------


@pytest.mark.parametrize("text", ["언제 와요?", "언제 보내 주세요?", "사장님 언제 보내 주시나요?"])
def test_AC_13_22_delivery_time_is_not_answered_per_product(no_model, text):
    """이미 주문한 사람의 받는 기간은 상품 등록 기간과 다를 수 있어 상품별로 답하지 않는다."""
    farm = Evidence(
        farm_products=[
            HOUSE.model_copy(update={"delivery_window": ("2026-12-20", "2026-12-24")}),
            PLAIN.model_copy(update={"delivery_window": ("2027-01-10", "2027-01-15")}),
        ]
    )

    assert ai.answer_question(text, farm).action == "HANDOFF"


def test_AC_13_22_a_shared_variety_name_leaves_other_varieties_out(no_model):
    farm = Evidence(
        farm_products=[
            FarmProduct(id="p-1", name="레드향 3kg", measured_brix=10.0, options=["3kg"]),
            FarmProduct(id="p-2", name="레드향 가정용 5kg", measured_brix=11.0, options=["5kg"]),
            FarmProduct(id="p-3", name="천혜향 3kg", measured_brix=12.0, options=["3kg"]),
        ]
    )

    brix = ai.answer_question("레드향 당도 알려줘", farm).answer
    sizes = ai.answer_question("레드향 크기 알려주세요", farm).answer

    assert "천혜향" not in brix and "레드향 3kg" in brix and "레드향 가정용 5kg" in brix
    assert "천혜향" not in sizes


# ---------------- 열여덟 번째 스캔: 겹치는 이름을 뺄 때 ----------------

CITRUS = Evidence(
    farm_products=[
        FarmProduct(id="p-1", name="노지감귤 5kg", measured_brix=11.0, options=["5kg"]),
        FarmProduct(id="p-2", name="하우스감귤 3kg", measured_brix=12.0, options=["3kg"]),
        FarmProduct(id="p-3", name="레드향 3kg", measured_brix=13.0, options=["3kg"]),
    ]
)
REDS = Evidence(
    farm_products=[
        FarmProduct(id="p-1", name="레드향 3kg", measured_brix=10.0, options=["3kg"]),
        FarmProduct(id="p-2", name="레드향 가정용 5kg", measured_brix=11.0, options=["5kg"]),
        FarmProduct(id="p-3", name="천혜향 5kg", measured_brix=11.5, options=["5kg"]),
    ]
)


@pytest.mark.parametrize(
    ("farm", "text", "left"),
    [
        (CITRUS, "감귤 말고 당도 알려줘", ["레드향 3kg"]),
        (CITRUS, "감귤 빼고 상품 뭐 있어요?", ["레드향 3kg"]),
        (CITRUS, "감귤 외에 크기 알려주세요", ["레드향 3kg"]),
        (REDS, "레드향 말고 당도 알려줘", ["천혜향 5kg"]),
        (REDS, "레드향은 말고 크기 알려주세요", ["천혜향 5kg"]),
        (REDS, "레드향 3kg 말고 당도 알려줘", ["레드향 가정용 5kg", "천혜향 5kg"]),
    ],
)
def test_AC_13_22_excluding_a_shared_name_drops_every_product_with_it(no_model, farm, text, left):
    answer = ai.answer_question(text, farm).answer
    shown = [line[2:].split(":")[0] for line in answer.splitlines() if line.startswith("- ")]

    assert shown == left


def test_AC_13_22_a_unique_and_a_shared_name_answer_all_their_products(no_model):
    answer = ai.answer_question("천혜향이랑 레드향 당도 알려줘", REDS).answer
    shown = [line[2:].split(":")[0] for line in answer.splitlines()]

    assert shown == ["레드향 3kg", "레드향 가정용 5kg", "천혜향 5kg"]


# ---------------- 스무 번째 스캔: 뺀 품종이 든 상품은 모두 뺀다 ----------------


@pytest.mark.parametrize(
    ("names", "text", "left"),
    [
        (["레드향", "레드향 선물용", "천혜향"], "레드향 말고 당도 알려줘", ["천혜향"]),
        (["레드향", "레드향 선물용", "천혜향"], "레드향 빼고 크기 알려주세요", ["천혜향"]),
        (["천혜향", "레드향 천혜향 혼합세트", "황금향"], "천혜향 말고 당도 알려줘", ["황금향"]),
        (
            ["천혜향 3kg", "레드향/천혜향 혼합 5kg", "황금향 3kg"],
            "천혜향 말고 당도 알려줘",
            ["황금향 3kg"],
        ),
        (
            ["천혜향 3kg", "레드향/천혜향 혼합 5kg", "황금향 3kg"],
            "천혜향 빼고 판매 품목 알려주세요",
            ["황금향 3kg"],
        ),
    ],
)
def test_AC_13_22_excluding_a_variety_drops_every_title_with_it(no_model, names, text, left):
    farm = Evidence(
        farm_products=[
            FarmProduct(id=f"p-{i}", name=name, measured_brix=12.0, options=["2kg"])
            for i, name in enumerate(names)
        ]
    )
    answer = ai.answer_question(text, farm).answer
    shown = [line[2:].split(":")[0] for line in answer.splitlines() if line.startswith("- ")]

    assert shown == left


# ---------------- 스물한 번째 스캔: 괄호 속 품종, 물은 상품이 모두 빠진 경우 ----------------


@pytest.mark.parametrize(
    ("names", "text", "left"),
    [
        (
            ["천혜향 3kg", "만감류 혼합세트 (레드향+천혜향) 5kg", "노지감귤 10kg"],
            "천혜향 말고 당도 알려줘",
            ["노지감귤 10kg"],
        ),
        (
            ["레드향 3kg", "레드향 선물세트 (천혜향 포함)", "천혜향 3kg"],
            "천혜향 말고 당도 알려줘",
            ["레드향 3kg"],
        ),
        (
            ["레드향 3kg", "[레드향] 선물세트 5kg", "천혜향 3kg"],
            "레드향 말고 당도 알려줘",
            ["천혜향 3kg"],
        ),
    ],
)
def test_AC_13_22_excluding_a_variety_in_brackets_drops_the_set(no_model, names, text, left):
    farm = Evidence(
        farm_products=[
            FarmProduct(id=f"p-{i}", name=name, measured_brix=12.0, options=["2kg"])
            for i, name in enumerate(names)
        ]
    )
    answer = ai.answer_question(text, farm).answer
    shown = [line[2:].split(":")[0] for line in answer.splitlines() if line.startswith("- ")]

    assert shown == left


def test_AC_13_22_when_every_asked_product_is_excluded_it_hands_off(no_model):
    farm = Evidence(
        farm_products=[
            FarmProduct(id="p-1", name="레드향/천혜향 혼합 5kg", measured_brix=12.0),
            FarmProduct(id="p-2", name="천혜향", measured_brix=12.5),
            FarmProduct(id="p-3", name="노지감귤 10kg", measured_brix=10.5),
        ]
    )

    assert ai.answer_question("천혜향 말고 레드향 당도 알려줘", farm).action == "HANDOFF"
