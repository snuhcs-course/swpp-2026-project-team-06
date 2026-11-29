# server/app/notifications spec

> 구현하는 기능: FEAT-18(알림, 1차는 농가에 가는 주문 알림톡) · 지키는 규칙: R-28, R-15, N-05, M-16 · 인수 조건: AC-18-1~7(AC-18-8은 사람 운영 확인)
> 동작·규칙·인수 조건 원본: docs/spec/functional/FEAT-18-notifications.md (여기에 다시 쓰지 않는다)

## 역할
업무 모듈이 남긴 알림을 outbox 행으로 받아, 주문 트랜잭션 밖에서 외부 발송 업체(카카오 알림톡, 실패 시 대체 문자)로 보낸다.

## 구조
- `models.py` — `Notification`(outbox 행, `notifications`), `NotificationSettings`(농가별 끄기, `notification_settings`, 행이 없으면 켜짐)
- `service.py` — `order_awaiting_deposit(db, order, farm)`·`deposit_reported(db, order)`: 같은 트랜잭션에 savepoint로 행을 넣는다(`dedupe_key` UNIQUE + `ON CONFLICT DO NOTHING`). `skip_reason`(테스트 계정·승인·끄기·번호), 관리 API용 조회·재시도
- `sender.py` — 발송자 인터페이스(`sent`·`retry`·`failed`·`skipped`)와 no-op 발송자(`NOTIFY_PROVIDER=none`)
- `templates.py` — 카카오에 등록하는 알림톡 템플릿 원문·버튼의 단일 원본과 본문 채우기(`render`). 위키 `docs/wiki/Order-Notifications.md` 등록용 원문과 같아야 한다(`tests/test_notification_templates.py`)
- `sens.py` — 네이버 클라우드 SENS 알림톡 클라이언트(`x-ncp-apigw-signature-v2` 서명, 주입 가능한 httpx transport). 문서로 확인한 사실과 "실발송 때 확인"은 파일 머리 주석
- `worker.py` — API 프로세스 안 발송 루프(lifespan이 `sens`일 때만 시작). 임대·재시도·상태 재확인·6시간·한도
- `router.py` — 관리 API `GET /admin/notifications`, `POST /admin/notifications/{id}/retry`

## 계약
- 업무 모듈은 `service`의 두 함수만 부르고 외부 호출을 하지 않는다. 함수는 예외를 올리지 않는다 — 넣기가 실패하면 savepoint만 되돌리고 경고 로그(예외 종류만)를 남긴다. 업무 트랜잭션은 그대로 커밋된다.
- 알림 행에는 받는 사람 이름·주소·전체 전화번호를 저장하지 않는다. 번호는 보낼 때 `Farm.contact_phone`에서 읽고 끝 4자리만 남긴다. `SKIPPED`로 넣는 행에는 변수도 남기지 않는다.
- 로그·관리 응답에는 알림 id·주문 id·이벤트·상태·사유·업체 상태 코드·끝 4자리(`masking.phone_tail`)만 남긴다. 업체 코드는 영숫자 몇 개만 남기고 7자리 넘는 숫자는 지운다.
- 테스트 계정·승인·끄기·번호는 넣을 때와 보내기 직전에 두 번 본다.
- 테스트는 외부 네트워크로 나가지 않는다(`conftest`가 `NOTIFY_PROVIDER=none`을 고정하고 `ntruss.com` 연결을 막는다, SENS 테스트는 `httpx.MockTransport`).
- 알림 행 `variables`는 템플릿 변수(`#{농가명}` 등)만 담고, 완성된 본문은 저장하지 않는다. 본문은 보내기 직전에 `templates.render`로 만들어 요청에만 싣는다(로그·관리 응답에 내보내지 않는다).

## 구현 결정
| 날짜 | 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-11-27 | 1차 알림은 입금 대기 진입·'입금을 마쳤어요' 두 가지, outbox + 프로세스 안 발송 루프 | `tasks/DEV-495.md` 설계·결정 1·4(PM 11/28 확정) | AC-18-1, AC-18-2 |
| 2026-11-28 | `NOTIFY_PROVIDER=none`이면 넣을 때 바로 `SKIPPED`(`provider_disabled`)로 남기고 발송 루프는 시작하지 않는다. 재시도 API도 409 `NOTIFY_DISABLED` | 업체 계정 전에 머지·배포해도 PENDING 행이 쌓이지 않고, 테스트·로컬에서 백그라운드 스레드가 돌지 않는다. `sens`에서 `none`으로 바꾸면 남은 PENDING은 그대로 있다가 다시 켤 때 6시간 규칙으로 정리된다 | AC-18-3 |
| 2026-11-28 | 재시도는 첫 시도 뒤 1분·5분·30분, 네 번째 시도까지 안 되면 `FAILED`. 임대가 끝난 `SENDING`도 다시 보낸다(시도 횟수를 다 썼으면 `FAILED` `lease_expired`) | 결정 7(시간 초과·프로세스 중단도 놓치는 것보다 두 번이 낫다) | AC-18-6 |
| 2026-11-28 | 행에 `lease_token`·`retried_at`을 더했다(설계 표에 없던 칸). 결과는 임대 토큰이 맞을 때만 쓰고, 6시간은 운영자 재시도 시각부터 다시 센다 | 늦게 끝난 옛 루프가 새 결과를 덮어쓰지 않게. 운영자가 다시 보내라고 한 알림이 바로 `stale`이 되지 않게 | AC-18-6, AC-18-7 |
| 2026-11-28 | 한도는 보내기 직전에 센다(농가: 최근 1시간 `SENT`+`SENDING`, 전체: KST 오늘 `SENT`+`SENDING`) | 실제로 나가는 건수로 비용을 막는다. 두 프로세스가 동시에 세면 한두 건 넘을 수 있다 | AC-18-4 |
| 2026-11-28 | `notifications.order_id`·`farm_id`는 FK + `ON DELETE CASCADE` | 시드 초기화·`purge_except`·테이블 삭제 순서가 깨지지 않게(`purge_except` RULES: 알림 전부 지움, 설정은 남는 농가 것만) | — |
| 2026-11-29 | 발송 업체를 솔라피에서 네이버 클라우드 SENS로 바꿨다(`solapi.py` 삭제, `sens.py` 추가, `NOTIFY_PROVIDER`는 `none`·`sens`). outbox·발송 루프·재시도·한도·건너뛰기·관리 API·마이그레이션은 그대로이고 `provider_group_id`에 SENS `requestId`, `provider_message_id`에 `messages[].messageId`를 넣는다 | PM 11/29: 솔라피는 2026-11부터 문자·알림톡 대체 문자에 고정 IP 등록이 필수인데 Railway는 나가는 IP가 고정이 아니다. SENS는 API 접근 IP 제한이 선택 | AC-18-6 |
| 2026-11-29 | SENS에는 템플릿 원문(`templates.py`)에 변수를 채운 본문과 등록한 버튼을 보낸다. 변수가 빠지면 보내지 않고 `FAILED`(`template_render`) | SENS 문서: `content`·`buttons`는 등록·검수된 템플릿에 맞춰 넣는다(안 맞으면 3016·3027). 원문을 한 곳에 두고 위키 등록용 원문과 테스트로 맞춘다 | AC-18-6 |
| 2026-11-29 | 대체 문자는 `useSmsFailover: true` + `failoverConfig.from`(발신번호)만 넣고 종류·내용·제목은 문서 기본(90바이트 넘으면 LMS, 알림톡 내용에서 버튼 뺀 것, 채널 이름)에 맡긴다 | PM: 대체 문구는 알림톡과 같은 내용, 종류는 길이에 맞게. 두 템플릿 모두 90바이트를 넘어 LMS | AC-18-6 |
| 2026-11-29 | 응답 분류: 429·5xx·연결 오류·시간 초과는 재시도, 그 밖의 4xx는 `http_<상태>:<error>`, 2xx인데 본문 `statusCode`가 `202`가 아니면 `status:<코드>`, `messages[0].requestStatusCode`가 `A000`이 아니면 `request:<코드>`로 바로 `FAILED`. 2xx인데 본문을 못 읽으면 `SENT`(`unparsed_response`) | SENS 공통 응답 상태 코드·알림톡 발송 응답 문서. 실제 도착(수신 결과 코드)은 조회 API로만 알 수 있어 1차는 접수만 기록(결정 6) | AC-18-6 |
