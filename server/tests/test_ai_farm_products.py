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


def test_AC_13_22_an_unlisted_product_name_gets_named_lines(no_model):
    """판매 목록에 없는 상품("한라봉")을 물으면 판매 중 상품 이름이 붙은 줄로 답한다."""
    result = ai.answer_question("한라봉 당도 알려줘", FARM)

    assert result.answer.splitlines()[0].startswith("- 시설하우스 황금향:")


def test_AC_13_22_a_narrowed_answer_names_its_product(no_model):
    result = ai.answer_question("황금향이랑 한라봉 당도 알려줘", FARM)

    assert result.answer == "황금향: 등록된 실측 당도는 12.0Brix예요."


def test_AC_13_22_truncated_farms_say_more_products_are_on_sale(no_model):
    farm = FARM.model_copy(update={"farm_products_truncated": True})

    assert ai.answer_question("당도 알려줘", farm).answer.endswith(
        "이 밖에도 등록된 상품이 더 있어요."
    )


def test_AC_13_22_excluding_every_product_hands_off_without_asking_the_model(claude):
    claude.reply = {
        "action": "ANSWER",
        "answer": "시설하우스 황금향 3kg 가정용이 있어요.",
        "reason": "옵션",
        "sourceRefs": ["product:p-a"],
        "facts": [],
    }

    result = ai.answer_question("시설하우스 황금향 말고 황금향 빼고 뭐 팔아요?", FARM)

    assert result.action == "HANDOFF"
    assert claude.calls == []


def test_AC_13_22_excluded_products_are_not_sent_to_the_model(claude):
    claude.reply = {
        "action": "HANDOFF",
        "answer": None,
        "reason": "x",
        "sourceRefs": [],
        "facts": [],
    }

    ai.answer_question("황금향 말고 선물로 괜찮은 거 있어요?", FARM)

    assert '"product:p-a"' in claude.calls[0]["content"]
    assert '"product:p-b"' not in claude.calls[0]["content"]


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


def test_AC_13_22_model_gets_every_product_and_its_answer_is_checked_against_them(claude):
    claude.reply = {
        "action": "ANSWER",
        "answer": "시설하우스 황금향은 3kg 가정용과 5kg 선물용이 있어요.",
        "reason": "등록 옵션",
        "sourceRefs": ["product:p-a"],
        "facts": [],
    }

    result = ai.answer_question("선물하기 좋은 게 뭐예요?", FARM)

    assert result.action == "ANSWER"
    assert '"product:p-a"' in claude.calls[0]["content"]
    assert '"product:p-b"' in claude.calls[0]["content"]

    payload, sources = grounding.evidence_payload(FARM, ai.strip_personal_info)
    assert not grounding.validate_model_answer(
        "시설하우스 황금향은 10kg도 있어요.", ["product:p-a"], sources, FARM
    )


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


def test_AC_13_22_model_answer_may_cite_only_one_product():
    _, sources = grounding.evidence_payload(FARM, ai.strip_personal_info)
    both = ["product:p-a", "product:p-b"]

    assert not grounding.validate_model_answer("황금향 당도는 12.5Brix예요.", both, sources, FARM)
    assert grounding.validate_model_answer(
        "황금향은 실측 당도 12.0 Brix예요.", ["product:p-b"], sources, FARM
    )
    assert not grounding.validate_model_answer(
        "황금향은 실측 당도 12.5 Brix예요.", ["product:p-b"], sources, FARM
    )


def test_AC_13_22_expected_only_brix_must_say_expected():
    farm = Evidence(farm_products=[HOUSE, PLAIN.model_copy(update={"measured_brix": None})])
    _, sources = grounding.evidence_payload(farm, ai.strip_personal_info)

    assert not grounding.validate_model_answer(
        "황금향 당도는 12.0 Brix예요.", ["product:p-b"], sources, farm
    )
    assert grounding.validate_model_answer(
        "황금향 예상 당도는 12.0 Brix예요.", ["product:p-b"], sources, farm
    )


def test_AC_13_22_destination_fee_question_hands_off_even_with_a_model(claude):
    """모델이 배송비 사실을 골라도 상품을 모르면 서버가 금액 문장을 쓸 수 없어 전달한다(스캔)."""
    claude.reply = {
        "action": "ANSWER",
        "answer": "제주 지역도 배송돼요. 배송비를 안내해 드릴게요.",
        "reason": "배송비",
        "sourceRefs": ["product:p-a"],
        "facts": ["shippingFee", "remoteAreaFee"],
    }

    assert ai.answer_question("제주 배송비 얼마예요?", FARM).action == "HANDOFF"
    assert claude.calls == []


def test_AC_13_22_excluding_a_product_does_not_narrow_to_it(no_model):
    result = ai.answer_question("황금향 말고 뭐 팔아요?", FARM)

    assert result.answer == "농가에 등록된 상품이에요.\n- 시설하우스 황금향: 3kg 가정용, 5kg 선물용"
    assert result.source_refs == ["product:p-a"]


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


def test_AC_13_22_model_answer_may_not_name_an_uncited_product():
    farm = Evidence(farm_products=[HOUSE, PLAIN.model_copy(update={"name": "한라봉"})])
    _, sources = grounding.evidence_payload(farm, ai.strip_personal_info)

    assert not grounding.validate_model_answer(
        "한라봉 실측 당도는 12.5 Brix예요.", ["product:p-a"], sources, farm
    )
    assert grounding.validate_model_answer(
        "시설하우스 황금향 실측 당도는 12.5 Brix예요.", ["product:p-a"], sources, farm
    )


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


@pytest.mark.parametrize(
    ("text", "facts"),
    [
        ("제주도로 보내면 추가 운임 있어요?", []),
        ("섬에도 보내 주세요?", ["shippingFee", "remoteAreaFee"]),
    ],
)
def test_AC_13_22_model_fee_answers_hand_off_without_a_product(claude, text, facts):
    claude.reply = _reply("제주는 도서산간 추가 운임이 붙어요.", ["product:p-a"], facts)

    assert ai.answer_question(text, FARM).action == "HANDOFF"


def test_AC_13_22_follow_up_about_another_product_hands_off(claude):
    claude.reply = _reply("당도는 12.5 Brix예요.", ["product:p-a"], question="황금향 당도는요?")
    history = [{"speaker": "소비자", "text": "시설하우스 황금향 좋네요"}]

    assert ai.answer_question("그럼 그건요?", FARM, history=history).action == "HANDOFF"


def test_AC_13_22_model_answers_start_with_the_cited_product(claude):
    claude.reply = _reply("5kg 선물용 옵션이 있어요.", ["product:p-a"])

    result = ai.answer_question("선물용으로 보낼 거 있어요?", FARM)

    assert result.answer == "시설하우스 황금향: 5kg 선물용 옵션이 있어요."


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
    """'감귤'은 두 제목에 겹쳐 어느 상품인지 모르므로 좁히지 않는다."""
    lines = ai.answer_question("감귤 당도 알려줘", TITLED).answer.splitlines()

    assert len(lines) == 4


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
        (
            [
                FarmProduct(id="p-1", name="한라봉 선물세트", measured_brix=13.0),
                FarmProduct(id="p-2", name="감귤 선물세트 특대", measured_brix=11.0),
            ],
            "선물세트 당도 알려줘",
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


def test_AC_13_22_model_may_repeat_product_names_from_the_cited_faq(claude):
    farm = Evidence(
        farm_products=[
            FarmProduct(id="p-r", name="[제주] 서귀포 레드향 3kg"),
            FarmProduct(id="p-c", name="천혜향 5kg"),
        ],
        faqs=[
            {
                "question": "수확시기는 언제예요?",
                "answer": "레드향은 12월, 천혜향은 1월에 수확해요.",
            }
        ],
    )
    claude.reply = _reply("레드향은 12월, 천혜향은 1월에 수확해요.", ["farm:faq"])

    result = ai.answer_question("수확시기 알려주세요", farm)

    assert result.action == "ANSWER"
    assert result.answer == "레드향은 12월, 천혜향은 1월에 수확해요."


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


def test_AC_13_22_product_citing_answer_may_not_name_another_product_from_the_faq(claude):
    farm = Evidence(
        farm_products=[
            FarmProduct(id="p-a", name="레드향 3kg", options=["3kg"]),
            FarmProduct(id="p-b", name="천혜향 5kg", options=["5kg"]),
        ],
        faqs=[{"question": "수확 언제예요?", "answer": "레드향은 12월, 천혜향은 1월이에요."}],
    )
    claude.reply = _reply("천혜향은 3kg이에요.", ["product:p-a", "farm:faq"])

    assert ai.answer_question("옵션 몇 kg짜리예요? 씨는요?", farm).action == "HANDOFF"


# ---------------- 열두 번째 스캔: 크기 등급 ----------------


@pytest.mark.parametrize(
    "title", ["노지감귤 5kg 2~3번과", "천혜향 3kg 2L", "레드향 3kg×2", "감귤 2S 5kg"]
)
def test_AC_13_22_size_grades_stay_in_product_names(title):
    assert ai.safe_product_name(title) == title


def test_AC_13_22_size_grade_options_are_listed():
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
