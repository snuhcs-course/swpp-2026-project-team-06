"""DEV-564: AI chat reads the recent conversation so follow-up questions get answered (AC-13-16)."""

import json
from types import SimpleNamespace

import pytest

from app.ai import service as ai
from app.ai.schemas import Evidence

PAID = Evidence(
    product_id="p-1",
    product_name="하우스 감귤",
    shipping_fee_type="SEPARATE",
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

    def answers(action, answer=None, refs=(), question=None, facts=None):
        reply.clear()
        reply.update(action=action, answer=answer, reason="근거", sourceRefs=list(refs))
        if question is not None:
            reply["question"] = question
        if facts is not None:
            reply["facts"] = list(facts)  # 배송비 사실 고르기(AC-13-17)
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


@pytest.mark.parametrize("action", ["HANDOFF", "ANSWER"])
@pytest.mark.parametrize(
    "restated",
    [
        "제주도로 배송할 때 배송비는 얼마인가요?",
        "울릉도로 보내면 배송비가 얼마인가요?",
        "서울 배송비는 얼마인가요?",
    ],
)
def test_AC_13_16_fee_follow_up_naming_a_place_is_not_answered_with_the_base_fee_only(
    claude, restated, action
):
    """그럼 제주는요?: 규칙은 받는 곳이 도서산간인지 몰라 기본 배송비만 답하게 되므로 전달한다.

    모델이 HANDOFF를 내든 ANSWER를 내든 같다(리뷰 반영).
    """
    claude(action, "배송비는 3,000원이에요.", ["product:p-1"], question=restated)

    result = ai.answer_question("그럼 제주는요?", PAID, history=FEE_TALK)

    assert result.action == "HANDOFF"
    assert result.answer is None


@pytest.mark.parametrize(
    ("evidence", "expected"),
    [
        (
            PAID.model_copy(update={"shipping_fee_type": "FREE", "shipping_fee": 0}),
            "무료배송이에요. 도서산간은 추가 운임 5,000원이 붙어요.",
        ),
        (PAID.model_copy(update={"remote_area_fee": 0}), "배송비는 3,000원이에요."),
    ],
)
def test_AC_13_16_fee_follow_up_naming_a_place_keeps_a_complete_rule_answer(
    claude, evidence, expected
):
    """추가 운임까지 말하는 규칙 답(무료배송), 추가 운임이 없는 상품은 그대로 답한다."""
    claude("HANDOFF", question="제주도로 배송할 때 배송비는 얼마인가요?")

    result = ai.answer_question("그럼 제주는요?", evidence, history=FEE_TALK)

    assert result.action == "ANSWER"
    assert result.answer == expected


@pytest.mark.parametrize(
    ("restated", "facts", "expected"),
    [
        (
            "제주도로 배송할 때 배송비는 얼마인가요?",
            ["shippingFee", "remoteAreaFee"],
            "배송비는 3,000원이에요. 도서산간은 추가 운임 5,000원이 붙어요.",
        ),
        ("서울 배송비는 얼마인가요?", ["shippingFee"], "배송비는 3,000원이에요."),
    ],
)
def test_AC_13_16_AC_13_17_place_follow_up_uses_the_fee_facts_the_model_picked(
    claude, restated, facts, expected
):
    """그럼 제주는요?: 같은 응답에서 모델이 고른 배송비 사실을 서버가 등록 값으로 쓴다."""
    claude("ANSWER", "제주는 추가 운임이 있어요.", ["product:p-1"], question=restated, facts=facts)

    result = ai.answer_question("그럼 제주는요?", PAID, history=FEE_TALK)

    assert result.action == "ANSWER"
    assert result.answer == expected
    assert result.source_refs == ["product:p-1"]


def test_AC_13_16_AC_13_17_place_follow_up_with_picked_facts_but_handoff_is_handed_off(claude):
    """모델이 배송비 사실을 골랐어도 HANDOFF를 냈으면 기본 배송비만 답하지 않고 전달한다."""
    claude(
        "HANDOFF",
        question="제주도로 배송할 때 배송비는 얼마인가요?",
        facts=["shippingFee", "remoteAreaFee"],
    )

    result = ai.answer_question("그럼 제주는요?", PAID, history=FEE_TALK)

    assert result.action == "HANDOFF"


def test_AC_13_16_AC_13_17_weight_follow_up_keeps_the_base_fee_even_if_surcharge_is_picked(claude):
    """그럼 10kg는요?: 받는 곳을 말하지 않으면 모델이 추가 운임을 골라도 기본 배송비 규칙 답이다."""
    claude(
        "ANSWER",
        "배송비가 있어요.",
        ["product:p-1"],
        question="10kg 배송비는 얼마예요?",
        facts=["shippingFee", "remoteAreaFee"],
    )

    result = ai.answer_question("그럼 10kg는요?", PAID, history=FEE_TALK)

    assert result.action == "ANSWER"
    assert result.answer == "배송비는 3,000원이에요."


def test_AC_13_15_AC_13_17_picked_fee_is_handed_off_when_the_page_fee_disagrees(claude):
    """공개 판매 페이지 배송 글이 등록 배송비와 어긋나면 모델이 고른 배송비 답도 쓰지 않는다."""
    page = PAID.model_copy(update={"page_modules": {"delivery": "무료배송으로 보내드려요."}})
    claude("ANSWER", "추가 요금이 있어요.", ["product:p-1"], facts=["shippingFee", "remoteAreaFee"])

    picked = ai._chosen_fee_answer(
        {"action": "ANSWER", "answer": "", "facts": ["shippingFee", "remoteAreaFee"]}, page
    )
    result = ai.answer_question("제주도 사는데 추가 요금 있어요?", page)

    assert picked.action == "HANDOFF"
    assert picked.reason == ai.CONFLICT_REASON
    assert result.action == "HANDOFF"


def test_AC_13_16_remote_area_follow_up_gets_the_registered_surcharge(claude):
    """다시 쓴 질문이 '도서산간'을 말하면 규칙 답이 추가 운임까지 등록 값으로 말한다."""
    claude("HANDOFF", question="도서산간 지역 배송비는 얼마인가요?")

    result = ai.answer_question("섬은요?", PAID, history=FEE_TALK)

    assert result.action == "ANSWER"
    assert result.answer == "배송비는 3,000원이에요. 도서산간은 추가 운임 5,000원이 붙어요."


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
    claude("ANSWER", "두 박스면 40개 들어 있어요.", ["product:p-1"], question="두 박스는요?")
    assert ai.answer_question("그럼 두 박스면요?", PAID, history=history).action == "HANDOFF"

    claude("ANSWER", "한 박스에 20개 들어 있어요.", ["product:p-1"], question="한 박스는요?")
    assert ai.answer_question("다시 알려 주세요", PAID, history=history).action == "HANDOFF"

    # 같은 답이라도 숫자가 없으면 통과한다: 막힌 이유가 앞선 대화에만 있는 숫자임을 확인한다
    claude("ANSWER", "하우스 감귤", ["product:p-1"], question="한 박스에 몇 개예요?")
    assert ai.answer_question("다시 알려 주세요", PAID, history=history).action == "ANSWER"


def test_AC_13_16_sensitive_follow_up_is_handed_off_even_if_the_model_answers(claude):
    """다시 쓴 질문이 전달 주제(M-07)면 모델이 답을 내도 쓰지 않는다."""
    history = [{"speaker": "소비자", "text": "약은 따로 쓰시나요?"}]
    claude("ANSWER", "하우스 감귤", ["product:p-1"], question="농약은 얼마나 자주 치나요?")

    result = ai.answer_question("그건 얼마나 자주요?", PAID, history=history)

    assert result.action == "HANDOFF" and result.answer is None


def test_AC_13_16_restated_question_on_a_farm_handoff_topic_is_handed_off(claude):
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


def test_AC_13_16_answer_without_a_restated_question_is_not_used(claude):
    """앞선 대화를 보냈는데 다시 쓴 질문이 없으면 판정을 할 수 없으므로 전달한다."""
    for missing in (None, "", "   "):
        claude("ANSWER", "하우스 감귤", ["product:p-1"], question=missing)

        result = ai.answer_question("이 상품 이름이 뭐예요?", PAID, history=FEE_TALK)

        assert result.action == "HANDOFF" and result.answer is None


def test_AC_13_16_registered_answer_wins_over_the_model_answer(claude):
    """다시 쓴 질문이 규칙 답(여기서는 같은 FAQ 질문)에 걸리면 모델 답 대신 등록 답을 낸다."""
    claude("ANSWER", "하우스 감귤", ["product:p-1"], question="보관은 어떻게 해요?")
    history = [{"speaker": "소비자", "text": "받으면 바로 먹어야 하나요?"}]

    result = ai.answer_question("그럼 그건 어떻게 해요?", PAID, history=history)

    assert result.action == "ANSWER"
    assert result.answer == PAID.faqs[0]["answer"]
    assert result.source_refs == ["farm:faq"]


def test_AC_13_16_earlier_handoff_topic_is_not_sent_as_context(claude):
    """전달 주제(M-07)에 걸리는 앞선 글과 그 앞의 글은 보내지 않는다. 말한 사람과 상관없다."""
    sent = claude("HANDOFF", question="그럼 가능한가요?")
    bulk = {"speaker": "소비자", "text": "30박스 주문하고 싶어요"}
    later = [
        {"speaker": "소비자", "text": "택배사는 어디예요?"},
        {"speaker": "농가", "text": "우체국 택배로 보내요."},
    ]

    ai.answer_question("그럼 가능한가요?", PAID, history=FEE_TALK + [bulk] + later)
    ai.answer_question("그럼 가능한가요?", PAID, history=later + [bulk])
    ai.answer_question(
        "그럼 가능한가요?", PAID, history=[{"speaker": "농가", "text": "유기농은 아니에요."}]
    )

    assert _history_sent(sent[0]) == later
    for request in sent[1:]:  # 걸리는 글이 맨 뒤면 예전처럼 이번 질문만 보낸다
        assert request["system"] == ai._ANSWER_SYSTEM
        assert "앞선 대화" not in request["content"]


def test_AC_13_16_earlier_farm_handoff_topic_is_not_sent_as_context(claude):
    evidence = PAID.model_copy(update={"handoff_topics": ["선물 포장"]})
    sent = claude("ANSWER", "하우스 감귤", ["product:p-1"])
    history = [{"speaker": "소비자", "text": "선물 포장 되나요?"}]

    result = ai.answer_question("그럼 이름이 뭐예요?", evidence, history=history)

    assert "선물 포장 되나요?" not in sent[0]["content"]
    assert sent[0]["system"] == ai._ANSWER_SYSTEM
    assert result.action == "ANSWER"  # 맥락 없이 이번 질문만으로 답한 예전 동작 그대로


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


def test_AC_13_16_recent_history_reads_only_text_from_this_room(client, login):
    """농가 글은 넣고, 운영자 글·사진만 보낸 메시지·다른 방의 글은 넣지 않는다."""
    from datetime import UTC, datetime

    from sqlalchemy import select

    from app.core.db import get_sessionmaker
    from app.messaging import service as messaging
    from app.messaging.models import Thread, ThreadMessage

    for user in ("u-minji", "u-seojun"):
        started = client.post(
            "/api/messaging/chats",
            headers=login(user) | {"Idempotency-Key": f"dev-564-room-{user}"},
            json={"farmId": "f-hyodon"},
        )
        assert started.status_code in (200, 201), started.text

    with get_sessionmaker()() as db:
        rooms = {
            room.consumer_id: room
            for room in db.scalars(select(Thread).where(Thread.farm_id == "f-hyodon"))
        }
        mine, other = rooms["u-minji"], rooms["u-seojun"]
        before = messaging._recent_history(db, mine, 6)
        rows = [
            (mine.id, "PRODUCER", "우체국 택배로 보내요."),
            (mine.id, "OPERATOR", "운영팀 안내입니다."),
            (mine.id, "CONSUMER", ""),  # 사진만 보낸 메시지
            (other.id, "CONSUMER", "다른 방의 질문이에요."),
            (mine.id, "CONSUMER", "감사합니다."),
        ]
        for n, (thread_id, sender, body) in enumerate(rows):
            db.add(
                ThreadMessage(
                    id=f"m-dev-564-{n}",
                    thread_id=thread_id,
                    sender_type=sender,
                    body=body,
                    created_at=datetime.now(UTC),
                )
            )
            db.flush()

        history = messaging._recent_history(db, mine, 6)
        db.rollback()

    assert history == before + [
        {"speaker": "농가", "text": "우체국 택배로 보내요."},
        {"speaker": "소비자", "text": "감사합니다."},
    ]


def test_AC_13_16_recent_history_stops_at_an_answer_about_another_product(client, login):
    """다른 상품을 근거로 답한 AI 메시지와 그 앞 글은 지금 묻는 상품의 앞선 대화에서 뺀다(리뷰)."""
    from datetime import UTC, datetime

    from sqlalchemy import select

    from app.core.db import get_sessionmaker
    from app.messaging import service as messaging
    from app.messaging.models import Thread, ThreadMessage

    started = client.post(
        "/api/messaging/chats",
        headers=login("u-minji") | {"Idempotency-Key": "dev-564-product"},
        json={"farmId": "f-hyodon"},
    )
    assert started.status_code in (200, 201), started.text

    with get_sessionmaker()() as db:
        room = db.scalars(
            select(Thread).where(Thread.farm_id == "f-hyodon", Thread.consumer_id == "u-minji")
        ).one()
        rows = [
            ("CONSUMER", "한라봉 5kg 배송비 얼마예요?", []),
            ("AI", "배송비는 4,000원이에요.", ["product:p-a"]),
            ("CONSUMER", "감귤은 보관 어떻게 해요?", []),
            ("AI", "서늘한 곳에 두세요.", ["product:p-b:page:storage", "farm:faq"]),
        ]
        for n, (sender, body, refs) in enumerate(rows):
            db.add(
                ThreadMessage(
                    id=f"m-dev-564-p{n}",
                    thread_id=room.id,
                    sender_type=sender,
                    body=body,
                    source_refs=refs,
                    created_at=datetime.now(UTC),
                )
            )
            db.flush()

        about_b = messaging._recent_history(db, room, 6, "p-b")
        about_a = messaging._recent_history(db, room, 6, "p-a")
        unknown = messaging._recent_history(db, room, 6)
        db.rollback()

    assert about_b == [
        {"speaker": "소비자", "text": "감귤은 보관 어떻게 해요?"},
        {"speaker": "AI 안내", "text": "서늘한 곳에 두세요."},
    ]
    assert about_a == []
    assert unknown[-4:] == [
        {"speaker": "소비자", "text": "한라봉 5kg 배송비 얼마예요?"},
        {"speaker": "AI 안내", "text": "배송비는 4,000원이에요."},
        {"speaker": "소비자", "text": "감귤은 보관 어떻게 해요?"},
        {"speaker": "AI 안내", "text": "서늘한 곳에 두세요."},
    ]


def test_DEV_607_taste_follow_up_is_not_answered_by_a_rule_when_restated_without_taste(claude):
    """원래 질문에 '맛'이 있으면 다시 쓴 질문에 그 낱말이 없어도 규칙 답을 쓰지 않는다."""
    claude("HANDOFF", question="이 귤 당도가 어떻게 되나요?")
    ev = PAID.model_copy(update={"measured_brix": 12.4})

    result = ai.answer_question("그럼 맛은요?", ev, history=FEE_TALK)

    assert result.action == "HANDOFF"


def test_DEV_607_taste_question_is_not_answered_with_only_the_shipping_fee(claude):
    """맛과 배송비를 함께 물을 때 모델이 배송비 사실만 고르면 맛 질문이 사라지므로 전달한다."""
    claude("ANSWER", "배송비 안내", facts=["shippingFee"])

    result = ai.answer_question("배송비 얼마고 맛은 어때요?", PAID)

    assert result.action == "HANDOFF"


def test_DEV_607_restated_taste_question_is_not_answered_with_only_the_shipping_fee(claude):
    """다시 쓴 질문만 맛 질문이어도 배송비 사실만 고른 답은 전달한다."""
    claude("ANSWER", "배송비 안내", question="배송비 얼마고 맛있어요?", facts=["shippingFee"])

    result = ai.answer_question("그럼 그건 어때요?", PAID, history=FEE_TALK)

    assert result.action == "HANDOFF"


def test_DEV_607_history_before_a_taste_question_is_not_sent(claude):
    """맛 질문과 그 앞의 글은 모델에 앞선 대화로 보내지 않는다(전달 주제와 같다)."""
    sent = claude("HANDOFF")
    history = [
        {"speaker": "소비자", "text": "5kg 배송비 얼마예요?"},
        {"speaker": "소비자", "text": "귤 맛있어요?"},
        {"speaker": "AI 안내", "text": "농가에 확인을 요청했어요."},
    ]

    ai.answer_question("그럼 그건요?", PAID, history=history)

    assert _history_sent(sent[-1]) == [{"speaker": "AI 안내", "text": "농가에 확인을 요청했어요."}]


def test_DEV_607_taste_word_in_a_farm_message_also_cuts_the_history(claude):
    """맛 낱말은 누가 말했든 맥락을 끊는다(농가·AI 답 포함)."""
    sent = claude("HANDOFF")
    history = [
        {"speaker": "소비자", "text": "5kg 배송비 얼마예요?"},
        {"speaker": "농가", "text": "맛있게 드시려면 냉장 보관하세요."},
        {"speaker": "소비자", "text": "네 감사합니다"},
    ]

    ai.answer_question("그럼 그건요?", PAID, history=history)

    assert _history_sent(sent[-1]) == [{"speaker": "소비자", "text": "네 감사합니다"}]
