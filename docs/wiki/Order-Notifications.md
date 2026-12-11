# Order Notifications

DEV-495 (FEAT-18, first phase) tells a farm about new orders outside the app. A producer QA on 11/27 found that farms did not know an order had arrived until they opened the app, while the 24-hour deposit deadline (R-28) was already running.

## What is sent
- **New order** (`ORDER_AWAITING_DEPOSIT`): when the buyer receives the bank-transfer instructions and the order becomes awaiting deposit. Farm name, product, quantity, depositor name, amount and deadline.
- **Deposit reported** (`DEPOSIT_REPORTED`): each time the buyer taps "I have paid" (a new signal after the producer declines and keeps the order waiting counts again). Product, quantity, depositor name and amount.

Messages are KakaoTalk Alimtalk (informational templates reviewed by Kakao), with the provider's SMS/LMS fallback when Alimtalk cannot be delivered. The provider is NAVER Cloud SENS (Simple & Easy Notification Service); on 11/29 the PM replaced SOLAPI, which since November 2026 requires a registered fixed IP for SMS and for the Alimtalk SMS fallback, and Railway has no fixed outbound IP. SENS lets the API key restriction by IP stay optional. Messages never include the recipient's name, address or phone number. Cancellations after payment, consumer notifications, app push and web push are out of scope for this phase.

## How it works
- The order request only writes a notification row (an outbox) in the same database transaction, inside a savepoint. If writing the row fails, the order still succeeds; the order request never calls the provider.
- A sender loop inside the API process (every 5 seconds, `FOR UPDATE SKIP LOCKED` with a 60-second lease, safe with several processes) sends due rows after commit. Right before sending it re-reads the order (skips if it was cancelled or confirmed, or the deposit signal changed), skips rows older than six hours, and re-checks the farm.
- Connection errors, timeouts, 5xx and 429 are retried after 1, 5 and 30 minutes, then marked failed; 4xx and provider rejections fail at once. A timeout retry can rarely deliver the same message twice; the PM chose this over missing it.
- Rows are skipped (with a reason) for seed test-account farms, farms that are not approved or have notifications turned off, contact numbers that are not mobile numbers, and over the limits (30 per farm per hour, 1,000 per day overall). Test accounts are checked both when the row is written and right before sending.
- `NOTIFY_PROVIDER=none` is the default (local, CI, tests and production until the provider account is ready): nothing is sent and rows are recorded as skipped. `NOTIFY_PROVIDER=sens` turns on the sender loop. Tests never open a network connection; the SENS client takes an injected `httpx` transport, tests use `MockTransport` only, and a test fixture fails any real connection to `*.ntruss.com`.
- SENS takes the finished message text, not template variables: the request must carry `content` (and the buttons) exactly as the reviewed template, or Kakao rejects it (3016 / 3027). The server fills the template text kept in `server/app/notifications/templates.py` with the row's variables right before sending. The SMS fallback uses the same text (the documented default when no fallback content is given; over 90 bytes it goes as LMS).

## Privacy and operations
- Logs and the admin API show only notification and order ids, event, status, provider status code and the last four digits of the number (`●●●●1234`) — never the full number, template variables, request bodies or API keys.
- Operators use `GET /admin/notifications?orderId=&status=` and `POST /admin/notifications/{id}/retry` (failed rows only, idempotency key, audit record).
- Privacy policy (effective 2026-11-29, no consent-version bump): Article 1 adds the order notification purpose, and Article 5 lists NAVER Cloud Corp. (네이버클라우드 주식회사, Simple & Easy Notification Service) as the processor. The first text named 솔라피 주식회사 (SOLAPI); it was corrected on 11/29 (#891, recorded in Article 14), and no personal data was ever sent to SOLAPI because sending had not started. Only the farm's application contact number and the message content above go to NAVER Cloud, never the recipient's name, phone number or address. NAVER Cloud keeps the SMS sending history for one year from sending under its SENS terms.

## Alimtalk templates to register
Register these two templates in the SENS console (Biz Message > AlimTalk Template) exactly as written: same characters, line breaks and spaces. The code sends this text with the variables filled in, and a test (`server/tests/test_notification_templates.py`) checks that the blocks below match `server/app/notifications/templates.py`. A template cannot be edited after review; to change the wording, register a new template, then change this page, `templates.py` and the template-code variable together.

Both templates were registered on 2026-12-11 and are waiting for Kakao review. Both use message type basic (`BA`), emphasis basic (none), category Purchase > Progress status (구매 > 진행상태), no security option and no image. The console takes only letters and digits in a template code (no underscores) and no spaces in a template name, so the codes and names below differ from the ones first suggested here (`fc_order_new`, `fc_deposit_reported`). One button: type `WL` (web link), name `주문 보기`, mobile and PC link `https://farm.farmclub.kr/ship?status=AWAITING_DEPOSIT`. Variables are filled as follows: `#{농가명}` farm name, `#{상품명}` product name with the option label (cut at 40 characters), `#{수량}` like "3박스", `#{입금자명}` the deposit code (order number for older orders), `#{입금금액}` with thousands separators, `#{입금기한}` like "11월 28일 오후 3시" (KST).

<!-- template:ORDER_AWAITING_DEPOSIT -->
### New order (`ORDER_AWAITING_DEPOSIT`)
- Template code: `fcOrderNew` (env `SENS_TEMPLATE_ORDER_AWAITING_DEPOSIT`)
- Template name: 새주문_입금대기
- Button: `WL` `주문 보기` → `https://farm.farmclub.kr/ship?status=AWAITING_DEPOSIT`

```text
새 주문이 들어왔어요.

농가: #{농가명}
상품: #{상품명} #{수량}
입금자명: #{입금자명}
입금 금액: #{입금금액}원
입금 기한: #{입금기한}

통장에 같은 입금자명으로 돈이 들어오면 농가 앱에서 입금 확인을 눌러 주세요.
```

<!-- template:DEPOSIT_REPORTED -->
### Deposit reported (`DEPOSIT_REPORTED`)
- Template code: `fcDepositReported` (env `SENS_TEMPLATE_DEPOSIT_REPORTED`)
- Template name: 입금신고
- Button: `WL` `주문 보기` → `https://farm.farmclub.kr/ship?status=AWAITING_DEPOSIT`

```text
구매자가 입금을 마쳤다고 알려 왔어요.

상품: #{상품명} #{수량}
입금자명: #{입금자명}
입금 금액: #{입금금액}원

통장에서 입금을 찾은 뒤 농가 앱에서 입금 확인을 눌러 주세요. 확인해야 출하 준비로 넘어가요.
```
