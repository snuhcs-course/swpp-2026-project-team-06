"""알림톡 템플릿 원문(DEV-495, FEAT-18). 카카오에 등록하는 문구의 단일 원본.

SENS 알림톡 발송은 템플릿 변수가 아니라 등록·검수된 템플릿과 같은 **완성된 본문**(`content`)과
버튼(`buttons`)을 받는다(api.ncloud-docs.com/docs/sens-alimtalk-send: "content, buttons는 등록
및 검수된 템플릿에 맞추어 입력", 안 맞으면 수신 결과 3016 NoMatchedTemplate·
3027 NoMatchedTemplateButton).
그래서 서버가 여기 원문에 알림 행의 변수를 채워 보낸다.

- 여기 글자는 카카오에 등록한 템플릿과 한 글자도 달라서는 안 된다. 등록용 원문은
  `docs/wiki/Order-Notifications.md`에 그대로 싣고, `tests/test_notification_templates.py`가
  두 곳이 같은지 본다.
- 템플릿은 검수 뒤 고칠 수 없다. 문구를 바꾸려면 새 템플릿을 검수받고, 승인 뒤 이 파일·위키·
  템플릿 코드 환경 변수를 한 번에 바꾼다(옛 템플릿 코드로 새 문구를 보내면 3016으로 실패한다).
- 변수 이름(`#{농가명}` 등)은 알림 행 `variables`의 키와 같다(`service._order_variables`).
"""

import re
from dataclasses import dataclass

# 버튼 '주문 보기' → 생산자 앱 입금 확인 목록.
# 카카오에 등록한 링크와 같아야 해서 설정이 아니라 상수다
ORDERS_LINK = "https://farm.farmclub.kr/ship?status=AWAITING_DEPOSIT"


@dataclass(frozen=True)
class Button:
    type: str  # WL: 웹 링크
    name: str  # 최대 20자, 변수 못 씀
    link_mobile: str
    link_pc: str

    def payload(self) -> dict[str, str]:
        return {
            "type": self.type,
            "name": self.name,
            "linkMobile": self.link_mobile,
            "linkPc": self.link_pc,
        }


@dataclass(frozen=True)
class Template:
    event: str
    name: str  # 콘솔에 등록할 템플릿 이름(제안)
    body: str
    buttons: tuple[Button, ...]


ORDER_BUTTON = Button(type="WL", name="주문 보기", link_mobile=ORDERS_LINK, link_pc=ORDERS_LINK)

TEMPLATES: dict[str, Template] = {
    "ORDER_AWAITING_DEPOSIT": Template(
        event="ORDER_AWAITING_DEPOSIT",
        name="새 주문 입금 대기",
        body=(
            "새 주문이 들어왔어요.\n"
            "\n"
            "농가: #{농가명}\n"
            "상품: #{상품명} #{수량}\n"
            "입금자명: #{입금자명}\n"
            "입금 금액: #{입금금액}원\n"
            "입금 기한: #{입금기한}\n"
            "\n"
            "통장에 같은 입금자명으로 돈이 들어오면 농가 앱에서 입금 확인을 눌러 주세요."
        ),
        buttons=(ORDER_BUTTON,),
    ),
    "DEPOSIT_REPORTED": Template(
        event="DEPOSIT_REPORTED",
        name="입금 신고",
        body=(
            "구매자가 입금을 마쳤다고 알려 왔어요.\n"
            "\n"
            "상품: #{상품명} #{수량}\n"
            "입금자명: #{입금자명}\n"
            "입금 금액: #{입금금액}원\n"
            "\n"
            "통장에서 입금을 찾은 뒤 농가 앱에서 입금 확인을 눌러 주세요. "
            "확인해야 출하 준비로 넘어가요."
        ),
        buttons=(ORDER_BUTTON,),
    ),
}

_VARIABLE = re.compile(r"#\{[^}]+\}")


class TemplateError(ValueError):
    """템플릿이 없거나 변수가 빠졌다. 메시지에는 이벤트·변수 이름만 담는다(값은 담지 않는다)."""


def variable_names(body: str) -> list[str]:
    return _VARIABLE.findall(body)


def render(event: str, variables: dict[str, str]) -> str:
    """원문의 `#{변수}`를 알림 행 변수로 채운 본문. 빠진 변수가 있으면 TemplateError."""
    template = TEMPLATES.get(event)
    if template is None:
        raise TemplateError(f"unknown_event:{event}")
    missing = [name for name in variable_names(template.body) if name not in variables]
    if missing:
        raise TemplateError("missing_variable")
    # 값 안의 '#{'는 다시 바꾸지 않는다(한 번에 치환)
    return _VARIABLE.sub(lambda match: str(variables[match.group(0)]), template.body)


def buttons(event: str) -> tuple[dict[str, str], ...]:
    return tuple(button.payload() for button in TEMPLATES[event].buttons)
