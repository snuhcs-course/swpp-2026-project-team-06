"""DEV-495 SENS 알림톡 클라이언트: 서명·요청 모양·응답 분류·가림.

`httpx.MockTransport`만 쓴다(외부 연결 없음). DB를 쓰지 않는다.
번호·키는 모두 가짜다.
"""

import json

import httpx
import pytest

from app.notifications.sender import OutgoingMessage
from app.notifications.sens import (
    BASE_URL,
    SensSender,
    safe_code,
    send_path,
    signature,
)

SERVICE_ID = "ncp:kkobizmsg:kr:1234:sens"
ACCESS = "ACCESS-NOT-REAL"
SECRET = "SECRET-NOT-REAL"
BUTTON = {
    "type": "WL",
    "name": "주문 보기",
    "linkMobile": "https://farm.farmclub.kr/ship?status=AWAITING_DEPOSIT",
    "linkPc": "https://farm.farmclub.kr/ship?status=AWAITING_DEPOSIT",
}
MESSAGE = OutgoingMessage(
    to="01000001234",
    template_code="TPL_ORDER",
    content="새 주문이 들어왔어요.\n\n농가: 테스트 농가",
    buttons=(BUTTON,),
)
ACCEPTED = {
    "requestId": "RBAA-1764400000000-1234-abcdefgh-zgrtzVEW",
    "requestTime": "2026-11-29T15:39:20.899",
    "statusCode": "202",
    "statusName": "processing",
    "messages": [
        {
            "messageId": "aa724ca6-0000-0000-0000-66dfc1a700e7",
            "countryCode": "82",
            "to": "01000001234",
            "content": "새 주문이 들어왔어요.",
            "requestStatusCode": "A000",
            "requestStatusName": "success",
            "requestStatusDesc": "성공",
            "useSmsFailover": True,
        }
    ],
}


def sender(handler) -> SensSender:
    return SensSender(
        access_key=ACCESS,
        secret_key=SECRET,
        service_id=SERVICE_ID,
        plus_friend_id="@farmclub-not-real",
        sender_number="010-0000-9999",
        transport=httpx.MockTransport(handler),
    )


def test_signature_matches_ncloud_algorithm():
    """common-ncpapi: Base64(HMAC-SHA256(secret, "METHOD URI\\ntimestamp\\naccessKey")).

    기대값은 openssl로 따로 만든 값이다(문서의 셸 예제와 같은 방식).
    """
    assert (
        signature(
            "secretkey", "GET", "/photos/puppy.jpg?query1=&query2", "1505290625682", "accesskey"
        )
        == "GJtOvo3fwZDLH14PO3dIcjUk4T/Q5YgRaE5XKSEA/LY="
    )
    assert (
        signature(
            "SECRET",
            "POST",
            f"/alimtalk/v2/services/{SERVICE_ID}/messages",
            "1764400000000",
            "ACCESS",
        )
        == "6JaUP26pKgEHzehg7W6va/Ygti8dPhNrzi8njtlnWac="
    )


def test_request_is_signed_over_the_path_actually_sent():
    request = sender(lambda r: httpx.Response(202, json=ACCEPTED)).request(
        MESSAGE, timestamp="1764400000000"
    )
    assert request.method == "POST"
    assert str(request.url) == f"{BASE_URL}/alimtalk/v2/services/{SERVICE_ID}/messages"
    # serviceId의 ':'는 바뀌지 않고 그대로 나간다
    assert request.url.raw_path.decode() == send_path(SERVICE_ID)
    assert request.headers["x-ncp-apigw-timestamp"] == "1764400000000"
    assert request.headers["x-ncp-iam-access-key"] == ACCESS
    assert request.headers["x-ncp-apigw-signature-v2"] == signature(
        SECRET, "POST", send_path(SERVICE_ID), "1764400000000", ACCESS
    )
    assert request.headers["Content-Type"] == "application/json"
    assert "Authorization" not in request.headers


def test_generated_timestamp_is_epoch_milliseconds():
    request = sender(lambda r: httpx.Response(202, json=ACCEPTED)).request(MESSAGE)
    stamp = request.headers["x-ncp-apigw-timestamp"]
    assert stamp.isdigit() and len(stamp) == 13


def test_send_posts_alimtalk_with_content_buttons_and_failover():
    seen = []

    def handler(request):
        seen.append(request)
        return httpx.Response(202, json=ACCEPTED)

    result = sender(handler).send(MESSAGE)
    assert (result.outcome, result.code, result.group_id, result.message_id) == (
        "sent",
        None,
        "RBAA-1764400000000-1234-abcdefgh-zgrtzVEW",
        "aa724ca6-0000-0000-0000-66dfc1a700e7",
    )
    [request] = seen
    assert json.loads(request.content) == {
        "plusFriendId": "@farmclub-not-real",
        "templateCode": "TPL_ORDER",
        "messages": [
            {
                "to": "01000001234",
                "content": "새 주문이 들어왔어요.\n\n농가: 테스트 농가",
                "buttons": [BUTTON],
                # 대체 문자: 종류·내용·제목은 문서 기본(길이로 SMS/LMS, 알림톡 내용, 채널 이름)
                "useSmsFailover": True,
                "failoverConfig": {"from": "01000009999"},
            }
        ],
    }


@pytest.mark.parametrize(
    ("response", "outcome", "code"),
    [
        (httpx.Response(500, text="down"), "retry", "http_500"),
        (httpx.Response(503, text="down"), "retry", "http_503"),
        (
            httpx.Response(429, json={"status": 429, "error": "Too Many Requests"}),
            "retry",
            "http_429",
        ),
        (
            httpx.Response(
                400, json={"status": 400, "error": "BadRequest", "message": "to 010-0000-1234"}
            ),
            "failed",
            "http_400:BadRequest",
        ),
        (
            httpx.Response(
                403,
                json={
                    "status": 403,
                    "error": "Forbidden",
                    "message": "Do not have access to this 'serviceId'",
                },
            ),
            "failed",
            "http_403:Forbidden",
        ),
        # 표 형식(errors·errorMessage)도 읽는다
        (
            httpx.Response(
                401, json={"status": 401, "errors": "Unauthorized", "errorMessage": "x"}
            ),
            "failed",
            "http_401:Unauthorized",
        ),
        (httpx.Response(404, text="no"), "failed", "http_404:"),
        (
            httpx.Response(
                202,
                json={
                    **ACCEPTED,
                    "messages": [
                        {
                            **ACCEPTED["messages"][0],
                            "requestStatusCode": "E101",
                            "requestStatusName": "fail",
                            "requestStatusDesc": "수신 번호 010-0000-1234",
                        }
                    ],
                },
            ),
            "failed",
            "request:E101",
        ),
        (
            httpx.Response(202, json={**ACCEPTED, "statusCode": "400", "statusName": "fail"}),
            "failed",
            "status:400",
        ),
        (httpx.Response(202, text="not json"), "sent", "unparsed_response"),
        (
            httpx.Response(202, json={"requestId": "R-1", "statusCode": "202"}),
            "sent",
            "no_message_status",
        ),
    ],
)
def test_send_classifies_responses(response, outcome, code):
    result = sender(lambda request: response).send(MESSAGE)
    assert (result.outcome, result.code) == (outcome, code)
    # 업체 메시지(번호가 섞일 수 있음)는 코드에 들어가지 않는다
    assert "010" not in (result.code or "") and "1234" not in (result.code or "")


@pytest.mark.parametrize(
    ("error", "code"),
    [
        (httpx.ReadTimeout("slow"), "ReadTimeout"),
        (httpx.ConnectTimeout("slow"), "ConnectTimeout"),
        (httpx.ConnectError("refused"), "ConnectError"),
    ],
)
def test_transport_errors_are_retried(error, code):
    def handler(request):
        raise error

    result = sender(handler).send(MESSAGE)
    assert (result.outcome, result.code) == ("retry", code)


def test_safe_code_keeps_only_simple_characters():
    assert safe_code("A000") == "A000"
    # 번호처럼 보이는 긴 숫자는 코드에 남기지 않는다
    assert "1234" not in safe_code("E101 수신번호 010-0000-1234!")
    assert "1234" not in safe_code("01000001234")
    assert safe_code("a b<c>") == "abc"
    assert len(safe_code("x" * 300)) == 40


def test_repr_hides_phone_content_and_keys():
    assert "0100" not in repr(MESSAGE) and "농가" not in repr(MESSAGE)
    real = sender(lambda r: httpx.Response(202, json=ACCEPTED))
    assert repr(real) == "SensSender(<redacted>)"
    for secret in (ACCESS, SECRET, "01000009999"):
        assert secret not in repr(real)


def test_real_sens_connection_is_blocked_in_tests(_no_provider_network):
    """conftest 고정 장치: 실수로 실제 transport를 쓰면 연결 전에 실패한다.

    고정 장치를 이름으로 받아, conftest 없이 돌리면 연결을 시도하지 않고 오류가 난다.
    """
    import socket

    real = SensSender(
        access_key=ACCESS,
        secret_key=SECRET,
        service_id=SERVICE_ID,
        plus_friend_id="@farmclub-not-real",
        sender_number="01000009999",
    )
    with pytest.raises(AssertionError, match="ntruss.com"):
        real._client.post(send_path(SERVICE_ID), json={})
    with pytest.raises(AssertionError, match="ntruss.com"):
        socket.getaddrinfo("sens.apigw.ntruss.com", 443)
