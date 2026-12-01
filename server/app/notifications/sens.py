"""네이버 클라우드 SENS 알림톡 클라이언트(DEV-495).

근거(2026-11-29 curl로 확인, api.ncloud-docs.com):
- sens-overview: API 주소 `https://sens.apigw.ntruss.com`. 공통 헤더 `x-ncp-apigw-timestamp`
  (1970-01-01 UTC부터 밀리초, API Gateway와 5분 넘게 차이 나면 무효), `x-ncp-iam-access-key`,
  `x-ncp-apigw-signature-v2`, `Content-Type: application/json`. HTTP 상태 200·202·204 성공,
  400·401·403·404·429·500 실패. 실패 본문 예시는 `{"status", "error", "message"}`인데 표에는
  `status`·`errors`·`errorMessage`라고 적혀 있어 오류 이름은 `error`·`errors`를 다 읽는다.
- common-ncpapi: 서명 = Base64(HMAC-SHA256(Secret Key, "{METHOD} {URI(쿼리 포함)}\\n{timestamp}\\n
  {Access Key}")). IP 접근 제한은 선택이고 등록하지 않으면 모든 접속을 허용한다.
- sens-alimtalk-send: `POST /alimtalk/v2/services/{serviceId}/messages`. 본문 `plusFriendId`
  (채널 아이디)·`templateCode`·`messages[]`(최대 100건). `messages[].to`는 숫자만,
  `content`(메시지 내용)는 필수이고 `content`·`buttons`는 등록·검수된 템플릿에 맞춰 넣는다
  → 서버가 원문을 채워 보낸다(`templates.py`). `useSmsFailover`는 대체 발송이 설정된
  채널에서만 쓸 수 있고 안 넣으면 채널 설정을 따른다. `failoverConfig`: `type`을 안 넣으면
  내용 90바이트 이하 SMS·넘으면 LMS, `from`은 콘솔에 등록한 발신번호만, `subject`를 안 넣으면
  채널 이름(LMS만), `content`를 안 넣으면 알림톡 내용(버튼 제외). 응답은 HTTP 202,
  `requestId`, `statusCode` "202"(그 외 실패), `messages[].messageId`·`requestStatusCode`
  (`A000` 성공, 그 외 실패).
- sens-alimtalk-get: 대체 문자는 카카오 수신 결과가 성공이 아닐 때 업체가 보낸다('B'로 시작하는
  코드면 안 보냄). 실제 수신 결과는 나중에 조회 API로만 안다 — 우리는 접수만 기록한다(결정 6).
- sens-sms-send: 문자는 EUC-KR로 보내고 지원하지 않는 이모지가 섞이면 실패. LMS 본문 2,000바이트.

대체 문자는 PM 결정대로 알림톡 본문과 같은 내용이다. 문서 기본 동작(내용·종류·제목을 안 넣으면
알림톡 내용, 길이에 따라 SMS/LMS, 채널 이름)을 그대로 쓰고 발신번호만 넣는다. 지금 두 템플릿은
90바이트를 넘어 LMS로 간다.

실발송 때 확인(문서로 못 정한 것, 추측으로 메우지 않음):
- `serviceId`(`ncp:kkobizmsg:kr:...:sens`)의 `:`를 서명 URI에 그대로 쓰는지. 지금은 실제로 보내는
  경로(`request.url.raw_path`)를 그대로 서명한다.
- 버튼을 요청에 실어야 하는지(문서는 Optional이지만 "템플릿에 맞추어 입력"이라 등록한 버튼을 그대로
  싣는다), 변수 값이 빈 글자(입금 기한 없는 옛 주문)일 때 카카오가 받는지.
- `failoverConfig.from`이 채널에 설정한 대체 발송 번호와 같아야 하는지, 변수 값의 이모지 때문에
  대체 문자가 실패하는지.
- 5xx·429·시간 초과 때 업체가 이미 접수했는지(그래서 드물게 두 번 갈 수 있음, 결정 7).

테스트는 `httpx.MockTransport`만 쓴다. 실제 `*.ntruss.com` 연결은 conftest가 막는다.
"""

import base64
import hashlib
import hmac
import re
import time

import httpx

from app.notifications.sender import OutgoingMessage, SendResult

BASE_URL = "https://sens.apigw.ntruss.com"
TIMEOUT_SECONDS = 10.0
SUCCESS = "A000"
_CODE = re.compile(r"[^A-Za-z0-9_.:-]")
_LONG_DIGITS = re.compile(r"\d[\d-]{6,}\d")


def send_path(service_id: str) -> str:
    return f"/alimtalk/v2/services/{service_id}/messages"


def signature(secret_key: str, method: str, uri: str, timestamp: str, access_key: str) -> str:
    message = f"{method} {uri}\n{timestamp}\n{access_key}"
    digest = hmac.new(secret_key.encode(), message.encode(), hashlib.sha256).digest()
    return base64.b64encode(digest).decode()


def timestamp_ms() -> str:
    # 서명 시각은 FIXED_NOW가 아니라 실제 시각이어야 한다(5분 넘게 차이 나면 무효)
    return str(int(time.time() * 1000))


def _safe_id(value) -> str:
    """업체 요청·메시지 id. 영숫자·기호 몇 개만 남긴다."""
    return _CODE.sub("", str(value))[:100]


def safe_code(value, limit: int = 40) -> str:
    """업체가 준 코드에서 영숫자·기호 몇 개만 남긴다(본문·번호가 섞여 들어오지 않게).

    하이픈을 뺀 숫자가 7자리 이상 이어지면(번호일 수 있음) 통째로 지운다.
    """
    cleaned = _CODE.sub("", str(value))
    return _LONG_DIGITS.sub("", cleaned)[:limit]


class SensSender:
    def __init__(
        self,
        *,
        access_key: str,
        secret_key: str,
        service_id: str,
        plus_friend_id: str,
        sender_number: str,
        transport: httpx.BaseTransport | None = None,
        timeout: float = TIMEOUT_SECONDS,
    ) -> None:
        self._access_key = access_key
        self._secret_key = secret_key
        self._path = send_path(service_id)
        self._plus_friend_id = plus_friend_id
        self._from = "".join(ch for ch in sender_number if ch.isdigit())
        self._client = httpx.Client(base_url=BASE_URL, transport=transport, timeout=timeout)

    def __repr__(self) -> str:
        return "SensSender(<redacted>)"

    def body(self, message: OutgoingMessage) -> dict:
        item: dict = {"to": message.to, "content": message.content}
        if message.buttons:
            item["buttons"] = [dict(button) for button in message.buttons]
        # 알림톡이 카카오 쪽에서 실패하면 업체가 같은 내용의 문자로 보낸다.
        # 종류(SMS/LMS)·내용·제목은 문서 기본 동작에 맡기고 발신번호만 넣는다
        item["useSmsFailover"] = True
        item["failoverConfig"] = {"from": self._from}
        return {
            "plusFriendId": self._plus_friend_id,
            "templateCode": message.template_code,
            "messages": [item],
        }

    def request(self, message: OutgoingMessage, *, timestamp: str | None = None) -> httpx.Request:
        request = self._client.build_request("POST", self._path, json=self.body(message))
        stamp = timestamp or timestamp_ms()
        # 실제로 나가는 경로(쿼리 포함)를 그대로 서명한다
        uri = request.url.raw_path.decode("ascii")
        request.headers["x-ncp-apigw-timestamp"] = stamp
        request.headers["x-ncp-iam-access-key"] = self._access_key
        request.headers["x-ncp-apigw-signature-v2"] = signature(
            self._secret_key, "POST", uri, stamp, self._access_key
        )
        return request

    def send(self, message: OutgoingMessage) -> SendResult:
        try:
            response = self._client.send(self.request(message))
        except httpx.TimeoutException as exc:
            # 업체가 받았을 수도 있지만 놓치는 것보다 두 번 가는 쪽을 고른다(결정 7)
            return SendResult("retry", type(exc).__name__)
        except httpx.HTTPError as exc:
            return SendResult("retry", type(exc).__name__)
        status = response.status_code
        if status == 429 or status >= 500:
            return SendResult("retry", f"http_{status}")
        if status >= 400:
            # 400 형식·401 인증·403 권한·404 serviceId: 다시 보내도 같다
            return SendResult("failed", f"http_{status}:{safe_code(_error_name(response))}")
        try:
            data = response.json()
        except ValueError:
            # 2xx라 접수됐을 가능성이 높다. 다시 보내지 않고 id 없이 접수로 남긴다
            return SendResult("sent", "unparsed_response")
        if not isinstance(data, dict):
            return SendResult("sent", "unparsed_response")
        request_id = data.get("requestId")
        group_id = _safe_id(request_id) if request_id else None
        body_status = str(data.get("statusCode") or "")
        if body_status and body_status != "202":
            return SendResult("failed", f"status:{safe_code(body_status)}", group_id)
        messages = data.get("messages") or []
        first = messages[0] if messages and isinstance(messages[0], dict) else {}
        message_id = first.get("messageId")
        message_id = _safe_id(message_id) if message_id else None
        code = str(first.get("requestStatusCode") or "")
        if code and code != SUCCESS:
            return SendResult("failed", f"request:{safe_code(code)}", group_id, message_id)
        return SendResult("sent", None if code else "no_message_status", group_id, message_id)

    def close(self) -> None:
        self._client.close()


def _error_name(response: httpx.Response) -> str:
    try:
        data = response.json()
    except ValueError:
        return ""
    if not isinstance(data, dict):
        return ""
    # 문서 예시는 error, 표는 errors. 메시지(errorMessage·message)는 번호가 섞일 수 있어 안 읽는다
    return str(data.get("error") or data.get("errors") or "")
