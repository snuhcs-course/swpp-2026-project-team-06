"""DEV-564: AI chat reads the recent conversation so follow-up questions get answered (AC-13-16)."""

import json
from types import SimpleNamespace

import pytest

from app.ai import service as ai
from app.ai.schemas import Evidence

PAID = Evidence(
    product_id="p-1",
    product_name="하우스 감귤",
    shipping_fee_type="PAID",
    shipping_fee=3000,
    remote_area_fee=5000,
    faqs=[
        {
            "question": "보관은 어떻게 해요?",
            "answer": "서늘한 곳에 두세요. 냉장 보관하면 2주 정도 두고 드실 수 있어요.",
        }
    ],
)
FEE_TALK = [
    {"speaker": "소비자", "text": "5kg 배송비 얼마예요?"},
    {"speaker": "AI 안내", "text": "배송비는 3,000원이에요."},
]


@pytest.fixture
def claude(monkeypatch):
    """실제 호출 없이 모델 답을 정한다. 보낸 요청은 sent에 남는다."""
    sent: list[dict] = []
    reply: dict = {}

    class Messages:
        def create(self, *, system, messages, **kwargs):
            sent.append({"system": system, "content": messages[0]["content"]})
            raw = json.dumps(reply, ensure_ascii=False)
            return SimpleNamespace(content=[SimpleNamespace(type="text", text=raw)])

    settings = SimpleNamespace(
        anthropic_api_key="test", ai_answer_timeout_seconds=7.5, ai_model="m"
    )
    monkeypatch.setattr(ai, "get_settings", lambda: settings)
    monkeypatch.setattr(ai, "_client", lambda timeout: SimpleNamespace(messages=Messages()))

    def answers(action, answer=None, refs=(), question=None):
        reply.clear()
        reply.update(action=action, answer=answer, reason="근거", sourceRefs=list(refs))
        if question is not None:
            reply["question"] = question
        return sent

    return answers


def _history_sent(request: dict) -> list[dict]:
    content = request["content"]
    start = content.index("\n앞선 대화: ") + len("\n앞선 대화: ")
    return json.loads(content[start : content.index("\n질문: ")])


def test_AC_13_16_request_is_unchanged_without_earlier_messages(claude):
    """앞선 대화가 없으면 프롬프트와 보내는 글이 예전 그대로다(고정 평가 세트 유지)."""
    sent = claude("ANSWER", "하우스 감귤", ["product:p-1"])

    for history in (None, [], [{"speaker": "소비자", "text": "   "}]):
        ai.answer_question("이 상품 이름이 뭐예요?", PAID, history=history)

    assert len(sent) == 3
    for request in sent:
        assert request["system"] == ai._ANSWER_SYSTEM
        assert "앞선 대화" not in request["content"]
        assert request["content"].startswith("근거: ")
        assert request["content"].endswith("\n질문: 이 상품 이름이 뭐예요?")


def test_AC_13_16_earlier_messages_are_sent_sanitized_and_bounded(claude):
    """최근 6개만, 메시지마다 300자까지, 연락처·주소를 지운 복사본으로 보낸다(M-18)."""
    sent = claude("HANDOFF")
    history = [{"speaker": "소비자", "text": f"{n}번째 질문"} for n in range(8)]
    history[-2] = {"speaker": "농가", "text": "010-1234-5678로 연락 주세요. " + "가" * 400}

    ai.answer_question("그럼 그건요?", PAID, history=history)

    earlier = _history_sent(sent[0])
    assert [item["text"] for item in earlier[:4]] == [f"{n}번째 질문" for n in range(2, 6)]
    assert earlier[4]["speaker"] == "농가" and len(earlier[4]["text"]) == ai.HISTORY_TEXT_LIMIT
    assert "010-1234-5678" not in sent[0]["content"]
    assert len(earlier) == ai.HISTORY_MESSAGES == 6
    assert sent[0]["system"] == ai._ANSWER_SYSTEM + ai._HISTORY_SYSTEM
    assert history[-2]["text"].startswith("010-1234-5678")  # 원본은 바꾸지 않는다


def test_AC_13_16_fee_follow_up_gets_the_registered_fee(claude):
    """5kg 배송비 질문 뒤 "그럼 10kg는요?": 다시 쓴 질문으로 규칙 답(등록 배송비)을 낸다."""
    claude("HANDOFF", question="10kg 배송비는 얼마예요?")

    result = ai.answer_question("그럼 10kg는요?", PAID, history=FEE_TALK)

    assert result.action == "ANSWER"
    assert result.answer == "배송비는 3,000원이에요."
    assert result.source_refs == ["product:p-1"]


def test_AC_13_16_storage_follow_up_is_answered_from_the_cited_evidence(claude):
    """보관 질문 뒤 "냉장 보관은요?": 모델이 맥락으로 이해하고 FAQ 근거로 답한다."""
    claude(
        "ANSWER",
        "냉장 보관하면 2주 정도 두고 드실 수 있어요.",
        ["farm:faq"],
        question="냉장 보관은 어떻게 해요?",
    )
    history = [
        {"speaker": "소비자", "text": "받으면 어디에 둬야 해요?"},
        {"speaker": "AI 안내", "text": "서늘한 곳에 두세요."},
    ]

    result = ai.answer_question("냉장 보관은요?", PAID, history=history)

    assert result.action == "ANSWER"
    assert result.answer == "냉장 보관하면 2주 정도 두고 드실 수 있어요."
    assert result.source_refs == ["farm:faq"]


def test_AC_13_16_follow_up_without_evidence_is_handed_off(claude):
    claude("HANDOFF", question="10kg 상품의 원산지는 어디예요?")

    result = ai.answer_question("그럼 10kg는요?", PAID, history=FEE_TALK)

    assert result.action == "HANDOFF" and result.answer is None


def test_AC_13_16_number_that_is_only_in_earlier_messages_is_not_evidence(claude):
    """앞선 대화에만 있는 숫자로 답하면 인용 근거에 없는 숫자라 전달한다."""
    history = [
        {"speaker": "소비자", "text": "한 박스에 몇 개 들어 있어요?"},
        {"speaker": "농가", "text": "한 박스에 20개 들어 있어요."},
    ]
    claude("ANSWER", "두 박스면 40개 들어 있어요.", ["product:p-1"])
    assert ai.answer_question("그럼 두 박스면요?", PAID, history=history).action == "HANDOFF"

    claude("ANSWER", "한 박스에 20개 들어 있어요.", ["product:p-1"])
    assert ai.answer_question("다시 알려 주세요", PAID, history=history).action == "HANDOFF"


def test_AC_13_16_sensitive_follow_up_is_handed_off_even_if_the_model_answers(claude):
    """다시 쓴 질문이 전달 주제(M-07)면 모델이 답을 내도 쓰지 않는다."""
    history = [{"speaker": "소비자", "text": "농약은 치나요?"}]
    claude("ANSWER", "하우스 감귤", ["product:p-1"], question="농약은 얼마나 자주 치나요?")

    result = ai.answer_question("그건 얼마나 자주요?", PAID, history=history)

    assert result.action == "HANDOFF" and result.answer is None


def test_AC_13_16_restated_question_cannot_add_a_farm_handoff_topic_bypass(claude):
    evidence = PAID.model_copy(update={"handoff_topics": ["선물 포장"]})
    claude("ANSWER", "하우스 감귤", ["product:p-1"], question="선물 포장도 되나요?")

    result = ai.answer_question("그것도 되나요?", evidence, history=FEE_TALK)

    assert result.action == "HANDOFF"


def test_AC_13_16_current_question_still_goes_through_the_rules_first(claude):
    """이번 질문이 규칙에 걸리면 앞선 대화와 상관없이 규칙 답이고 모델을 부르지 않는다."""
    sent = claude("HANDOFF")
    history = [{"speaker": "소비자", "text": "보관은 어떻게 해요?"}]

    fee = ai.answer_question("배송비 얼마예요?", PAID, history=history)
    refund = ai.answer_question("그럼 환불해 주세요", PAID, history=history)

    assert fee.answer == "배송비는 3,000원이에요."
    assert refund.action == "HANDOFF"
    assert sent == []


def test_AC_13_16_restated_question_that_repeats_the_question_changes_nothing(claude):
    """다시 쓴 질문이 이번 질문과 같으면 모델 답을 그대로 검증해 쓴다."""
    claude("ANSWER", "하우스 감귤", ["product:p-1"], question="이 상품 이름이 뭐예요?")

    result = ai.answer_question("이 상품 이름이 뭐예요?", PAID, history=FEE_TALK)

    assert result.action == "ANSWER" and result.answer == "하우스 감귤"


# ---------------- 채팅 전송: 같은 방의 앞선 대화를 넘긴다 ----------------


def _send(client, headers, text=None, n=0, **extra):
    body = {"text": text} if text is not None else {}
    return client.post(
        "/api/messaging/chats/f-hyodon/messages",
        headers=headers | {"Idempotency-Key": f"dev-564-{n}"},
        json=body | extra,
    )


def test_AC_13_16_chat_send_passes_recent_text_messages_in_order(client, login, monkeypatch):
    """질문과 AI 답은 넘기고, 전달 안내('AI가 답하기 어려운…')와 이모티콘은 넘기지 않는다."""
    from app.messaging.emoticons import EMOTICONS

    headers = login("u-minji")
    started = client.post(
        "/api/messaging/chats",
        headers=headers | {"Idempotency-Key": "dev-564-start"},
        json={"farmId": "f-hyodon"},
    )
    assert started.status_code in (200, 201), started.text
    seen: list[list[dict]] = []
    original = ai.answer_question

    def recording(question, evidence, enabled=True, history=None):
        seen.append(history)
        return original(question, evidence, enabled, history=history)

    monkeypatch.setattr(ai, "answer_question", recording)

    first = _send(client, headers, "등록된 당도 수치는 얼마예요?", 1).json()
    forwarded = _send(client, headers, "원산지가 어디예요?", 2).json()
    assert _send(client, headers, n=3, emoticonId=next(iter(EMOTICONS))).status_code < 300
    _send(client, headers, "그럼 그건요?", 4)

    assert forwarded["reply"]["handoffStatus"] == "FORWARDED"
    assert seen[0] == [{"speaker": "소비자", "text": "택배사는 어디로 보내세요?"}]  # 시드 메시지
    assert seen[-1] == seen[0] + [
        {"speaker": "소비자", "text": "등록된 당도 수치는 얼마예요?"},
        {"speaker": "AI 안내", "text": first["reply"]["body"]},
        {"speaker": "소비자", "text": "원산지가 어디예요?"},
    ]


def test_AC_13_16_chat_send_passes_only_the_last_six_messages(client, login, monkeypatch):
    headers = login("u-minji")
    client.post(
        "/api/messaging/chats",
        headers=headers | {"Idempotency-Key": "dev-564-start"},
        json={"farmId": "f-hyodon"},
    )
    seen: list[list[dict]] = []
    original = ai.answer_question

    def recording(question, evidence, enabled=True, history=None):
        seen.append(history)
        return original(question, evidence, enabled, history=history)

    monkeypatch.setattr(ai, "answer_question", recording)

    for n in range(5):
        _send(client, headers, "등록된 당도 수치는 얼마예요?", n)

    assert len(seen[-1]) == ai.HISTORY_MESSAGES
    assert [item["speaker"] for item in seen[-1]] == ["소비자", "AI 안내"] * 3
