"""DEV-607: greetings get a fixed intro instead of a farmer handoff (AC-13-19), casual (반말)
questions are treated like polite ones (AC-13-20), and model answers get tidy line breaks
(AC-13-21). The model is a stub here; live-model results are in the PR."""

import json
import uuid
from types import SimpleNamespace

import pytest
from sqlalchemy import update

from app.ai import service as ai
from app.ai.schemas import Evidence
from app.core.db import get_sessionmaker
from app.messaging.models import Thread

PAID = Evidence(
    product_id="p-1",
    product_name="서귀포 하우스 감귤",
    shipping_fee_type="SEPARATE",
    shipping_fee=3500,
    remote_area_fee=5000,
    delivery_window=("2026-12-11", "2026-12-20"),
)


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


# ---- AC-13-19: greetings and thanks ----


@pytest.mark.parametrize(
    "text",
    [
        "안녕하세요",
        "안녕하세요!",
        "안녕하세요~ 반갑습니다 ㅎㅎ",
        "사장님 안녕하세요",
        "안녕",
        "하이",
        "Hello!",
        "안녕하세요🙂",
        "잘 부탁드려요",
        "안녕 하세요",
        "농가님 안녕하세요",
        "안녕하세여",
        "하이요",
        "안녕하신가요",
        "사장님 안녕하신가요?",
        "안녕하세요 (꾸벅꾸벅)",
    ],
)
def test_AC_13_19_greeting_gets_the_intro_without_calling_the_model(claude, text):
    result = ai.answer_question(text, PAID)
    assert result.action == "ANSWER"
    assert result.answer == ai.GREETING_REPLY
    assert result.source_refs == []
    assert result.reason == ""  # no "근거:" line under a greeting
    assert claude.calls == []


@pytest.mark.parametrize(
    "text",
    [
        "감사합니다",
        "고마워요!",
        "감사해",
        "감사합니다😊",
        "감사합니다♡",
        "감사합니다 :)",
        "감사합니다 (꾸벅)",
        "Thank you",
        "고마워용",
        "감사 합니다",
        "감사합니당",
        "감사합니다 좋은 하루 되세요",
        "감사해용",
        "ㄱㅅ",
        "수고 많으세요",
    ],
)
def test_AC_13_19_thanks_gets_a_short_reply(claude, text):
    result = ai.answer_question(text, PAID)
    assert result.action == "ANSWER"
    assert result.answer == ai.THANKS_REPLY
    assert claude.calls == []


def test_AC_13_19_greeting_works_without_an_api_key(monkeypatch):
    monkeypatch.setattr(ai.get_settings(), "anthropic_api_key", "")
    assert ai.answer_question("안녕하세요", PAID).answer == ai.GREETING_REPLY


@pytest.mark.parametrize(
    "text",
    [
        "안녕하세요, 배송 언제 돼요?",  # greeting + question: normal flow
        "안녕하세요 환불하고 싶어요",  # greeting + handoff topic: still handed off
        "감사합니다 근데 맛있나요?",
    ],
)
def test_AC_13_19_greeting_with_a_question_takes_the_normal_flow(claude, text):
    result = ai.answer_question(text, PAID)
    assert result.answer != ai.GREETING_REPLY
    assert result.answer != ai.THANKS_REPLY


def test_AC_13_19_greeting_with_a_handoff_topic_is_still_handed_off(claude):
    assert ai.answer_question("안녕하세요 환불하고 싶어요", PAID).action == "HANDOFF"
    assert ai.answer_question("안녕하세요 귤 맛 어때요?", PAID).action == "HANDOFF"


def test_AC_13_19_greeting_then_delivery_question_gets_the_delivery_rule(claude):
    # 인사가 섞인 질문은 지금 흐름 그대로: 받는 시기 규칙 답
    result = ai.answer_question("안녕하세요, 배송 언제 돼요?", PAID)
    assert result.action == "ANSWER"
    assert "2026-12-11" in result.answer


def test_AC_13_19_farm_handoff_topic_beats_a_greeting(claude):
    # 농가가 전달 주제로 정한 낱말이 있으면 인사로 보지 않는다
    ev = PAID.model_copy(update={"handoff_topics": ["사장님"]})
    assert ai.answer_question("사장님 안녕하세요", ev).action == "HANDOFF"
    # 인사 낱말 자체를 전달 주제로 둔 농가도 존중한다
    thanks = PAID.model_copy(update={"handoff_topics": ["감사"]})
    assert ai.answer_question("감사합니다", thanks).action == "HANDOFF"


@pytest.mark.parametrize("text", ["안녕하세요 배송님", "들어가세요?"])
def test_AC_13_19_words_that_only_look_like_small_talk_are_not_greeted(claude, text):
    result = ai.answer_question(text, PAID)
    assert result.answer not in (ai.GREETING_REPLY, ai.FAREWELL_REPLY)


def test_AC_13_19_disabled_ai_does_not_answer_greetings(claude):
    assert ai.answer_question("안녕하세요", PAID, enabled=False).action == "DISABLED"


def test_AC_13_19_greeting_does_not_create_a_farmer_inquiry(client, login):
    """End to end: a greeting gets the intro and leaves no open question for the farmer."""
    consumer, producer = login("u-seojun"), login("u-kang")
    with get_sessionmaker()() as session, session.begin():
        session.execute(
            update(Thread).where(Thread.id == "thread-kang-seojun").values(ai_mode="AUTO")
        )
    sent = client.post(
        "/api/messaging/chats/f-kang/messages",
        headers=consumer | {"Idempotency-Key": str(uuid.uuid4())},
        json={"text": "안녕하세요"},
    )
    assert sent.status_code == 200, sent.text
    reply = sent.json()["reply"]
    assert reply["senderType"] == "AI"
    assert reply["body"] == ai.GREETING_REPLY
    assert reply["handoffStatus"] is None
    open_questions = client.get(
        "/api/messaging/questions", headers=producer, params={"status": "OPEN"}
    ).json()
    rows = open_questions["items"]
    assert all(q.get("question") != "안녕하세요" for q in rows)
    assert sent.json()["message"]["needsHuman"] is False


@pytest.mark.parametrize(
    "text", ["안녕히 계세요", "네 안녕히가세요", "좋은 하루 되세요", "수고하세요 ^^", "들어가세요~"]
)
def test_AC_13_19_farewell_gets_a_closing_reply(claude, text):
    # 작별 인사에는 첫인사 안내가 아니라 마무리 답
    result = ai.answer_question(text, PAID)
    assert result.action == "ANSWER"
    assert result.answer == ai.FAREWELL_REPLY
    assert result.reason == ""
    assert claude.calls == []


# ---- AC-13-20: casual (반말) questions ----


@pytest.mark.parametrize(
    "text",
    ["언제 보내줘?", "언제 보내주세요?", "언제 와?", "며칠 걸려?", "언제 보내니?"],
)
def test_AC_13_20_casual_delivery_questions_get_the_rule_answer(claude, text):
    result = ai.answer_question(text, PAID)
    assert result.action == "ANSWER"
    assert result.answer == "2026-12-11 ~ 2026-12-20에 받을 예정이에요."
    assert claude.calls == []


@pytest.mark.parametrize("text", ["배송비 얼마야?", "택배비 얼마임?"])
def test_AC_13_20_casual_fee_questions_get_the_rule_answer(claude, text):
    assert ai.answer_question(text, PAID).answer == "배송비는 3,500원이에요."


def test_AC_13_20_casual_bargaining_is_still_handed_off(claude):
    assert ai.answer_question("배송비 빼줘", PAID).action == "HANDOFF"
    assert claude.calls == []


def test_AC_13_20_taking_it_out_of_the_fridge_is_not_haggling():
    # "빼줘야"는 냉장고에서 꺼내는 말이지 배송비를 빼 달라는 흥정이 아니다
    assert ai._HANDOFF.search("냉장고에서 빼줘야 돼?") is None


@pytest.mark.parametrize(
    "text",
    [
        "배송비 빼줘야지",
        "배송비 좀 빼줘야 하는 거 아니에요?",
        "택배비 빼줘야 되는 거 아냐?",
        "천원만 빼줘야지",
        "500원 빼줘야 하는 거 아냐?",
    ],
)
def test_AC_13_20_casual_fee_haggling_is_handed_off(claude, text):
    # 금액 낱말과 함께면 "빼줘야"도 흥정이다. 배송비 금액으로 답하지 않는다
    assert ai.answer_question(text, PAID).action == "HANDOFF"
    assert claude.calls == []


@pytest.mark.parametrize(
    "text",
    [
        "입금 언제 보내줘야 돼요?",
        "사진 언제 보내줘?",
        "돈 언제 보내줘?",
        "사진은 언제 보내줘?",
        "입금은 언제 보내요?",
        "송금은 언제 보내줘?",
        "언제 입금 보내줘?",
    ],
)
def test_AC_13_20_sending_money_or_photos_is_not_a_delivery_question(text):
    # 소비자가 보내는 것(입금·사진)을 묻는 말에 받는 시기 규칙 답을 내지 않는다
    assert "2026-12-11" not in (ai.answer_question(text, PAID).answer or "")


@pytest.mark.parametrize(
    "text",
    ["돈 보냈는데 언제 와요?", "입금했는데 언제 보내줘요?", "언제 입금하면 언제 받을 수 있어요?"],
)
def test_AC_13_20_paid_then_asking_when_it_arrives_is_a_delivery_question(text):
    result = ai.answer_question(text, PAID)
    assert result.action == "ANSWER"
    assert "2026-12-11" in result.answer


def test_AC_13_20_prompt_tells_the_model_to_ignore_tone(claude):
    claude.reply = {"action": "HANDOFF", "answer": None, "reason": "근거 없음", "sourceRefs": []}
    ai.answer_question("이거 냉장고에 넣어야 돼?", PAID)
    assert "반말" in claude.calls[0]["system"]
    assert "말투만으로 HANDOFF하지 않는다" in claude.calls[0]["system"]


# ---- AC-13-21: line breaks in model answers ----


@pytest.mark.parametrize(
    ("raw", "tidy"),
    [
        # a break in the middle of a sentence is joined
        ("받으신 뒤에는 서늘한 곳에\n보관해 주세요.", "받으신 뒤에는 서늘한 곳에 보관해 주세요."),
        # sentences in one paragraph flow together, as on the sales-page preview (reflow_prose)
        ("서늘한 곳에 두세요.\n냉장은 피해 주세요.", "서늘한 곳에 두세요. 냉장은 피해 주세요."),
        # blank lines between paragraphs collapse to one
        ("첫 문단이에요.\n\n\n\n둘째 문단이에요.", "첫 문단이에요.\n\n둘째 문단이에요."),
        # list items and short lines are left alone
        (
            "구성은 이래요:\n- 5kg 한 상자\n- 10kg 한 상자",
            "구성은 이래요:\n- 5kg 한 상자\n- 10kg 한 상자",
        ),
        # label lines (보관:, 세척:) stay on their own lines
        (
            "보관: 서늘한 곳 냉장 보관\n세척: 먹기 전 흐르는 물",
            "보관: 서늘한 곳 냉장 보관\n세척: 먹기 전 흐르는 물",
        ),
        ("5kg\n10kg", "5kg\n10kg"),
        # stray spaces around lines go away
        ("  서늘한 곳에 두세요.  \n  ", "서늘한 곳에 두세요."),
    ],
)
def test_AC_13_21_tidy_answer(raw, tidy):
    assert ai.tidy_answer(raw) == tidy


def test_AC_13_21_model_answers_are_tidied_before_they_are_returned(claude):
    # 검증을 통과한 모델 답은 tidy_answer를 거쳐 나간다(문장 중간 줄바꿈이 붙는다)
    faq = Evidence(
        faqs=[{"question": "보관은 어떻게 해요?", "answer": "서늘한 곳에 보관해 주세요."}]
    )
    claude.reply = {
        "action": "ANSWER",
        "answer": "서늘한 곳에\n보관해 주세요.",
        "reason": "FAQ",
        "sourceRefs": ["farm:faq"],
    }
    result = ai.answer_question("보관 어떻게 해?", faq)
    assert result.action == "ANSWER"
    assert result.answer == "서늘한 곳에 보관해 주세요."
    assert len(claude.calls) == 1


def test_AC_13_21_tidy_answer_keeps_every_character():
    raw = "하우스에서 키운 감귤이라\n껍질이 얇아요.\n\n\n상자는 완충재로 감싸서 보내요."
    assert ai.tidy_answer(raw).replace(" ", "").replace("\n", "") == raw.replace(" ", "").replace(
        "\n", ""
    )
