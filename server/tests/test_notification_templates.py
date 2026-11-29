"""DEV-495 알림톡 템플릿 원문: 카카오 등록용 원문(위키)과 코드가 한 글자도 다르지 않은지.

본문 채우기도 본다.

DB를 쓰지 않는다.
"""

import re
from pathlib import Path

import pytest

from app.notifications.templates import (
    ORDERS_LINK,
    TEMPLATES,
    TemplateError,
    buttons,
    render,
    variable_names,
)

WIKI = Path(__file__).resolve().parents[2] / "docs/wiki/Order-Notifications.md"

VARIABLES = {
    "ORDER_AWAITING_DEPOSIT": [
        "#{농가명}",
        "#{상품명}",
        "#{수량}",
        "#{입금자명}",
        "#{입금금액}",
        "#{입금기한}",
    ],
    "DEPOSIT_REPORTED": ["#{상품명}", "#{수량}", "#{입금자명}", "#{입금금액}"],
}
SAMPLE = {
    "#{농가명}": "강씨네 귤밭",
    "#{상품명}": "하우스 감귤 3kg",
    "#{수량}": "2박스",
    "#{입금자명}": "귤1234",
    "#{입금금액}": "36,000",
    "#{입금기한}": "11월 30일 오후 3시",
}


def wiki_section(event: str) -> str:
    """위키의 `<!-- template:EVENT -->`부터 다음 표식(또는 절 끝)까지."""
    text = WIKI.read_text(encoding="utf-8")
    start = text.index(f"<!-- template:{event} -->")
    end = text.find("<!-- template:", start + 1)
    return text[start : end if end != -1 else len(text)]


@pytest.mark.parametrize("event", sorted(TEMPLATES))
def test_wiki_registration_text_is_exactly_the_code_template(event):
    section = wiki_section(event)
    [body] = re.findall(r"```text\n(.*?)\n```", section, flags=re.S)
    assert body == TEMPLATES[event].body
    # 버튼 이름·종류·링크도 등록용 원문에 그대로 있다
    [button] = TEMPLATES[event].buttons
    assert f"`{button.name}`" in section and f"`{button.type}`" in section
    assert f"`{button.link_mobile}`" in section


@pytest.mark.parametrize("event", sorted(TEMPLATES))
def test_templates_fit_kakao_and_sms_limits(event):
    template = TEMPLATES[event]
    assert variable_names(template.body) == VARIABLES[event]
    assert len(template.body) <= 1000  # 알림톡 텍스트 1,000자(수신 결과 3014)
    # 대체 문자는 EUC-KR로 나간다(sens-sms-send). 원문 글자는 모두 EUC-KR에 있어야 한다
    template.body.encode("euc-kr")
    rendered = render(event, SAMPLE)
    # 대체 문자 종류를 안 넣으면 90바이트를 넘는 본문은 LMS로 간다. LMS 한도 2,000바이트
    assert 90 < len(rendered.encode("euc-kr")) <= 2000
    for button in template.buttons:
        assert len(button.name) <= 20 and "#{" not in button.name
    assert buttons(event) == (
        {"type": "WL", "name": "주문 보기", "linkMobile": ORDERS_LINK, "linkPc": ORDERS_LINK},
    )


def test_render_fills_every_variable():
    assert render("DEPOSIT_REPORTED", SAMPLE) == (
        "구매자가 입금을 마쳤다고 알려 왔어요.\n"
        "\n"
        "상품: 하우스 감귤 3kg 2박스\n"
        "입금자명: 귤1234\n"
        "입금 금액: 36,000원\n"
        "\n"
        "통장에서 입금을 찾은 뒤 농가 앱에서 입금 확인을 눌러 주세요. "
        "확인해야 출하 준비로 넘어가요."
    )
    full = render("ORDER_AWAITING_DEPOSIT", SAMPLE)
    assert "#{" not in full and "농가: 강씨네 귤밭\n" in full
    assert "입금 기한: 11월 30일 오후 3시\n" in full


def test_render_does_not_expand_variables_inside_values():
    value = dict(SAMPLE, **{"#{상품명}": "#{입금자명}"})
    assert "상품: #{입금자명} 2박스" in render("DEPOSIT_REPORTED", value)


def test_render_refuses_missing_variables_and_unknown_events():
    with pytest.raises(TemplateError) as missing:
        render("ORDER_AWAITING_DEPOSIT", {"#{상품명}": "귤"})
    # 오류에는 값이 들어가지 않는다
    assert "귤" not in str(missing.value)
    with pytest.raises(TemplateError):
        render("ORDER_CANCELED", SAMPLE)
