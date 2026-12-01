"""DEV-452 QA 11/28: rules found by running the whole combined flow on real farm material.

Synthetic sentences only; they reproduce the shapes seen in the material (no farm text).
"""

from app.source_analysis.review_prompts import prompts_for
from app.source_analysis.source_preserving import build_plan, weight_conflict


def _cand(cid, quote, field):
    return {
        "id": cid,
        "targetId": "t",
        "fieldKey": field,
        "value": quote,
        "historical": False,
        "evidence": [
            {"sourceId": "s", "sourceRevision": 1, "page": 1, "spanIds": [cid], "quote": quote}
        ],
    }


def _plan(rows, **inputs):
    plan = build_plan(
        {"id": "t", "name": "황금향"},
        [_cand(f"c{i}", quote, field) for i, (quote, field) in enumerate(rows)],
        source_versions={"s": {"revision": 1, "sanitizationVersion": 1}},
        **inputs,
    )
    return {p["originalValue"]: p for p in plan["passages"]}


def test_AC_SRC_10_a_material_box_size_the_sale_options_do_not_have_stays_off_the_page():
    assert weight_conflict("3kg, 5kg, 10kg", (3.0, 5.0))
    assert not weight_conflict("황금향 3kg", (3.0, 5.0))
    assert not weight_conflict("3kg, 5kg", (3.0, 5.0))
    by = _plan(
        [("3kg, 5kg, 10kg", "composition"), ("황금향 5kg", "composition")],
        input_weights=(3.0, 5.0),
        input_labels=("3kg", "5kg"),
    )
    assert by["3kg, 5kg, 10kg"]["inputPreferred"] == "WEIGHT"
    assert by["3kg, 5kg, 10kg"]["status"] == "EXCLUDED"
    assert by["황금향 5kg"]["includedInDraft"]


def test_AC_SRC_3_a_past_sale_closing_notice_starts_off_the_page():
    rows = [
        ("판매가 올해 종료되었습니다", "farmStory"),
        ("내년에도 좋은 상품으로 찾아뵙겠습니다.", "farmStory"),
        ("조기 품절될 수 있어요.", "delivery"),
        ("껍질이 얇아요.", "taste"),
    ]
    by = _plan(rows)
    for ended in rows[:2]:
        passage = by[ended[0]]
        assert passage["status"] == "EXCLUDED" and not passage["includedInDraft"]
        assert "SALE_ENDED" in passage["reasonCodes"]["OWNER_CONFIRMATION"]
    # A current scarcity note is not a past sale's notice.
    assert "SALE_ENDED" not in by["조기 품절될 수 있어요."]["reasonCodes"]["OWNER_CONFIRMATION"]
    assert by["껍질이 얇아요."]["includedInDraft"]
    [prompt] = [
        q
        for q in prompts_for("판매가 올해 종료되었습니다", {"OWNER_CONFIRMATION": ["SALE_ENDED"]})
        if q["code"] == "SALE_ENDED"
    ]
    assert "지난 판매" in prompt["question"]


def test_AC_SRC_3_another_sellers_brand_introduction_asks_the_owner():
    by = _plan(
        [
            ("이곳은 청년들이 만든 유통 브랜드입니다", "summary"),
            ("청년 MD가 직접 엄선합니다.", "summary"),
            ("저희 농장 귤은 하나하나 엄선합니다.", "summary"),
        ]
    )
    brand = by["이곳은 청년들이 만든 유통 브랜드입니다"]
    assert "OTHER_SELLER" in brand["reasonCodes"]["OWNER_CONFIRMATION"]
    assert by["청년 MD가 직접 엄선합니다."]["reviewPending"]
    assert not by["저희 농장 귤은 하나하나 엄선합니다."]["reviewPending"]
    questions = [q["question"] for q in prompts_for("x", {"OWNER_CONFIRMATION": ["OTHER_SELLER"]})]
    assert any("다른 판매처" in q for q in questions)


def test_AC_SRC_10_an_order_time_shipping_promise_follows_the_delivery_window():
    rows = [
        ("오전 6시 이전 입금 주문건은 당일 발송이 원칙입니다.", "delivery"),
        ("금요일 오후 주문건은 월요일에 발송됩니다.", "delivery"),
        ("발송 후 1~3일 안에 받으실 수 있습니다.", "delivery"),
    ]
    by = _plan(rows, input_months=(12,))
    for promise in rows[:2]:
        assert by[promise[0]]["inputPreferred"] == "SEASON"
        assert by[promise[0]]["status"] == "EXCLUDED"
    # Transit time after shipping does not contradict a pre-order; it is only checked.
    transit = by["발송 후 1~3일 안에 받으실 수 있습니다."]
    assert transit["status"] != "EXCLUDED" and "inputPreferred" not in transit
    # Without a delivery window there is nothing to prefer; the sentence is only checked.
    assert "inputPreferred" not in _plan(rows[:1])[rows[0][0]]


def test_AC_SRC_3_a_liability_line_is_a_terms_question_not_a_shipping_one():
    line = "수령 후 잘못된 보관으로 생긴 문제는 책임지지 않습니다."
    owner = _plan([(line, "storage")])[line]["reasonCodes"]["OWNER_CONFIRMATION"]
    assert "PAYMENT_OR_RETURN_TERMS" in owner
    assert "DISPATCH_OR_DELIVERY" not in owner


def test_AC_SRC_3_a_sentence_read_twice_is_kept_once_without_a_question():
    line = "해마다 겨울이면 부모님 일손을 도와 드렸습니다."
    plan = build_plan(
        {"id": "t", "name": "카라향"},
        [
            _cand("a", line, "farmStory"),
            _cand("b", line, "farmStory"),
            _cand("c", "껍질이 얇아요.", "taste"),
        ],
        source_versions={"s": {"revision": 1, "sanitizationVersion": 1}},
    )
    first, second = [p for p in plan["passages"] if p["originalValue"] == line]
    assert first["includedInDraft"] and not first["reviewPending"]
    assert "EXACT_REPETITION" not in first["reasonCodes"]["COPY_EDIT"]
    assert second["status"] == "EXCLUDED" and second["duplicateOf"] == first["id"]
    assert not second["reviewPending"]


def test_AC_SRC_3_time_questions_use_the_right_particle():
    def question(value):
        return prompts_for(value, {"OWNER_CONFIRMATION": ["RELATIVE_TIME"]})[0]["question"]

    assert question("최근 꽃이 피었습니다.").startswith("‘최근’은 ")
    assert question("올해도 맛있어요.").startswith("‘올해’는 ")


def test_AC_SRC_10_a_short_shipping_fee_line_follows_the_sale_settings():
    rows = [
        ("무료배송", "delivery"),
        ("배송 택배(주문 시 결제)", "delivery"),
        (
            "수확 다음 날 정성껏 포장해서 보내드리며 전국 무료배송으로 받아 보실 수 있어요.",
            "delivery",
        ),
    ]
    by = _plan(rows, input_prices=True)
    for fee in rows[:2]:
        assert by[fee[0]]["inputPreferred"] == "PRICE" and by[fee[0]]["status"] == "EXCLUDED"
    # A longer sentence says more than the fee; it stays and is only checked.
    assert by[rows[2][0]]["status"] != "EXCLUDED"
    # Without sale settings the line is kept and only checked.
    assert "inputPreferred" not in _plan(rows[:1])["무료배송"]


def test_AC_SRC_3_a_material_heading_read_with_its_sentence_is_dropped():
    from app.source_analysis.source_preserving import strip_heading

    assert (
        strip_heading("⑤ 우리 농장의 이야기\n3대째 귤농사를 짓고 있어요.")
        == "3대째 귤농사를 짓고 있어요."
    )
    assert strip_heading("생산자 이야기 10년 전 제주로 왔어요.") == "10년 전 제주로 왔어요."
    assert strip_heading("[보관법]\n서늘한 곳에 두세요.") == "서늘한 곳에 두세요."
    # Short content lines are not headings.
    assert strip_heading("선물 3kg\n\n(12과내)") == "선물 3kg\n\n(12과내)"
    assert (
        strip_heading("귀촌 10년차\n제주에서 귤을 키워요.") == "귀촌 10년차\n제주에서 귤을 키워요."
    )
    line = "⑤ 우리 농장의 이야기\n3대째 귤농사를 짓고 있어요."
    [passage] = _plan([(line, "farmStory")]).values()
    assert passage["value"] == "3대째 귤농사를 짓고 있어요."
    assert passage["originalValue"] == line and not passage["sourceExact"]


def test_AC_SRC_3_a_growing_cycle_and_vague_soon_are_not_asked_as_dates():
    from app.source_analysis.source_preserving import relative_time

    cycle = (
        "조만간 하얀 꽃망울이 터지고 귤꽃이 만개한 후, 꽃이 떨어지면 초록색 열매를 맺습니다. "
        "열매가 황금빛으로 변하면 내년 이맘쯤에 수확합니다."
    )
    assert relative_time(cycle) == []
    assert relative_time("곧 수확을 시작합니다.") == []
    # A cycle passage that also names this year is still a dated claim.
    assert relative_time("올해는 꽃이 늦게 피어 수확이 늦어요.") == ["올해"]
    assert relative_time("내년에는 새 품종도 보내 드릴게요.") == ["내년"]
    owner = _plan([(cycle, "farmStory")])[cycle]["reasonCodes"]["OWNER_CONFIRMATION"]
    assert "RELATIVE_TIME" not in owner
    mixed = "올해 꽃이 피고 내년 이맘쯤 수확합니다."
    [prompt] = prompts_for(mixed, {"OWNER_CONFIRMATION": ["RELATIVE_TIME"]})
    assert prompt["question"].startswith("‘올해’는 ")


def test_AC_SRC_3_an_auto_removed_sentence_can_be_put_back_in_a_chosen_section():
    """DEV-452 (user 11/28): rule removals are recoverable, into the section the owner picks."""
    import pytest

    from app.source_analysis.source_preserving import SourcePlanError

    line = "판매가 올해 종료되었습니다"
    cands = [_cand("a", line, "farmStory"), _cand("b", "껍질이 얇아요.", "taste")]
    versions = {"s": {"revision": 1, "sanitizationVersion": 1}}
    target = {"id": "t", "name": "황금향"}
    plan = build_plan(target, cands, source_versions=versions)
    removed = next(p for p in plan["passages"] if p["originalValue"] == line)
    assert removed["status"] == "EXCLUDED" and not removed["decision"]
    keep = {"bindingHash": removed["bindingHash"], "action": "KEEP", "module": "summary"}
    # The owner-check reasons stay, so putting it back records what was checked.
    with pytest.raises(SourcePlanError) as missing:
        build_plan(target, cands, source_versions=versions, decisions=[keep])
    assert missing.value.reason == "NOTE_REQUIRED"
    note = "자동으로 뺀 문장을 확인하고 다시 넣었어요."
    restored = build_plan(
        target, cands, source_versions=versions, decisions=[{**keep, "note": note}]
    )
    back = next(p for p in restored["passages"] if p["originalValue"] == line)
    assert back["status"] == "READY" and back["includedInDraft"]
    summary = next(m for m in restored["modules"] if m["module"] == "summary")
    assert any(back["id"] in t["passageIds"] for t in summary["texts"])
    assert not any(
        back["id"] in t["passageIds"]
        for m in restored["modules"]
        if m["module"] == "farmStory"
        for t in m["texts"]
    )


def test_AC_SRC_11_a_blocked_publication_names_the_sentence_and_why():
    """DEV-452 (user 11/28): the refusal says which sentence and why, never repeating the number."""
    from app.source_analysis.source_copy_service import restricted_text

    texts = ["껍질이 얇아요.", "원물 그대로 보내드려요. 수정 1795809545494"]
    message = restricted_text(texts, "황금향")
    assert "‘수정 [가림]’" in message
    assert "개인정보로 보이는 숫자가 있어" in message
    assert "1795809545494" not in message
    assert "껍질" not in message  # only the sentence with the problem
    assert restricted_text(["껍질이 얇아요."], "황금향") is None


def test_AC_SRC_3_a_farm_product_list_joined_by_and_is_another_product_question():
    line = "주 생산품목 : 비트차 & 비트칩(상시)"
    passage = _plan([(line, "summary")])[line]
    assert "OTHER_PRODUCT" in passage["reasonCodes"]["SAFETY"]
    assert passage["reviewPending"]


def test_AC_SRC_10_an_option_block_read_with_its_price_keeps_a_sold_weight_in_either_shape():
    weights = {"input_prices": True, "input_weights": (0.5, 3.0, 5.0)}
    weights["input_labels"] = ("0.5kg", "3kg", "5kg")
    block = "선물용 3kg\n2.5k 큰과 ( 9~14개) 31,000원"
    one = _plan([(block, "composition")], **weights)[block]
    assert one["priceRemoved"] is True and "31,000" not in one["value"]
    assert one["value"] == "선물용 3kg\n2.5k 큰과 ( 9~14개)"
    assert one["status"] == "READY" and one["includedInDraft"]
    split = _plan(
        [("선물용 3kg", "composition"), ("2.5k 큰과 ( 9~14개) 31,000원", "composition")],
        **weights,
    )
    assert all(p["includedInDraft"] for p in split.values())
    # Another weight still goes; a paragraph with a closing price is never cut.
    other = "선물용 10kg\n9.5k 큰과 ( 30~40개) 81,000원"
    assert _plan([(other, "composition")], **weights)[other]["status"] == "EXCLUDED"
    long = "남쪽 비탈에서 익혔습니다.\n바람이 잘 통합니다.\n껍질이 얇습니다.\n3kg 31,000원"
    assert _plan([(long, "taste")], **weights)[long]["status"] == "EXCLUDED"


def test_AC_SRC_10_an_order_deadline_in_the_material_is_asked_not_published():
    line = "3. 주문기한 : 농장 물량 소진 시까지"
    by = _plan([(line, "summary")], input_prices=True, input_months=(12, 1))
    assert by[line]["reviewPending"] is True
    assert "SEASON_OR_AVAILABILITY" in by[line]["reasonCodes"]["OWNER_CONFIRMATION"]


def test_AC_SRC_3_a_farm_experience_program_is_another_product_question():
    rows = [
        ("힐링체험 귤밭에서 하루 살기", "farmStory"),
        ("귤따기 체험 신청 받습니다", "farmStory"),
        ("가상감귤체험농장에서 키운 귤입니다.", "farmStory"),
        ("체험 농장도 함께 운영하고 있습니다.", "farmStory"),
    ]
    by = _plan(rows)
    # PM 11/29: a plain owner question (keep or drop as written), not a restricted safety item.
    for text, _ in rows[:2]:
        assert "EXPERIENCE_PROGRAM" in by[text]["reasonCodes"]["OWNER_CONFIRMATION"]
        assert by[text]["reasonCodes"]["SAFETY"] == []
        assert by[text]["status"] == "PENDING" and by[text]["reviewPending"] is True
    for text, _ in rows[2:]:
        assert by[text]["reasonCodes"]["SAFETY"] == []
        assert by[text]["status"] == "READY"


def test_AC_SRC_10_each_option_line_in_a_block_loses_its_own_price():
    # Holdout 11/29 shapes (invented wording): a heading and numbered lines, each with a price,
    # one with ₩; a price followed by a delivery-included note.
    weights = {"input_prices": True, "input_weights": (3.0, 5.0, 9.0)}
    weights["input_labels"] = ("3kg", "5kg", "9kg")
    block = "-한라봉 가정용-\n1)3kg ₩21,000\n2)5kg ₩33,000\n3)9kg55,000"
    one = _plan([(block, "composition")], **weights)[block]
    assert one["status"] == "READY" and one["priceRemoved"] is True
    assert one["value"] == "한라봉 가정용-\n1)3kg\n2)5kg\n3)9kg"  # leading bullet dropped as before
    line = ">특과(주먹크기)5kg=27,000원(택배비포함)"
    noted = _plan([(line, "composition")], **weights)[line]
    assert noted["status"] == "READY" and noted["value"] == ">특과(주먹크기)5kg"


def test_AC_SRC_10_a_sold_out_option_line_is_asked_after_its_price_is_removed():
    weights = {"input_prices": True, "input_weights": (5.0,), "input_labels": ("5kg",)}
    line = ">특과5kg=27,000원(택배포함)>판매완료"
    passage = _plan([(line, "composition")], **weights)[line]
    assert passage["priceRemoved"] is True and "27,000" not in passage["value"]
    # Asked like any owner question: in the draft, but the sale request waits for an answer.
    assert passage["status"] == "PENDING" and passage["reviewPending"]
    assert passage["value"].endswith(">판매완료")


def test_AC_SRC_10_an_extra_charge_the_settings_do_not_carry_is_asked_not_removed():
    line = "선물 포장을 원하시면 3,000원 추가됩니다."
    passage = _plan([(line, "delivery")], input_prices=True, input_weights=(5.0,))[line]
    assert passage["status"] == "PENDING" and passage["reviewPending"]
    assert passage.get("inputPreferred") != "PRICE"


def test_AC_SRC_10_payment_and_return_policy_leave_the_page_without_a_question():
    # PM preview 11/29: Farmclub's own policy replaces them; the owner can put them back.
    rows = [
        ("교환 및 반품은 수령 후 7일 이내 가능합니다.", "delivery"),
        ("무통장 입금 후 확인됩니다.", "delivery"),
    ]
    by = _plan(rows)
    for quote, _ in rows:
        assert by[quote]["status"] == "EXCLUDED" and not by[quote]["reviewPending"]
    # The farmer's own delivery sentence with 무료배송 is not a policy line.
    own = "수확 다음 날 정성껏 포장해서 보내드리며 전국 무료배송으로 받아 보실 수 있어요."
    assert _plan([(own, "delivery")])[own]["status"] != "EXCLUDED"


def test_AC_SRC_3_one_product_batch_does_not_ask_where_common_lines_go():
    item = {**_cand("c0", "꽃과 열매가 한 나무에 함께 자랍니다.", "taste"), "targetId": None}
    one = build_plan(
        {"id": "t", "name": "x"},
        [item],
        source_versions={"s": {"revision": 1, "sanitizationVersion": 1}},
    )
    passage = one["passages"][0]
    assert "COMMON_SCOPE_UNCONFIRMED" not in passage["reasonCodes"]["PLACEMENT"]
    two = build_plan(
        {"id": "t", "name": "x"},
        [item],
        source_versions={"s": {"revision": 1, "sanitizationVersion": 1}},
        target_count=2,
    )
    assert "COMMON_SCOPE_UNCONFIRMED" in two["passages"][0]["reasonCodes"]["PLACEMENT"]


def test_AC_SRC_3_other_product_wording_is_a_red_warning_the_owner_may_keep():
    lineup = "한라봉, 레드향, 천혜향, 카라향 등 겨울부터 봄까지 차례로 맛볼 수 있어요."
    passage = _plan([(lineup, "taste")])[lineup]
    assert "OTHER_PRODUCT" in passage["reasonCodes"]["SAFETY"]
    assert passage["status"] == "PENDING" and passage["reviewPending"]
    kept = build_plan(
        {"id": "t", "name": "황금향"},
        [_cand("c0", lineup, "taste")],
        source_versions={"s": {"revision": 1, "sanitizationVersion": 1}},
        decisions=[
            {"bindingHash": passage["bindingHash"], "action": "KEEP", "note": "우리 농장 품종 소개"}
        ],
    )
    assert kept["passages"][0]["status"] == "READY"
    # A contrast ending on a named variety is a comparison, whatever name was typed.
    contrast = "한라봉, 천혜향, 황금향 등은 껍질 벗기기가 어렵지만, 카라향은 쉽게 벗겨집니다."
    other = build_plan(
        {"id": "t", "name": "아무이름"},
        [_cand("c0", contrast, "taste")],
        source_versions={"s": {"revision": 1, "sanitizationVersion": 1}},
    )
    assert "OTHER_PRODUCT" not in other["passages"][0]["reasonCodes"]["SAFETY"]


def test_AC_SRC_7_own_variety_subject_sentence_is_not_another_product():
    """PM preview round 2 (11/30): "레드향은 한라봉과 천혜향의 장점만을 …" describes the product."""
    from app.source_analysis.source_preserving import _safety
    from app.source_analysis.text_safety import has_product_lineup, is_target_comparison

    own = (
        "레드향은 한라봉과 천혜향의 장점만을 취한 품종으로,\n"
        "과육이 진한 오렌지 빛으로 탱글탱글하고\n"
        "새콤달콤 당도가 높아서 모든 분들에게 인기가 많습니다."
    )
    for name in ("탐라오렌지 레드향", "레드향"):
        assert "OTHER_PRODUCT" not in _safety(own, name), name
    assert "OTHER_PRODUCT" in _safety(own, "황금향")  # a different product named it
    lineup = "한라봉, 황금향, 레드향, 천혜향, 카라향 등"
    assert has_product_lineup(lineup, "레드향")
    assert not is_target_comparison(lineup, "레드향")
    assert "OTHER_PRODUCT" in _safety(lineup, "탐라오렌지 레드향")


def test_AC_SRC_3_a_renamed_product_is_checked_against_its_current_names():
    """PM preview 11/30: a typo name at generation ("sdfsd") later renamed to 탐라오렌지 레드향."""
    line = "레드향은 한라봉과 천혜향의 장점만을 취한 품종으로 당도가 높습니다."

    def reasons(target):
        plan = build_plan(
            target,
            [_cand("c0", line, "summary")],
            source_versions={"s": {"revision": 1, "sanitizationVersion": 1}},
        )
        return plan["passages"][0]["reasonCodes"]["SAFETY"]

    assert "OTHER_PRODUCT" in reasons({"id": "t", "name": "sdfsd"})
    assert "OTHER_PRODUCT" not in reasons(
        {"id": "t", "name": "sdfsd", "checkName": "sdfsd 탐라오렌지 레드향"}
    )
