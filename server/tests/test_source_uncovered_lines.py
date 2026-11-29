"""DEV-452 completeness step 2: read lines no candidate covers become owner-confirm passages.

All text is invented. Extraction no longer decides what the owner sees; the existing safety and
setup-input rules still apply to these lines, and none is on the page unconfirmed.
"""

import pytest

from app.ai import source_analysis as ai
from app.source_analysis import worker
from app.source_analysis.source_preserving import SourcePlanError, build_plan
from tests.test_source_analysis import (  # noqa: F401
    PREFIX,
    create,
    drain,
    key,
    source_settings,
    start,
    upload,
)

TARGET = {"id": "target-1", "name": "제주 감귤"}
VERSIONS = {"source-1": {"revision": 3, "sanitizationVersion": 2}}


def candidate(cid, span_id, quote, field="summary"):
    return {
        "id": cid,
        "targetId": "target-1",
        "fieldKey": field,
        "value": quote,
        "historical": False,
        "evidence": [
            {
                "sourceId": "source-1",
                "sourceRevision": 3,
                "page": 1,
                "spanIds": [span_id],
                "quote": quote,
            }
        ],
    }


def lines(*texts, page=1):
    return [
        {
            "sourceId": "source-1",
            "revision": 3,
            "sanitizationVersion": 2,
            "page": page,
            "spanId": f"s{i}",
            "text": text,
        }
        for i, text in enumerate(texts)
    ]


def plan(candidates, read, **kwargs):
    return build_plan(
        TARGET, candidates, source_versions=VERSIONS, target_count=1, read_lines=read, **kwargs
    )


def uncovered(result):
    return [p for p in result["passages"] if p.get("uncovered")]


def test_AC_SRC_3_an_uncovered_read_line_is_an_owner_confirm_passage_in_read_order():
    read = lines(
        "제주산 감귤입니다.",
        "귤밭은 바닷가 언덕에 있어 바람이 잘 통합니다.",
        "서늘한 곳에 보관해 주세요.",
    )
    candidates = [
        candidate("c1", "s0", "제주산 감귤입니다.", "summary"),
        candidate("c2", "s2", "서늘한 곳에 보관해 주세요.", "storage"),
    ]
    result = plan(candidates, read)
    assert [p["value"] for p in result["passages"]] == [line["text"] for line in read]
    added = uncovered(result)[0]
    assert (
        added["value"] == added["originalValue"] == "귤밭은 바닷가 언덕에 있어 바람이 잘 통합니다."
    )
    assert added["sourceExact"] is True
    assert added["candidateIds"] == []
    assert added["evidence"][0]["spanIds"] == ["s1"]
    assert added["module"] == "summary"  # next to the line read before it
    assert added["status"] == "PENDING" and added["reviewPending"] is True
    assert added["includedInDraft"] is True
    assert "UNCOVERED_SOURCE_LINE" in added["reasonCodes"]["OWNER_CONFIRMATION"]
    assert added["reviewPrompts"][-1]["code"] == "UNCOVERED_SOURCE_LINE"
    assert result["summary"]["uncoveredLines"] == 1
    # Candidate passages keep their own status.
    assert [p["status"] for p in result["passages"] if not p.get("uncovered")] == [
        "READY",
        "READY",
    ]


def test_AC_SRC_3_adjacent_uncovered_lines_are_one_question_and_a_covered_line_splits_them():
    texts = (
        "귤밭은 바닷가 언덕에 있습니다.",
        "바람이 잘 통해 껍질이 단단합니다.",
        "아침 이슬이 마르면 귤을 하나씩 땁니다.",
    )
    result = plan([], lines(*texts))
    added = uncovered(result)
    assert len(added) == 1 and added[0]["reviewPending"] is True
    assert added[0]["value"] == added[0]["originalValue"] == "\n".join(texts)
    assert added[0]["evidence"][0]["spanIds"] == ["s0", "s1", "s2"]
    assert result["summary"]["uncoveredLines"] == 1

    split = plan([candidate("c1", "s1", texts[1])], lines(*texts))
    assert [p["value"] for p in uncovered(split)] == [texts[0], texts[2]]
    assert [p["value"] for p in split["passages"]] == list(texts)


def test_AC_SRC_3_short_fragments_without_digits_are_not_offered_and_do_not_end_a_run():
    first, second = (
        "귤밭은 바닷가 언덕에 있습니다.",
        "아침 이슬이 마르면 귤을 하나씩 땁니다.",
    )
    fragment = "새콤달콤한맛"  # 6 characters, no digit
    with_digit = "3kg 박스"  # 6 characters with a digit
    assert uncovered(plan([], lines(fragment))) == []
    assert [p["value"] for p in uncovered(plan([], lines("한 상자 3개입")))] == ["한 상자 3개입"]
    kept = uncovered(plan([], lines(with_digit)))
    assert [p["originalValue"] for p in kept] == [with_digit]
    # The dropped fragment between two long lines does not split their run.
    run = uncovered(plan([], lines(first, fragment, second)))
    assert len(run) == 1
    assert run[0]["value"] == f"{first}\n{second}"
    assert run[0]["evidence"][0]["spanIds"] == ["s0", "s2"]


def test_AC_SRC_3_a_rule_line_stands_alone_so_its_neighbours_still_reach_the_owner():
    texts = (
        "귤밭은 바닷가 언덕에 있습니다.",
        "올해 감귤 판매는 종료되었습니다.",
        "아침 이슬이 마르면 귤을 하나씩 땁니다.",
    )
    added = uncovered(plan([], lines(*texts)))
    assert [p["originalValue"] for p in added] == list(texts)
    assert [p["status"] for p in added] == ["PENDING", "EXCLUDED", "PENDING"]
    assert [p["includedInDraft"] for p in added] == [True, False, True]


def test_AC_SRC_3_covered_lines_add_nothing_and_keep_the_plan_hash():
    read = lines("제주산 감귤입니다.", "서늘한 곳에   보관해 주세요.")
    candidates = [
        candidate("c1", "s0", "제주산 감귤입니다."),
        # Another span cites a quote that holds the second line (whitespace ignored).
        candidate("c2", "other", "서늘한 곳에 보관해 주세요. 냉장도 괜찮습니다.", "storage"),
    ]
    without = build_plan(TARGET, candidates, source_versions=VERSIONS)
    result = plan(candidates, read)
    assert uncovered(result) == []
    assert result["planHash"] == without["planHash"]
    assert "uncoveredLines" not in result["summary"]
    assert [p["bindingHash"] for p in result["passages"]] == [
        p["bindingHash"] for p in without["passages"]
    ]
    added = plan(candidates, lines("제주산 감귤입니다.", "새로 읽은 다른 문장이 있습니다."))
    assert added["planHash"] != without["planHash"]


def test_AC_SRC_3_masked_short_heading_and_repeated_lines_are_not_added():
    read = lines(
        "문의 [가림]",
        "소과",
        "12",
        "■ 배송 안내",
        "생산자 이야기",
        "껍질이 얇아 손으로 쉽게 벗겨집니다.",
        "껍질이 얇아 손으로 쉽게 벗겨집니다.",
    )
    result = plan([], read)
    assert [p["value"] for p in uncovered(result)] == ["껍질이 얇아 손으로 쉽게 벗겨집니다."]


def test_AC_SRC_3_safety_rules_still_apply_to_uncovered_lines():
    read = lines(
        "감귤을 먹으면 감기 예방과 치료에 좋습니다.",
        "세계 최고의 당도를 100% 보장합니다.",
        "올해 감귤 판매는 종료되었습니다. 내년에 다시 찾아뵙겠습니다.",
    )
    result = plan([], read)
    by_text = {p["originalValue"]: p for p in uncovered(result)}
    health = by_text[read[0]["text"]]
    assert health["status"] == "PENDING" and health["reviewPending"] is True
    assert "HEALTH_CLAIM" in health["reasonCodes"]["SAFETY"]
    promo = by_text[read[1]["text"]]
    assert "EXAGGERATION" in promo["reasonCodes"]["SAFETY"] and promo["reviewPending"] is True
    ended = by_text[read[2]["text"]]
    assert ended["status"] == "EXCLUDED" and ended["includedInDraft"] is False


def test_AC_SRC_3_setup_inputs_win_and_a_price_removed_line_still_waits_for_the_owner():
    read = lines(
        "가정용 3kg (9~12과) 32,000원",
        "선물용 10kg 상자로도 보내드립니다.",
        "무료배송",
    )
    candidates = [candidate("c0", "x0", "상자 구성 안내", "composition")]
    result = plan(
        candidates,
        read,
        input_prices=True,
        input_weights=(3.0,),
        input_labels=("3kg",),
        input_months=(12,),
    )
    by_text = {p["originalValue"]: p for p in uncovered(result)}
    option = by_text[read[0]["text"]]
    assert option["priceRemoved"] is True and "32,000" not in option["value"]
    assert option["status"] == "PENDING" and option["reviewPending"] is True
    # A bare fee line names nothing about the product: not offered (PM preview 11/29).
    assert "무료배송" not in by_text
    # No passage of an uncovered line is on the page without a pending review.
    assert all(
        p["reviewPending"] or not p["includedInDraft"]
        for p in uncovered(result)
        if not p["decision"]
    )


def test_AC_SRC_3_uncovered_option_line_with_an_unsold_weight_goes_next_to_the_settings():
    read = lines("감귤 5kg 상자입니다.", "감귤 10kg 상자도 있습니다.")
    candidates = [candidate("c1", "s0", "감귤 5kg 상자입니다.", "composition")]
    result = plan(candidates, read, input_weights=(5.0,), input_labels=("5kg",))
    added = uncovered(result)[0]
    assert added["module"] == "composition"
    assert added["status"] == "EXCLUDED" and added["inputPreferred"] == "WEIGHT"


def test_AC_SRC_10_owner_keeps_or_omits_an_uncovered_line_with_its_own_binding():
    read = lines("귤밭은 바닷가 언덕에 있어 바람이 잘 통합니다.")
    first = plan([], read)
    added = uncovered(first)[0]
    with pytest.raises(SourcePlanError) as error:
        plan([], read, decisions=[{"bindingHash": added["bindingHash"], "action": "KEEP"}])
    assert error.value.reason == "NOTE_REQUIRED"
    kept = plan(
        [],
        read,
        decisions=[{"bindingHash": added["bindingHash"], "action": "KEEP", "note": "확인"}],
    )
    assert uncovered(kept)[0]["status"] == "READY"
    assert uncovered(kept)[0]["reviewPending"] is False
    omitted = plan([], read, decisions=[{"bindingHash": added["bindingHash"], "action": "OMIT"}])
    assert uncovered(omitted)[0]["includedInDraft"] is False
    # A candidate on the same span is a different passage; it never inherits the decision.
    covered = plan([candidate("c1", "s0", read[0]["text"])], read)
    assert added["bindingHash"] not in {p["bindingHash"] for p in covered["passages"]}


def test_AC_SRC_3_uncovered_line_in_a_multi_product_batch_needs_the_owner_to_place_it():
    read = lines("두 상품 모두 같은 밭에서 자랍니다.")
    result = build_plan(TARGET, [], source_versions=VERSIONS, target_count=2, read_lines=read)
    added = uncovered(result)[0]
    assert "COMMON_SCOPE_UNCONFIRMED" in added["reasonCodes"]["PLACEMENT"]
    assert added["reviewPending"] is True


def test_AC_SRC_3_stale_read_lines_are_ignored():
    stale = [{**line, "revision": 2} for line in lines("이전 판의 문장이 남아 있습니다.")]
    other = [{**line, "sourceId": "gone"} for line in lines("지워진 자료의 문장입니다.")]
    assert uncovered(plan([], stale + other)) == []


def test_AC_SRC_3_service_shows_lines_extraction_left_out(client, login, monkeypatch):
    """Through the app: a line the extraction returned no candidate for reaches the owner."""
    extra = "귤밭은 바닷가 언덕에 있어 바람이 잘 통합니다."
    text = ai.MOCK_TEXT + f"\n{extra}\n■ 배송 안내\n문의 010-1234-5678"
    original = ai.extract

    def partial_extract(mode, model, chunk, targets, images, **kwargs):
        # The registered mock extracts the three known lines and nothing for the others.
        return original(mode, model, {**chunk, "checksum": ai.MOCK_SHA}, targets, images)

    monkeypatch.setattr(worker, "extract", partial_extract)
    headers = login("u-kang")
    batch = create(client, headers)
    upload(client, headers, batch, text=text)
    start(client, headers, batch["id"])
    drain()
    target_id = batch["targets"][0]["id"]
    url = f"{PREFIX}/{batch['id']}/source-copy"
    state = client.get(url, headers=headers, params={"targetId": target_id}).json()
    added = [p for p in state["plan"]["passages"] if p.get("uncovered")]
    # Heading not added; a contact line is not about the product (PM preview 11/29).
    assert [p["value"] for p in added] == [extra]
    assert added[0]["reviewPending"] is True and added[0]["includedInDraft"] is True
    assert state["plan"]["summary"]["uncoveredLines"] == 1

    enabled = client.post(
        f"{url}/enable", headers=key(headers), json={"reviewVersion": state["reviewVersion"]}
    )
    assert enabled.status_code == 200, enabled.text
    state = client.get(url, headers=headers, params={"targetId": target_id}).json()
    added = next(p for p in state["plan"]["passages"] if p.get("uncovered"))
    saved = client.put(
        f"{url}/{target_id}",
        headers=key(headers),
        json={
            "reviewVersion": state["reviewVersion"],
            "planHash": state["plan"]["planHash"],
            "decisions": [
                {"bindingHash": added["bindingHash"], "action": "KEEP", "note": "확인했어요"}
            ],
        },
    )
    assert saved.status_code == 200, saved.text
    state = client.get(url, headers=headers, params={"targetId": target_id}).json()
    kept = next(p for p in state["plan"]["passages"] if p.get("uncovered"))
    assert kept["status"] == "READY" and kept["reviewPending"] is False


def test_AC_SRC_3_shop_and_document_lines_the_extraction_skipped_are_never_offered():
    # PM preview 11/29 (invented lines of the same kinds).
    chrome = (
        "삼성카드 3~12개월 무이자 할부",
        "회원님의 비밀번호를 주기적으로 변경해 주세요.",
        "해외 구매대행 상품은 통관 날짜에 따라 관세가 붙습니다.",
        "「주택임대차보호법」 제3조에 따라 신고해야 합니다.",
        "Jungang-ro 12beon-gil",
    )
    for text in chrome:
        assert uncovered(plan([], lines(text))) == [], text
    # A run with no product words, away from any extracted text, is not offered either.
    assert uncovered(plan([], lines("신청서는 주민센터에 비치되어 있습니다 참고 바랍니다."))) == []


def test_AC_SRC_3_a_skipped_line_beside_extracted_text_is_offered_without_product_words():
    texts = ("제주 감귤은 껍질이 얇습니다.", "아침마다 하나씩 손으로 땁니다.")
    result = plan([candidate("c0", "s0", texts[0])], lines(*texts))
    assert [p["value"] for p in uncovered(result)] == [texts[1]]
    # Shop chrome between two product lines is dropped like a fragment and keeps them together.
    run = uncovered(
        plan(
            [],
            lines(
                "귤밭은 바닷가에 있습니다.", "적립금 500원", "아침마다 귤을 하나씩 손으로 땁니다."
            ),
        )
    )
    assert [p["value"] for p in run] == [
        "귤밭은 바닷가에 있습니다.\n아침마다 귤을 하나씩 손으로 땁니다."
    ]


def test_AC_SRC_3_a_lone_title_whose_explanation_was_extracted_is_not_asked():
    texts = ("- 감귤이 맛있는 이유 -", "해풍을 맞고 자라 달콤합니다.")
    result = plan([candidate("c1", "s1", texts[1])], lines(*texts))
    assert uncovered(result) == []
    assert [p["value"] for p in uncovered(plan([], lines("한 상자 3개입")))] == ["한 상자 3개입"]


def test_AC_SRC_3_setup_fruit_count_replaces_the_material_count_line_for_that_weight():
    """PM preview round 2 (11/30): a count entered in the option note wins; no note keeps it."""
    read = lines("선물용 3kg", "수 량 : 12~22과", "선물용 5kg", "수 량 : 8~11과")
    kwargs = {"input_weights": (3.0, 5.0), "input_labels": ("3kg", "5kg")}
    candidates = [candidate("c0", "x0", "상자 구성 안내", "composition")]
    result = plan(candidates, read, input_counts=(5.0,), **kwargs)
    by_text = {p["originalValue"]: p for p in uncovered(result)}
    three, five = by_text["수 량 : 12~22과"], by_text["수 량 : 8~11과"]
    assert five["status"] == "EXCLUDED" and five["inputPreferred"] == "COUNT"
    assert five["includedInDraft"] is False and five["queueKinds"] == []
    assert three["status"] != "EXCLUDED" and "inputPreferred" not in three
    none = {p["originalValue"]: p for p in uncovered(plan(candidates, read, **kwargs))}
    assert none["수 량 : 8~11과"]["status"] != "EXCLUDED"


def test_AC_SRC_3_setup_count_helper_reads_option_notes():
    from app.source_analysis.source_preserving import _NOTE_COUNT

    assert _NOTE_COUNT.search("8~11과") and _NOTE_COUNT.search("약 12개")
    assert not _NOTE_COUNT.search("선물용 포장")
