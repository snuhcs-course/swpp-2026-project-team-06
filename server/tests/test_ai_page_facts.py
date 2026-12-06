"""DEV-510: AI chat answers from the product's published page sections (AC-13-15)."""

import json
from types import SimpleNamespace

from sqlalchemy import select

from app.ai import grounding
from app.ai import service as ai
from app.ai.schemas import Evidence

PAGE = {
    "schemaVersion": 1,
    "hiddenSectionIds": ["faq"],
    "modules": [
        {"id": "summary", "texts": [{"fieldKey": "summary", "value": "제주 서귀포 하우스 감귤"}]},
        {"id": "taste", "texts": [{"fieldKey": "taste", "value": "새콤달콤하고 과즙이 많아요"}]},
        {
            "id": "composition",
            "texts": [
                {"fieldKey": "composition", "value": "5kg 한 박스"},
                {"fieldKey": "composition", "value": "  "},
            ],
            "photos": [{"uri": "/api/source-media/x", "alt": "상자 사진"}],
        },
        {"id": "pieceCount", "texts": [{"fieldKey": "pieceCount", "value": "5kg: 40~50과"}]},
        {"id": "packagePhoto", "texts": [], "photos": [{"uri": "/api/source-media/y", "alt": ""}]},
        {
            "id": "storage",
            "texts": [
                {"fieldKey": "storage", "value": "받은 뒤 서늘한 곳에 두세요."},
                {"fieldKey": "storage", "value": "냉장 보관하면 7일 정도 두고 드실 수 있어요."},
            ],
        },
        {"id": "appearanceFaq", "texts": [{"fieldKey": "appearanceFaq", "value": "숨긴 섹션 글"}]},
    ],
}


def _evidence(**changes) -> Evidence:
    base = {
        "product_id": "p-1",
        "product_name": "하우스 감귤",
        "page_modules": grounding.page_module_texts(PAGE),
        "option_labels": ["5kg"],
    }
    return Evidence(**(base | changes))


def _fake_claude(monkeypatch, answer: str, refs: list[str] | None = None):
    """보낸 요청을 기록하고, 정한 답과 sourceRefs(없으면 마지막으로 보낸 근거)를 돌려준다."""
    sent: list[dict] = []

    class Messages:
        def create(self, *, system, messages, **kwargs):
            content = messages[0]["content"]
            payload = json.loads(content[len("근거: ") : content.index("\n질문: ")])
            sent.append({"system": system, "evidence": payload["evidence"]})
            cited = refs if refs is not None else [payload["evidence"][-1]["sourceRef"]]
            raw = json.dumps(
                {"action": "ANSWER", "answer": answer, "reason": "근거", "sourceRefs": cited},
                ensure_ascii=False,
            )
            return SimpleNamespace(content=[SimpleNamespace(type="text", text=raw)])

    monkeypatch.setattr(ai, "_client", lambda timeout: SimpleNamespace(messages=Messages()))
    return sent


def test_AC_13_15_page_text_keeps_allowed_visible_sections_only():
    """허용 섹션의 글만 담는다: 맛·소개·사진 섹션, 숨긴 섹션, 빈 문단은 근거가 아니다."""
    texts = grounding.page_module_texts(PAGE)

    assert texts == {
        "composition": "5kg 한 박스",
        "pieceCount": "5kg: 40~50과",
        "storage": "받은 뒤 서늘한 곳에 두세요.\n냉장 보관하면 7일 정도 두고 드실 수 있어요.",
    }
    assert grounding.page_module_texts(None) == {}
    assert grounding.page_module_texts({"modules": []}) == {}


def test_AC_13_15_page_text_is_cut_at_paragraphs_within_the_limit():
    long = "가" * (grounding.PAGE_TEXT_LIMIT - 10)
    detail = {
        "modules": [
            {"id": "storage", "texts": [{"value": long}, {"value": "넘치는 문단은 통째로 뺀다"}]}
        ]
    }

    assert grounding.page_module_texts(detail) == {"storage": long}


def test_AC_13_15_model_answers_from_the_asked_section_with_its_own_ref(monkeypatch):
    """보관 질문에는 보관 섹션만 보내고, 답은 그 섹션의 sourceRef를 근거로 남긴다."""
    sent = _fake_claude(monkeypatch, "냉장 보관하면 7일 정도 두고 드실 수 있어요.")

    result = ai._claude_answer("보관은 어떻게 해요?", _evidence())

    assert result.action == "ANSWER"
    assert result.source_refs == ["product:p-1:page:storage"]
    refs = [item["sourceRef"] for item in sent[0]["evidence"]]
    assert refs == ["product:p-1", "product:p-1:page:storage"]
    assert sent[0]["evidence"][1]["facts"]["section"] == "보관 방법"
    assert sent[0]["system"] == ai._ANSWER_SYSTEM + ai._PAGE_SYSTEM


def test_AC_13_15_unmatched_question_gets_every_allowed_section(monkeypatch):
    sent = _fake_claude(monkeypatch, "5kg 한 박스", ["product:p-1:page:composition"])

    result = ai._claude_answer("선물용으로 괜찮을까요?", _evidence())

    assert result.action == "ANSWER"
    assert [item["sourceRef"] for item in sent[0]["evidence"]][1:] == [
        "product:p-1:page:composition",
        "product:p-1:page:pieceCount",
        "product:p-1:page:storage",
    ]


def test_AC_13_15_prompt_is_unchanged_without_page_text(monkeypatch):
    """페이지 글이 없는 상품은 보내는 프롬프트·근거가 예전 그대로다(고정 평가 세트 유지)."""
    sent = _fake_claude(monkeypatch, "하우스 감귤")

    ai._claude_answer("이 상품 이름이 뭐예요?", _evidence(page_modules={}))

    assert sent[0]["system"] == ai._ANSWER_SYSTEM
    assert [item["sourceRef"] for item in sent[0]["evidence"]] == ["product:p-1"]


def test_AC_13_15_section_that_is_not_allowed_is_handed_off(monkeypatch):
    """맛 섹션은 보내지 않는다. 모델이 그 섹션을 근거로 대도 보낸 적 없는 근거라 전달한다."""
    sent = _fake_claude(monkeypatch, "과즙이 많아요.", ["product:p-1:page:taste"])

    result = ai._claude_answer("과즙이 많은 편인가요?", _evidence())

    assert result.action == "HANDOFF" and result.answer is None
    assert "taste" not in json.dumps(sent[0]["evidence"])
    assert "새콤달콤" not in json.dumps(sent[0]["evidence"], ensure_ascii=False)


def test_AC_13_15_number_that_is_not_on_the_page_is_handed_off(monkeypatch):
    _fake_claude(monkeypatch, "냉장 보관하면 10일 정도 두고 드실 수 있어요.")

    result = ai._claude_answer("냉장 보관하면 얼마나 가요?", _evidence())

    assert result.action == "HANDOFF"


def test_AC_13_15_price_and_forbidden_topics_still_block_page_answers(monkeypatch):
    """페이지 글에 금액·환불 문구가 있어도 답에는 쓰지 못한다(M-07)."""
    page = {"delivery": "택배로 보내요. 배송비 3,000원, 문제가 있으면 환불해 드려요."}
    evidence = _evidence(page_modules=page, shipping_fee_type="PAID", shipping_fee=3000)

    for answer in ("배송비 3,000원이에요.", "문제가 있으면 환불해 드려요."):
        _fake_claude(monkeypatch, answer)
        assert ai._claude_answer("택배로 오나요?", evidence).action == "HANDOFF", answer

    _fake_claude(monkeypatch, "택배로 보내요.")
    assert ai._claude_answer("택배로 오나요?", evidence).action == "ANSWER"


def test_AC_13_15_page_text_is_sanitized_before_it_is_sent(monkeypatch):
    """페이지 글도 다른 근거처럼 연락처·주소를 지운 복사본만 보낸다(M-18)."""
    page = {"support": "받은 뒤 문제가 있으면 010-1234-5678로 문의해 주세요."}
    sent = _fake_claude(monkeypatch, "받은 뒤 문제가 있으면 문의해 주세요.")

    ai._claude_answer("받고 나서 문의는 어떻게 해요?", _evidence(page_modules=page))

    assert "010-1234-5678" not in json.dumps(sent[0]["evidence"], ensure_ascii=False)


def test_AC_13_15_page_weight_that_differs_from_options_is_handed_off(monkeypatch):
    """페이지 글의 중량이 등록 옵션과 다르면 모델에 묻지 않고 전달한다(M-05)."""
    sent = _fake_claude(monkeypatch, "10kg 한 박스")
    evidence = _evidence(page_modules={"composition": "10kg 한 박스"}, option_labels=["5kg"])

    result = ai._claude_answer("한 박스 구성이 어떻게 돼요?", evidence)

    assert result.action == "HANDOFF" and result.reason == ai.CONFLICT_REASON
    assert sent == []


def test_AC_13_15_conflict_in_a_section_that_is_not_asked_does_not_block(monkeypatch):
    _fake_claude(monkeypatch, "받은 뒤 서늘한 곳에 두세요.")
    page = {"composition": "10kg 한 박스", "storage": "받은 뒤 서늘한 곳에 두세요."}

    result = ai._claude_answer("보관은 어떻게 해요?", _evidence(page_modules=page))

    assert result.action == "ANSWER"


def test_AC_13_15_rule_answers_hand_off_when_the_page_disagrees():
    """규칙 답(배송비·배송 기간·당도)도 페이지 글과 어긋나면 어느 쪽도 쓰지 않는다."""
    fee = _evidence(
        page_modules={"delivery": "전 지역 무료배송이에요."},
        shipping_fee_type="PAID",
        shipping_fee=3500,
    )
    window = _evidence(
        page_modules={"delivery": "12월 1일부터 차례로 보내요."},
        delivery_window=("2026-12-11", "2026-12-20"),
    )
    brix = _evidence(page_modules={"specification": "당도 14브릭스 이상"}, measured_brix=11.8)

    for question, evidence in (
        ("배송비 얼마예요?", fee),
        ("배송은 언제예요?", window),
        ("당도가 몇이에요?", brix),
    ):
        result = ai.answer_question(question, evidence)
        assert result.action == "HANDOFF" and result.reason == ai.CONFLICT_REASON, question


def test_AC_13_15_rule_answers_stay_when_the_page_agrees():
    evidence = _evidence(
        page_modules={
            "delivery": "택배로 보내요. 배송비는 3,500원이에요. 12월 중순에 보내요.",
            "specification": "당도 11~12브릭스",
        },
        shipping_fee_type="PAID",
        shipping_fee=3500,
        delivery_window=("2026-12-11", "2026-12-20"),
        measured_brix=11.8,
    )

    assert ai.answer_question("배송비 얼마예요?", evidence).answer == "배송비는 3,500원이에요."
    assert ai.answer_question("배송은 언제예요?", evidence).action == "ANSWER"
    assert "11.8" in ai.answer_question("당도가 몇이에요?", evidence).answer


def test_AC_13_15_page_brix_never_replaces_the_registered_brix():
    """당도는 등록 값으로만 답한다(M-15): 등록 당도가 없으면 페이지의 당도 숫자를 쓰지 못한다."""
    page = {"specification": "당도 12브릭스 내외"}
    ref = "product:p-1:page:specification"
    none = _evidence(page_modules=page)
    expected = _evidence(page_modules=page, expected_brix=12.0)
    _, sources = grounding.evidence_payload(none, ai.strip_personal_info)

    assert not grounding.validate_model_answer("당도 12브릭스 내외예요.", [ref], sources, none)
    assert not grounding.validate_model_answer("당도 12브릭스 내외예요.", [ref], sources, expected)
    assert grounding.validate_model_answer("예상 당도 12브릭스 내외예요.", [ref], sources, expected)


# ---------------- 근거 조립(build_evidence): 공개 중인 상품의 페이지만 ----------------


def _build(session, product_id: str) -> Evidence:
    from app.messaging import service as messaging

    return messaging.build_evidence(session, "f-kang", None, "", "", [], [], product_id=product_id)


def test_AC_13_15_evidence_reads_only_the_published_visible_page():
    from app.catalog.models import Product, ProductOption
    from app.core.db import get_sessionmaker

    with get_sessionmaker()() as session:
        product = session.get(Product, "p-house")
        assert _build(session, "p-house").page_modules == {}  # 페이지가 없는 상품은 예전 그대로

        product.module_detail = PAGE
        session.flush()
        evidence = _build(session, "p-house")
        labels = session.scalars(
            select(ProductOption.label).where(ProductOption.product_id == "p-house")
        ).all()
        assert set(evidence.page_modules) == {"composition", "pieceCount", "storage"}
        assert evidence.option_labels == list(labels) and labels

        product.is_hidden = True
        session.flush()
        assert _build(session, "p-house").page_modules == {}

        product.is_hidden, product.status = False, "DRAFT"
        session.flush()
        assert _build(session, "p-house").page_modules == {}
        session.rollback()


def test_AC_13_15_chat_reply_cites_the_page_section(client, login, monkeypatch):
    """채팅 전송 끝까지: 공개 페이지의 보관 글로 답하고 그 섹션을 근거로 저장한다."""
    from app.catalog.models import Product
    from app.core.db import get_sessionmaker

    with get_sessionmaker()() as session, session.begin():
        session.get(Product, "p-house").module_detail = PAGE
    settings = SimpleNamespace(
        anthropic_api_key="test", ai_answer_timeout_seconds=7.5, ai_model="m"
    )
    monkeypatch.setattr(ai, "get_settings", lambda: settings)
    _fake_claude(monkeypatch, "받은 뒤 서늘한 곳에 두세요.")
    switched = client.put(
        "/api/messaging/producer/chats/u-minji/ai-mode",
        headers=login("u-kang") | {"Idempotency-Key": "dev-510-auto"},
        json={"mode": "AUTO", "version": 2},
    )
    assert switched.status_code == 200, switched.text

    result = client.post(
        "/api/messaging/chats/f-kang/messages",
        headers=login("u-minji") | {"Idempotency-Key": "dev-510-ask"},
        json={"text": "보관은 어떻게 하면 돼요?", "productId": "p-house"},
    ).json()

    assert result["reply"]["body"] == "받은 뒤 서늘한 곳에 두세요."
    assert result["reply"]["handoffStatus"] is None
    assert result["reply"]["sourceRefs"] == ["product:p-house:page:storage"]
