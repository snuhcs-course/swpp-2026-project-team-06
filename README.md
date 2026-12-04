# Farmclub — Iteration 5 working demo

SNU Software Development Principles and Practice · Team 6

Farmclub connects consumers and small Jeju citrus farms through advance reservations, farm updates and direct communication. This branch pins the application source at [`3e23aeb1`](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/3e23aeb13688be6d6e9b3c951c042e0f673f3aa9) (`main` on 2026-12-04).

## One farm, two perspectives

In Farmclub, growers build a following by sharing the season as it happens. In this story, Minji opens Farmclub for the first time and browses before signing in. She finds Kang's citrus farm on the home screen and reads its harvest posts. Its profile shows who grows the fruit, how many fans the farm has and what can be reserved now. When she reserves a box, a short sign-in sheet brings her back to the same order. The farm's fan card then shows her fan number and badges.

Minji reserves a box. A notice explains the 10-box limit for one order and shows how many boxes are left. She transfers the money using a short depositor code. In the producer app, Kang sees the order as a card, approves the deposit, and can undo that step if it was a mistake. Before shipping, Kang writes a note for a top fan. The **출하** (Shipped) tab lists the most recently shipped orders first.

Consumers ask about products from the chat tab. The farm's AI answers questions it can answer from registered information. Questions that need the grower's judgement go to the grower. The grower then replies with the original question quoted. To prepare the next listing, the grower enters source material and current sale terms on one setup screen. Farmclub drafts a private page from that material, and the grower reviews it before it goes live.

## Demo video

[Farmclub I5 demo · 2:44](docs/demo-i5/farmclub-i5-demo.mp4) (1920×1200, 30 fps, H.264, silent, English captions, played at 1.4× speed, SHA-256 `8d13c29c…d3cd992c`). Recorded on 2026-12-04 on a local stack with the synthetic seed data at the pinned commit. Logins happen off camera, and the app clock is fixed to 2026-10-07. Captions marked **New in I5** point to this iteration's changes.

- **Part 1 · Consumer app.** A new account scrolls the home page (farm news, every farm, this season's products) and opens a farm's page. Following the farm shows the fan number (“4번째 소중한 손님”), and the fan card holds four badges. In the farm's news room the consumer likes a post and replies to it. The consumer reserves a box, reports the transfer and gets the order receipt. **내 주문** lists the order, and the challenges page shows 3 of 5 done (follow, like, first hello).
- **Part 2 · Grower app.** A buyer question the AI could not answer appears in **1:1 채팅**, and the grower replies to it with the question quoted. The grower posts news with a photo; its reply list shows the consumer's comment from Part 1. Order cards mark returning top fans, and the grower writes one of them a note.
- **Part 3 · AI & operations.** The grower uploads a PDF of harvest notes with three photos ([`demo/record/i5/harvest-notes.pdf`](demo/record/i5/harvest-notes.pdf)). **이 정보로 페이지 만들기** builds a draft page whose sections come from the notes. The photo sheet shows the three photos cut out of the PDF; the grower confirms them and adds one to the page. **정보 고치기** shows what was found in the material next to each field, and the grower applies the measured 12.1 Brix. The grower selects **판매 시작 요청**, an operator approves, and the page appears in the consumer app. Last, the AI answers a buyer's delivery and sweetness questions from registered information and sends a shipping-fee request to the grower.

What is not live in the video: the text-extraction step of page generation uses a fixed response ([`source_worker.py`](demo/record/i5/source_worker.py)), so no AI provider is called. Photo finding, the OCR privacy pass, page building and the checks are the real code. The operator approval is an admin API call made off camera. The chat answers come from fixed rules over the farm's registered information. To record again, follow the header of [`demo/record/i5/record-all.sh`](demo/record/i5/record-all.sh).

## Run locally

Environment used for verification: macOS, Node.js 24, Python 3.12 managed by uv, Docker with PostgreSQL 16, Expo web and Chromium. The walkthrough uses a disposable local database and synthetic seed accounts. Bank transfers and shipping are simulated. Product drafts use the built-in mock source-analysis provider, so no model key is needed. Leave `ANTHROPIC_API_KEY` unset. A fresh clone has no `server/.env`.

Clone and prepare the branch from a terminal.

```sh
git clone --branch iteration-5-demo https://github.com/snuhcs-course/swpp-2026-project-team-06.git farmclub-i5-demo
cd farmclub-i5-demo
make setup
make db
docker compose -f server/docker-compose.yml exec -T db createdb -U farmclub farmclub_i5_demo
export DATABASE_URL=postgresql+psycopg://farmclub:farmclub@127.0.0.1:5432/farmclub_i5_demo
export FIXED_NOW=2026-10-07T10:00:00+09:00
make migrate seed
```

If the demo database already exists, skip `createdb`. To start over from the seed, run `make seed RESET=1` instead of `make seed`. `FIXED_NOW` pins the server clock to the seed's demo date so sale periods and deadlines match the walkthrough. Export the same database URL and fixed clock in both server terminals. From the repository root, start each of these processes in its own terminal.

**API** (port 8000)

```sh
export DATABASE_URL=postgresql+psycopg://farmclub:farmclub@127.0.0.1:5432/farmclub_i5_demo
export FIXED_NOW=2026-10-07T10:00:00+09:00
SOURCE_ANALYSIS_ENABLED=true SOURCE_ANALYSIS_PROVIDER=mock make dev-api
```

**Draft-analysis worker**

```sh
cd server
export DATABASE_URL=postgresql+psycopg://farmclub:farmclub@127.0.0.1:5432/farmclub_i5_demo
export FIXED_NOW=2026-10-07T10:00:00+09:00
SOURCE_ANALYSIS_ENABLED=true SOURCE_ANALYSIS_PROVIDER=mock uv run python -m app.source_analysis.worker
```

**Consumer web** (port 8081)

```sh
cd apps/consumer
EXPO_PUBLIC_API_MOCK=0 EXPO_PUBLIC_API_URL=http://localhost:8000 EXPO_PUBLIC_CONSUMER_URL=http://localhost:8081 EXPO_PUBLIC_PRODUCER_URL=http://localhost:8082 npx expo start --web --host localhost --port 8081
```

**Producer web** (port 8082)

```sh
cd apps/producer
EXPO_PUBLIC_API_MOCK=0 EXPO_PUBLIC_API_URL=http://localhost:8000 EXPO_PUBLIC_CONSUMER_URL=http://localhost:8081 EXPO_PUBLIC_PRODUCER_URL=http://localhost:8082 npx expo start --web --host localhost --port 8082
```

**If ports 8000, 8081 or 8082 are taken**, pick other ports. Give the API its port and both app addresses, so that cross-origin requests from the apps are allowed. For example, add `UVICORN_PORT=8200 CONSUMER_APP_URL=http://localhost:8291 PRODUCER_APP_URL=http://localhost:8292` before `make dev-api`. Then start the apps with matching `EXPO_PUBLIC_*` addresses and `--port` values.

### Test accounts

All accounts are synthetic local seed data. On the local stack Kakao login is off, so each sign-in screen lists the seed accounts to choose from. No password is needed.

| App | Account | Role in the story |
| -- | -- | -- |
| Consumer | **김민지** | Fan of 강씨네 귤밭; reserves and pays |
| Consumer | **이서준** | Asks the farm's AI questions in a 1:1 chat |
| Producer | **강영수** | Grower of 강씨네 귤밭 |

## Walk through the story

Open the [consumer app](http://localhost:8081) and the [producer app](http://localhost:8082/login) in two browser windows. The Korean labels below are the exact on-screen text.

### 1. Minji opens Farmclub and browses

The consumer app starts on the welcome screen (“누가 키웠는지 아는 제주 감귤”). Select **먼저 둘러볼게요**. On the home screen, **농가 소식** shows farm posts as cards, and **전체** opens the full news list. Farm news is in the home tab, not the chat tab. Open a row to read that farm's posts.

Back on home, the **농가 둘러보기** row lists farms with their fan counts. Select **강씨네 귤밭** to open its profile, which shows the photo header, fan and reservation numbers, the farm's introduction and the products open for reservation.

### 2. Minji signs in from the sheet and reserves

From the profile, open **하우스 감귤 5kg / 10kg**. Each option shows how many boxes are left (**N박스 남음**). Select **예약하기**, choose the 5kg option and select **주문서로**. Because Minji is browsing without an account, the **로그인하고 예약해요** sheet opens. Select **로그인**, then **김민지로 로그인**. Minji returns to the order form with the same option and quantity.

The 10-box limit: in the option sheet, **더하기** stops at 10. The sheet then shows **한 번에 최대 10박스** and **10박스 넘게 필요하면 농가에 문의해 주세요**, with **농가에 문의하기** to ask the farm.

On the order form, select **받는 사람과 주소 입력** (or **받는 곳 변경 → 새 주소 입력**). Fill **받는 사람**, **연락처**, **우편번호**, **주소** and **상세 주소**, then select **이 주소로 받기**. Check **모두 동의해요** and select **…원 예약하기**. The payment screen shows the farm's account and a short depositor code, which is a few letters of Minji's name followed by two digits. Select **복사** to copy the code. Select **입금을 마쳤어요** to report the simulated transfer.

### 3. The fan card

Reopen 강씨네 귤밭's profile. Minji's fan card shows “2번째 소중한 손님”, the **우리 팬** mark and the badge row (**첫 예약**, **얼리버드**, **첫 후기**, **단골**).

### 4. The grower handles orders

In the producer app, select **강영수** and **강영수로 시작하기**. On **현황**, open **입금 확인할 주문**. Each order is a card. Compare the depositor code and amount, select **승인**, then **확인 · 입금 승인** in the sheet. To reverse a mistaken step, select **실행 취소** in the header. Choose the order from the recent actions and select **되돌리기**.

From **현황**, open **배송 현황 ›** to reach the **배송 대기** tab. Orders from top fans carry **우리 팬 · N번째**. Open the note on such a card, write in **쪽지** and select **쪽지 저장**. The consumer sees a sealed “이번 박스엔 농부님의 마음이 담겨 있어요” on the order and can open it after delivery. Mark an order shipped from its status chip (**출하로**). The **출하** tab lists the most recently shipped orders first.

### 5. Questions, AI replies and handoff

The video above shows this step. Sign out of the consumer app or use a separate browser profile, and sign in as **이서준**. Open the **채팅** tab. The header icon **상품 문의 시작** opens **어떤 상품을 물어볼까요?**. Pick **하우스 감귤 5kg / 10kg**, or select **채팅** on the product page. Ask “배송은 언제예요?” and “얼마나 달아요?”. The farm's AI answers from registered information: the delivery window and “등록된 실측 당도는 11.8Brix예요.” Ask “택배비 빼주시면 안 돼요?”. The chat shows “AI가 답하기 어려운 질문이라 농가에 답변을 요청했어요. …”.

As the grower, open **채팅 → 1:1 채팅** and the 이서준 conversation. On the forwarded question, select **답장 요청에 답장**. The reply box shows **선택한 메시지에 답장**. Send a reply. The consumer sees it in the same chat. Automatic replies are on by default for the seed farm. Their switch and the farm's answer policies are under **설정 → AI 응답 설정**.

### 6. The grower prepares the next listing

In the producer app, open **상품** and select **새 상품**. The combined setup screen **자료·판매 설정** asks for the product (**어떤 상품인가요? \***), source material (**가지고 있는 자료 \***) and the current sale terms (**현재 판매할 조건 \***). Under materials, select **텍스트 추가** and paste the text below. The mock provider recognises this text. Then fill the options, prices, delivery window and **판매할 총 물량 \***, and select **이 정보로 페이지 만들기**. Required items that are still empty are flagged with **필수 항목 N개를 채워 주세요.**

The worker drafts a private page (**페이지 확인**) that keeps the source wording: the sample's origin and storage lines appear as written. A bar at the top counts the open checks (**남은 확인 N개**). With the sample text there are two:
- The material names the product **테스트 감귤**, which differs from the variety you entered. Choose **‘테스트 감귤’로 바꾸기** or **지금 이름이 맞아요**.
- There is no product photo yet. **판매 시작 요청** stays blocked until a representative photo is added with **상품 사진 추가**.

Select **고치기** next to a section to open its **확인·고치기** sheet, edit the text with **문단 직접 고치기** if needed, and close it with **다 했어요**. When the source contains lines the farmer should confirm, the sheet lists them with **괜찮아요** and **빼기**; the short sample text has none. Select **임시 저장** to keep the draft private. The page confirms with **비공개로 저장했어요. 상품에는 아직 적용되지 않았어요.**

```text
테스트 감귤
제주산 감귤입니다.
서늘한 곳에 보관해 주세요.
```

## Verification

On 2026-12-03 a fresh worktree of the earlier pin `a9c6e3a8` was set up with the commands above. `make setup`, `make db`, `createdb`, `make migrate seed`, the API (`make dev-api`), the standalone worker and both Expo apps were all started. Ports 8000, 8081 and 8082 were in use by another local session. The API and apps therefore ran on alternative ports using the override above.

A scripted browser pass then walked through steps 1–5 and the opening of step 6 in this order: welcome screen, home news and farm row, farm profile, boxes-left line, sign-in sheet to checkout, fan card, news list, product-inquiry picker, the 10-box cap, rule answers for delivery and Brix, handoff, the producer's quoted reply, the top-fan mark in **배송 대기** and **새 상품 → 자료·판매 설정**. The standalone worker finished a draft run for the mock text with status `SUCCEEDED`. It produced name, summary and storage candidates.

The Playwright specifications below cover the story on the real local stack (PostgreSQL, FastAPI, both Expo apps, Chromium). Run them from the repository root after setup, with the disposable database URL exported. The runner reseeds that database and starts its own API and apps on ports 8000, 8081 and 8082. Those ports are fixed in the runner and must be free.

```sh
npx playwright install chromium
FARMCLUB_INTEGRATION_SKIP_DOCKER=1 FARMCLUB_INTEGRATION_API=0 \
  node scripts/run-integration.mjs scripts/e2e/welcome.spec.ts \
  scripts/e2e/discovery-and-gates.spec.ts scripts/e2e/farm-profile.spec.ts \
  scripts/e2e/fan-note.spec.ts scripts/e2e/news-out-of-chats.spec.ts \
  scripts/e2e/chat-handoff-reply.spec.ts scripts/e2e/order-cap.spec.ts \
  scripts/e2e/deposit-code.spec.ts scripts/e2e/producer-order-undo.spec.ts \
  scripts/e2e/source-combined-setup.spec.ts scripts/e2e/source-preserving.spec.ts
```

On 2026-12-04 these 11 specifications ran 53 cases on the pinned commit: all 53 passed, in 1.8 minutes. (On 2026-12-03 the earlier pin `a9c6e3a8` ran 51 cases: 50 passed and 1 skipped.) Together they cover the welcome screen and sign-in sheet, home news and the farm row, the farm profile, the fan card and the farmer's note, news outside the chat tab and product inquiries, the producer's quoted reply to forwarded questions, the 10-box cap and boxes-left notice, the deposit code, order cards with undo and the newest-first **출하** tab, and the combined product setup with source-preserving drafts. The video recorders under `demo/record/i5/` are not tests and are not in this list.

See the [product specification](docs/spec/README.md) and the [GitHub Wiki](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki) for implementation and testing evidence.
