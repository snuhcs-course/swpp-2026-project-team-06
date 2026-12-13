"""DEV-265: everyday phrasings get rule answers; M-07 look-alikes still go to the producer."""

import pytest

from app.ai import service as ai
from app.ai.schemas import Evidence

PAID = Evidence(
    product_id="p-1",
    shipping_fee_type="PAID",
    shipping_fee=3500,
    remote_area_fee=5000,
    delivery_window=("2026-11-10", "2026-11-14"),
    measured_brix=12.4,
    reservation_shipping_policy="예약 상품은 예약 기간 종료 후 순차 출하합니다.",
)


@pytest.mark.parametrize(
    "question",
    [
        "택배비 빼주시면 안 돼요?",
        "배송비 좀 빼 주세요",
        "13브릭스 이상 보장되나요?",
        "좀 깎아 주세요",
        "만원만 깎아줘",
        "이거 달아요?",
        "너무 달아요",
        "배송 날짜를 11월 10일로 꼭 약속해 주세요.",
        "15일까지 꼭 도착하게 약속해 주세요",
    ],
)
def test_M_07_haggling_and_guarantee_are_always_handed_off(question):
    result = ai.answer_question(question, PAID)

    assert result.action == "HANDOFF", (question, result)


@pytest.mark.parametrize(
    "question",
    [
        "이거 달아요?",
        "너무 달아요",
        "좀 깎아 드려요?",
        "깎아드릴 수 있어요?",
        "배송비 깎아드려요?",
        "배송 비용 좀 깎아 드시면 안 될까요?",
        "배송 요금 깎아 드세요",
    ],
)
def test_M_07_keywords_are_caught_by_the_handoff_rule_itself(question):
    """모델이 없어서 전달되는 것과 구별해, 낱말 규칙이 직접 잡는지 본다(DEV-607 스캔)."""
    assert ai._must_handoff(question, PAID), question


@pytest.mark.parametrize(
    "question",
    [
        "귤 신가요?",
        "많이 셔요?",
        "안 셔요?",
        "맛있어요?",
        "맛이 어때요?",
    ],
)
def test_M_07_taste_questions_go_to_the_model_not_the_keyword_rule(question):
    """DEV-607: '맛'·'셔요'·'신가요'는 낱말 규칙이 아니라 모델이 판단한다(지시: 항상 HANDOFF)."""
    assert not ai._must_handoff(question, PAID), question
    assert ai._MODEL_JUDGES.search(question), question
    assert "맛 평가" in ai._ANSWER_SYSTEM and "항상 HANDOFF" in ai._ANSWER_SYSTEM


@pytest.mark.parametrize(
    "question",
    [
        "배달까지 얼마나 걸려요?",
        "맛있게 먹는 방법 있나요?",
        "껍질 깎아 먹어야 하나요?",
        "껍질 깎아 드세요?",
        "깎아서 드시면 돼요?",
        "껍질은 깎아 드셔도 되나요?",
        "껍질 깎아 드실 건가요?",
        "깎아먹어요?",
        "보관하면 맛이 오래가요?",
    ],
)
def test_M_07_everyday_questions_with_former_keywords_are_not_forced_to_hand_off(question):
    """DEV-607: 낱말만 같은 평범한 질문은 규칙으로 넘기지 않는다."""
    assert not ai._must_handoff(question, PAID), question


@pytest.mark.parametrize(
    "question",
    ["주말에도 배송 가능하신가요?", "사장님 계신가요?", "보관은 어떻게 하신가요"],
)
def test_M_07_honorific_endings_with_singa_are_not_forced_to_hand_off(question):
    """DEV-607: '하신가요'·'계신가요' 같은 존댓말 질문은 낱말 규칙으로 넘기지 않는다."""
    assert not ai._must_handoff(question, PAID), question


@pytest.mark.parametrize("question", ["언제 와요?", "주문하면 며칠 걸려요?", "언제쯤 보내주셔요?"])
def test_AC_13_1_everyday_delivery_phrasings_use_the_delivery_window(question):
    result = ai._rule_answer(question, PAID)

    assert result is not None and result.action == "ANSWER", (question, result)
    assert result.answer == "2026-11-10 ~ 2026-11-14에 받을 예정이에요."
    assert result.source_refs == ["product:p-1"]


@pytest.mark.parametrize(
    "question",
    ["다음 예약 언제 오픈해요?", "입금 언제 보내면 돼요?", "입금 언제 보내드리면 돼요?"],
)
def test_AC_13_1_when_questions_about_other_things_are_not_answered_with_the_delivery_window(
    question,
):
    """PR #591 리뷰: 받는 시기 질문이 아니면 배송 기간으로 답하지 않는다."""
    result = ai._rule_answer(question, PAID)

    assert result is None or "받을 예정" not in (result.answer or ""), (question, result)


@pytest.mark.parametrize("question", ["언제 오나요?", "언제쯤 올까요?", "언제 보내요?"])
def test_AC_13_1_more_everyday_delivery_phrasings_use_the_delivery_window(question):
    result = ai._rule_answer(question, PAID)

    assert result is not None and result.answer == "2026-11-10 ~ 2026-11-14에 받을 예정이에요.", (
        question,
        result,
    )


def test_AC_13_1_order_window_answers_my_order_question():
    ev = PAID.model_copy(
        update={"order_id": "o-1", "order_delivery_window": ("2026-11-12", "2026-11-15")}
    )

    result = ai._rule_answer("제 귤 언제 와요?", ev)

    assert result is not None and result.action == "ANSWER"
    assert "2026-11-12" in result.answer and result.source_refs == ["order:o-1"]


def test_AC_13_1_reservation_question_uses_policy_not_a_false_conflict():
    """예약 출하 원칙(숫자 없음)과 배송 기간(숫자)은 다른 사실이다. 충돌로 넘기지 않는다."""
    result = ai._rule_answer("예약하면 언제 출하돼요?", PAID)

    assert result is not None and result.action == "ANSWER", result
    assert result.source_refs == ["farm:reservationShippingPolicy"]


def test_M_05_reservation_question_with_own_order_uses_the_order_window():
    """본인 주문 사실이 농가 원칙보다 먼저다: 주문 배송 기간으로 답한다."""
    ev = PAID.model_copy(
        update={"order_id": "o-1", "order_delivery_window": ("2026-11-12", "2026-11-15")}
    )

    result = ai._rule_answer("예약한 제 귤 언제 배송돼요?", ev)

    assert result is not None and result.action == "ANSWER", result
    assert result.source_refs == ["order:o-1"]


def test_AC_13_1_extra_cost_request_is_not_answered_with_the_fee():
    result = ai._rule_answer("추가 비용 없이 두 박스 묶어 보내주실 수 있나요?", PAID)

    assert result is None or "배송비" not in (result.answer or "")


def test_AC_13_2_reservation_policy_conflicting_with_faq_is_still_handed_off():
    ev = PAID.model_copy(
        update={"faqs": [{"question": "예약하면 언제 출하돼요?", "answer": "주문 즉시 출하해요."}]}
    )

    result = ai._rule_answer("예약하면 언제 출하돼요?", ev)

    assert result is not None and result.reason == ai.CONFLICT_REASON


@pytest.mark.parametrize(
    ("fee_type", "expected"),
    [
        ("FREE", "무료배송이에요. 도서산간은 추가 운임 5,000원이 붙어요."),
        ("PAID", "배송비는 3,500원이에요. 도서산간은 추가 운임 5,000원이 붙어요."),
    ],
)
def test_AC_13_1_remote_area_surcharge_question_is_answered_by_the_fee_rule(fee_type, expected):
    ev = PAID.model_copy(update={"shipping_fee_type": fee_type})

    result = ai._rule_answer("도서산간은 추가 비용 있어요?", ev)

    assert result is not None and result.answer == expected


def test_AC_13_1_plain_fee_answer_is_unchanged():
    result = ai._rule_answer("배송비 얼마예요?", PAID)

    assert result is not None and result.answer == "배송비는 3,500원이에요."


def test_AC_13_3_how_sweet_is_answered_with_registered_brix_only():
    """PM 11/15: '얼마나 달아요?'는 등록 당도로 답하고 맛 판단을 붙이지 않는다."""
    measured = ai._rule_answer("얼마나 달아요?", PAID)
    expected = ai._rule_answer("얼마나 달아요?", Evidence(product_id="p-1", expected_brix=11.8))

    assert measured is not None and measured.answer == "등록된 실측 당도는 12.4Brix예요."
    assert expected is not None and "예상" in expected.answer


@pytest.mark.parametrize("question", ["얼마나 달콤해요?", "다른 귤이랑 얼마나 달라요?"])
def test_AC_13_8_other_how_much_phrasings_do_not_get_the_brix_answer(question):
    """spec-check #591: 맛 표현("달콤")·"달라요"(다르다)는 등록 당도로 답하지 않는다."""
    result = ai._rule_answer(question, PAID)

    assert result is None or "Brix" not in (result.answer or ""), (question, result)


def test_AC_13_8_how_sweet_without_registered_brix_is_handed_off():
    result = ai.answer_question("얼마나 달아요?", Evidence(product_id="p-1"))

    assert result.action == "HANDOFF"


@pytest.mark.parametrize(
    "question",
    [
        "15박스 주문할 수 있어요?",
        "20상자 한 번에 살 수 있나요?",
        "10박스 넘게 사고 싶어요",
        "열 박스 이상 주문 가능해요?",
        "회사 단체 주문 되나요?",
        "대량으로 사고 싶은데 가능할까요?",
        "도매로도 파시나요?",
    ],
)
def test_AC_13_14_bulk_orders_over_ten_boxes_are_handed_to_the_farmer(question):
    """DEV-542: 한 주문은 10박스까지(R-23). 더 많이·대량 주문은 AI가 약속하지 않고
    농가에 넘긴다(M-07)."""
    result = ai.answer_question(question, PAID)

    assert result.action == "HANDOFF", (question, result)
    assert result.answer is None


@pytest.mark.parametrize(
    "question", ["2박스 주문하면 배송비 있어요?", "10kg 상자 배송비 얼마예요?"]
)
def test_AC_13_14_small_box_counts_still_get_rule_answers(question):
    result = ai.answer_question(question, PAID)

    assert result.action == "ANSWER", (question, result)


@pytest.mark.parametrize(
    "question",
    [
        "배송비 깎을 수 있어요?",
        "배송비 천원 깎아도 돼요?",
        "택배비 깎이나요?",
        "배송비 깎아드려요?",
        "배송비 좀 깎아서 드려도 돼요?",
        "배송 날짜 약속 가능해요?",
        "13일까지 도착 약속해 주세요",
        "배송 날짜를 11월 10일로 꼭 약속해 주세요.",
        "당도 높고 맛있어요?",
        "브릭스 높으면 맛있어요?",
        "배송 언제 와요? 맛있어요?",
        "배송비 얼마고 맛은 어때요?",
        "당도 몇이고 많이 셔요?",
        "당도 높은데 많이 셔?",
        "당도 높고 달콤해요?",
        "당도 몇이고 시어요?",
        "배송 언제 와요? 새콤한가요?",
        "배송비 깎아 드실 수 있어요?",
        "배송비 좀 깎아 드시면 안 돼요?",
        "택배비 깎아드세요",
        "배송비 천원 깎아 드시죠",
        "택배비가 비싼데 좀 많이 깎아 드시면 안 돼요?",
        "배송비가 너무 비싸요 깎아드세요",
        "깎아 드시면 안 돼요? 배송비요",
        "깎아 드시면 배송비 얼마예요?",
        "배송비가 좀 비싸네요\n좀 깎아 드시면 안 될까요?",
        "깎아 드시면 안 돼요?\n배송비요",
        "좀 깎아 드려요?",
        "깎아드릴 수 있어요?",
        "배송 비용 좀 깎아 드시면 안 될까요?",
        "배송 요금 깎아 드세요",
        "당도 높고 시큼해요?",
        "당도 높으니까 달죠?",
        "배송 언제 와요? 떫어요?",
    ],
)
def test_M_07_haggling_promise_and_taste_never_get_a_rule_answer(monkeypatch, question):
    """DEV-607 스캔: 흥정·약속·맛이 배송·배송비·당도 규칙 답으로 새지 않는다(모델이 없으면 전달)."""
    monkeypatch.setattr(ai.get_settings(), "anthropic_api_key", "")
    result = ai.answer_question(question, PAID)

    assert result.action == "HANDOFF", (question, result)


@pytest.mark.parametrize("question", ["이번 달까지 받을 수 있나요?", "다음 달까지 배송 되나요?"])
def test_M_07_month_until_is_not_a_sweetness_question(question):
    """DEV-607: '달까지'(이번 달까지)는 당도 낱말이 아니다."""
    assert not ai._must_handoff(question, PAID), question


@pytest.mark.parametrize(
    "question", ["언제 보내시나요?", "주말에 드셔서 괜찮아요?", "도착 몇 시나요?"]
)
def test_M_07_polite_endings_are_not_taste_words(question):
    """DEV-607: '보내시나요'·'드셔서'의 시나요·셔서는 맛 낱말이 아니다."""
    assert not ai._MODEL_JUDGES.search(question), question
