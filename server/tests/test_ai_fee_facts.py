"""DEV-587 / AC-13-17: the model picks which registered shipping-fee facts answer a question,
and the server writes the amounts. The model is a stub here; live-model results are in the PR."""

import json
from types import SimpleNamespace

import pytest

from app.ai import service as ai
from app.ai.schemas import Evidence

PAID = Evidence(
    product_id="p-1",
    product_name="서귀포 하우스 감귤",
    shipping_fee_type="SEPARATE",
    shipping_fee=3500,
    remote_area_fee=5000,
    delivery_window=("2026-12-11", "2026-12-20"),
)
BASE_ONLY = "배송비는 3,500원이에요."
WITH_REMOTE = "배송비는 3,500원이에요. 도서산간은 추가 운임 5,000원이 붙어요."


@pytest.fixture
def claude(monkeypatch):
    """A stub model. Set `claude.reply` to a dict (sent as JSON), a string, or an exception."""
    state = SimpleNamespace(reply=None, calls=[])

    class Messages:
        def create(self, *, system, messages, **kwargs):
            state.calls.append({"system": system, "content": messages[0]["content"]})
            if isinstance(state.reply, Exception):
                raise state.reply
            raw = state.reply if isinstance(state.reply, str) else json.dumps(state.reply)
            return SimpleNamespace(content=[SimpleNamespace(type="text", text=raw)])

    monkeypatch.setattr(ai, "_client", lambda timeout: SimpleNamespace(messages=Messages()))
    monkeypatch.setattr(ai.get_settings(), "anthropic_api_key", "test-key")
    return state


def _reply(facts, action="ANSWER", answer="제주도는 도서산간이라 5,000원이 더 붙어요."):
    return {
        "action": action,
        "answer": answer,
        "reason": "근거의 배송비",
        "sourceRefs": ["product:p-1"],
        "facts": facts,
    }


# ---- model path: no rule matched ("추가 요금" is not a fee-rule word) ----


@pytest.mark.parametrize(
    ("facts", "expected"),
    [
        (["shippingFee", "remoteAreaFee"], WITH_REMOTE),
        (["remoteAreaFee"], WITH_REMOTE),
        (["shippingFee"], BASE_ONLY),
    ],
)
def test_AC_13_17_chosen_fee_facts_are_written_from_registered_amounts(claude, facts, expected):
    claude.reply = _reply(facts)

    result = ai.answer_question("제주도에 사는데 추가 요금 있어요?", PAID)

    assert result.action == "ANSWER"
    assert result.answer == expected
    assert result.source_refs == ["product:p-1"]
    assert "제주도는" not in result.answer  # the model's own sentence is not used


def test_AC_13_17_free_shipping_fact_keeps_the_free_shipping_sentence(claude):
    claude.reply = _reply(["shippingFee"])
    ev = PAID.model_copy(update={"shipping_fee_type": "FREE"})

    result = ai.answer_question("제주도에 사는데 추가 요금 있어요?", ev)

    assert result.answer == "무료배송이에요. 도서산간은 추가 운임 5,000원이 붙어요."


@pytest.mark.parametrize(
    "facts",
    [["price"], [{"key": "shippingFee"}], "shippingFee", None, []],
    ids=["unknown", "not-a-string", "not-a-list", "missing", "empty"],
)
def test_AC_13_17_unusable_facts_fall_back_to_the_amount_check(claude, facts):
    """Facts that are not a list of known keys are ignored; the model's own text with an amount
    is still refused (the amount check is unchanged)."""
    claude.reply = _reply(facts)

    result = ai.answer_question("제주도에 사는데 추가 요금 있어요?", PAID)

    assert result.action == "HANDOFF"
    assert result.answer is None


def test_AC_13_17_handoff_with_facts_stays_a_handoff(claude):
    claude.reply = _reply(["shippingFee", "remoteAreaFee"], action="HANDOFF", answer=None)

    result = ai.answer_question("제주도에 사는데 추가 요금 있어요?", PAID)

    assert result.action == "HANDOFF"


def test_AC_13_17_fee_facts_need_a_registered_fee(claude):
    claude.reply = _reply(["shippingFee", "remoteAreaFee"], answer=None)
    ev = Evidence(product_id="p-1", product_name="서귀포 하우스 감귤")

    result = ai.answer_question("제주도에 사는데 추가 요금 있어요?", ev)

    assert result.action == "HANDOFF"


def test_AC_13_17_partly_unanswerable_question_is_handed_off_even_with_fee_facts(claude):
    """A compound question whose other part has no evidence goes to the farm (2026-10-18 rule),
    instead of answering only the fee part."""
    claude.reply = _reply(
        ["remoteAreaFee"], answer="추가 운임이 있어요. 선물 포장은 등록된 정보가 없어요."
    )

    result = ai.answer_question("제주도 추가 요금 있어요? 선물 포장도 되나요?", PAID)

    assert result.action == "HANDOFF"


@pytest.mark.parametrize(
    ("statement", "field"),
    [
        ("제주는 추가 운임 7,000원이에요.", "faq"),
        ("도서산간은 배송하지 않아요.", "faq"),
        ("배송비는 4,000원이에요.", "faq"),
        ("도서산간은 배송하지 않아요.", "small_order_policy"),
    ],
)
def test_AC_13_17_farm_text_that_disagrees_with_the_registered_fee_is_handed_off(
    claude, statement, field
):
    """M-05: when a farm FAQ answer or policy says something else about shipping fees, neither is
    used as the answer."""
    claude.reply = _reply(["shippingFee", "remoteAreaFee"])
    update = (
        {"faqs": [{"question": "제주도는요?", "answer": statement}]}
        if field == "faq"
        else {field: statement}
    )

    result = ai.answer_question("제주도에 사는데 추가 요금 있어요?", PAID.model_copy(update=update))

    assert result.action == "HANDOFF" and result.reason == ai.CONFLICT_REASON


@pytest.mark.parametrize(
    "statement",
    ["배송비는 3,500원이고 도서산간은 5,000원 더 받아요.", "택배는 우체국으로 보내요."],
)
def test_AC_13_17_farm_text_that_agrees_or_is_not_about_fees_does_not_block_the_answer(
    claude, statement
):
    claude.reply = _reply(["shippingFee", "remoteAreaFee"])
    ev = PAID.model_copy(update={"faqs": [{"question": "배송은요?", "answer": statement}]})

    result = ai.answer_question("제주도에 사는데 추가 요금 있어요?", ev)

    assert result.action == "ANSWER" and result.answer == WITH_REMOTE


def test_AC_13_17_model_is_told_to_pick_fee_facts_instead_of_writing_amounts(claude):
    claude.reply = _reply(["shippingFee"])

    ai.answer_question("제주도에 사는데 추가 요금 있어요?", PAID)

    system = claude.calls[0]["system"]
    assert '"facts"' in system and '"shippingFee"' in system and '"remoteAreaFee"' in system
    assert "면제" in system and "흥정" in system  # asking to waive the fee is haggling (M-07)


# ---- fee rule matched without "도서산간": the model decides whether to add the remote fee ----


def test_AC_13_17_fee_question_naming_a_place_gets_the_remote_fee_when_the_model_picks_it(claude):
    claude.reply = _reply(["shippingFee", "remoteAreaFee"])

    result = ai.answer_question("제주 배송비 얼마예요?", PAID)

    assert result.action == "ANSWER"
    assert result.answer == WITH_REMOTE
    assert result.source_refs == ["product:p-1"]
    assert len(claude.calls) == 1


@pytest.mark.parametrize(
    "reply",
    [
        _reply(["shippingFee"]),
        _reply([], answer="배송비는 3,500원이에요."),
        _reply(["shippingFee", "remoteAreaFee"], action="HANDOFF", answer=None),
        "not json",
        TimeoutError("model too slow"),
    ],
    ids=["base-only", "own-text", "handoff", "broken-json", "timeout"],
)
def test_AC_13_17_plain_fee_answer_stays_when_the_model_does_not_pick_the_remote_fee(claude, reply):
    claude.reply = reply

    result = ai.answer_question("서울로 보내면 배송비 얼마예요?", PAID)

    assert result.action == "ANSWER"
    assert result.answer == BASE_ONLY
    assert result.source_refs == ["product:p-1"]
    assert len(claude.calls) == 1


@pytest.mark.parametrize(
    ("question", "ev", "expected"),
    [
        ("도서산간 배송비 얼마예요?", PAID, WITH_REMOTE),
        (
            "배송비 얼마예요?",
            PAID.model_copy(update={"shipping_fee_type": "FREE"}),
            "무료배송이에요. 도서산간은 추가 운임 5,000원이 붙어요.",
        ),
        ("제주 배송비 얼마예요?", PAID.model_copy(update={"remote_area_fee": 0}), BASE_ONLY),
        ("배송비 얼마예요?", PAID, BASE_ONLY),
        ("택배비는 얼마인가요?", PAID, BASE_ONLY),
        ("10키로도 배송비 같아요?", PAID, BASE_ONLY),
    ],
    ids=["remote-word", "free-shipping", "no-remote-fee", "no-place", "no-place-2", "no-place-3"],
)
def test_AC_13_17_no_model_call_when_the_fee_rule_already_says_everything(
    claude, question, ev, expected
):
    claude.reply = AssertionError("the model should not be called")

    result = ai.answer_question(question, ev)

    assert result.answer == expected
    assert claude.calls == []


def test_AC_13_17_without_a_model_key_the_fee_rule_answers_as_before(monkeypatch):
    monkeypatch.setattr(ai.get_settings(), "anthropic_api_key", "")

    result = ai.answer_question("제주 배송비 얼마예요?", PAID)

    assert result.answer == BASE_ONLY


def test_AC_13_17_conflicting_fee_sources_are_handed_off_without_asking_the_model(claude):
    claude.reply = AssertionError("the model should not be called")
    faq = {"question": "제주 배송비 얼마예요?", "answer": "배송비는 4,000원이에요."}
    ev = PAID.model_copy(update={"faqs": [faq]})

    result = ai.answer_question("제주 배송비 얼마예요?", ev)

    assert result.action == "HANDOFF" and result.reason == ai.CONFLICT_REASON
    assert claude.calls == []


def test_AC_13_17_fee_question_with_no_registered_amount_is_not_answered_with_the_delivery_window():
    """DEV-180 stays: a fee question never gets the delivery window, even if the fee is empty."""
    ev = PAID.model_copy(update={"shipping_fee": None})

    result = ai._rule_answer("배송비 얼마예요?", ev)

    assert result is None


@pytest.mark.parametrize(
    "question", ["언제 와요?", "당도 몇이에요?"], ids=["delivery-window", "brix"]
)
def test_AC_13_17_other_rule_answers_never_call_the_model(claude, question):
    claude.reply = AssertionError("the model should not be called")
    ev = PAID.model_copy(update={"measured_brix": 12.4})

    result = ai.answer_question(question, ev)

    assert result.action == "ANSWER"
    assert claude.calls == []


def test_AC_13_17_free_shipping_without_a_remote_fee_does_not_break_other_answers(claude):
    """리뷰 nit: 무료배송인데 추가 운임이 비어 있어도 배송비·당도 답이 예외 없이 나간다."""
    claude.reply = AssertionError("the model should not be called")
    ev = PAID.model_copy(
        update={"shipping_fee_type": "FREE", "remote_area_fee": None, "measured_brix": 12.4}
    )

    assert ai.answer_question("배송비 얼마예요?", ev).answer == "무료배송이에요."
    assert ai.answer_question("당도 몇이에요?", ev).action == "ANSWER"
    assert claude.calls == []
