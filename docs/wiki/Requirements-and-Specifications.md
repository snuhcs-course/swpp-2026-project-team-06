# Requirements and Specifications

Team 6 | Farmclub | Iteration 5 | 13 December 2026

Implementation reference: [`fa7aae5e`](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/fa7aae5e) (main on 13 December 2026). Section 8 gives the release scope and what is not yet verified; its I5 table was written at `a18080d7` (4 December). The [Testing Documentation](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Testing-Documentation) records what was verified in each environment.

## Table of Contents

- [Document Revision History](#document-revision-history)
- [1. Project Abstract](#1-project-abstract)
- [2. Customers](#2-customers)
- [3. Competitive Landscape](#3-competitive-landscape)
- [4. Scope and Shared Rules](#4-scope-and-shared-rules)
- [5. Functional Requirements](#5-functional-requirements)
- [6. Non-Functional Requirements](#6-non-functional-requirements)
- [7. User Interface Requirements](#7-user-interface-requirements)
- [8. Implementation Status and References](#8-implementation-status-and-references)

## Document Revision History

| Version | Date | Author | Major changes |
| --- | --- | --- | --- |
| 0.1 | 2026-10-07 | Team 6 | Initial specification from the product documents |
| 0.2 | 2026-10-07 | Team 6 | Separate consumer and producer accounts; revised login and UI requirements |
| 1.0 | 2026-10-09 | Team 6 | Submission edition: customers, competition, stories, criteria and UI flows; consolidate specs 1.2-1.5 |
| 1.1 | 2026-10-09 | Team 6 | Add Nongsafund to the competitive comparison with official sources |
| 1.2 | 2026-10-09 | Team 6 | Table of contents, O/X feature comparison, one scenario per acceptance criterion, screen-by-screen UI specification with screenshots, measurable non-functional targets |
| 1.6 | 2026-10-13 | Team 6 | DEV-51: conversation-centered Figma v6, horizontal feeds, direct farm rooms, collapsible shelves, fulfillment dashboard; API contracts unchanged |
| 1.7 | 2026-10-18 | Team 6 | DEV-68: payment becomes a direct bank transfer to the farm's account (farmclub is a marketplace intermediary and never holds money). Deposit instructions, 24-hour deposit deadline, producer deposit confirmation, refunds sent back by the farm, farm bank account registration; R-01/02/13 revised, R-28 added |
| 2.0 | 2026-10-22 | Team 6 | I2 scope and implementation alignment: Kakao onboarding, private source workspace, operator/support workflows, deposit exceptions, current UI journeys and explicit outstanding NFR validation |
| 2.1 | 2026-11-04 | Team 6 | DEV-233: screen summaries synced with the implemented screens (product sales page and sales settings routes, farm detail editor, news send confirmation and delete, late deposit notice, wrong-answer button) |
| 2.2 | 2026-11-05 | Team 6 | DEV-224: bottom tabs always open their first screen, Back has a parent screen when there is no previous one, 1:1 chats return to the screen that opened them, not-found farm screen |
| 3.0 | 2026-11-06 | Minsun Kim; existing Team 6 and owner contributions retained | DEV-158: I3 scope and status, paid-order entry and private reading-position criteria, current room permissions, source-workflow limits, and separate reproducible demo/evaluation references |
| 3.1 | 2026-11-10 | Team 6 | DEV-300: producer dashboard, product cards and sales settings show each weight option's current box price and reserved+shipped boxes (farmer feedback and 11/10 producer interview: per-option price and boxes first, total kg secondary); the product list API returns these option rows, and sales limits remain in kg |
| 4.0 | 2026-11-19 | Team 6 | I4 scope reconciled for login, orders, fulfillment, producer editing and known acceptance boundaries |
| 4.1 | 2026-11-24 | Team 6 | DEV-475: fixed chat safety notice and chat guide sheet in all six chat rooms (ONE store notice 29889, M-25, AC-12-19, 20 and 23) |
| 4.2 | 2026-11-24 | Team 6 | DEV-472: farms owned by seed test or ops-tester accounts, with their products and news, only show to and can be ordered by signed-in test accounts; everyone else gets the suspended-farm behaviour (R-29). Not applied only when APP_ENV is local and seed login is on (local, demo, CI) |
| 4.3 | 2026-12-01 | Team 6 | DEV-525: consumer welcome screen (SCR-00 `/welcome`) on every logged-out fresh open and after any sign-out; browsing and shared links stay open without login |
| 4.4 | 2026-12-01 | Team 6 | DEV-527: the welcome screen is the sign-in entry for every login prompt; Back after browsing returns to it |
| 4.5 | 2026-12-01 | Team 6 | DEV-528: Back never shows the welcome/sign-in screen; logged-out home header gets a "로그인" button |
| 4.6 | 2026-12-01 | Team 6 | DEV-529: welcome screen motion — photo crossfade with a slow zoom and a staged entrance; still with "reduce motion" |
| 4.7 | 2026-12-01 | Team 6 | DEV-531: welcome is the intro only; mid-task login happens inside the gate sheet (Kakao / ID); `/login` is the single plain login page; "전체" shows the sheet |
| 4.8 | 2026-12-03 | Team 6 | DEV-519: the consumer farm room sale row ends in a "See products" / "Fold" pill so it reads as the way to the products (still collapsed by default) |
| 5.0 | 2026-12-04 | Team 6 | DEV-399: I5 edition, reference `a18080d7`. Added FEAT-18 (order notifications to producers). Updated acceptance criteria after UAT cycle 2 and Alpha: up to 10 boxes per order, with the reason shown at the limit (FEAT-08); deposit confirmation goes straight to the shipping queue and producers can undo their last order action (FEAT-09, FEAT-17); farm news moved out of the chat tab and a reply bar in 1:1 chat (FEAT-12, FEAT-15); first-follow welcome, fan cards and challenges (FEAT-06); Enter sends only in desktop browsers (FEAT-12); every product opens in the combined editor (FEAT-04); test-account farms hidden from the public (FEAT-06, FEAT-07, FEAT-19). Section 8 status updated for I5 |
| 5.1 | 2026-12-04 | Team 6 | DEV-570: the consumer site's first screen (welcome) shows the Korean service name 팜클럽 under the logo and the business-information footer below the fold; the tab title and share-preview site name start with "팜클럽(farmclub)" (Kakao business channel review); the browsing home header stays as it is, since the reviewer opens the welcome screen |
| 5.2 | 2026-12-04 | Team 6 | DEV-424: FEAT-18 written as a user story with Given-When-Then criteria like the other features; the I4 editor note moved into FEAT-03 |
| 5.3 | 2026-12-13 | Team 6 | DEV-630: final edition, reference `fa7aae5e`. Project Abstract says "By Iteration 5" and adds producer order notifications. FEAT-13 criteria in numeric order with AC-13-18 (reply mode shown before the first message); AC-12-27 (new-inquiry sheet grouped by farm); section 4.1 adds I4 and I5 scope and corrects the notification boundary; section 8 Sentry and OneStore status as of 10 December |
| 5.4 | 2026-12-13 | Team 6 | DEV-387: farmer OneStore build status updated from DEV-598. The 10 December resubmission was canceled; a later farmer build with session replay was approved on 11 December at 14:33 KST and released on 11 December at 21:32 KST |
| 5.5 | 2026-12-13 | Team 6 | DEV-607: FEAT-13 adds AC-13-19 to AC-13-21 (greetings get a fixed reply, casual questions are treated like polite ones, model answers get tidy line breaks) |
| 5.6 | 2026-12-15 | Team 6 | DEV-634: FEAT-13 adds AC-13-22 (a chat with no product on a farm with several products on sale answers from every on-sale product's registered facts) |

## 1. Project Abstract

Farmclub connects consumers with small Jeju citrus farms through advance reservations, growing updates, and private communication. Consumers compare varieties, sweetness information, options, reservation prices, and expected delivery windows before ordering. Producers manage farm profiles, product descriptions, supply, prices, orders, and conversations through a separate application with web and native build paths. By Iteration 5, the project combines Kakao onboarding, an operator interface, private source analysis, media storage, direct bank transfer workflows, producer-controlled harvest and shipment, and KakaoTalk order notifications to producers. Consumers transfer funds to the farm, while producers verify deposits and record refund settlement; Farmclub does not receive or hold payment funds. AI assists with drafting and routine factual questions, but producers retain responsibility for commercial information, uncertain answers, and publication. Existing documents can inform private product drafts, with evidence, editable modules, photo selection, and explicit application to product pages. Operators approve farms and capacity, support producers, and manage controlled visibility. Separate account permissions, recorded consent, transaction snapshots, and retry protection support understandable and consistent interactions. The intended customers include buyers who prioritize trustworthy citrus quality and farmers already selling through messaging channels. Implementation progress is assessed separately from operational readiness: deployment, automated regression, internal observations, and unresolved limitations inform validation and release decisions without substituting for farmer acceptance.

## 2. Customers

Farmclub has two sides. Consumers buy seasonal citrus and care most about taste. Producers are small Jeju farms that already sell to regulars through KakaoTalk or BAND and want less repetitive work.

| Customer | Context and need | Main task |
| --- | --- | --- |
| General audience | Korean buyers of seasonal citrus, and small farms that sell directly | Connect discovery, advance ordering and talking with the farm |
| Primary consumer | Adults in their 40s-50s who put taste first and want evidence before paying in advance | Check sweetness, grade, growing updates and delivery timing; reserve with clear terms |
| Family purchaser | Adults in their 20s-30s buying fruit for parents or someone else | Pick an option and send it to a recipient other than themselves |
| Producer | Small Jeju citrus farms that already sell through messaging apps | Reuse existing sales text, manage demand, post updates and ship orders |
| Operator | Farmclub team members | Verify farms, approve supply and handle exceptions |

We chose these groups from our I1 survey and producer interviews. Taste, uncertainty about quality before buying, and wanting to see the harvest come along were the recurring themes ([research summary](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/evidence.md)).

## 3. Competitive Landscape

Our closest competitors are **Nongsafund** (agricultural funding and advance purchases), **Wadiz** (crowdfunding and preorders across categories, including food) and **Local Line** (online storefronts and preorders for farms).

| Feature | Nongsafund | Wadiz | Local Line | Farmclub |
| --- | --- | --- | --- | --- |
| Buy before harvest (advance purchase / preorder) | O | O | O | O |
| Farm story and growing-process updates | O | O | X | O |
| Price set by reservation date (earlier is cheaper) | X | X | X | O |
| Measured or expected sweetness shown per product | X | X | X | O |
| Private 1:1 chat with the farm | X | O | X | O |
| AI draft of the product page from existing sales text | X | X | X | O |
| AI answers routine questions and hands off the rest | X | X | X | O |
| Supply limit approved by the platform before sale | X | X | X | O |
| Many product categories | O | O | O | X |
| Subscriptions | O | X | O | X |

O = offered, X = not offered (for competitors: not found in the official material we reviewed).

How Farmclub is different:
- **Built for citrus.** One crop means we can show what matters for it: sweetness, grade and the harvest window.
- **Timing is the price.** Each reservation period has its own price, so reserving early is visibly cheaper.
- **Farm relationships.** Public growing updates, private questions and order support all start from the farm page.
- **Less work for farmers.** AI turns their usual KakaoTalk text into a product draft and answers routine questions, and the farmer reviews anything that needs judgment.
- **Nongsafund is the closest.** It already links advance purchases with farmer stories. Our difference is the combination of citrus quality information, date-based reservation rules and the producer workflow.

Sources (checked 9 October 2026): [Nongsafund on funding and advance purchases, 28 December 2025](https://www.ffd.co.kr/think-ceo/?bmode=view&idx=169231526) and [storefront/subscriptions](https://www.ffd.co.kr/); [Wadiz company brief, June 2026, pp. 12-16](https://static.wadiz.kr/file/ir/wadiz_company_brief_ko.pdf); [Local Line farm e-commerce](https://www.localline.co/suppliers/e-commerce-for-farmers).

## 4. Scope and Shared Rules

### 4.1 Iteration boundary

- **I1 baseline retained:** discovery/following, separate accounts, farm/product setup, capacity approval, reservation/order history, fulfillment APIs, news/private chat, AI settings and order inquiries. The I1 simulated-payment path remains a local Mock facility, not the deployed I2 payment policy.
- **I2 implemented extension:** Kakao sign-in and onboarding, direct farm bank transfer with producer confirmation, operator browser tools, wrong-answer reporting, private document/photo-assisted product workspaces with explicit apply, public media/share previews, conversation UI 1.6, producer help and farmclub support, deployed API/source worker and optional client analytics.
- **I3 implemented refinement:** clearer order/deposit and server-clock states, source-aware Back navigation, retained news replies after unfollowing, news confirmation/deletion, harvest by sale period, sequence-ordered private messages, race-safe AI handoff, authorized paid-order conversation entry, and same-session private reading-position restoration. Source-assisted editing adds extraction/refinement, partial-page recovery, conflict choices and explicit publication review. These describe implemented scope; the evidence and remaining gates are in section 8.
- **I4 implemented hardening:** operator-issued ID/password login, short depositor codes, harvest start for selected reserved orders, recipient masking after delivery, and one editor that saves, resumes and applies product changes (section 8, I4 table).
- **I5 implemented additions:** the consumer welcome screen and sign-in sheet, a 10-box order cap, deposit confirmation straight to the shipping queue with undo of the last producer action, KakaoTalk Alimtalk to producers for new orders and deposit reports (FEAT-18), farm news moved out of the chat tab, customer engagement (fan numbers, farm temperature, challenges, top-fan badges), test-account visibility and per-product hiding, and source-preserving drafts (section 8, I5 table).
- **Later / incomplete:** automatic bank matching, courier integration, consumer notifications and app or web push (producer Alimtalk is implemented; its templates were registered on 11 December and await Kakao review before production sending), scheduled completion/refunds, natural-language shipping and independent farmer acceptance of AI extraction. Start harvest moves the selected reserved orders from the Reserved tab in one go (DEV-361, replacing the per-period action of DEV-231); there is no automatic transition. Implementation availability does not establish that every deployed path has passed; see section 8 and Testing Documentation.

### 4.2 Transaction rules

| Area | Required behavior | Rules |
| --- | --- | --- |
| Approval | Farms are verified; an operator approves a product's initial supply and any increase | R-22, R-25 |
| Payment | One full **bank transfer to the farm's own account** per order (DEV-68). Issuing deposit instructions takes the stock and starts a 24-hour deposit deadline; the depositor name is a short deposit code (the first 3 letters of the nickname + 2 digits, e.g. `김민지76`, at most 6 characters, unique among one farm's orders awaiting a deposit; the account's real name and the recipient name are never used) rather than the 12-character order number, because the "recipient's statement" field in Korean bank apps holds only about 7 characters (DEV-342); the producer confirms the deposit after checking the bank statement, and only then is the order reserved. farmclub is a marketplace intermediary and never receives or holds money. The consents the buyer agreed to are recorded | R-01-03, R-28 |
| Deadline | Apps judge "past the deposit deadline" and "today/yesterday" with the server clock (every API response carries an `X-Server-Time` header), not the device clock, so labels match the server's deadline even when the device clock is wrong or the server clock is fixed for a demo (DEV-229). Automatically expire only unreported overdue deposits; a buyer-reported deposit stays awaiting confirmation/exception handling rather than being canceled automatically | R-28 |
| Pricing | Earlier periods are cheaper and periods do not overlap. Changed terms are reconfirmed before payment; paid orders keep their price | R-17-18 |
| Capacity | Reserved plus shipped weight <= sales limit <= approved weight. Limits are set in kg; producer sales screens show each weight option's current box price and sold boxes, with total kg as secondary text (DEV-300) | R-06, R-26 |
| Quantity | One option and one address per order, at most **10 boxes per order** (fixed for every product, DEV-542) and within the boxes left in the period and the total weight; more than 10 boxes → ask the farm in the 1:1 chat | R-23 |
| Pause | The product stays visible, new orders and unpaid payments are blocked, existing paid orders can still ship. Resuming needs a current or future period with stock left; this is checked only when resuming, so a sold-out product can still raise its limit or change the per-order maximum (DEV-344) | R-27 |
| Cancellation | Before confirmed payment: cancel unpaid instructions with no recorded refund and release held stock once; a reported transfer requires factual reconciliation. After confirmed payment: full refund before shipment, sent by the farm back to the account the buyer paid from, and eligible stock is restored once. Refunds after shipping do not restore capacity | R-07-08, R-26, R-28 |
| Delivery change | The buyer accepts the new window or takes a full refund | R-21 |
| Shipment | Only PREPARING orders can ship. Starting harvest on the Reserved tab moves the selected reserved orders to PREPARING (DEV-361). Delivery confirmation belongs to the operator, then receipt confirmation to the consumer | R-19 |
| Partial refund | Record a refund history/payment change without changing fulfillment status or releasing stock; only a final full refund ends fulfillment and releases eligible unshipped stock once | R-07-08, R-26 |

### 4.3 Communication and AI

- News rooms and private 1:1 chat are separate. Consumers never talk to each other (M-01-04). Reading a public room never follows the farm automatically; explicitly starting a general 1:1 inquiry follows an eligible farm. Starting with an owned paid-order context does not follow the farm. A valid paid-order conversation or existing order-problem inquiry remains accessible after unfollowing; every request rechecks current ownership and payment history. A chat a producer opened from the buyer's awaiting-deposit order is also visible and answerable without following (DEV-342).
- A consumer sees only their own replies; the farm owner sees every reply to their farm (M-02, M-19).
- Phone numbers and other contact details are masked; inquiry photos are visible only to the people in that conversation (M-16, M-21).
- AI answers automatically only when the farm has turned AI on for that chat. Once the producer replies, the chat is handled by the producer, and AI answers again only if the producer turns it back on (M-05, M-09, M-20).
- AI answers are labeled, show what they are based on, keep measured and expected sweetness apart, and hand off anything uncertain or sensitive (M-06-08, M-15).
- The consumer can ask the farm to check any non-forwarded AI answer in their conversation ("답변 확인 요청"). The request links that answer to its preceding consumer question, opens a producer question, and puts a visible flag on the answer for both sides. The producer closes it with "The answer is right" (no reply) or "Correct it" (a reply quoting the AI answer); who closed it, when and how is recorded, and the consumer sees the result (M-17, DEV-296).
- Shipping details and private inquiry photos are never sent to the model (M-18, M-21).
- A generated draft is never published by itself. The producer reviews and saves it, and AI never sets prices or promises compensation (M-10-13).

## 5. Functional Requirements

Each feature below has a user story in Connextra format and its main acceptance criteria in Given-When-Then form. The AC numbers match our [functional specification](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/functional/README.md), which has the full list. The selected user-acceptance stories, frozen criteria and execution status are recorded in [Testing Documentation](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Testing-Documentation). This requirements synchronization does not rewrite a frozen oracle or establish user-acceptance completion. Historical I2 observations and I3 internal/automated evaluations retain their separate dates and denominators.

| Journey | Features | Main screens |
| --- | --- | --- |
| S-1: Prepare farm and product | FEAT-01-05, 19 | SCR-19-21, 23-26, 30 |
| S-2: Discover and reserve | FEAT-06-10 | SCR-01-05, 10-14 |
| S-3: Read updates and ask | FEAT-12-13, 15, 32-33 | SCR-15-18, 27-28, 31-32 |
| S-4: Manage demand and fulfillment | FEAT-10-11, 14, 17 | SCR-13-14, 22, 29 |

### FEAT-01: Account access and application

**As a** visitor, **I want to** browse before signing in with Kakao, an ID and password, or a test account, **so that** I only sign in when I need to and always end up in the right app.

**AC-01-1: Return to checkout after login**
- **GIVEN** I am not logged in and I am on a product page
- **WHEN** I tap Reserve and log in with a consumer test account
- **THEN** the checkout screen opens with my option and quantity kept

**AC-01-3: Producer approval gate**
- **GIVEN** I am a producer who has not been approved yet
- **WHEN** I try to open a producer screen such as the dashboard
- **THEN** the app sends me to the application status screen
- **AND** the server refuses any producer action until I am approved

**AC-01-5: Test login switched off**
- **GIVEN** server test-account login has been turned off
- **WHEN** either app's test-account list or test-login endpoint is called
- **THEN** both endpoints refuse the request without creating a session
- **AND** release real-API apps do not request or display the seed chooser (AC-01-34); only development/Mock seed views may show its unavailable state

**AC-01-8: First Kakao login (UI 1.6, DEV-32)**
- **GIVEN** Kakao login is enabled and I am not logged in on a product page
- **WHEN** I tap Reserve and sign in with Kakao for the first time
- **THEN** a consumer account is created from my Kakao member number with my Kakao email and phone number stored (the phone since Kakao approved the consent item on 2026-11-17, DEV-78), I finish the one-screen sign-up (SCR-06: nickname, mobile number, consents), and then I return to checkout, where I enter the recipient and address for my first order (DEV-142)

**AC-01-9: Same Kakao account**
- **GIVEN** I have signed in with this Kakao account before
- **WHEN** I sign in with Kakao again
- **THEN** I get the same account and no duplicate is created

**AC-01-10: Separate producer account**
- **GIVEN** I have a consumer account made with Kakao
- **WHEN** the same Kakao account signs in to the producer app
- **THEN** a separate producer account is created (server contract only; producer screen is out of DEV-32)

**AC-01-11: Kakao login guarded**
- **GIVEN** the Kakao key is missing, the redirect address is not one of the two apps, or Kakao rejects the code
- **WHEN** the Kakao login API is called
- **THEN** it is refused (404 or 400) and no account is created

**AC-01-12: Finish sign-up before acting (DEV-32)**
- **GIVEN** I signed up with Kakao but have not finished the sign-up screens
- **WHEN** I reserve, follow, like, chat or reply in a news room
- **THEN** the server refuses with `ONBOARDING_REQUIRED` and the app opens sign-up
- **AND** once my nickname (2-12 characters), mobile number and the three required consents are saved (name is not required, DEV-142), the action I tapped continues

**AC-01-13: Returning member skips sign-up**
- **GIVEN** I finished sign-up before
- **WHEN** I sign in with Kakao again
- **THEN** I go straight back to the screen and action that asked for login

**AC-01-14: Consents are recorded**
- **GIVEN** I agree on the sign-up screen
- **WHEN** the consents are saved
- **THEN** each item (terms, privacy, age 14+, farm news alerts) keeps one row with my choice, the wording version and the time, and agreeing again updates that row

**AC-01-15: Address book**
- **GIVEN** I have saved addresses
- **WHEN** I edit, delete, or try to save a 51st address
- **THEN** edits only check the fields I sent, deleting the default makes my most recent address the default, and the 51st save is refused with `ADDRESS_LIMIT` (an order's "save as default" keeps the order and just skips saving)

**AC-01-16: Producer starts with Kakao (DEV-74)**
- **GIVEN** Kakao login is enabled and I open the producer app
- **WHEN** I start with Kakao for the first time
- **THEN** a producer account without a farm is created and I go to the farm application (SCR-20), without the consumer sign-up screens
- **AND** the owner name on my application becomes my account name, and signing in again takes me to the screen for my farm status

**AC-01-6: Accounts stay in their own app**
- **GIVEN** I have a consumer account and a separate producer account
- **WHEN** I open the producer app's login, or try to use one app while logged in with the other app's account
- **THEN** the producer app lists producer accounts only
- **AND** the other app refuses my account

**AC-01-21: The reserve login keeps what I chose (DEV-356)**
- **GIVEN** I am not logged in and picked an option and quantity on a product page
- **WHEN** I tap "To checkout" and the login sheet opens
- **THEN** the sheet shows a summary of my choice (product, option × quantity, farm and arrival window, and the current price × quantity labeled "product amount" because shipping is not included) and says logging in takes me to checkout with that option
- **AND** the login screen then reads "Log in and continue your reservation" next to the approved combined logo (150 wide at 390); other sheets and a directly opened login keep their current wording

**AC-01-22~33: ID/password login for operator-created accounts (DEV-363, PM decision 11/18)**

Consumer My info identifies accounts with a username as “아이디 계정” (ID account), including seed accounts later provisioned with ID credentials. Without a username, seed accounts show “테스트 계정” and other accounts show “카카오 계정”. The role suffix and profile/password controls remain unchanged (DEV-440, AC-01-38).
- Both apps add ID/password login next to Kakao; Kakao stays; DEV-367 later retires evaluator entry and limits seed selection to development/Mock. This reverses the earlier DEV-198 note that said we would not build ID/password login; OneStore review and UAT need a way in without Kakao.
- **There is no public ID sign-up.** Everyday users sign up with Kakao. An operator creates ID accounts in the admin web ("ID accounts": app, ID, nickname, optional phone); the server generates a temporary password that the operator sees once. The same-day first design (in-app ID sign-up plus operator approval) was replaced by this.
- **GIVEN** an operator-created account **WHEN** the user logs in with the temporary password **THEN** they must set a new password first, then accept the same required consents as Kakao sign-up (consumer onboarding incl. age 14+, producer terms screen); until then every other API is refused. Producers then continue to the existing farm application and approval.
- IDs are lowercase letters and digits, 4-20 characters, case-insensitive and unique per app. Passwords are 8-128 characters, not the ID, not a common password; the rule is always shown on the change screen. Password accounts are separate from Kakao accounts and are never merged.
- **Login:** a wrong ID and a wrong password get the same message. Ten attempts for one ID within 15 minutes lock it for 15 minutes (counted before the check, 429 with `Retry-After`); counters live in the database and use the real clock. There is no per-IP limit (PM 11/18): the server never reads the client IP, so a spoofed X-Forwarded-For can neither bypass nor trigger a lock.
- Login-attempt records older than one day since their last update are deleted in batches on subsequent login attempts. Without further attempts, they remain until cleanup runs (PM 11/19).
- **Privacy policy:** the ID and the encrypted password of these accounts were added to the privacy policy, so the consent version moved to 2026-11-20 (effective 2026-11-20) and existing members re-consent on their next visit.
- **Forgot password:** no email reset. The login screen says to contact farmclub; an operator issues a new one-time temporary password. Users can change their password in settings (and producers on the pending screen); changing it or issuing a temporary password signs out every other session (token version in the JWT).

- **Existing UAT producer account (DEV-439):** an operator can attach ID credentials to an existing active seed-test producer with a linked farm, Kakao ID absent, and no username/password hash. The operation keeps the same user ID, producer role, test-account classification, and farm link; it does not create a user or change farm/product/order state. It returns a one-time `no-store` temporary password, stores only its Argon2id hash, forces password change, invalidates old tokens, resets the username throttle, and records an audit event without the password or an idempotency response. Credentialed seed producers enter the current producer-consent gate; other seed test accounts remain exempt. Farm/product APIs still require the farm's current approved state, which this action does not change.
- **Security:** only an argon2id hash is stored (rehashed when parameters change); unknown IDs still run a dummy hash check. Passwords never appear in validation errors, failed-login responses, logs, audit rows, idempotency records or analytics. Withdrawal clears the ID and hash; the ID is not reserved.
- **AC-01-35 (DEV-378, PM 11/21):** when Kakao is on, the ID form starts folded. Only a small "아이디로 로그인" text link sits right above the business-info footer; tapping it opens the same fields, button and forgot-password note, and tapping it again folds them (`aria-expanded`). A typed ID survives folding. While a login error is showing, the link is dimmed and the form will not fold; once the error line is gone it folds again. The web address `/login?id=1` opens it unfolded (it can be combined with `from`, `next` or `reason`). With Kakao off, its config failing, or no config answer within 5 seconds, the form stays open with no link, as before.

**AC-01-39 / AC-01-40: Welcome screen (DEV-525, PM 12/01).** Whenever a logged-out visitor freshly opens the consumer app or site on Home, they first see a full-screen welcome page (SCR-00 `/welcome`, no bottom tabs): a harvest photo, "누가 키웠는지 아는 제주 감귤" (Jeju tangerines from a grower you know), a line about becoming a farm's fan, watching the tangerines grow and getting them in season (title and subtitle chosen 12/04 so they don't repeat the cards), three illustrated cards that each read on their own (become a fan of a farm, get news until harvest, reserve before harvest; wording from DEV-560, using 농가 like the rest of the app), "카카오로 시작하기", "먼저 둘러볼게요" (browse first) and a small "아이디로 로그인" link. Browsing is remembered only for that visit (the browser tab, including reloads, or that run of the app); a new tab or a fresh app launch shows the welcome page again. Shared farm or product links, legal pages and the account-deletion page open directly. Logged-in users who open `/welcome` go to Home. Logging out or withdrawing clears the screens below and lands on the welcome page. If the server signs the user out mid-use (401 or WRONG_APP), the login screen ("로그인이 풀렸어요") still opens first, and closing it lands on the welcome page; a token that had already expired when the app opened also lands there.

**AC-01-41: Welcome is the intro, login prompts are a sheet (DEV-531, PM 12/01; replaces DEV-527).** The welcome screen only introduces the app: on a fresh logged-out open, after logout, and from the logged-out home header "로그인" (where "먼저 둘러볼게요" goes back home); it has no close button or "what continues" line. Anything that needs a login mid-task (the 내 주문, 채팅 and 내 정보 tabs, follow/reserve/chat/like/report, and "전체" on the home farm news) opens the gate sheet on top of the current screen, with "카카오로 시작하기" (when Kakao is on) and "아이디로 로그인", or a single "로그인" when Kakao is off. Logging in with Kakao from the sheet keeps the user on the screen and continues the action (a reservation keeps its option and quantity); the ID button opens the plain login page `/login`, which no longer redirects to the welcome screen. After "먼저 둘러볼게요" on the first-open welcome screen, Back from the feed returns to the welcome intro and Back again leaves (PM 12/02, changing DEV-528); Back never shows the login page.

**Welcome screen motion (DEV-529, PM 12/01).** The background slowly zooms while three harvest photos (farmer, a hand picking a tangerine, the orchard with a harvest crate) crossfade every 5 seconds; on open, the logo, headline, subline, cards and buttons rise in one after another. The cards stay still. With the device or browser "reduce motion" setting on, nothing moves.

### FEAT-02: Farm profile and story

**As an** approved producer, **I want to** edit my farm profile and story, **so that** buyers know who grows their fruit.

**AC-02-1: Rename the farm**
- **GIVEN** I am an approved producer
- **WHEN** I change the farm name and save
- **THEN** the new name shows on the farm list and farm page

**AC-02-2: Empty name**
- **GIVEN** I have cleared the farm name
- **WHEN** I tap Save
- **THEN** nothing is saved and the empty field is highlighted

**AC-02-4: Farm page on a small screen**
- **GIVEN** a farm has a long name or no products
- **WHEN** its page opens at 360px width
- **THEN** the direct room, adjacent follow action and collapsible product shelf remain usable; short information opens from the profile
- **AND** products appear before the story

**Farm profile page (DEV-534, 2 December 2026).** The short farm profile opens from the room header. It starts with the farm photo, name and region, then a strip with the farm temperature, fan count and the number of products open for reservation. Follow, 1:1 chat and news room buttons sit on one row. A "farm introduction" section shows the intro; if the farmer wrote a full farm story, "our field story · more" opens it on its own page, laid out like a product story (before this change the farm story was not shown to buyers at all). Only reservable products appear in the horizontal product row. Products closed for this period, sold out, paused, ended or not yet open are listed at the bottom under "not open for reservation now" with the reason and the next period date. The fan card sits between them, and report is a small link at the bottom (DEV-561 dropped the bottom news room and share links because the top buttons already do this; the strip label is "open for reservation" so it doesn't read as the viewer's own reservations, and the follow sheet says following brings news and 1:1 chat, with the button "follow and chat").

### FEAT-03: AI-assisted drafting

**As a** producer, **I want to** turn my existing sales text into an editable product draft, **so that** I don't have to write the same thing again.

**AC-03-1: Missing facts stay empty**
- **GIVEN** my text does not mention sweetness or delivery timing
- **WHEN** I generate a draft
- **THEN** those two fields are left empty and marked as missing

**AC-03-2: Price is never filled in**
- **GIVEN** my text contains "5kg 25,000 won"
- **WHEN** I generate a draft
- **THEN** the price field stays empty

**AC-03-3: AI failure**
- **GIVEN** the AI call fails or times out
- **WHEN** I tap Create draft
- **THEN** I land on an empty edit screen and can fill it in myself
- **AND** the text I pasted is kept

**AC-03-4: Story editing**
- **GIVEN** I am editing a farm or product story
- **WHEN** I generate, reorder, preview, cancel a regeneration or a save fails
- **THEN** no public content changes until I save
- **AND** my edits are kept after a cancel or failed save

**AC-03-5: Expected Brix from sources (DEV-228)**
- **GIVEN** the expected Brix field of a new product is empty and my sources (text, photo OCR or PDF) say "Brix about 11"
- **WHEN** source analysis finishes
- **THEN** the expected Brix field is prefilled with 11 by a server rule (no model decides it), and I can edit it
- **AND** a range such as "11–12 Brix" fills the lower bound (11); different values ("12 this year, 13 last year") leave it empty; a value I already entered is never overwritten; weight, price, count and date numbers are ignored

**Editor follow-up (DEV-287, 8 November 2026).** The producer composer keeps editable fields visually distinct after filling. The origin directly below the product name is editable and shares its value with the product-information row. The buyer-preview toggle remains usable while the AI material sheet is open and preserves unsaved fields. AI analysis accepts text or document material without a representative product photo; a photo is still required before public application. Header page/pencil controls toggle preview without saving, including incomplete sales settings; missing values remain explicitly missing. The composer-only AI control opens a sheet that starts closed and preserves its contents. Submission still validates and saves before requesting approval. The author reviewed the PR diff; release follows required CI and merge-queue checks.

**Unsaved input on registration screens (DEV-589, 8 December 2026).** The producer setup screen (materials and sale settings), the sales and price screen and the paste-text screen do not ask before leaving. Unsaved input is kept on the device (web localStorage, app files) and restored with a short toast when the same product is reopened at the same server version; it is removed after saving or creating, and on logout or account deletion. Required-field errors also scroll to the first missing field in the iOS and Android apps, not only on the web.

### FEAT-03 extension: Private source-assisted product pages (AC-SRC)

**As a** producer, **I want to** turn my existing documents, sales text and original photos into a private, editable product page, **so that** I can reuse evidence while retaining control over facts and publication.

The current contract is [source-integration](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/source-integration.md) and [source-editor](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/source-editor.md). It supersedes the earlier separate redaction-approval/form-only workflow. These criteria extend FEAT-03/04/07 without renumbering AC-03.

| Criterion | Given | When | Then |
| --- | --- | --- | --- |
| AC-SRC-1 — target ownership | I am an approved producer with named target products | I add text/TXT, supported images/HEIC or PDF as common or product-specific sources | Sources stay in my farm's private workspace; ambiguous product links require review and no unrequested product is invented |
| AC-SRC-2 — evidence and editing | A run has returned candidates | I inspect and edit a field | Evidence remains on the server and review API for audit, without an evidence viewer in producer editors; I can retain/replace/exclude the editable text and direct edits retain producer provenance |
| AC-SRC-3 — factual limits | Sources contain missing, conflicting, historical or expected values | Analysis fills a page | Missing facts stay empty; conflicts and expected versus measured Brix remain distinct; old prices, stock and dates do not become current sales settings |
| AC-SRC-4 — original photos | A source document contains embedded images | I prepare page photos | Embedded images do not automatically become sales assets; I supply/select original product photos and review placement; descriptions do not become product facts |
| AC-SRC-5 — recovery and isolation | A file fails or I return after editing | I retry/reopen/reanalyse | Existing direct edits and valid results survive; partial failures remain explicit; another farm cannot access my sources |
| AC-SRC-6 — privacy and instructions | I am adding material for external analysis | I upload and analyse it | The interface tells me to remove personal information first; source instructions cannot override extraction rules; private originals and diagnostics are not public content or ordinary analytics/logs. Current automatic redaction is not represented as a complete privacy guarantee |
| AC-SRC-7 — private save | Several product drafts contain edits | I save them | Public pages, prices, stock, orders and publication status remain unchanged |
| AC-SRC-8 — format and failure | Files are absent, corrupt, unsupported or over a limit, or the viewport is 360/390/430px | I use the source workspace | Errors are actionable, input is retained where retryable, the editor remains usable and legacy detail/manual drafting remains available when analysis is disabled |
| AC-SRC-9 — explicit apply | I own a current product/draft | I explicitly apply with current versions and an idempotency key | Only permitted detail/photo content is copied; stale or foreign changes are refused; public photo life is separate from original-source life |
| AC-SRC-10 — cost and provider failure | The source provider fails, spend is exhausted or a response is uncertain | A run/retry is requested | Budget reservation prevents unapproved overspend; unknown cost is not zero; uncertainty is explicit and never replaced by mock success |
| AC-SRC-11 — direct page editing | Basic information, module visibility and a representative photo are being edited | I save/reopen, reanalyse, preview or apply | Direct edits outrank basic information and extraction; excluded items stay excluded after section restoration; adding a section item scrolls to and briefly highlights only its input or photo slot in the editor without changing section visibility; empty sections are omitted publicly; apply requires a representative photo; analysis can start without one but still requires variety, while private edits can remain incomplete |

### FEAT-04: Product and capacity approval

**As a** producer, **I want to** set up a product and request supply approval, **so that** buyers only reserve products we can actually deliver.

**AC-04-1: Incomplete product**
- **GIVEN** the delivery window is empty
- **WHEN** I try to submit the product for approval (request to start selling)
- **THEN** the request is blocked and the missing fields are shown: the first request is made from the combined editor's "Request sale" (every product opens there since DEV-543; setup-flow products since DEV-452), which stops it while the name, origin, variety or storage is empty (telling the farmer to fill it under "Edit info", DEV-543) or sale settings, a cover photo or checks are missing, or on Sell and price (SCR-24b), which stops it with field errors (the button stays enabled; pressing it highlights the first missing field, PM 11/18); required product info that screen has no field for (name, variety, origin, storage) is listed in a notice with "Fill in on the sales page", which opens Edit product; the server also rejects the request (DEV-361; previously the submit button on product edit was disabled, then PR A disabled product edit's "Next: sell and price" until PR C removed product edit)

**AC-04-3: Initial approval**
- **GIVEN** a product is waiting for approval
- **WHEN** an operator approves it using the operator tools
- **THEN** it becomes Selling and appears on the farm page

**AC-04-4: Price change keeps old orders**
- **GIVEN** a product on sale has paid orders
- **WHEN** I change the price and save
- **THEN** new orders use the new price
- **AND** paid orders keep their original price

**AC-04-8: Requesting more supply**
- **GIVEN** a published product has approved capacity
- **WHEN** I request more and an operator approves or rejects it
- **THEN** sales continue within the old limit while the request is pending
- **AND** approval raises the approved capacity, rejection leaves it as it was

**AC-04-9: Sales limit**
- **GIVEN** a product has approved capacity
- **WHEN** I set, pause, resume or change periods
- **THEN** my sales limit stays between what is already sold and the approved amount
- **AND** it is not reset by those actions
- **AND** a sold-out product can still raise its limit up to the approved amount or change the per-order maximum; the "is anything sellable" check runs only when resuming a paused product (DEV-344)

### FEAT-05: Periods, prices and allocation

**As a** producer, **I want to** set reservation dates, prices and allocations, **so that** early buyers pay less and orders never exceed supply.

**AC-05-1: Earlier period must be cheaper**
- **GIVEN** the later period sells 5kg for 25,000 won
- **WHEN** I set the earlier period to 27,000 won and save
- **THEN** it is not saved and the reason is shown

**AC-05-2: No overlapping periods**
- **GIVEN** the first period runs 10/7-10/20
- **WHEN** I start the next period on 10/15
- **THEN** it is not saved because the periods overlap

**AC-05-4: Periods with reservations**
- **GIVEN** a period already has reservations
- **WHEN** I reorder periods, or try to delete or re-date that period
- **THEN** period IDs and reservation counts are kept
- **AND** deleting it is refused, while its dates (since DEV-489, its orders stay in it) and price can still change for new orders

### FEAT-06: Discovery and following

**As a** consumer, **I want to** search and follow farms, **so that** I can find fruit I like and keep up with how it is growing.

**AC-06-1: Closing soon comes first**
- **GIVEN** farm A's current period closes tomorrow and farm B's closes next week
- **WHEN** I open the farm list
- **THEN** farm A is listed above farm B

**AC-06-13: In-season citrus farms first on Home (DEV-566)**
- **GIVEN** two farms have citrus products (128 and 41 fans), one farm has no public products, and one farm only sells sweet potatoes (500 fans)
- **WHEN** I open Home
- **THEN** "Browse farms" lists the two citrus farms (more fans first), then the farm with no products, then the sweet-potato farm
- **AND** a product counts as citrus when its name or variety contains a citrus name (mandarin, Hallabong, Cheonhyehyang, Redhyang, Hwanggeumhyang and others), including paused and ended products; citrus farms with equal fans keep the closing-soon order
- **AND** the full farm list (SCR-02, "All") keeps the closing-soon order of AC-06-1

**AC-06-2: Search by variety**
- **GIVEN** two farms sell Gungcheon early mandarins, and one of them also has a draft Hallabong product
- **WHEN** I search for "Gungcheon", then for "Hallabong"
- **THEN** the first search shows just those two farms, and the second shows none
- **AND** only products on sale count. Drafts, products waiting for approval, rejected and closed products are not searched; paused products are, since they stay on the farm page

**AC-06-7: Failed search and retry**
- **GIVEN** four farms are listed
- **WHEN** the search for "Hallane" fails and I tap Retry, which succeeds
- **THEN** after the failure I see an error box under the search field and "Previous list · 4 farms"
- **AND** after Retry only that farm is shown, once

**AC-06-3: Follow a farm**
- **GIVEN** I am logged in
- **WHEN** I follow a farm
- **THEN** it appears in my followed farms under Me
- **AND** its news room appears in Chat

**AC-06-8: Unfollow with undo (DEV-230)**
- **GIVEN** I follow a farm and have replied in its news room
- **WHEN** I tap Following, then Undo (or Follow again in the banner)
- **THEN** right after unfollowing I see the toast "Unfollowed · Undo", my replies stay dimmed, follower-only posts are hidden, a banner says new posts will not come, the reply box is locked, and the farm leaves the Chat news room list
- **AND** following again brings back everything as before, including the list row

**AC-06-9: Stage price explained on home (DEV-348)**
- **GIVEN** home has at least one product I can reserve right now
- **WHEN** I open home
- **THEN** one note above the "In season" grid says "The earlier you reserve, the cheaper. You pay the price from the day you reserved" (shortened in DEV-562; hidden when nothing can be reserved, DEV-541)
- **AND** product cards show the current price ("29,000 won~" when there are several options and it is the cheapest) with the struck-through final-period price when valid (unchanged rule), then "This price D-n" and, on the next line, "n reserved"
- **AND** consumer screens call a farm's follower count "N fans"; the Follow button keeps its name

**AC-06-10: Test-account farms stay out of public lists (DEV-472)**
- **GIVEN** an approved farm whose owner is a seed test account or an account the operator marked as an ops tester
- **WHEN** a signed-out visitor or a regular consumer opens home or the farm list, or searches for the farm or its product
- **THEN** neither the farm nor its products appear, and the home hero caption (the hero product's farm and name) is empty
- **AND** a consumer signed in with a test or ops-tester account still sees them as before

**AC-06-11: Test-account farms act like suspended farms for everyone else (DEV-472)**
- **GIVEN** the same test farm
- **WHEN** a signed-out visitor or a regular consumer opens its page, follows it, starts or continues a chat, replies in its news room or orders its product
- **THEN** they get the same 404 as for a farm or product that does not exist (401 first where sign-in is required)
- **AND** a regular consumer who followed or chatted with it earlier no longer sees it in followed farms, chats, news rooms or followed news, and chat photos and new order inquiries answer 404, but their orders and past inquiries stay visible
- **AND** test accounts keep seeing, following, chatting with and ordering from each other, and the owner's producer app is unchanged

### FEAT-07: Product information

**As a** consumer, **I want to** see quality, price and delivery timing, **so that** I can decide whether to reserve.

**AC-07-1: Sold out**
- **GIVEN** the current period has no stock left
- **WHEN** I open the product page
- **THEN** I see "Sold out" and the next period's start date
- **AND** the Reserve button does not work

**AC-07-2: Measured sweetness**
- **GIVEN** the farm has recorded a measured sweetness
- **WHEN** I open the product page
- **THEN** the measured value is shown instead of the estimate

**AC-07-3: Not reservable**
- **GIVEN** a product is paused, out of total capacity, between periods, sold out for this period or ended
- **WHEN** I open the home, the farm list or the product page
- **THEN** it stays on its product page and farm page with Reserve turned off, and shows a next start date only when waiting for the next period will open it
- **AND** a sold-out product (out of total capacity or sold out for this period) also stays in home recommendations and as a farm's highlight, after the products that can be reserved, with its sold-out name in the price slot; a farm's highlight is sold out only when it has nothing reservable, and the home hero never links a sold-out product (DEV-327, PM 11/15)
- **AND** the home "In season" list has no size limit and keeps every public product except paused ones, in this order: on sale, not open yet, sold out, then sales closed (an ended product, shown as "Sales closed"). The app shows 12 at a time with a "More products" button and the total count next to the title (DEV-541, 2 December 2026)
- **AND** on home cards and farm list rows, sold-out and sales-closed photos get a dark grey layer (#111111 at 60%) with a bold white label in the middle; white on that layer is at least 4.94:1 even over a pure white photo. A not-open product keeps its photo as is with a white "Not open yet" pill in the top left
- **AND** those cards show no price: a not-open card says when reservations open, and a sales-closed card says when reservations closed, with the number of people who reserved underneath (hidden at zero)
- **AND** on the product page of a sales-closed or not-open product the main button is Follow instead of Reserve, or "Go to news room" if I already follow the farm. Nothing promises a notification
- **AND** a sales-closed product page drops the guidance that only matters to someone about to reserve: the delivery window line, the pay-the-farm and final ship date rows, and the cancellation summary line. It keeps the farm row, name and origin, the closed date, the reserved count, the story and the product information. A not-open product page is unchanged
- **AND** paused, not-yet-open and sales-closed products are still left out of farm highlights, and paused products are left out of home too

**AC-07-7: Empty values**
- **GIVEN** a value is missing (no sweetness reading, no confirmed delivery window, no separate shipping fee amount, zero reservations, no deadline)
- **WHEN** a product card, product page or the producer's buyer preview shows it
- **THEN** no placeholder appears ("-Brix", "0 reserved", a dangling label, today's date); the label is dropped, or a finished phrase is shown ("Sweetness not registered yet", "Shipping fee not confirmed yet"), and an approximation derived from stored data is labelled "estimated" (e.g. "Arrives after mid-November (estimated)", from the last reservation period's end)
- **AND** a product that cannot be reserved shows one name per availability state on cards, the product page and the producer list

**AC-07-9: Price stair (DEV-348; PM decision 2026-11-17)**
- **GIVEN** a later period has a higher price for the basis option (the first option that can be reserved now)
- **WHEN** I open the product page
- **THEN** under the option card, "The earlier you reserve, the cheaper · 5kg basis" and one outlined bar per price step from now to the last period; consecutive periods with the same price merge into one bar, and the delivery row's "this price until" uses the same end date as the current bar; bar heights follow bar order, not price (three bars 20/32/44); only the current bar is filled; under every bar its date ("Now · until Oct 12", "from Oct 13" = start of the merged span) and its price ("33,000 won"); with four or more bars "Now" moves above the current bar
- **AND** no difference or savings wording appears, and nothing is drawn when the product cannot be reserved, there is no current period, only one bar is left after merging, any later price is lower than the one before it, or a later period has no price

**AC-07-10: Three things to know (DEV-348)**
- **WHEN** I open the product page
- **THEN** under the option card I see "n people reserved" with "Reserve now and you're number n+1" (people, not boxes; hidden at zero; no second line when not reservable), "Pay straight into the farm's account" with "We hold your boxes for 24 hours after you reserve", and, when a latest ship date exists, "Full refund if not shipped by Nov 30" with "Cancel any time before it ships"
- **AND** the one-line cancellation policy stays below them
- **AND** if I'm signed in and already have an order for this product (awaiting or reported deposit, reserved, preparing, shipped, delivered or completed), the second line under "n people reserved" says "You've already reserved · See my reservation" instead of "number n+1", and the whole row opens that order, or My orders when there are two or more. Canceled or refunded orders don't count. The list request takes an optional `productId` filter for this (DEV-379)
- **Known limit:** orders still awaiting a deposit aren't in the reserved count yet, so if that's my only kind of order and nobody else has reserved, the row doesn't appear at all, and otherwise "n people" doesn't include me

**AC-07-5: Full product story**
- **GIVEN** a product has story blocks, or only a plain description
- **WHEN** I read the product page
- **THEN** the full story is shown with images in their original proportions
- **AND** the legal disclosures and Reserve button stay reachable

**AC-07-12: Test-farm products are not found (DEV-472)**
- **GIVEN** a product on sale from a test farm
- **WHEN** a signed-out visitor or a regular consumer opens it, including from a deep link
- **THEN** they get the same 404 as for a product that is not on sale, and ordering it by ID gets the same 404; test accounts still see and order it

### FEAT-08: Checkout

**As a** consumer, **I want to** choose quantity, recipient and address and review the terms, **so that** I can reserve for myself or for someone else.

**AC-08-1: All five consents required**
- **GIVEN** one of the five consents (the four R-03 items plus sharing personal data with the farm, DEV-120) is unchecked
- **WHEN** I tap Pay
- **THEN** I cannot continue

**AC-08-5: Saved address**
- **GIVEN** I have a saved address
- **WHEN** checkout opens
- **THEN** the address is filled in for me
- **AND** the order keeps its own copy, so later edits to my address book do not change it

**AC-08-8: Reconfirm a changed price**
- **GIVEN** the farm changed the price or box weight (or the sales period rolled over) while my checkout was open
- **WHEN** I tap Reserve
- **THEN** no order is created; the checkout shows the old and new price (for example 29,000 → 30,000 won) and the new total, keeps everything I entered, and only "Reserve at the new price" creates the order

**AC-08-9: Paused, sold out or ended comes first**
- **GIVEN** sales were paused, my option sold out, or the sales period ended while my checkout was open
- **WHEN** I tap Reserve
- **THEN** I see that reason even if the price also changed, without "Reserve at the new price": paused disables Reserve with a "Check again" link, a sold-out option offers "Change option", and an ended period or full stock offers "Back to product"

**AC-08-11: One order holds at most 10 boxes (DEV-542)**
- **GIVEN** an option has more than 10 boxes left
- **WHEN** I raise the quantity in the option sheet
- **THEN** "+" stops at 10, the caption changes from "max 10 boxes at once" to a darker "one order holds up to 10 boxes" (DEV-567), and a one-line "need more? ask the farm" with an "Ask the farm" link opens the farm's 1:1 chat with the product attached (follow confirmation first if I don't follow the farm)
- **AND** with 10 or fewer boxes left, "+" stops at that number and the caption changes to a darker "only N boxes left" (no farm line, DEV-567)
- **AND** the option sheet total includes a separate shipping fee ("5kg × 10 · incl. 4,000 won shipping", the same as the checkout total; the remote-area fee is added only at checkout, DEV-567)
- **AND** the server rejects 11+ boxes with 409 `QUANTITY_LIMIT` (`maxQuantity` 10), not `SOLD_OUT`; a checkout opened with more than 10 offers "Switch to 10 boxes" and "Ask the farm"

**AC-08-12: Fewer boxes left than I asked for (DEV-542)**
- **GIVEN** someone bought meanwhile and fewer boxes are left than I asked for, but at least one
- **WHEN** I tap Reserve (order creation or deposit step)
- **THEN** the server answers 409 `NOT_ENOUGH_LEFT` with `remainingQuantity` N; the checkout shows "only N boxes left now" with a bottom button "Switch to N boxes" that changes only the quantity and keeps address, note and consents
- **AND** "sold out" (`SOLD_OUT`/`TOTAL_LIMIT_REACHED` and the back-to-product modal) appears only when 0 boxes are left
- **AND** while the cap notice or the "only N boxes left" notice shows, the deposit amount section (product amount, shipping, total) is hidden, because it would price a quantity that cannot be bought; it returns once the quantity is valid (after "Switch to N boxes" or a manual change, PM 12/2)

**Why a fixed cap (DEV-542, PM 12/2).** Stock is held from the deposit step (R-28, 24-hour deadline). Without a cap one buyer could hold every box left (the sheet offered 42), never pay, and block everyone else until the deadline; a beta tester could do this by accident. Farmers did not want to enter a per-product cap after UAT, so the platform uses one value for every product.

**AC-08-10: Back from deposit instructions shows the reservation I already made (DEV-356)**
- **GIVEN** I reserved on the checkout and reached the deposit instructions
- **WHEN** I go back to the checkout
- **THEN** while that order is still awaiting a deposit, the top of the checkout says a reservation already exists, with its order number, status and deadline and the existing sentence about canceling it to change anything; the product row adds "held at the current reservation price" only while the option and quantity on screen match that order; the button opens that order's deposit instructions and the line above it is gone
- **AND** a canceled or expired order shows neither the box nor the "held" line
- **AND** every field, consent and notice on the checkout stays (default-address tag, postal code, delivery note, product amount, shipping, all five consents, deposit and intermediary notices, terms links) and no second order is created; before reserving, one line above the button says pressing it shows the farm's account and the 24-hour deposit window

**Checkout edits after an uncertain deposit request (DEV-320, FEAT-08 E2)**
After order creation, a lost deposit-instructions response or HTTP5xx leaves the original request unresolved. Editing the form must not create a second order before that request is resolved under AC-09-3. An unresolved result shows “예약 결과를 확인해 주세요” with “예약 결과 확인하기”. Successful recovery shows the neutral “이미 만든 예약이 있어요” and offers the existing order's deposit instructions; it does not claim a fresh order or a freshly verified deposit status. The notice explains that later form edits were not saved and that changing the existing reservation requires canceling it and reserving again. These states reuse the existing Notice and Button without a new layout. This recovery applies to the remembered checkout context in the same session; it does not infer whether orders on other devices or new checkout screens express the same purchase intent.

### FEAT-09: Bank transfer to the farm (deposit and confirmation)

**As a** consumer, **I want to** pay the full amount once by transferring it to the farm's account, **so that** stock is never taken twice and the farm, not a platform, receives my money. (Revised in DEV-68, 2026-10-18: card payment was put on hold; farmclub is a marketplace intermediary.)

Flow: Reserve on the checkout screen → the server takes the stock and sets the order to `AWAITING_DEPOSIT` with a deadline 24 hours later → the deposit screen shows the farm's bank, account number, account holder, the depositor name (the short deposit code, e.g. `김민지76`; older orders without one show the order number) with a line telling the buyer to put it in the bank app's "recipient's statement" (받는 분 통장 표시) field, the amount, the deadline, seller information, the intermediary notice and a one-line purchase-protection (bank escrow) notice with no recommendation → the consumer transfers from their own bank and may tap "I made the deposit" (a hint only) → the producer compares the bank statement with the order and taps "Confirm deposit" → `RESERVED`, with the payment date set to the confirmation time.

**AC-09-1: Last box**
- **GIVEN** one box is left
- **WHEN** two consumers request deposit instructions at the same time
- **THEN** one gets the instructions and the other is told it is sold out

**AC-09-2: Cancel before the deposit**
- **GIVEN** my order is awaiting a deposit
- **WHEN** I cancel it
- **THEN** it is canceled without a refund, the stock goes back and the order stays in my history with the reason

**AC-09-3: Retry with the same key**
- **GIVEN** I requested deposit instructions
- **WHEN** the same request is sent again because the response was lost
- **THEN** the stock is taken once and I get the same result as the first time
- **AND** checkout remembers the original order, option, quantity and deposit key before sending the request. After a transport failure or HTTP5xx, it replays that original deposit request with the same key before allowing another order creation, even if I edited the form. A single GET reporting `PENDING_PAYMENT` does not resolve the outstanding POST.
- **AND** repeated uncertain failures and an `IDEMPOTENCY_MISMATCH` from that replay keep the original recovery context. A definitive domain rejection (HTTP400/409) releases it into the existing field-error or price/stock reconfirmation flow. Successful recovery opens the existing order path and does not claim that later form edits were saved.
- **AND** synchronous submission serialization prevents overlapping attempts on the same screen; responses and recovery callbacks from an earlier account or session cannot issue new requests or navigate the current session (DEV-320).

**AC-09-6: Mixed weights**
- **GIVEN** 5kg and 10kg options share one supply limit
- **WHEN** orders are reserved, canceled or shipped
- **THEN** the total weight sold never goes over the limit (orders awaiting a deposit count as reserved weight)
- **AND** canceling twice cannot release stock twice

**AC-09-7: Deposit deadline**
- **GIVEN** an order awaiting a deposit has passed its 24-hour deadline
- **WHEN** the consumer or producer loads it, or an operator runs the bulk expiry
- **THEN** an unreported order is canceled with the reason "deposit deadline passed", the stock goes back, and its late confirmation is rejected with 409
- **AND** if the buyer already reported the deposit, the order is not canceled; it stays awaiting and appears in the operator list (`GET /admin/orders/deposit-overdue`) so we can contact the farm, and the farm can still approve it

**AC-09-8: Producer confirms the deposit**
- **GIVEN** an order awaiting a deposit
- **WHEN** the producer of that farm (or an operator) confirms the deposit
- **THEN** the order becomes reserved with a payment date, confirming again changes nothing, and another farm gets 404

**AC-09-9: Producer rejects the deposit with a reason (DEV-68)**
- **GIVEN** an order awaiting a deposit
- **WHEN** the producer taps "Not approved" on the row and writes a reason (required)
- **THEN** with "Keep waiting" the order stays awaiting a deposit, the buyer sees the reason and can report the deposit again; with "Cancel order" it is canceled with the reason and the stock goes back

**AC-09-11: Amount once and a clear depositor-name instruction (DEV-356)**
- **GIVEN** an order awaiting a deposit
- **WHEN** I open its deposit instructions
- **THEN** the amount appears once, as the large number under "Amount to deposit" with a Copy button (the duplicate "Amount" row is gone on this screen only; the done and order-detail screens keep it); the rows are account number, account holder, depositor name and deadline, with the deadline still below the depositor name
- **AND** a box below tells me to change the recipient's statement text to the depositor name (the short deposit code of AC-09-12, DEV-342) and explains that the farm finds my transfer by that name; seller details, the intermediary and escrow notices and both bottom buttons stay

**AC-09-12: Short depositor name (DEV-342)**
- **GIVEN** a buyer received deposit instructions
- **WHEN** they open the deposit screen, order received or order details, or the producer opens the awaiting row or approval sheet
- **THEN** the depositor name is the first 3 letters of the buyer's nickname + 2 digits (e.g. `김민지76`, at most 6 characters) and Copy copies that value; the order-received and order-detail screens add a line saying to put it in the bank app's "recipient's statement" field, while the deposit instructions show the AC-09-11 box with the depositor name instead of that line (the value is masked in session recordings)
- **AND** the order number is unchanged, the code stays after confirmation, and older orders without a code show the order number

**AC-09-13: Name cleanup and fallbacks (DEV-342)**
- **GIVEN** the nickname has spaces, digits, emoji or symbols, is longer than 3 letters, or is empty
- **WHEN** deposit instructions are issued
- **THEN** from the name farms already see (the nickname, else the first letter of the name) only Hangul and Latin letters are kept and the first 3 are used; with none left, "주문" is used (never the account's real name or the recipient name); when all 100 two-digit codes for that name are taken, 3 digits are used (6 characters)

**AC-09-14: Unique within a farm (DEV-342)**
- **GIVEN** a farm already has orders awaiting a deposit
- **WHEN** another order (even concurrently) gets deposit instructions
- **THEN** no two of that farm's awaiting orders share a code, and an unpaid canceled order's code stays reserved for 3 days after its deadline (so a late transfer is not mistaken for a new order); codes of confirmed orders and of other farms may repeat
- **AND** the operator can find the buyer by the code (awaiting orders first; if it matches several buyers, 409 asks for the order number)

**AC-09-15: One main button while a deposit is due (DEV-521)**
- **GIVEN** my order is awaiting a deposit and I have not said I paid yet
- **WHEN** I open its order details
- **THEN** the fixed bottom bar holds one filled main button, "I made the deposit", and the outlined copy under the account rows is gone
- **AND** "Cancel reservation" is a plain text button in the red error color (so it does not look like "Ask the farm") at the very end of the page, under "You can cancel right away before you pay", and still asks for confirmation; other states keep their bottom bars

**AC-09-16 · Copy the transfer details together.** A buyer who can still report a deposit can copy one line containing the bank name, account number and formatted order total on the deposit instructions and order details screens. Each screen retains its individual copy buttons. The app confirms a successful copy and explains how to use the displayed values if the clipboard is unavailable. The combined action is absent on order completion, after reporting, or when account details are missing.

### FEAT-10: Order history

**As a** consumer, **I want to** see each order's status and anything I need to do, **so that** I can respond to changes and confirm when it arrives.

**AC-10-1: Delivery window changed**
- **GIVEN** the farm has proposed a new delivery window for my order
- **WHEN** I open My Orders
- **THEN** that order is shown first under Unconfirmed
- **AND** it stays there until I accept or take a refund

**AC-10-11: What I ordered is visible at the top (DEV-520)**
- **GIVEN** I have an order in any state, including one awaiting a deposit
- **WHEN** I open its order details
- **THEN** right under the status title, without scrolling, I see a card with the product photo, name, option × quantity, total and farm, and tapping it opens the product
- **AND** the same product row no longer appears further down

**AC-10-6: Order tabs**
- **GIVEN** I have orders in different states across more than one page
- **WHEN** I open My Orders
- **THEN** the tabs are Confirmed, Unconfirmed and Canceled/Refunded with counts that include every page
- **AND** Unconfirmed is selected by default, unpaid orders are left out, and my chosen tab is kept when I come back

**AC-10-7: Counts refresh**
- **GIVEN** I just confirmed receipt or got a refund
- **WHEN** I go back to the list
- **THEN** the order moves to the right tab and the counts update

**AC-10-8: Telling repeated orders apart (DEV-226)**
- **GIVEN** I ordered the same product twice and reported both deposits
- **WHEN** I open the Unconfirmed tab
- **THEN** each row ends with its own "order number · ordered on" line, and rows waiting for a deposit still show the delivery window

### FEAT-11: Cancellation before shipping

For a reservation awaiting its first deposit notice, Order details opens a confirmation sheet with the order number, product, option, quantity and total. It explains that cancellation makes the quantity available to other shoppers. The next line warns that cancellation cannot be undone. Both sentences use the app’s 14 px secondary text with 20 px line height. Back or a tap outside keeps the reservation. Confirming cancels it. Shoppers who already transferred the money are directed to report the deposit.

**As a** consumer, **I want to** cancel before shipping, **so that** I get a full refund if my plans change.

**AC-11-1: Cancel a reserved order**
- **GIVEN** my order is reserved and not shipped
- **WHEN** I cancel it
- **THEN** I get a full refund
- **AND** that period's remaining stock goes back up

**AC-11-2: Already shipped**
- **GIVEN** my order has shipped
- **WHEN** I open the order
- **THEN** there is no Cancel button

### FEAT-12: News rooms and private chat

**As a** producer, **I want to** post updates to my followers and answer questions privately, **so that** followers stay informed and no one sees another buyer's question.

**AC-12-1: Private chat stays private**
- **GIVEN** consumer A asked the farm a question in 1:1 chat
- **WHEN** consumer B opens the same farm's chat
- **THEN** A's question does not appear anywhere

**AC-12-6: Room replies stay private**
- **GIVEN** consumer A replied to a farm's news post
- **WHEN** consumer B looks at the room, its preview or the next page
- **THEN** A's reply is not shown
- **AND** the farm owner can see all replies in their own room

**AC-12-2: Phone numbers masked**
- **GIVEN** a message says "call me at 010-1234-5678"
- **WHEN** it is sent
- **THEN** it is saved and shown with the number masked

**AC-12-11: Access changes**
- **GIVEN** a room has public and follower-only posts
- **WHEN** I follow, unfollow or log out
- **THEN** I only see what my new role allows
- **AND** posts I can no longer see disappear right away

**AC-12-8: Polling and older history preserve the conversation**
- **GIVEN** I am reading an authorized private conversation
- **WHEN** polling, an older page or a delayed photo changes the loaded content
- **THEN** messages are merged without duplicate IDs or gaps, in the saved insertion-sequence order
- **AND** reading history does not jump to the latest message; new arrivals expose the new-message control

**AC-12-9: Return to the same private reading position**
- **GIVEN** I am in the same consumer session and reading older messages in farm A
- **WHEN** I go through the private list to farm B and then return to A
- **THEN** freshly authorized history restores the visible message, its signed offset and the loaded history boundary, with at most 8 CSS px drift at the same viewport
- **AND** history restoration does not mark unseen messages read; intentional scrolling or choosing the latest-message control ends correction of the old anchor

The detailed missing-anchor, empty-history, failure and session-invalidation rules are retained in the dated DEV-250–253 reading-position summary in section 8. Desktop-browser verification does not establish native-device behavior.

**Send confirmation and delete (DEV-210, rule M-23).** Sending from the producer's room input first opens a sheet with the follower count and a preview of what consumers will see. Producers can delete their own news at any time; there is no edit (delete and send again instead). Deleted news leaves every consumer view (news room, chat list preview, news list, public farm room) while consumer replies stay. The server keeps the row as a soft delete with no retention limit. Operators can see deleted news in the admin news list but cannot restore it (DEV-602). If news notifications are added later, they must not include the post body.

**AC-12-13: Confirm before sending news**
- **GIVEN** I typed news in my own room
- **WHEN** I press Send
- **THEN** a sheet asks "Send to N followers?" with a preview
- **AND** "No" keeps my text without sending, and "Confirm · Send" posts it exactly once

**AC-12-14: Deleted news disappears**
- **GIVEN** I sent news from my farm
- **WHEN** I open its ⋯ menu and delete it
- **THEN** it leaves followers' rooms, chat list previews, news lists and the public farm room, and liking it returns 404
- **AND** consumer replies stay, and repeating the delete still succeeds

**AC-12-15: Only my own news**
- **GIVEN** the news belongs to another farm or does not exist
- **WHEN** a producer calls the delete API
- **THEN** it returns 404 and nothing changes; consumers and unapproved producers get 403

**AC-12-16: Delete and rewrite**
- **GIVEN** I sent a text-only news post
- **WHEN** I choose "Delete and rewrite"
- **THEN** it is deleted and its text returns to the input; photo or video news has no such option

**AC-12-17: Chat about an awaiting order (DEV-342)**
- **GIVEN** my farm has an order awaiting a deposit
- **WHEN** I tap "Chat" (채팅하기) on its row in Orders
- **THEN** the server checks that the order belongs to my farm and opens (or creates) my 1:1 chat with that buyer, with "주문하신 {product} {option}({total}원) 입금 확인이 안되네요. 혹시 입금하셨다면 입금자명과 입금 시각을 알려주세요." in the input but not sent
- **AND** another farm's order, an order that is not awaiting a deposit (unpaid or already confirmed) or a missing order returns 404, and a buyer with no order, chat or news-room reply still cannot be contacted (no customer search, M-04)

**AC-12-18: The buyer sees it without following (DEV-342)**
- **GIVEN** I opened a chat from a buyer's order awaiting a deposit and sent a message
- **WHEN** the buyer, following my farm or not, opens their chat list and our chat
- **THEN** the chat is listed, my message is visible, and they can reply with an ordinary message without choosing an order, including a chat-level photo such as a deposit receipt (order-level photos and an order attached to a message stay paid-only)
- **AND** this order is not made a linked order of the chat, so following after it was opened, or unfollowing after, keeps it a normal chat that stays visible while the deposit is awaited; if the order is canceled without payment a non-follower no longer sees it; once the deposit is confirmed it stays visible. Buyers still cannot start an order chat themselves from an unpaid order
- **AND** a chat I only opened from the order without any message (and with no order chat or inquiry the buyer opened) is not listed for a buyer who does not follow my farm; it appears once any message exists. A follower's list and my own chat list do not change (DEV-362)

**News moved out of the chat tab (DEV-518 and DEV-523, 2 December 2026, pre-beta step).** Testers said four times since 4 November that news rooms, 1:1 chats and product chats were confusing. The PM chose to turn news into a board outside the chat tab. Before the 7 December beta the consumer app ships the label-and-move part with no server change: the news room list now lives at `/news` inside the Discover tab ("Farm news · All" on Home opens it, and old `/chats?view=news` links redirect there). The chat tab shows 1:1 chats only, and a new-inquiry icon in its header opens a sheet of products from followed farms that starts the same chat as the product page. Above the consumer composer in a news room one line says who will read the reply ("Only the farm operator sees this"), because the posts there are shared with every follower. 1:1 and support rooms have no such line, since they are plainly private. AI rooms show a small "24-hour support" chip next to the farm name instead of the old explanation line. News cards show heart and speech-bubble icons only. The sale row in a news room uses the soft accent colour so it no longer looks like the grey safety band below it (DEV-523). Turning replies into comments under posts is a follow-up.

**Reply mode in the chat list (DEV-538).** Each farm row of the consumer's 1:1 chat list now carries `farmReplyMode` (`AI` or `FARM`), using the same rule as `farmReply.mode` in that chat: `AI` only when the room is AUTO and the farm's AI is on (AC-13-9). The farmclub support row is always `FARM`. The app will use it for the "24시간 상담" chip (DEV-540); screens do not change yet.

**AC-12-24: Chat list shows who answers (DEV-538)**
- **GIVEN** my chat list has an AUTO room of a farm with AI on, a HUMAN room, a room of a farm with AI off, and the support row
- **WHEN** I load the list
- **THEN** only the first row is `AI` and the others are `FARM`, each farm row matches that chat's `farmReply.mode`, and the farms' AI settings are read in one query however many chats there are

**Tap a message to reply (DEV-568, UAT cycle 2).** A tester copied a farm answer to reply because quoted replies were only in the long-press or right-click menu. Approved option C (Zahra, 4 December 2026): in the consumer 1:1 chat, tapping a farm or AI text bubble once outlines it in orange and shows a small "↩ 답장 | 복사" (Reply | Copy) bar under it; Reply quotes the message and focuses the composer, Copy copies only that text. Tapping it again, tapping another bubble, scrolling, Escape or opening the menu closes the bar. On desktop browsers (mouse or trackpad), hovering or focusing a farm or AI bubble shows a small reply icon above the time with a "답장" tooltip. Nothing is shown before a tap or hover, so the DEV-289 rule of no always-visible reply icons still holds. The menu, the producer's "답장 요청" control, the consumer's "답변 확인 요청" button, own bubbles, photo- or emoticon-only bubbles and the support room are unchanged. Screen readers hear "답장" and "복사".

**AC-12-26: Tap or hover to reply (DEV-568)**
- **GIVEN** a consumer has a farm reply and an AI answer in a farm 1:1 chat
- **WHEN** they tap a farm or AI bubble once on a phone browser, or hover it on a desktop browser
- **THEN** a "답장 | 복사" bar appears under the tapped bubble (on desktop a reply icon named "답장"), and choosing Reply sends the next message quoting that bubble (`replyToMessageId`)
- **AND** no reply button is visible before the tap, tapping one's own bubble shows no bar, phones never show the desktop icon, and the right-click menu's Reply and the "답변 확인 요청" button keep working

**Chat safety notice (DEV-475, rule M-25).** ONE store notice 29889 requires chat apps to keep a warning about sanctions, personal information and payment information permanently visible, or the app is rejected. All six chat rooms (consumer farm chat, news room and support room; producer buyer chat, own news room and support room) show a fixed band under the header. Tapping it opens a "chat guide" sheet that cites Terms Article 13, explains that phone and account numbers are masked (M-16), adds a side-specific line, and offers "Tell the team" (opens the support room; absent in the support rooms themselves). Per-message report and block are recommended, not required, and are left to a separate issue. The producer "post news" composer (SCR-27) is a writing screen, not a chat room, so it has no band.

**AC-12-19: The warning stays in every chat room**
- **GIVEN** I open any of the six chat rooms
- **WHEN** I scroll back through history or the keyboard opens
- **THEN** the band "욕설·비방·음란·광고는 제재돼요. 결제·개인정보는 채팅으로 알리지 마세요." stays under the header (below any existing status line)
- **AND** the three support rooms always show it as one line under their intro, and other rooms fold to that line on screens shorter than 720 with the keyboard open; the line still names sanctions, payment and personal information, screen readers always read the full text, and the touch target is at least 48

**AC-12-20: The chat guide sheet**
- **GIVEN** the band is visible
- **WHEN** I tap it
- **THEN** the sheet "채팅 이용 안내" lists the sanction rule with Terms Article 13, the masking of phone and account numbers, a third line for my side (consumers: pay only to the farm account shown in the order's deposit guide; producers: do not ask buyers for accounts or contacts), and "Tell the team" plus "OK"
- **AND** the support rooms have no "Tell the team" line or button

**AC-12-23: Unplayable news video in the app**
- **GIVEN** a news video in the iOS or Android app whose address the device player cannot open (a `data:` address)
- **WHEN** I view the room
- **THEN** it shows the dark poster with a dimmed play circle and no "watch on the web" caption, cannot be pressed, and screen readers hear "영상을 열 수 없어요"; openable videos still open in the device player

**AC-12-27 (DEV-615): The new-inquiry sheet groups products by farm**
- **GIVEN** a consumer follows several farms, two of which may share a name
- **WHEN** they open the new-inquiry sheet in the chat tab
- **THEN** it reads every page of their follows and shows one group per farm (by farm ID, under the farm's real name) with each product once; choosing a product keeps the product context and reuses the existing chat with that farm
- **AND** farms with the same name are not merged, unfollowed farms and other farms' products are left out, at most five product detail requests run at once, and a full or partial failure is shown apart from an empty list with a retry that keeps the search text

### FEAT-13: Answers and handoff

**As a** producer, **I want** routine questions answered for me and judgment calls passed to me, **so that** I only spend time where I am needed.

**AC-13-1: Delivery question**
- **GIVEN** the farm has AI turned on and the product has a delivery window
- **WHEN** a consumer asks "When will it arrive?"
- **THEN** the AI answer uses that delivery window

**AC-13-2: Pesticide question**
- **GIVEN** the product description mentions how it is grown
- **WHEN** a consumer asks "How much pesticide do you use?"
- **THEN** the AI does not answer
- **AND** the chat goes to the producer's 1:1 chat list

**AC-13-5 (I2): Ask the farm to check an answer**
- **GIVEN** the AI answered "ships in mid-January"
- **WHEN** the consumer taps "Ask the farm to check" (답변 확인 요청)
- **THEN** the question appears in the farm's 1:1 chat list (server needsReply state) (SCR-28) and the AI answer carries a check-request flag

**AC-13-6: Producer takes over**
- **GIVEN** automatic answering is on
- **WHEN** the producer replies, or the AI settings change while an answer is being generated
- **THEN** the producer takes over the chat and the AI's half-finished answer is thrown away
- **AND** if the producer turns AI back on, it only answers new questions

**AC-13-8: Taste, quality and damage**
- **GIVEN** a measured value is on record
- **WHEN** a consumer asks about subjective taste, quality or damage
- **THEN** the question is passed to the producer instead of answered

**AC-13-11 (DEV-296): Flag is visible to both sides**
- **GIVEN** a consumer asked the farm to check an AI answer
- **WHEN** either side opens the chat, or the producer opens the dashboard or chat list
- **THEN** the message's `checkState` is `REQUESTED`; the consumer sees a red border, a "농가에 확인 요청함" flag and "the farm will let you know"; the producer sees a "확인 요청" chip and a confirm card quoting the consumer's follow-up with "The answer is right" / "Correct it"
- **AND** the producer's 1:1 list has a top band "N AI answers to check · Show first" and an "AI answer check" row tag, the chat tab badge counts them, and the dashboard to-do "AI answer check requests N" (`todo.aiCheckRequests`) is counted apart from "unanswered questions" (`openQuestions` no longer counts chats whose only open item is a check request)

**AC-13-12 (DEV-296): The answer is right**
- **GIVEN** a check request is open
- **WHEN** the producer taps "The answer is right"
- **THEN** the request closes without a reply (who and when are recorded; AI mode, thread version and messages are unchanged), `checkState` becomes `CONFIRMED`, and the consumer sees "the farm confirmed the answer"
- **AND** tapping again returns the same result; a later producer reply quoting that AI answer is an ordinary reply and it stays `CONFIRMED`; another farm or an answer without a request gets 404, an already corrected answer gets 409 `ALREADY_CORRECTED`

**AC-13-13 (DEV-296): Correct it**
- **GIVEN** a check request is open
- **WHEN** the producer replies quoting that AI answer, or answers the request from the question list
- **THEN** the request closes as `CORRECTED`; the consumer sees the AI answer dimmed and struck through with a green "the farm corrected this" chip, and the farm's reply quotes the AI answer under "Correcting the AI answer"
- **AND** a reply without a quote that closes exactly one request is stored quoting that AI answer; a plain reply, or one quoting the consumer's question, does not close the request

**AC-13-14 (DEV-542): Bulk orders go to the farmer**
- **GIVEN** the farm's AI is on and the room is AUTO
- **WHEN** a consumer asks about more than 10 boxes or a bulk, group or wholesale order ("15박스 한 번에 주문할 수 있을까요?")
- **THEN** the AI does not answer or promise anything; the question is handed to the farmer (rule step, M-07) and the consumer sees "forwarded to the farm"
- **AND** small quantities within the cap ("2박스 주문하면 배송비 있어요?") still get the normal rule answer

**AC-13-15 (DEV-510): Answer from the published sales page**
- **GIVEN** the farm's AI is on, the room is AUTO, and the evidence product is on sale, not hidden, and has text on its published sales page
- **WHEN** a consumer asks about something written there (box contents, piece count, size, storage, packing and delivery method, appearance)
- **THEN** the AI answers from the allowed page sections and records that section as the source (`product:{id}:page:{section}`); taste, quality-evidence and growing-process sections, photos, hidden sections and drafts are not evidence
- **AND** it hands off when a number or date is not in the cited section, when the answer has a price or a forbidden topic, or when the section the question asks about disagrees with the registered product data (option weight, brix, shipping fee, delivery window); a question that matches no section is answered without the sections that disagree; sweetness is answered only from the registered value

**AC-13-16 (DEV-564): Follow-up questions use the recent conversation**
- **GIVEN** the farm's AI is on, the room is AUTO, and the thread has earlier messages
- **WHEN** a consumer asks a follow-up ("그럼 10kg는요?", "냉장 보관은요?") that no handoff topic or rule decides
- **THEN** the model gets the last six text messages of the thread (masked, up to 300 characters each) with the question, answers when the evidence supports it and hands off when it does not
- **AND** the earlier messages are not evidence: a number that appears only there hands off; the question restated to stand alone is checked again against the handoff topics and the rule answers, so a shipping-fee follow-up gets the registered fee
- **AND** an earlier message on a handoff topic, and everything before it, is not sent to the model; an answer without the restated question is not used
- **AND** a restated shipping-fee question that names a place hands off when the rule answer would give only the base fee of a product with a remote-area surcharge; earlier messages stop at an AI answer about another product

**AC-13-17 (DEV-587): Remote-area fee questions get the surcharge**
- **GIVEN** the farm's AI is on, the room is AUTO, and the product charges shipping separately with a remote-area surcharge
- **WHEN** a consumer asks about a remote area without the word "도서산간" ("제주 배송비 얼마예요?", "제주도에 사는데 추가 요금 있어요?")
- **THEN** the AI answers "배송비는 ○원이에요. 도서산간은 추가 운임 ○원이 붙어요."; the model only picks the registered fee facts and the server writes the amounts
- **AND** a fee question that names no place or a place that is not remote ("배송비 얼마예요?", "부산 사는데 추가 요금 있어요?") still gets the base fee only, and if the model is off or fails the rule answer stands

**AC-13-18 (DEV-616): The chat says who answers before the first message**
- **GIVEN** a consumer opens a farm 1:1 chat
- **WHEN** the chat loads, before they type anything, and after they send
- **THEN** a line under the header explains the current reply mode: with `farmReply.mode` `AI`, registered product information answers first and other questions go to the farm; with `FARM`, the farm answers directly
- **AND** past senders and AI labels do not change; if `farmReply` is missing or the refresh fails, the chat shows a neutral line with retry instead of guessing from `thread.aiMode`, and hides the "24-hour support" chip until the mode is known
- **AND** only the latest refresh updates the mode (older pages and late responses do not), the draft, handoff status and order context are kept, and news rooms and the farmclub support room do not show this line

**AC-13-19 (DEV-607): Greetings get the chat intro**
- **GIVEN** the farm's AI is on and the room is AUTO
- **WHEN** a consumer sends only a greeting, thanks or goodbye ("안녕하세요", "감사합니다", "안녕히 계세요")
- **THEN** the AI answers with a fixed intro (the AI answers first from what the farm registered; harder questions go to the farm), a short thank-you or a short goodbye, without calling the model
- **AND** the message is not forwarded to the farm's question list; a greeting with a question in it ("안녕하세요, 배송 언제 돼요?") takes the normal path

**AC-13-20 (DEV-607): Casual questions are treated like polite ones**
- **GIVEN** the farm's AI is on and the room is AUTO
- **WHEN** a consumer asks in casual speech ("언제 보내줘?", "배송비 얼마야?")
- **THEN** they get the same answer as the polite question; tone alone never hands off, while handoff topics still do (haggling such as "배송비 빼줘야지" or "천원만 빼줘", taste); asking when the consumer should send something ("입금은 언제 보내줘?") does not get the delivery-window answer. The rule step knows the common casual endings ("보내줘", "보내니"); others ("언제 보내?", "언제 옴?") are answered by the model from the same evidence, and handed to the farm if the model is off or fails

**AC-13-21 (DEV-607): Tidy line breaks in model answers**
- **GIVEN** a model answer passed every check
- **WHEN** it has a line break in the middle of a sentence or several blank lines
- **THEN** before it is stored, lines within a paragraph flow together with the same rule as the sales-page preview and blank lines collapse to one; label lines ("보관: …"), list items and number rows stay, and no characters change

**AC-13-22 (DEV-634): A chat without a product answers short product questions from every product**
- **GIVEN** the farm's AI is on, the room is AUTO, the chat has no order or product (opened from the chat list or farm news) and the farm has two or more published products
- **WHEN** the whole message, apart from product names, is a short question about what is sold, names, sizes or options, Brix or shipping fee ("판매 품목 알려주세요", "당도 알려줘", "귤 크기 알려주세요", "배송비 얼마예요?")
- **THEN** the AI answers from each product's registered facts (never the price): a list headed "농가에 등록된 상품이에요." or the rule answer per product, one line per product, with a farm-level policy said once
- **AND** a question that names one product is answered for that product only, starting with its name; any other message (delivery time, an order already placed or received, questions about looks or gifts, mixed questions, an exact farm FAQ, handoff topics, bulk orders, taste) follows the old flow without product facts, and the model never gets several products' facts; a chat with a product and a farm with one product work as before

### FEAT-14: Producer dashboard

**As a** producer, **I want** demand and pending work summarized in one place, **so that** I can manage orders and shipments.

**AC-14-1: New payment**
- **GIVEN** I have the dashboard open
- **WHEN** a new order is paid and I reload
- **THEN** the order metrics, the representative product's reserved+shipped boxes for that weight option and its total kg update

**AC-14-3: Separate numbers**
- **GIVEN** a product has reservations and shipments
- **WHEN** I view the dashboard
- **THEN** order counts and, per weight option of the representative product, the current period's box price and reserved+shipped boxes (all periods; since DEV-487 boxes for sale are no longer shown because per-period box counts were dropped, and a single kg bar shows reserved+shipped against the sales limit) are shown separately; options are never added together, total kg is small secondary text (11/10 producer interview: per-option price and boxes first, total kg secondary), and total quantity, pause and withdrawals are in the product card's sales management sheet (DEV-300, DEV-487)
- **AND** they are not mixed up with the number of buyers or orders
- **AND** the only chat items are the to-do rows "AI answer check requests N" (DEV-296) and "unanswered questions N"

### FEAT-15: Public news and reactions

**As a** consumer, **I want to** read growing updates and like them, **so that** I can get to know a farm before and after following it.

**AC-15-1: Follower-only post**
- **GIVEN** a post is for followers only
- **WHEN** an anonymous visitor or non-follower opens the public room
- **THEN** that post is not shown

**AC-15-8: After unfollowing (DEV-230)**
- **GIVEN** I replied in a farm's room and then unfollowed it
- **WHEN** I open that room
- **THEN** I see public posts and only my own replies, not follower-only posts or other consumers' replies, and sending a reply is refused

**AC-15-3: Like and unlike**
- **GIVEN** I am logged in and a post has 3 likes
- **WHEN** I tap Like and then tap it again
- **THEN** the server count goes to 4 with my like shown as a filled heart, then back to 3 with an empty heart. Consumers see only the "좋아요" half of the post card's reaction row, never the number; the producer's post card shows "좋아요 N" in its reaction row (DEV-295, DEV-467)

**AC-15-7: Coming back to the room**
- **GIVEN** I entered a room from Home, a farm link or Chat
- **WHEN** I come back from login or tap Back
- **THEN** the app returns me to the right room or screen

**AC-15-9: Per-post read count (DEV-297)**
- **GIVEN** one follower has read the room down to the latest post and another only down to the previous post
- **WHEN** the producer opens their own news room
- **THEN** the latest post shows "읽음 1" and the previous post "읽음 2"; reopening or re-sending an older position never adds to the count, consumers never receive read counts, and a non-follower's read is refused

**AC-15-10: Which post a reply answers (DEV-297)**
- **GIVEN** a follower replied after post A
- **WHEN** the farm later posts B or deletes A
- **THEN** that reply still counts under A; a reply sent after A was deleted attaches to the latest post that was not deleted

**AC-15-11: Fan reply sheet (DEV-297)**
- **GIVEN** a post has two unread replies, one from a paying customer
- **WHEN** the producer taps "답장 2 ›"
- **THEN** the sheet shows "전체 2 / 안 읽음 2", the "예약 고객" tag and unread dots; reopening shows "안 읽음 0"; quoting a reply with "모두에게 답장" marks it "모두에게 답장함 ✓" and "1:1 채팅" opens that consumer's private chat; other farms and consumers cannot read the list

**AC-15-15: Test-farm news is hidden (DEV-472)**
- **GIVEN** a public post from a test farm
- **WHEN** a signed-out visitor or a regular consumer opens the farm's news or public room, or likes the post
- **THEN** they get 404; test accounts still see it

**My comments per post (DEV-538).** Replies are already linked to the post they answer (AC-15-10·12). Two read-only endpoints let a consumer see their own replies by post, with no change to who can see them (only the author and the farm) and no data migration: `GET /api/messaging/rooms/{farmId}/broadcasts/{broadcastId}/my-replies` returns my replies linked to that post, and `GET /api/messaging/rooms/{farmId}/unlinked-replies` returns my replies to that farm that are linked to no post (sent when the farm had no posts), shown later as "예전 답장". Both are oldest first and use the news-room message shape. Screens come in DEV-540.

**AC-15-16: My comments on one post (DEV-538)**
- **GIVEN** as a follower I replied twice to public post B and once to follower-only post A, and another consumer replied to B
- **WHEN** I load my comments on B
- **THEN** I get only my two replies to B, oldest first; another farm's, a deleted or a missing post returns 404; after I unfollow, A returns 404 (AC-15-1) but my replies to B stay visible (AC-15-8); producers get 403

**AC-15-17: Old replies without a post (DEV-538)**
- **GIVEN** I replied to a farm when it had no posts
- **WHEN** I load that farm's old replies
- **THEN** only my unlinked replies come back, oldest first, they are not under any post, they stay visible after unfollowing, and a farm I cannot see returns 404

### FEAT-17: Order lookup and shipment

**As a** producer, **I want to** inspect reservations and ship preparing orders, **so that** buyers can follow their order accurately.

**AC-17-3: Viewing reserved orders does not change them**
- **GIVEN** a product has three reserved orders
- **WHEN** I view them in the producer application
- **THEN** they remain reserved; there is no automatic transition, and only Start harvest on the selected orders (AC-17-11) moves them
- **AND** only existing preparing orders can use the shipment flow

**AC-17-11: Start harvest moves the selected reserved orders to preparing**

- **GIVEN** my farm has three reserved orders (two in period 1, one in period 2) and one awaiting deposit
- **WHEN** I open the Reserved tab, all three are already selected; I unselect one, press "Start harvest · 2" and confirm
- **THEN** only the two selected orders become PREPARING regardless of period, the unselected order and the awaiting deposit stay, the toast reports the count the server moved, and consumers see "harvesting and packing" and can still cancel before shipment. The period screen has no harvest section (DEV-361)

**AC-17-12: Start harvest is safe to retry**

- **GIVEN** a Start harvest request
- **WHEN** it lacks an Idempotency-Key or has an empty list, includes an order of another farm or an unknown id, or is retried
- **THEN** it returns 400, 404 without changes, or the first response; orders no longer reserved are skipped and counted, nothing left to move returns 200 with zero, and each real change writes one audit event (`POST /api/orders/producer/harvest-orders`, DEV-361)

**AC-17-2: Ship an order**
- **GIVEN** an order is Preparing
- **WHEN** I confirm shipment
- **THEN** the buyer sees "In delivery" and the Cancel button disappears

**AC-17-5: Tracking number**
- **GIVEN** I entered tracking number "123-456" and selected a carrier for a preparing order
- **WHEN** I mark it shipped
- **THEN** the ship date and tracking number are recorded
- The shipment API also requires a carrier when the trimmed tracking number is non-empty (DEV-442). Missing/null carrier returns 400 with a carrier field error, leaving status, shipment time and tracking unchanged. Shipping without a tracking number (including blank input) still permits an omitted carrier.

**AC-17-7: Refund sent by the farm (DEV-68)**
- **GIVEN** an order was fully refunded
- **WHEN** I send the money back to the account the buyer paid from and tap "Approve" on the row (no confirmation sheet)
- **THEN** the settlement time is recorded, the buyer's order detail shows "Refund complete", and the dashboard's refund to-do count goes down

**AC-17-8: Refund not sent yet, with a reason (DEV-68)**
- **GIVEN** a refunded order whose money has not been sent back
- **WHEN** I tap "Not approved" on the row and write a reason (required)
- **THEN** the refund stays pending, the buyer sees "Refund delayed" with the reason, and approving later clears it
- **AND** the buyer sees the tracking number on the order page

**AC-17-10: Product name on order rows (DEV-226)**
- **GIVEN** one buyer ordered the same option of two different products
- **WHEN** I look at the order rows or the deposit approval sheet
- **THEN** each reads "name · product option × quantity"; on a row only a long product name is shortened, never the name or option × quantity

**AC-17-4: Producers cannot mark delivered**
- **GIVEN** an order has shipped
- **WHEN** the producer tries to mark it delivered
- **THEN** the request is refused and the order stays Shipped

**AC-17-14: Shipped tab shows the latest shipment first (DEV-551)**
- **GIVEN** a farm has several shipped orders
- **WHEN** the producer opens the Shipped tab
- **THEN** orders are listed by shipping time, newest first (ties by order ID, descending), so an order shipped a minute ago is at the top whatever its order date
- **AND** undoing a shipment clears its shipping time, and the other tabs keep the order-time sort

### FEAT-18: Order notifications to producers

*Added in I5 (DEV-495, [#875](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/875), [#892](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/892)). Details: [Order Notifications](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Order-Notifications).*

**As a** producer, **I want to** get a KakaoTalk message (Alimtalk) when an order arrives or a buyer reports a deposit, **so that** I can act before the 24-hour deposit deadline (R-28) without keeping the app open.

**AC-18-1: One message per new order**
- **GIVEN** a buyer is placing an order for my product
- **WHEN** the buyer receives the deposit instructions and the order starts waiting for the deposit
- **THEN** exactly one "new order" message is queued for my farm
- **AND** a repeated request, or an undo that returns the order to awaiting deposit, does not queue another

**AC-18-2: One message per deposit report**
- **GIVEN** an order is awaiting deposit
- **WHEN** the buyer taps "입금을 마쳤어요" (I have paid)
- **THEN** one "deposit reported" message is queued
- **AND** tapping again does not queue another, but a new report after I decline the first one does

**AC-18-3: Orders never wait for the message**
- **GIVEN** the message service fails or times out, is not set up, or the message cannot be recorded
- **WHEN** a buyer receives the deposit instructions or reports a deposit
- **THEN** the order is saved and the buyer sees the same result as without notifications
- **AND** a message that cannot be sent because the service is not set up is recorded as skipped

**AC-18-4: Messages that are not sent**
- **GIVEN** the farm belongs to a test account, is not approved or has notifications turned off, its contact number is not a mobile number, or the limit is reached (30 per farm per hour, 1,000 per day for the whole service)
- **WHEN** a message would be queued or sent
- **THEN** nothing is sent and the message is recorded as skipped with the reason
- **AND** operator-marked tester accounts still receive messages

**AC-18-5: Phone numbers and contents stay private**
- **GIVEN** messages are queued, sent and retried
- **WHEN** someone reads the server logs or the operator screens
- **THEN** only the last four digits of the phone number are shown
- **AND** message contents (such as depositor and product names), keys and signatures never appear

**AC-18-6: Retries and outdated messages**
- **GIVEN** a message is waiting to be sent
- **WHEN** sending fails for a temporary reason
- **THEN** it is retried after 1, 5 and 30 minutes and then marked failed; a message the service rejects is marked failed at once
- **AND** a message whose order has changed state, or that is more than 6 hours old, is skipped instead of sent

**AC-18-7: Operator view and retry**
- **GIVEN** I am an operator
- **WHEN** I open an order's notifications and retry a failed one
- **THEN** I see each message's status, attempts and the last four digits of the number, and the failed message is queued again once
- **AND** only failed messages can be retried, and non-operators are refused

**AC-18-8: Production check**
- **GIVEN** the KakaoTalk channel, approved templates and production settings are ready
- **WHEN** a tester account orders one box from a tester farm and reports the deposit
- **THEN** two KakaoTalk messages reach the farm phone and match the provider's sending history
- **AND** this check is **not yet verified**: a person must set the approved templates and production settings

### FEAT-19: Farm sharing

**As a** producer, **I want** a link to my farm I can share, **so that** my regular customers can come straight to my page.

**AC-19-1: Open an approved farm's link**
- **GIVEN** the link belongs to an approved farm
- **WHEN** someone opens it without logging in
- **THEN** the farm page opens directly

**AC-19-2: Farm no longer approved**
- **GIVEN** the farm's approval was revoked
- **WHEN** someone opens its link
- **THEN** they see "Farm not found" and then the farm list

**AC-19-3: Link preview**
- **GIVEN** an approved farm's link
- **WHEN** it is pasted into a KakaoTalk chat
- **THEN** the preview shows the farm name and main photo

**AC-19-4: Test-farm links (DEV-472)**
- **GIVEN** a test farm's share link
- **WHEN** anyone opens it (the share page has no sign-in)
- **THEN** it shows the same not-found page as a farm that is no longer approved, with no farm name or photo in the preview
- **AND** the owner's producer app gets no share link for that farm, so the link row and share bar are hidden

### FEAT-32: AI settings

**As a** producer, **I want to** set how the AI answers and preview it, **so that** answers sound like my farm without breaking platform rules.

**AC-32-1: Save settings**
- **GIVEN** I changed AI on/off, my answering guidelines, FAQs or extra handoff topics
- **WHEN** I save and reload
- **THEN** my settings are still there

**AC-32-3: Preview**
- **GIVEN** I am editing settings I have not saved
- **WHEN** I preview an answer
- **THEN** I see the answer, what it is based on and any handoff reason
- **AND** no conversation, inquiry or setting is changed

**AC-32-4: Conflicting save**
- **GIVEN** someone else saved the settings after I opened them, or they belong to another farm
- **WHEN** I try to save
- **THEN** the save is refused and my input is kept

### FEAT-33: Order inquiries

**As a** buyer, **I want to** report a problem with my order and attach private photos, **so that** the farm can handle it with the order in front of them.

**AC-33-1: One inquiry per submission**
- **GIVEN** I own a paid order
- **WHEN** I send a type, description and optional photos, even if I retry
- **THEN** one inquiry is filed in that farm's conversation with the order attached

**AC-33-2: After unfollowing**
- **GIVEN** I no longer follow the farm
- **WHEN** I report a problem with my own paid order
- **THEN** I can still send it
- **AND** other buyers cannot see or reuse my photos

**AC-33-3: Handled by the producer**
- **GIVEN** an inquiry was sent
- **WHEN** the farm replies or marks it resolved
- **THEN** the producer handles the chat, not AI
- **AND** resolving it does not change payment or refund status

**Paid-order chat entry (DEV-245–249).**

Order-detail entry initializes the authorized conversation before loading its first page and enabling sends/photos. Legacy order links retain their Back target. Unconfirmed orders use the general follow-chat path with a notice, without claiming the paid-order exception. The selected paid order is visible; one linked order is selected automatically, several require an explicit choice. Changing context retains text and removes photos belonging to the prior context. Initial network waits are bounded at 15 seconds. Start and send retries reuse a key for the same complete request; a failed post-send refresh is retried as a read, not as a second send.

When an unfollowed sender omits the required order context, the API and Mock return 403 FORBIDDEN. A nonexistent, unpaid, foreign-consumer or wrong-farm order returns 404. Rejected sends persist no message.

The explicit chat-start request accepts an optional orderId. General starts retain automatic following. An owned order with payment history for the selected farm starts or reuses the consumer's private conversation without following. A separate thread–order association records the entry before the first message; it does not submit a problem inquiry, create a message, call AI, or change conversation mode. Every use revalidates the order owner, payment history, and farm. Valid empty conversations remain accessible through the private list, history and participant-controlled photos. Unfollowed sends still require an explicit valid orderId. A refund or cancellation does not erase payment history. GET requests remain read-only. DEV-342 exception: when a producer opens a chat from the buyer's order awaiting a deposit, the association is stored with `source=PRODUCER`. Such a chat is visible to the buyer whether or not they follow the farm, and they can answer with an ordinary message without an orderId (a chat-level photo included). The stored context stays valid while the order has payment history or is awaiting a deposit (canceled without payment ends it). It is not a linked order: the chat does not switch into order-inquiry mode, and an orderId attached to a message stays paid-only. See contracts-1.2, M-04, AC-33-2 and AC-12-18. Implementation and executed verification are recorded separately in the linked task records.

### FEAT-34: Consumer and producer support through farmclub

**As a** producer, **I want to** ask the Farmclub team for help inside the app, **so that** I can resolve operational questions without confusing them with consumer conversations.

**As a** consumer, **I want to** contact the Farmclub team in my own support room, **so that** an operator can handle a platform question separately from my farm conversations.

| Criterion | Given | When | Then |
| --- | --- | --- | --- |
| AC-34-1 | My farm application is pending or already approved | An operator approves it, including repeated approval, or existing farms are migrated | Exactly one farmclub room and welcome message exist; rejection itself does not create one (a rejected producer gets the room on first open, AC-34-9) |
| AC-34-2 | My approved farm has a support room | I open producer 1:1 chats | The farmclub logo/name, recent-activity order and unread operator count appear; the room has no AI controls or order panel |
| AC-34-3 | I have sent a support inquiry | An operator opens it and replies, including a retry with the same key | Inbox marks it read, one operator reply reaches my room, and duplicate replies are prevented |
| AC-34-4 | A consumer or non-operator requests support data | They browse the app, user list or inbox API | The room is absent from consumer views, the non-login support identity is omitted from ordinary user search, and inbox access is denied |
| AC-34-5 | I start the producer help tour | The tour reaches support guidance | It opens the farmclub room when available; if unavailable it offers Next and skips those steps |
| AC-34-6 | I am a newly registered consumer, or an existing non-withdrawn consumer during migration | My account is provisioned | Exactly one consumer farmclub room and welcome message exist; a producer signup does not create this consumer room |
| AC-34-7 | I have completed consumer onboarding and current consent | I send a support message or receive an operator reply | My farmclub room is ordered by recent activity with unread counts; contact details are masked, the operator inbox identifies a consumer case, and the room has no AI or photo attachment |
| AC-34-8 | A support room belongs to a consumer | Another consumer or producer requests it, or its owner withdraws | Only its consumer and operators may read/mark it read; withdrawal removes the consumer’s own support text |
| AC-34-9 | My farm is suspended or my application was rejected | I tap "Contact the farmclub team" on the suspension notice or the rejected SCR-21 screen | `/support` opens my own farmclub room (created on first open with a status-specific operator message); I can send text and photos and mark replies read, while every other producer API and screen stays closed. Pending producers and consumers get 403 (DEV-209) |

Support history remains available to operators for hidden/suspended/rejected farms, and since DEV-209 suspended and rejected producers can still write to the team. The suspension notice also shows the business email when the build variable `EXPO_PUBLIC_BUSINESS_EMAIL` is set. Multi-operator assignment, notifications and operator photo viewing are outside I2; the inbox shows attachment counts only. Source: [FEAT-34](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/functional/FEAT-34-farmclub-support.md).

### FEAT-23: Operator admin — suspension, revert, history, activity log, home

**As an** operator, **I want to** suspend and unsuspend farms with a reason, revert a wrong rejection, and see each farm's decisions and each user's activity in one place, **so that** I no longer use test-farm hiding as a stand-in for suspension (DEV-307; screens follow in DEV-308/309).

| Criterion | Given | When | Then |
| --- | --- | --- | --- |
| AC-23-1 | An approved farm | The operator suspends it with a reason | The farm becomes SUSPENDED with that reason, product statuses stay unchanged but disappear from public paths, the producer sees the reason, and a decision and audit record are kept; non-approved farms get 409 |
| AC-23-2 | The farm has a pre-shipment order (awaiting deposit, reserved, preparing) | The operator suspends it | 409 `FARM_HAS_OPEN_ORDERS` lists the orders and nothing changes; there is no automatic refund (bank transfer, R-24 exception of 10 Nov 2026). Orders of a suspended farm cannot receive deposit instructions |
| AC-23-3 | Any farm | The operator opens the suspension preview | Current status, available action, suspension kind, refusal, blocking orders and products are shown without changes |
| AC-23-4 | A farm the operator suspended | The operator unsuspends it with a reason | It returns to APPROVED and its products sell again at once |
| AC-23-5 | A withdrawn, test-hidden or not suspended farm | The operator unsuspends it | 409 `FARM_WITHDRAWN`, `TEST_FARM_HIDDEN` (use restore) or `INVALID_TRANSITION` |
| AC-23-6 | A rejected application | The operator reverts it with a reason | It becomes PENDING with the rejection cleared and the application time kept; other states get 409 |
| AC-23-7 | Suspend, unsuspend or revert | The reason is blank or the Idempotency-Key is missing, the same key is retried, or two requests race | 400; the first result (including a refusal) is replayed and the action runs only once; only one request changes the farm; suspension and deposit instructions cannot interleave |
| AC-23-8 | A farm with decisions | The operator opens its history | Applied, approved, rejected, reverted, suspended, unsuspended, hidden, restored and withdrawn entries appear oldest first; refused actions are absent |
| AC-23-9 | A user | The operator opens the activity log | Server activity appears newest first without message bodies or recipient details, with account kind and withdrawal flag |
| AC-23-10 | The activity log | PostHog key/project are missing, PostHog answers, or PostHog fails or times out | Events are `disabled`, `ok` (last 30 days, 50 events) or `unavailable`; the page always loads and the key is never logged or returned |
| AC-23-11 | The admin home | The operator opens it | Pending applications, pending capacity requests, waiting support threads, open exceptions and overdue deposits match their list definitions |
| AC-23-12 | User, application, capacity and support lists | The operator passes `kind` = real, test or all | Default is real accounts; test means seed test or ops tester; rows show account kind and withdrawal; invalid values get 400 |

Source: [FEAT-23](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/functional/FEAT-23-operator-admin.md).

## 6. Non-Functional Requirements

| ID | Area | Requirement |
| --- | --- | --- |
| N-01 | Platform | Two mobile web apps (consumer and producer). Mobile first, still usable on desktop, opened from a link without installing anything |
| N-02 | Accessibility | Readable without reading glasses for users in their 40s-50s: tap targets at least 48px, body text at least 16px, inputs 16px, one primary action per screen. Since DEV-293 the screen spec uses body 16, secondary 14, meta 12, section titles 18 and tab-screen titles 22 |
| N-03 | Locale | Korean UI, dates and times in KST, prices in whole won |
| N-04 | Responsiveness | The legacy single-text AI product draft has a 20-second response budget. Asynchronous document analysis exposes persisted progress/partial/failure and manual recovery; its parser has a 120-second bound, not a 20-second end-to-end guarantee. If it fails or times out, the producer can keep editing by hand, and chat questions go to the producer |
| N-05 | Privacy | Collect only necessary account/consent and delivery information; exclude personal recipient/contact/address data from analytics events and AI context, with replay masking on relevant screens |
| N-06 | Security | Every role and ownership check happens on the server; hiding a button in the UI is never the only protection |
| N-07 | Reproducibility | Seeded local test accounts and fixed demo date; shared Mock flows run without providers. Real-API local flows use a disposable database and mock providers. Deployed Kakao login and farm transfers are separate environments, not simulated-payment evidence |
| N-08 | AI quality | At least 80% field-level accuracy when extracting a product draft, and no invented values for fields that are not in the source text |
| N-09 | Response latency | Browsing, checkout and payment requests answer within 1 second for 95% of requests. An AI chat answer, or the handoff to the producer, arrives within 20 seconds |
| N-10 | Scalability | Target: handle 100 concurrent users without errors; this is not yet a measured achievement. The I2 pilot is sized for about 1,000 consumers and 20 farms |
| N-11 | Availability | 99% monthly uptime once deployed for the I2 pilot |
| N-12 | Data integrity | Stock is never oversold: payment and stock change succeed or fail together, and a repeated request never charges twice |
| N-13 | Session security | HTTPS in deployment, login sessions expire after 7 days, and API keys and secrets live only in server environment variables |

**Delivered-order privacy (DEV-254, R-15, AC-14-2, AC-17-13).** All producer order responses, including the All list, replace the recipient name with the fixed `○○○`, return empty phone, postcode, street and unit fields, and return a null delivery note after delivery or purchase confirmation. A later refund does not restore these details. Paid orders before delivery retain the shipping details needed to fulfil them. Existing unpaid-order masking, the consumer's own order view, operator access and stored original data stay unchanged. Tracking-edit retries retain the original non-personal response fields (including the tracking number and version), but enforce current farm ownership and current delivery-data masking even for previously cached responses; this is the privacy exception to AC-17-9. The original I3-PRODORD-05 FAIL is preserved; a corrected build receives separate rerun evidence.

N-04, N-08, N-09, N-10 and N-11 express quality targets, not measured I2 achievements. Fixed development fixtures do not establish independent model accuracy, production p95 latency, load capacity or monthly uptime. These validations remain outstanding. N-02 remains the general accessibility target; the source-editor contract currently uses 44px editing controls, an explicit deviation to reconcile with the 48px target. N-13 describes app JWT sessions; the operator proxy uses a separate approximately 12-hour cookie. Personal-data retention policy remains open (Q-20).

**Legal pages (DEV-113, R-16).** Both apps show a footer with the business information (trade name, representative, business and mail-order registration numbers, address, contact, privacy officer, hosting provider) on the first screen, plus links to the Privacy Policy (`/privacy`) and Terms of Service (`/terms`). Both pages open without login and are also served as static HTML so they can be read without JavaScript. Right under the business information, the intermediary notice names the service in Korean and English ("팜클럽(farmclub)은 통신판매중개자이며 …"), both in the app and in the static no-JavaScript HTML, because the Kakao business channel review (channel name 팜클럽) looks for the service name next to the business information on the website (DEV-565). The same notice at the top of the Terms of Service is unchanged, since changing the terms needs seven days' notice. The consumer site's first screen, the welcome page that farmclub.kr opens, also carries this footer below its first screen (reached by scrolling, no tap needed) and shows 팜클럽 under the logo at the top; the browser tab title and share-preview site name start with "팜클럽(farmclub)". The Kakao review opens the website URL and looks for the channel name at the top and the business information on the same page (DEV-570). The browsing home header keeps only the wordmark: the reviewer opens the welcome screen, so the Korean name is not repeated there. The business values come from build-time variables and are never stored in the repository; until they are set, the footer only says "test service". Since the switch to a live service (2026-11-24, DEV-476) that fallback only shows in local and mock builds: a build on the EAS build server with any profile but `development` stops if any required value is empty (the mail-order number only warns until it is issued). The same switch removed the "test service, no real payment or delivery" bands from checkout and deposit instructions and the "test service" tails on the signup consent sheet and the consumer login bar. The privacy policy now says the apps keep the login token in the device keystore (iOS Keychain, Android Keystore), not only the browser's localStorage; that correction takes effect on 2026-12-01 and the consent version stays the same. The footer sits at the end of the scrolling content; on short screens (such as the Kakao login) it is pushed down to just above the bottom bar instead of floating mid-screen (DEV-116). The current retention periods follow how the service behaves today and still need legal review. PostHog (US) gets its own row in the overseas-transfer section (DEV-122): what is sent (device and browser details, IP address, page and click events, the masked web session replay, the internal member ID after login; never names, contacts, addresses or message text), when and how (over HTTPS while the official-domain web pages are in use), why, how long PostHog keeps it (under PostHog's retention settings, up to seven years for events and up to 30 days for replays), and how to refuse (no in-app switch yet; a tracker-blocking extension stops it without breaking the service). We now treat it as an outsourced processor disclosed in the policy (Personal Information Protection Act Art. 28-8(1)(3)(a)) rather than relying on "legitimate interest". That revision takes effect on 2026-11-13. The postcode search on the address screen (DEV-314) uses the Kakao (Daum) postcode service: the keyword typed there, along with connection details such as the IP address and browser, goes straight to Kakao, not through our server, and we neither receive nor store it; only the chosen postal code and address fill the form. Article 2 now says so; that addition alone takes effect on 2026-11-19 (seven days' notice) while the policy's effective date stays 2026-11-13, and the version does not change.

**Account withdrawal (DEV-94, AC-01-20).** Members can withdraw from My info (consumer) or Settings and the pending screen (producer) after a two-step confirmation. Personal data (name, nickname, phone, email, Kakao id, saved addresses, follows, likes, and the text and photos of their own chats and news replies) is deleted immediately; orders, deposits, refunds, order complaints and consent records are kept apart for the legal retention periods. Withdrawal is blocked while an order is awaiting deposit, reserved, being prepared or shipped. A producer's farm is hidden and its bank account removed. The note about kept records depends on the app: consumers are told farms will see them as "withdrawn member", producers are told their farm name stays on consumers' past orders (DEV-434, same sentence as the account deletion page). Signing in again with the same Kakao account starts a new account. Automatic deletion of the kept records after their retention period is a follow-up.

**Account deletion page (DEV-423, AC-01-36).** Google Play asks every app for an account deletion URL that opens without signing in. Each app now has one at `/account-deletion`, built as static HTML next to `/privacy` and `/terms`, so it works without JavaScript. The consumer and producer pages differ: each names its own store app ("farmclub" or "farmclub 농가") and the developer (the trade name from the build variables, or "farmclub operator" when it is not set), then lists the withdrawal steps with the real menu names (consumer: My info → Withdraw; producer: Settings → Account → Withdraw, or Withdraw at the bottom of the application screen while the application is pending or rejected), then Next and Confirm. A plain outlined "Log in" button sits under the steps; the consumer one goes to `/login?next=/me` so the member lands on My info right after login. People who cannot log in can ask by email and get an answer within 10 days (privacy policy Art. 8). The contact box follows the same rule as the privacy officer section (Art. 12): it shows whichever of the privacy officer, email and phone are set, and says so when none are. The page also shows what is deleted right away (the same lines as the in-app withdrawal sheet), which records are kept and for how long (the same rows as the privacy policy Art. 3 table, shared in code so the two cannot drift; a withdrawn consumer shows as "withdrawn member" to farms, while a withdrawn farm keeps its name on consumers' past orders), which open orders block withdrawal, and how to change some data without deleting the account. The privacy policy and terms text did not change; only the footer link row of the static pages gained "Account deletion". The policy still calls the producer menu "Environment settings" while the app says "Settings"; fixing that wording is a follow-up.

**Origin labeling notice (DEV-121).** Since 22 Oct 2026 an online marketplace operator must tell its sellers about the country-of-origin labeling rules (Act on Origin Labeling of Agricultural and Fishery Products, Art. 6(6); what to say is set by Enforcement Decree Art. 5-2, how to say it by Enforcement Rule Art. 4-2). farmclub uses method 1 of the rule: the notice is posted on the producer app's first screen and producers are asked to read it. A producer who has not read the current notice version sees "Please read the origin labeling notice" at the top of the dashboard to-do list; the notice screen (`/origin-notice`) explains what to label and how (domestic produce as "국산"/"국내산" or a province/city name), what is forbidden (false or confusing labels, removing labels, mixing origins) and the sanctions, in plain words, ending with the legal sources and a line saying it is a plain-language summary. Tapping "확인했어요" records the read time and notice version on the server (`notice_reads`, kept after withdrawal as evidence), and the dashboard then keeps a permanent "Origin labeling notice · read on <date>" row at the bottom. The product origin field shows a one-line format hint with a link to the notice, and the application's seller policy sheet has an origin labeling item. Terms Art. 14 now states that the company gives this notice (terms effective 13 Nov 2026); the consent version is unchanged because no consented item changed.

**Kakao phone (DEV-78, DEV-140, DEV-142).** Kakao login asks for the member number, account email and phone number. Kakao approved the phone consent item on 2026-11-17 and it is set as required in the console, so both apps now send `scope=account_email,phone_number` (consent item IDs joined with commas). The name was never applied for, so it stays out of the scope; asking for an item the app does not have makes Kakao login fail. Because it is the number registered with KakaoTalk, no verification code is sent. It is used for delivery contact, order and delivery inquiries, and the producer verification call, and only prefills the sign-up mobile number (SCR-06), the first checkout's contact (SCR-10) and the producer application (SCR-20), which users can edit. The name is not requested from Kakao; it is typed as the recipient at the first checkout, as on Karrot. The privacy policy (effective 2026-10-24) already lists the phone.

**Re-consent (DEV-113, AC-01-17/18).** The terms and privacy policy carry a version (2026-11-20 since DEV-363 added operator-made ID accounts (ID and encrypted password); 2026-10-29 after DEV-150 added the consumer farmclub support room as a purpose; 2026-10-24 after DEV-140 added the Kakao phone (DEV-142 keeps the name out of Kakao login); 2026-10-23 before). The server checks that each member agreed to the current version: consumers must agree to the terms, privacy and age-14 items before ordering, following, liking or chatting, and producers must agree to the terms and privacy items before any producer API (including the application). Members who agreed to an older version see a short "terms changed" screen (consumers) or the consent screen `/consent` (producers) and are blocked until they agree. Seeded test accounts are exempt. The version only moves when something members consented to changes; a wording-only revision, like the 2026-11-13 PostHog disclosure (DEV-122) or the 2026-11-19 postcode-search notice (DEV-314), changes the effective date (or, for the latter, the date of that addition) but keeps the version, so nobody is asked again. New Kakao users get no account until they agree (DEV-132, AC-01-19): the first Kakao login returns only a 30-minute signed sign-up token, and `POST /api/auth/kakao/signup` creates the account and the consent records together once the required items are agreed. Leaving the consent screen stores nothing.

## 7. User Interface Requirements

### 7.1 Navigation

| App | Tabs, left to right | Notes |
| --- | --- | --- |
| Consumer | Discover / My Orders / Chat / Me | Chat has two views: News Rooms and 1:1 |
| Producer | Dashboard / Products / Chat / Settings | Farm profile, share link and AI settings live under Settings; news is written inside the farm's own room |

- Farm pages, product pages and public rooms can be read without logging in. Reserve, Follow, Chat and Like ask the user to log in first and then return to where they were.
- Product filters: Selling / Under review / Draft / Paused / Ended. A pending capacity increase stays in the current group with a label.
- My Orders opens on Unconfirmed and keeps the selected tab after viewing an order.
- On desktop the content is centered at 480px wide.
- Tapping a bottom tab always opens that tab's first screen (Chat → chat list, My Orders → order list), never a sub-screen left over from another tab. The header Back goes to the previous screen in the app; when there is none (opened from a link or after a reload) it opens a fixed parent screen, so Back never does nothing. A 1:1 chat opened from a product, short farm info or an order goes back there; one opened from the chat list goes back to the list (DEV-224).
- On order details, order complete, order inquiry, 1:1 chats, product details and farm news rooms, the Android Back button goes where the header Back goes (order complete has no header Back and goes to the order list). When there is no previous screen ("View order details" on the order-complete screen, order complete right after payment, the product page reached by Back after payment, a screen reopened after logging in again, or a web link or reload) it opens that parent screen instead of closing the app: order list for order details and order complete, the order for an inquiry, the opening screen or the chat list for a 1:1 chat, the product's farm (or Home) for a product, and Home for a farm. When that parent is in another bottom tab, the screen being left is dropped from the tab history, for both the header Back and the Android Back, so Back from the parent does not bounce back to it (after payment: order complete → product → farm → Home; before, the header Back looped product ↔ farm on web and in the app). An open sheet, menu or keyboard closes first, and Back never shows the welcome or login screen (DEV-513, FEAT-10 AC-10-10). The deposit (pay) screen always sits above the tabs, so Android's default Back already returns to the previous screen. Other screens still use the Android default for now.
- A sheet button that leads to another screen (for example "To checkout", the login prompt's "Log in", "Enter a new address") closes the sheet at once, without the slide-down animation, so the sheet never stays on top of the new screen (DEV-225).
- App icons, favicons and the default link preview follow the brand refresh (DEV-358, from the DEV-311 board). Icons show the approved tangerine symbol at 86% of the height on cream (#FFF4E8) for the consumer app and olive (#56652A) for the producer app. The consumer link preview is one static 1200×630 card: cream background, the approved two-line logo, "Reserve from farms you like before harvest" and the small stair mark with "The earlier you reserve, the cheaper". It carries no counts or prices; per-product cards come later. The consumer page title and description use the same wording. All existing meta tags stay. Icons that get masked (the Android adaptive icon and the PWA maskable icon) use the same symbol at 59% of the height on the same app color, so the whole drawing stays inside the Android safe circle (66 of 108 dp). At 62% the lower right edge of the symbol went just past that circle. The Android background color in `app.json` and the producer manifest background (olive) match. The producer link preview and meta stay as they are for now and will get their own follow-up.

### 7.2 Main flow and failure branches

![Iteration 2 input and navigation wireframes](images/i2-ui-journeys.png)

Figure 1a. Current schematic wireframes and user-triggered transitions for consumer, producer and operator. Error/retry branches preserve input; a private save and explicit product apply are separate actions. This diagram is a specification view, not a claim that every drawn state passed testing.

The images in sections 7.2–7.5 are archived I1 evaluation captures, not current v6 acceptance references. Current screen behavior is specified in the tables below and [UI 1.6](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/conversation-ui-1.6.md). The editable source is [Figma v6](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G).

Current additions: AC-06-6 independent horizontal feeds; AC-07-6 same-option comparison and fixed purchase/tabs; AC-12-12 shelf defaults, draft retention and same-room replies; AC-14-4 fulfillment-only dashboard; AC-17-6 no automatic state transition (Start harvest lives on the sale-period card since DEV-231). Chat previews do not show AI/direct-response badges; private-thread AI controls remain.

Since DEV-361 the producer starts harvest from the Reserved tab of the orders screen: every reserved order is selected by default, "Start harvest · n" opens a confirmation sheet listing the orders and what the consumer sees ("harvesting and packing", still cancellable before shipment), then moves the selected orders to PREPARING. A product has one delivery window, so harvest is no longer split by sale period (DEV-231's period-card action was removed). The dashboard to-do "reservations to harvest" counts every reserved order (the same number as the Reserved tab button) and opens the Reserved tab. The approved AI farm-story sample is used only by the matching Mock seed product, never as fabricated live product content.


![Consumer and producer journey](images/i1-user-flow.png)

Figure 1b (historical I1). The earlier simulated-payment and harvest UI is superseded by the I2 deposit flow, current screen tables and Figure 1a. Initial sale still requires operator supply approval; editing an already selling page uses explicit apply and current version checks.

### 7.3 Consumer app screens

![Consumer discovery, product and checkout](images/i1-consumer-screens.png)

Figure 2. Discover (SCR-01), product detail (SCR-04) and checkout (SCR-10). The user picks a product, option and quantity, enters a recipient and agrees to four terms.

Key consumer screens:

| SCR-01 Discover | SCR-04 Product detail | SCR-10 Checkout | SCR-16 1:1 chat |
| --- | --- | --- | --- |
| <img src="images/i1-ui-scr-01.png" width="180" alt="SCR-01 Discover"> | <img src="images/i1-ui-scr-04.png" width="180" alt="SCR-04 Product detail"> | <img src="images/i1-ui-scr-10.png" width="180" alt="SCR-10 Checkout"> | <img src="images/i1-ui-scr-16.png" width="180" alt="SCR-16 1:1 chat"> |

| SCR-03 Farm page | SCR-12 Order complete | SCR-13 My Orders | SCR-14 Order detail |
| --- | --- | --- | --- |
| <img src="images/i1-ui-scr-03.png" width="180" alt="SCR-03 Farm page"> | <img src="images/i1-ui-scr-12.png" width="180" alt="SCR-12 Order complete"> | <img src="images/i1-ui-scr-13.png" width="180" alt="SCR-13 My Orders"> | <img src="images/i1-ui-scr-14.png" width="180" alt="SCR-14 Order detail"> |

| Screen | What it does | Input and actions | Goes to | Failure / not allowed |
| --- | --- | --- | --- | --- |
| **SCR-01 Discover** | First screen under the logo header: "Farm news" (horizontal photo cards, "All" link), then "Browse farms" (a horizontal row of round farm photos with the farm name and "N fans", "All" link to SCR-02, hidden when there are no farms; DEV-532), then "In season" with a one-time stage-price note and a two-column product grid (DEV-293); cards show the current price ("~" for several options) with the final-period price struck through when valid, then "This price D-n" and "n reserved" (DEV-348); sold-out products stay after the reservable ones with a "Sold out" overlay on the photo (DEV-327). No page title or subtitle | Search, open a news card, farm or product | News → direct room; Browse farms → farm info; product → SCR-04 | Each section has its own empty/error state; no seasonal hero |
| **SCR-02 Farm list** | Approved farms, closing soonest first, with search. A farm with nothing reservable shows its sold-out product as the highlight with the sold-out name instead of price and D-day and a "Sold out" overlay on the photo, listed after farms with reservable products (DEV-327) | Type a search term; scroll for more | Farm card → SCR-03 | No results: "We couldn't find that farm" and a link back to all farms. Search fails with farms already listed: an error box under the search field with Retry, the remaining list labelled "Previous list"; Retry reloads that search from the start without duplicates |
| **SCR-03 Farm page** | Direct farm news room with profile and adjacent Follow button | Fold/unfold the product shelf, send a same-room reply, open short farm info | Product → SCR-04; profile → short info | Header shows "N fans" (consumer wording since DEV-348; the Follow button keeps its name) and a small Following chip; the shelf starts as one collapsed line "N on sale · cheapest item price~" (DEV-295, was expanded for consumers); for consumers the right end of that line is a white "See products ⌄" pill that turns into "Fold ⌃" when open, so the line reads as the way to the products (DEV-519; producers and farms with no products keep the plain arrow); public/follower access unchanged; no reply-privacy hint. A farm that does not exist or was suspended shows "We can't find this farm" with Browse farms (→ SCR-02) and only a Back button in the header (DEV-224) |
| **SCR-04 Product detail** | Photo (300 high, swipe when there are several; a default photo, the grayscale logo on a grey background, when there is none or it fails to load, DEV-322) with Back and Share on top, seller row (avatar, farm, region · N fans), title, the origin line right under the title at the title's size and color (both 22; Country of Origin Labeling Act enforcement rule, Annex 3; hidden if empty; product cards are out of scope for now, DEV-258), delivery row with shipping and "this price until Oct 12", option rows each with its own boxes left and a right-aligned price with one line above it, "Reserve-now price" plus the struck-through final-period price when valid (boxes are never summed across options because options share stock, DEV-293), a price stair and three things to know (DEV-348, AC-07-9/10), a one-line cancellation policy that expands, full-ratio story image/blocks, quality and disclosures | Reserve opens option sheet; Chat; Share; farm link | Checkout → SCR-10; farm → direct room | The tab bar is hidden and only the Chat/Reserve bar stays fixed (DEV-293); per-period prices appear only in the price stair (PM decision 2026-11-17, DEV-348; no savings or difference wording); comparison is the same option’s final-period price, struck through, only when higher and available (kept as an anchor after the 11/16 removal was reversed on 11/17) |
| **SCR-05 Login** | Sign in with Kakao (returns through `/auth/kakao`); release real-API apps never fetch or show seed accounts, including when Kakao is off or its config fails (DEV-367, AC-01-34). Development builds show them only with Kakao off/unavailable; explicit app Mock mode keeps them beside Kakao. Retired evaluator links/storage/build flags have no effect. Operator-created ID/password login stays available (DEV-363); with Kakao on it is folded behind an "아이디로 로그인" link above the footer and `/login?id=1` opens it unfolded (DEV-378, AC-01-35). The title sits left of the approved combined logo (150 wide, like the producer login) and reads "Log in and continue your reservation" when the reserve sheet opened it (DEV-356). The Kakao button sits right below the description in the body; with Kakao only there is no fixed bottom bar, and the consent note joins the line under the button (DEV-283) | Tap Kakao or an account; close | Back to the screen and action that asked for login; first sign-up goes through SCR-06. The Kakao return screen shows only a spinner and one line; a reload while signed in goes home without an error | Producer accounts are not listed. Development/Mock seed login off: "You can't log in right now". Release apps show no seed chooser, seed error or seed bottom bar; ID/password remains available even on a Kakao-config error (DEV-367). No server reply within 15 s: "Login is taking too long". Closing does nothing |
| **SCR-06 Sign-up** | First Kakao sign-up only, one screen: nickname, mobile number, consents (terms, privacy, age 14+ required; farm news alerts optional). Name and address are asked at the first checkout instead, like Karrot (DEV-142) | Fill in, agree, Start | Back to the screen and action that asked for login | Start stays off until required fields and consents are valid. Closing keeps the account and asks again at the next login gate. Kakao values are prefilled; only missing ones are typed |
| **SCR-10 Checkout** | Option, quantity, recipient, address, delivery note (pick from a list or type your own), deposit amount ("Product", "Shipping" shown as 0 won when free, "Total to deposit"), five consents shown as titles with "View" (incl. consent to share delivery details with the farm), one-line intermediary notice; the button reads "29,000원 예약하기" with one line above it saying it reveals the farm's account and the 24-hour deposit window (DEV-356). "Change" links and the total use the text color, so the bottom button is the only accent (DEV-356). Coming back from SCR-11 shows the reservation already made (AC-08-10) | Change option, pick another saved address or enter a new one, check consents, Reserve | Address → address screen ("우편번호 찾기" opens the Kakao postcode search, as a layer on the web and a full-screen WebView in the native apps, fills the postal code and road address, then moves to the detail field; typing by hand still works, DEV-314); Reserve → SCR-11 | Reserve is disabled until an address exists and all five consents are checked. Unfinished sign-up → SCR-06. With 50 saved addresses a new one is used for this order only. Price or stock changed meanwhile: screen refreshes with the latest values and keeps the input. The farm has no bank account: 409 explained on the checkout |
| **SCR-11 Deposit instructions** | The amount once, large, with Copy (DEV-356); rows in the existing list style: bank and account number (copy), account holder, depositor name = short deposit code such as `김민지76` (copy, DEV-342), 24-hour deadline (account number and depositor name in bold); a box asking to change the recipient's statement text to that depositor name (AC-09-11), which stands in for the one-line hint the same rows show on SCR-12 and SCR-14; seller information; "farmclub is a marketplace intermediary" notice; one factual line that buyers may use their own bank's escrow transfer (no recommendation) | "I made the deposit" (hint only), "I'll deposit later" | Both → SCR-12, closing the checkout and deposit screens so Back from SCR-12 never reopens the finished checkout (DEV-222) | Unreported deadline passed: return to current checkout/stock. Reported transfers remain pending operator/farm reconciliation. Lost response on the deposit request: retried with the same key without taking stock twice |
| **SCR-12 Order received** | While unconfirmed: "Awaiting deposit" ("Checking your deposit" once the buyer has said they paid, DEV-207) with the deposit rows, then order number, product and address (the total is not repeated; the depositor name is no longer the order number, DEV-342). After confirmation: "Reserved" with order number, product, total and address; following | Copy account number or depositor name, Follow, View order details (DEV-293), My Orders, Home | SCR-14, SCR-13, SCR-01 | No news-room entry button; failed load offers retry |
| **SCR-13 My Orders** | Orders grouped into Confirmed / Unconfirmed / Canceled-Refunded with counts (32px chips, no subtitle; each card is four lines with the delivery window and deposit/refund event on one line, DEV-293). Each card reads "status · next step", e.g. "Awaiting deposit · please transfer", "Checking your deposit · the farm is checking", "Refund pending · the farm will send it" (DEV-207), and ends with "order number · ordered on" so repeated orders can be told apart; cards waiting for a deposit also show the delivery window (DEV-226) | Switch tabs, tap an order | Order → SCR-14 | No orders: "You haven't reserved anything yet" and Home. Empty tab: "No {tab} orders" |
| **SCR-14 Order detail** | Header "Order details"; right under the status title and its sentence, a product summary card (photo, product name, "option × quantity · total", farm name; tapping it opens the product, DEV-520), replacing the product row that used to sit lower down; the product-issue inquiry button sits under that card; no bottom bar without a button (DEV-293). Status steps, delivery window, tracking, available actions; while awaiting a deposit: the account card, deadline and "I made the deposit"; after "I made the deposit" the title is "Checking your deposit", the deadline and Cancel disappear, the time of the notice and "Ask the farm" appear (DEV-207); refunded: "Refund pending" (the farm sends it back within 3 business days), "Refund delayed" if the farm has not approved it, and "Refund complete" only after the farm records the transfer (DEV-207); expired: "canceled because the deposit deadline passed"; reported but still unconfirmed at the deadline: the title stays "Checking your deposit" and the body says farmclub is contacting the farm and the order will not be canceled (DEV-233) | Cancel (confirm sheet; no refund before the deposit), Confirm receipt, accept the new window or take a refund (a confirm sheet comes first, DEV-291), copy or track the number, report a problem | Report a problem → SCR-32 | No Cancel after shipping. Someone else's order → SCR-13. Status already changed: refreshes to the latest state |
| **SCR-15 / SCR-18 Chat** | News Rooms (farms you follow) and 1:1 chats in one tab, switched by underline tabs; the 1:1 tab shows the unread total and photo-only messages preview as a photo icon with "Photo" (DEV-295). The 1:1 list also has the consumer's own "farmclub" support room (DEV-150): created at sign-up with a welcome message, sorted by recent activity, answered by the farmclub team from the admin Inbox (no AI, text only, contact details masked) | Switch views, open a room or chat | Room → news room; chat → SCR-16 | No chats: "Ask a farm anything" with a link to farms. Other buyers' replies never appear |
| **SCR-16 1:1 chat** | Private questions to one farm; labeled AI answers (each answer that was not forwarded has an "Ask the farm to check" text button, AC-13-5) or "Sent to the farm". After the request the answer gets a red border and a "농가에 확인 요청함" flag; once the farm responds it shows "the farm confirmed the answer", or the answer is struck through with "the farm corrected this" and the farm's reply quotes it (DEV-296). Messages are grouped under a centered date pill in Korean time ("10월 7일 수요일", same as News Rooms). Bubble-chat layout (DEV-295): one gray system line at the top instead of the notice band, consecutive bubbles from the same sender in the same minute are grouped (avatar and real name once, time beside the last), AI answers have a thin gray border and an "AI 안내" label with the answer-check request as a text button below, "읽음" beside my last read bubble, a 40/40/40 composer, Copy in the long-press menu (also in rooms without replies) and tap-to-zoom photos. Tapping a farm or AI bubble shows a "답장 \| 복사" bar; on desktop, hovering shows a reply icon (DEV-568, AC-12-26) | Type up to 1,000 characters, attach up to 3 photos, Send | Farm header → SCR-03 | General explicit entry starts the thread and follows the eligible farm; a valid paid-order start records context without following. Inaccessible farms/roles are refused. After unfollowing, valid linked paid-order or formal-inquiry context preserves access, with an explicit eligible order required for sending. Return within the same session restores authorized history and the reading position; new history messages do not force latest scrolling. Send fails: text and photos are kept for the same context’s retry. AI fails or times out: question goes to the producer |
| **SCR-17 Me** | Nickname only (no real name, phone, email or address on this first screen; they appear only in the edit-profile and address screens, DEV-316), followed farms, edit profile, address book (up to 50, edit and delete), "Start as a farm", log out | Tap a farm, edit profile, manage addresses, log out | Farm → SCR-03; profile → `/me/profile`; addresses → address book; log out → SCR-01; screens left in the stack no longer turn into a login, so logging in again never reopens an earlier checkout (DEV-222) | Without a nickname the header says "Set your nickname" (a Kakao account without one has not finished signing up, so "Finish signing up" below asks for it; test accounts show "No nickname") instead of the real name. The address row shows "N saved addresses", not the address. Unfinished sign-up shows "Finish signing up" (title only). Starting a farm explains in one sentence that the producer app needs its own account. "Reset demo data" is a list row shown only in Mock mode (DEV-293). 50 addresses: adding is off until one is deleted |
| **SCR-32 Order problem** | Report damage, quality, taste or other with up to 3 private photos | Pick a type, describe it, attach photos, Send | Success → SCR-16 with the order attached | Not your order or not paid: cannot be sent. Upload or send fails: input is kept, and a retry never files it twice |

### 7.4 Producer app screens

![Producer dashboard, sales and room](images/i1-producer-screens.png)

Figure 3. Dashboard (SCR-22), sales settings and the farm's own news room. The producer checks demand, manages supply and prices, and posts updates from the room.

Key producer screens:

**Help guide (DEV-109).** All four tab screens (SCR-22, 23, 28, 33) have a "Guide" button (question-mark icon and the word on one line, read aloud as "Help", 48 touch area) at the top right (DEV-294). Tapping it returns to the dashboard and starts a 13-step hands-on spotlight tour.
- **Display:** The screen is dimmed except for the element being explained, which is outlined. A card and an arrow point to that element.
- **Steps:** In "tap" steps the producer must tap the highlighted element and the real screen changes; taps on the dimmed area are blocked. "Explain" steps use Next.
- **Flow:** Welcome → Products tab → New product button (explained only: it opens the sales-page builder, where the AI reads text, photos and PDFs in Source materials to fill product details and draft the sales page, while product photos go in their own box) → Chat tab → News Room → 1:1 Chat → farmclub support room → how to ask (explained) → back → Settings tab → AI reply settings (repeated questions are answered by the AI, judgment calls are passed on) → auto-reply on/off (saved only with Save) → the Help button ("tap [?] to see it again; ask anything else in the farmclub room", with the real Help icon in the text). Each card body is one or two short sentences (DEV-294) with "please ask in the farmclub chat room" (DEV-111). The copy is friendly and gives concrete examples of what the AI does.
- **Exceptions:** With no 1:1 chats the conversation steps are skipped. If a target cannot be found for 3 seconds the card is centred with Next. X or Esc ends the tour at any time.
- **Start:** Only the Guide button starts it. It no longer starts by itself on the first dashboard visit (DEV-294).
- **Server state:** The tour never presses a server-changing button. New product is only explained because opening it creates a draft product on a real server (SCR-24).
- **Native app (DEV-206):** The app cannot measure target positions, so each step is a centred card with its description and Next, without the cut-out or arrow (tap steps also use Next). The card is drawn over the screen inside the status and navigation bars, and X ends the tour. The web behaves as above.

| SCR-22 Dashboard | SCR-24 AI product draft | SCR-25 Product edit | SCR-29 Shipping |
| --- | --- | --- | --- |
| <img src="images/i1-ui-p-scr-22.png" width="180" alt="SCR-22 Dashboard"> | <img src="images/i1-ui-p-scr-24.png" width="180" alt="SCR-24 AI product draft"> | <img src="images/i1-ui-p-scr-25.png" width="180" alt="SCR-25 Product edit"> | <img src="images/i1-ui-p-scr-29.png" width="180" alt="SCR-29 Shipping"> |

| SCR-21 Pending approval | SCR-26 Periods and prices | SCR-28 Chat | SCR-31 AI settings |
| --- | --- | --- | --- |
| <img src="images/i1-ui-p-scr-21.png" width="180" alt="SCR-21 Pending approval"> | <img src="images/i1-ui-p-scr-26.png" width="180" alt="SCR-26 Periods and prices"> | <img src="images/i1-ui-p-scr-28.png" width="180" alt="SCR-28 Chat"> | <img src="images/i1-ui-p-scr-31.png" width="180" alt="SCR-31 AI settings"> |

| Screen | What it does | Input and actions | Goes to | Failure / not allowed |
| --- | --- | --- | --- | --- |
| **SCR-19 Login** | Start with Kakao (returns through `/auth/kakao`); release real-API apps never fetch or show seed accounts, regardless of Kakao config (DEV-367, AC-01-34). Development builds retain seeds with Kakao off/unavailable; explicit app Mock mode keeps both. ID/password login remains available (folded behind the same "아이디로 로그인" link when Kakao is on, DEV-378) and retired evaluator links/storage/build flags have no effect. The Kakao button sits right below the description in the body, as in the consumer app; with Kakao only there is no fixed bottom bar and the footer sits at the bottom (DEV-283) | Tap Kakao, or an account and Start | No farm → SCR-20; under review or rejected → SCR-21; approved → SCR-22; suspended → suspension notice (reason box, "Contact the farmclub team" main button to `/support`, log out; DEV-209). The Kakao return screen shows only a spinner and one line, sends the producer straight to that screen, and a reload while signed in goes there too | Consumer accounts are not listed. Development/Mock seed login off: "You can't log in right now". Release apps show no seed chooser, seed error or seed bottom bar; ID/password remains available even on a Kakao-config error (DEV-367). No server reply within 15 s: "Login is taking too long" and Log in again |
| **SCR-20 Application** | Farm details for joining; creates the producer account | Owner name, farm name, region, main crops, mobile number, policy consent; Apply | SCR-21 | Field errors keep the input. Already applied → SCR-21. Reapplying after rejection fills in the previous values. On a first application the mobile number starts with the phone Kakao shared, and an edited value is kept (DEV-78) |
| **SCR-21 Pending approval** | Application status, refreshed every time the screen opens | View application, pull to refresh, log out, reapply if rejected (main button) or contact the farmclub team (text button, opens `/support`, DEV-209) | Approved → SCR-22 automatically; reapply → SCR-20 | Before approval, every other producer screen redirects here |
| **SCR-22 Dashboard** | One-line header with the existing icon logo and the title "Dashboard", then farm name and date (DEV-294). For approved farms, a thin light-orange bar pinned under the header reads "Share our farm with buyers" with a "farmclub.kr" button; tapping the bar copies the farm's share link, the same one Settings copies. It does not open the page and has no close button, so the link can't be lost by dismissing it (DEV-331, replacing the dismissible DEV-326 card). To-do list of 56px one-line rows with an accent count or a "Required" tag (read the origin labeling notice (DEV-121), register a bank account, deposits to confirm, reservations to harvest (every reserved order, opens the Reserved tab, DEV-361), refunds to send, AI answer check requests from `aiCheckRequests` (DEV-296, opens only those chats), unanswered questions from `openQuestions`), one grey card with four counts in a row (all/reserved/preparing/shipped, preparing in accent), the representative product with total reserved+shipped kg against its sales limit as small secondary text and one row per weight option ("5kg  32,000 won   24 boxes reserved": the current period's box price, then reserved+shipped boxes over all periods; before DEV-487 also "/ boxes for sale" and per-option bars) followed by a single kg bar of reserved+shipped against the sales limit (DEV-300; since DEV-487 the same bar with or without options), and a permanent origin notice row at the bottom once read. No card hints or duplicate order/shipping buttons | Open a to-do, a count, "Shipping ›" or "Products ›" | SCR-29 filtered list, bank account screen, SCR-26, 1:1 chat list, sales settings | All cursor pages contribute to order counts (orders awaiting a deposit included); no chat tasks or news-writing entry |
| **SCR-23 Products** | Products grouped by status with reservation counts, one row per weight option ("5kg  32,000 won   24 boxes reserved" from the list API's `options`; before DEV-487 "/ 72 boxes"; the second card button is "Sales management" for on-sale and pending products since DEV-487, no per-card detail request, DEV-300) and "Total {kg} · reserved+shipped {kg}" as small grey secondary text (before DEV-487 approved/available kg), a pending-increase chip or a red "Increase rejected: {reason}"; drafts show when they were last saved (DEV-226) | Filter, tap a product, "+ New product"; per card "Edit product" (same label in every state) and a second button: "Sell and price" (SCR-24b) for pre-sale products (draft or rejected with no approved supply), otherwise "Supply and sales settings" (DEV-361 PR C; replaces "Edit sales page", "Sales settings" and "Periods and prices"). On-sale and pending products with private edits not applied yet show a small grey "Unapplied edits" chip next to the status (list API `hasUnappliedChanges`, PM 11/18) | Card or "Edit product" → Edit product (`/products/:id/detail`); new → SCR-24 | No products: "Add your first product" |
| **SCR-24 Product source workspace** | When analysis is enabled: basic variety/size/expected Brix, source attachments and a separate original-photo box (tiles show a blank surface while the thumbnail loads, then the thumbnail, a load-failure line, or just the kind and page count such as "PDF · 3쪽" when there is no thumbnail yet; no "coming soon" text, DEV-477); analyse and directly edit the page. Disabled flag: legacy text/manual editor | Save basic facts, add/edit text/TXT/image/PDF, describe/select photos, Analyse, edit modules, hide sections/items, choose representative photo, Save privately, Apply explicitly | Fill the buyer-shaped page → "Next: sell and price" applies the detail and opens SCR-24b. Existing products open this screen through Edit product (row below, DEV-346, DEV-361 PR C). The old two-tab workspace is gone: a workspace not tied to one product shows a notice pointing back to the product list | Upload waits for pending basic-info save; show partial/failed work and explicit retry, preserve direct input/files, reject stale versions; no representative photo blocks new analysis/apply but not private editing. Legacy AI failure retains text and manual editing |
| **SCR-24b Sell and price (new products, DEV-184)** | Pre-sale products show the step indicator "① Sales page ② Sell and price" and a rejected product shows its rejection reason at the top (DEV-361 PR C). Weight options (3/5/10 kg plus "Enter directly": a kg field, 0.1–100 kg with one decimal, duplicates rejected on "Add", PM 11/18), delivery window, refund date, period prices (one period by default, add early-bird periods), shipping fees, total supply and per-order limit on one screen. The sales-terms fields are the same component as Edit product's sales-terms sheet; total supply and per-order limit exist only here. On-sale and pending products see the fields locked and "edit these in Edit product" | Save, Preview (buyer page without edit boxes), Request to start selling | Request → operator approval → published. This is the only place for a pre-sale product's first sale request (DEV-361) | Later periods must cost more and end before delivery; separate shipping needs an amount; missing bank account shows a link to register it and keeps input. Required product info this screen has no field for (name, variety, origin, storage) is listed in a notice with "Fill in on the sales page" (back to Edit product when it came from there, otherwise opens it; before PR C "Fill in product edit" → SCR-25); the product is re-read on return. If another screen changed this screen's own fields, untouched input is refilled; edited input is kept and saving stops with a version conflict plus "Reload latest values", so those changes are never silently overwritten (DEV-361) |
| **Edit product** (`/products/:id/detail`, DEV-346, DEV-361 PR C, DEV-543) | One screen (the SCR-24 composer) for the whole product: sales page, name, origin, storage, variety, Brix, cover and, for on-sale and pending products, the sales terms. Replaces product edit (SCR-25), periods and prices (SCR-26) and the legacy sales-page editor (PM 11/17). Since DEV-543 (PM 12/2) every product opens in the same combined review screen as the setup flow ("Check page"), including hand-typed and older products without setup answers; a pre-sale one is sent to "Materials and sale settings" to fill its sale settings. "Open product only" was removed (errors show only "Open again"). The screens below now apply only to mock and servers with source analysis off (local and CI) | Pre-sale (draft, rejected): step indicator "① Sales page ② Sell and price", Save draft saves straight to the product, "Next: sell and price". On sale or pending: every field is editable, grade (top/high/standard) and extra photos after the cover can be edited too, up to 10 photos including the cover (restored from the old product edit; the limit went from 5 to 10 on 11/18 and the server rejects more, including an apply whose new cover would push the product past 10; the one-line description field is not, the sales-page detail covers it), "● Edited" under changed fields and the count on "Apply to product (N)" (no top banner, PM 11/18); leaving with unapplied or unsaved edits asks first ("There are edits not applied yet" / "Changes reach buyers only after 'Apply to product'."): "Apply to product" / "Save draft and leave" (or "Apply later" when everything is already saved) / "Keep editing"; "Edit sales terms" opens a sheet (weight options, delivery window, refund date, periods/prices (per-period box counts are no longer asked since DEV-487) with reserved periods cannot be deleted but their dates can change since DEV-489, shipping) whose "Add edits" only keeps them on screen; Save draft stores a private product draft; "Apply to product (N)" opens a confirmation sheet with a before/after table per group (one row per changed item, e.g. "Period 1 · 5kg price \| 29,000 \| 27,000", computed in the app; the server summary only as a fallback) grouped as visible now ("visible once approved" for pending), new orders only (paid orders keep their price) and reservation consent (delivery window, with a required check), plus "logged for the operator" for pending products, then applies everything at once | Stays on the screen after apply; pre-sale → SCR-24b; `?terms=1` opens with the sales-terms sheet open (pre-sale → SCR-24b) | Closed products are read-only. 409 page or photo changed → "Reopen"; a field changed elsewhere → notice with "Apply my edit" / "Discard my edits"; a changed number of people to ask → the sheet shows the new count. Required fields never disable the buttons: pressing shows the error and highlights the first missing field (PM 11/18). Mock or source analysis off: a product-only composer without AI; the detail is read-only with "Edit detail" → `/products/:id/story` (saves straight to the product); without the draft API, apply calls the old product PATCH / periods PUT directly and Save draft is hidden. An unapplied revision from the old sales-page editor offers "Discard that edit and open" / "Open product only" |
| **SCR-25 Product edit (removed, DEV-361 PR C)** | `/products/:id/edit` only redirects to Edit product, kept a few weeks for old links | — | Edit product | — |
| **Sales management sheet** (product card, DEV-487; replaces sales settings `/products/:id/sales`, which now opens the product list) | On-sale products: product box with name and status, small red "Pause sales" (or "Resume sales") at the top right, then two columns "Total / {kg} [Change]" and "Reserved+shipped / {kg}", and a pending chip with "Withdraw" inside. Pending first request: the chip with "Withdraw" only | Change: up to the approved supply applies at once, above it requests operator approval (approval raises the sales limit too); never below reserved+shipped. Pause asks once more and says it can be resumed; resume is immediate. Withdraw asks once more | Opened from the product card ("Sales management"); the dashboard product row opens Edit product | Errors appear inside the sheet; success is a toast |
| **SCR-26 Periods, prices and supply (removed, DEV-361 PR C)** | `/products/:id/stages` only redirects to `/products/:id/detail?terms=1` (Edit product with the sales-terms sheet open; pre-sale products go on to SCR-24b) | — | Edit product | The period rules (earlier price lower, no overlap, reserved periods cannot be deleted; since DEV-489 their dates can change) now apply in the sales-terms sheet and on apply. The post-save "Raise sales limit" prompt (DEV-345) went with the screen |
| **SCR-28 Chat** | News Room / 1:1 Chat only; own room opens immediately by default. The 1:1 list also shows a "farmclub" support room with the logo, sorted by recent activity like other chats (DEV-111): the producer asks the farmclub team there and the team replies from the admin Inbox; no AI answers in that room and consumers never see it. Open AI answer check requests show a red top band "N AI answers to check · Show first" (filters to those chats) and an "AI answer check" row tag; in the thread a confirm card sits under the flagged answer (DEV-296) | Send (a confirm sheet shows the follower count and a preview first; "Not now" keeps the text), attach from the "Photo·Video" chip, fold product shelf, delete own news from the long-press menu (text news can also be deleted and rewritten), switch to private chat list (DEV-210) | Private thread or attachment composer | Underline tabs "My news room / 1:1 Chat N"; the shelf is one collapsed line "N on sale · N followers"; each own post has a single right-aligned "읽음 N · ♥ N · 답장 N ›" line (DEV-295, DEV-297); "답장 N ›" opens the fan reply sheet; broadcast notice is the first scrolling system message; composer is fixed above four tabs |
| **SCR-27 Post news** | Text with up to 5 photos (10MB each) or 1 video (60s, 100MB); public or followers only | Write, attach, choose visibility, Post | Back to the farm's own room | Wrong format or size: reason per file. Attachment fails: the text is kept |
| **SCR-29 Orders and shipping** | Underlined, horizontally scrolling tabs with counts (all/awaiting deposit/reserved/preparing/shipped/refunded) and a one-line hint per tab (DEV-294). Rows show the buyer name with the order number on the right, then "product option × quantity" with the amount on the right (an option list at the end of the product name is dropped when it repeats the option), then a one-line address; sheets keep "name · product option × quantity" (DEV-226). Rows awaiting a deposit show "depositor name `김민지76`" with a small "Chat" (채팅하기) button that opens the buyer chat with a prefilled check message (DEV-342); the approval sheet shows the depositor name first and the order number last. The All tab puts a status chip before the name and dims cancelled rows; confirm deposits; mark refunds as sent; ship existing preparing orders | Approve / Decline on deposit and refund rows (deposit approval opens a sheet: Close / Confirm deposit); on Preparing: "Select all", a centred checkbox per row, a 32px "Enter invoice" button (filled rows show carrier and number with "Edit"), then "N selected · Ship" → confirm sheet (Close / Ship N); on Reserved: the same selection with every row selected by default, then "Start harvest · N" → confirm sheet (No / Start harvest · N) → toast with the moved count (DEV-361); decline reasons are a vertical radio list | Back to the list | Rows awaiting a deposit hide the delivery address. The Reserved tab has "Select all" (on by default), a checkbox per row and a bottom "Start harvest · n" button with a confirm sheet (DEV-361), with no per-row status button; no automatic RESERVED → PREPARING; stale states refresh after conflict Since DEV-466 each order is a card (name, order number and time, status chip; product photo, option × quantity, amount; task strip; action row) with a search box, a status-chip sheet that offers only the next server actions plus undo, and a header Undo list (DEV-455, see [Producer Order Undo](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Producer-Order-Undo)). |
| **SCR-33 Settings** | Farm summary (photo, farm name, region, followers only; no owner name, contact or bank account), profile and share link, AI settings, change password for ID accounts (no ID subtitle), view the farm in the consumer app above log out (hidden when the farm has no share link, e.g. not approved or hidden as a test/review farm, DEV-477) | Tap an item | SCR-30, SCR-31, the farm’s public SCR-03 page in the current environment, SCR-19 | Retry if loading fails |
| **SCR-30 Farm profile and link** | Edit name, region, introduction and the deposit bank account (bank, account number, holder; the account row shows only "{bank} account registered", the number and holder appear only on `/farm/account`, DEV-316); copy or share the farm link | Copy, Share, edit one field, change photo, register the account, edit the farm detail page | Field → single-field edit screen; account → bank account screen (`/farm/account`); detail → farm detail editor (`/farm/detail`: draft from notes and photos, edit blocks, save; DEV-233) | Name and region cannot be empty. The link is hidden until the farm is approved. Without a bank account the first capacity approval request is rejected (`NO_FARM_ACCOUNT`) |
| **SCR-31 AI settings** | AI on/off, answering guidelines, FAQs, extra handoff topics, preview | Edit, Save, Preview | Back to SCR-33 | Unsaved changes are marked and confirmed before leaving. On `STALE_VERSION`, fetch the latest version while keeping producer edits so they can save again |

### 7.5 Failure screens

![Failure and recovery frames](images/i1-error-screens.png)

Figure 4. Missing consent, changed reservation terms and a rejected application. The app blocks the next step, asks the user to confirm the new terms, and lets a rejected farm apply again.

More failure states:

| Sold out (SCR-04) | Missing consent (SCR-10) | Payment failed (SCR-11) | AI draft failed (SCR-24) |
| --- | --- | --- | --- |
| <img src="images/i1-ui-s-04-soldout.png" width="180" alt="Sold out (SCR-04)"> | <img src="images/i1-ui-s-10-noconsent.png" width="180" alt="Missing consent (SCR-10)"> | <img src="images/i1-ui-s-11-fail.png" width="180" alt="Payment failed (SCR-11)"> | <img src="images/i1-ui-s-24-fail.png" width="180" alt="AI draft failed (SCR-24)"> |

Rules that apply on every screen:
- Buttons lock while a request is being processed, and an order or payment is never processed twice even if the user taps again or the connection drops.
- When a save fails (network, validation or conflict), what the user typed and the photos they picked are kept, including after a detour to login.
- If the user is not allowed to see a screen, it shows "You can't view this screen" with a link to the first screen.
- If a screen crashes while drawing, the app shows "We couldn't open this screen" instead of a blank page, says saved data is kept, and offers Retry (redraws the same screen), Home and a link to the farmclub support chat. Inside a tab only that screen is replaced and the tab bar stays; error names and stack traces are never shown. This covers errors thrown while drawing a screen or in its effects; errors inside button handlers or asynchronous callbacks are not caught (DEV-473).
- When the consumer app is reopened while signed in, the screen is usable right away while the saved sign-in is being checked, and anything tapped in that moment (opening the option sheet, moving to another screen) stays after the check finishes. Open screens inside the tabs are reset only when the account changes (sign-in, sign-out, a new token, or a 401 while in use). When the producer app is reopened, it shows the tabs right away from the last confirmed account stored on the device (only for an approved farm with no password change or consent step pending; contact details are not stored) and checks the sign-in in the background. If the check returns 401 it signs out to the login screen, and if the approval or consent state changed it moves to that screen once the answer arrives. Without a stored account (first launch, after sign-out or a failed check) it keeps a loading indicator in place of the tabs until the check finishes (DEV-481, DEV-578). The producer home reads each of its data sources once when opened, refreshes when you come back to it, and refreshes the order list every 8 seconds while visible.
- Network errors show "Your connection is unstable" with Retry. Success messages appear as a short toast.

### 7.6 Operator screens (I2)

| Screen / input | Successful transition | Failure / restriction |
| --- | --- | --- |
| `/login`: shared operator password | Session → producer approvals | Invalid/expired session returns to login; token never enters browser storage |
| `/producers`: pending farm, review, approve/reject confirmation | Decision refreshes status; approval provisions support room | Role/session failure blocks action; failed response remains retryable |
| `/capacity`: initial/increase request, approve/reject | Updated approved limit and request state | Version/validation conflict refreshes; UI/proxy failure is not approval |
| `/farms`: preview controlled hide/restore | Test farm becomes absent/present on public discovery | Refuse hiding where protected non-test orders exist; hiding is distinct from pause or deletion |
| Farm suspension API (DEV-307, screens in DEV-308/309): preview, suspend, unsuspend, revert a rejection, decision history | Suspended farm and its products disappear from public paths (product statuses unchanged); unsuspend restores selling at once; revert returns a rejected application to pending; history lists applied/approved/rejected/reverted/suspended/unsuspended/hidden/restored/withdrawn in time order | A reason is required. Suspension is refused while any pre-shipment order (awaiting deposit, reserved, preparing) exists, returning those orders, because bank transfers cannot be refunded automatically (R-24 exception decided 10 Nov 2026). Withdrawn and test-hidden farms cannot be unsuspended (test-hidden farms use restore) |
| User activity log and home counts API (DEV-307) | Server activity (sign-up, consents, farm decisions, products, capacity, orders, support message times) and, when the operator sets a read-only PostHog key, the person's recent PostHog events; home counts of pending applications, capacity requests, waiting support threads, open exceptions and overdue deposits | No message bodies or recipient details. Without a PostHog key the events are omitted; a PostHog failure is marked unavailable and never fails the page. Lists default to real accounts (`kind=real`, also `test` and `all`) |
| `/users` and user detail: search, tester marker, order lookup, producer products (all statuses, including drafts and AI drafts; read-only, DEV-303) | Limited user and recent-order support data | Phone masked in search; recipient delivery fields excluded from support lookup |
| `/inbox`: select producer or consumer inquiry, reply | Read position and one operator message update | Operator only; producer photo count shown without photo viewing; consumer support is text only; no AI answer or order-state mutation |
| `/ai-cost`: view AI cost by feature | Per-feature and overall totals (this month, last 7 days, all time) for spec-code-review, product draft, detail draft, AI answer and source analysis; filterable call list | Read-only; amounts are estimates from public per-token prices (source analysis uses the provider-reported cost), unpriced calls are counted separately; spec-check runs are reported by CI with a dedicated token |

### 7.7 Room permissions

| Viewer | Public news | Follower news | Private replies | Can do |
| --- | --- | --- | --- | --- |
| Anonymous | Read | Hidden | Hidden | Log in first |
| Consumer, not following, with no own reply history | Read | Hidden | Hidden | Like public news; follow to reply |
| Former follower with own reply history (DEV-230) | Read | Hidden | Own retained replies, dimmed | Read history; follow again to unlock replies; farm is absent from the followed news-room list |
| Consumer, following | Read | Read | Own only | Reply; like news they can see |
| Owning approved producer | Read | Read | All replies in their room | Post news; open a private chat |
| Other producer | No access | No access | No access | None |

Reading a room never follows the farm automatically.

## 8. Implementation Status and References

**I5 status (reference `a18080d7`).** The table below adds what changed in I5. The I4 table after it is kept unchanged as the I4 record.

| Area | Implemented in the I5 reference | Remaining boundary |
| --- | --- | --- |
| Accounts and entry | Consumers see a welcome screen (SCR-00) on a fresh logged-out open and after sign-out. It is the sign-in entry for every login prompt, and Back never returns to it. ID login sits behind a link on both login screens. Existing UAT producers can be given ID login. Both apps have a static account-deletion page. | Browsing and shared links stay open without login. Kakao remains the public sign-up path. [#749](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/749) · [#751](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/751) · [#770](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/770) · [#919](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/919) · [#927](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/927) · [#930](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/930) |
| Checkout and orders | One order is capped at 10 boxes, or fewer when less stock is left, and checkout says how many boxes are left. Checkout asks the buyer to confirm when price, period or box weight changed, and a stock shortfall returns to the product. Deposit confirmation moves an order straight to the shipping queue. Producers manage orders as cards with a status change and an undo of their last action. | Bank transfers are still reconciled by hand. Undo is refused when a later action or the remaining stock blocks it. [#778](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/778) · [#780](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/780) · [#802](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/802) · [#819](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/819) · [#963](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/963) |
| Notifications | Producers get a KakaoTalk Alimtalk for each new order and deposit report (FEAT-18) through NAVER Cloud SENS. | Production sending starts only after template approval and production variables. The human delivery check (AC-18-8) is **not yet verified**. Consumers get no notifications. [#875](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/875) · [#892](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/892) |
| Sales management | Sale periods are validated and can change dates after orders exist; only deletion is blocked. Producers set terms from a sales management sheet on the product card, without per-period box counts. A failed save keeps the producer's input. | — [#783](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/783) · [#784](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/784) · [#858](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/858) · [#860](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/860) · [#861](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/861) · [#862](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/862) |
| Chat and news | On desktop browsers, Enter sends in 1:1 chat and in farm news composers once Korean (IME) composition is complete; Shift, Cmd or Ctrl with Enter adds a line. On phone and tablet browsers and in the apps, the return key adds a line and the send button sends (AC-12-25). Farm news has moved out of the chat tab, and product inquiries start from chats. Chats have Farmclub emoticons, a shared photo/sticker panel, and a safety notice with a guide sheet in every room. News posts are cards; a consumer reply can target one post and carry up to three private photos. | Videos are not supported in replies. [#782](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/782) · [#820](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/820) · [#835](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/835) · [#836](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/836) · [#844](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/844) · [#951](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/951) · [#973](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/973) |
| Customer engagement | First-follow welcome with a fan number, farm temperature from a published formula, verified order ratings, customer challenges and top-fan badges with a farmer's note. | No rankings or cash rewards. The temperature formula is Farmclub's own, not a quality guarantee. [#814](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/814) · [#931](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/931) |
| Producer drafts from sources | The source-preserving pipeline keeps the producer's wording, checks bounded OCR, sentence and repetition issues, and asks the owner to confirm conditional information within a combined product setup. | It does not approve every claim. Producers still review drafts before applying them. [#885](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/885) |
| Visibility and operations | Farms of test accounts, with their products and news, are visible only to signed-in test accounts (R-29). Operators can hide or show one product with a reason, and retire UAT farms while keeping their history. | Product hiding is separate from approval and from test-account visibility. [#778](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/778) · [#827](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/827) · [#841](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/841) |
| Store apps and monitoring | Installed app names match the store titles. Store builds drop iPad and unused Android permissions and need business info to build. Unexpected server errors go to PostHog. A screen crash shows a retry screen. | The December 2 check verified web PostHog reporting. *(Updated 13 December.)* The store builds made on 2 December (consumer v13, farmer v10) include Sentry for Android ANRs and native crashes. Receipt in Sentry was confirmed only from a throwaway test build on an emulator on 7 December. OneStore approved the consumer build on 7 December, and it was released on 8 December. The farmer build (v10) was rejected on 7 December because the reviewer could not log in with the review account, resubmitted on 8 December, rejected again on 9 December for the same reason, and resubmitted on 10 December after the password was reset (Linear DEV-598). That request was canceled the same day and replaced by a later farmer build that also adds session replay; OneStore approved it on 11 December at 14:33 KST and it was released at 21:32 KST. Crash and ANR receipt from the store apps themselves is not yet confirmed, so PostHog JavaScript-thread freezes stay the fallback ([DEV-497 record](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/c0b79a0d/packages/analytics/tasks/DEV-497.md), [#1060](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1060)). Device acceptance comes from the Alpha/Beta records in the Testing Documentation. Langfuse is not wired. [#700](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/700) · [#767](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/767) · [#837](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/837) · [#843](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/843) · [#877](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/877) · [#882](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/882) · [#899](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/899) |

**I4 status (reference `77b2be33`, retained).**

| Area | Implemented in the I4 reference | Remaining boundary |
| --- | --- | --- |
| Accounts and preview | Kakao and operator-issued ID/password login. Temporary passwords must be changed before consent and app entry. Release apps retire evaluator entry and seed choices. Producer Settings links to the public farm page for the current environment. | UAT uses a separate environment with private issued accounts. Local seed login is for development and Mock. No public password-account registration. [#675](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/675) · [#680](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/680) · [#684](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/684) |
| Orders and payment | Transfer to the farm with a short depositor code. Producers can ask about an unpaid order using a prefilled message. Buyers see the new thread after a message is sent. Price freshness and recovery checks cover affected checkout and order views. | Producers reconcile the bank transfer manually. A transfer made under a different name still needs follow-up. [#648](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/648) · [#649](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/649) · [#664](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/664) |
| Fulfillment and privacy | Producers start harvest for selected reserved orders, then record tracking and dispatch. After delivery or receipt confirmation, producer responses mask recipient identifiers; the same protection applies to orders refunded after delivery. Pre-delivery shipping fields stay available. | Courier integration and automatic completion remain out of current scope. [#665](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/665) · [#676](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/676) |
| Producer editing | Save, resume and apply changes in one editor. Adding a content item shows and briefly outlines the new field. AI output is editable before public application. | Producers review generated suggestions against the source before applying them. [#673](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/673) · [#687](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/687) |
| Platform and operations | Consumer and producer web clients, shared Android application code, operator API and web tools, Railway API and worker, and R2 media. | I4 evidence is scoped to the recorded web, API and offline runs. Device-specific acceptance and performance targets require their own results. |

The [Testing Documentation](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Testing-Documentation) retains the I2 77-case internal workbook, other owners' evaluations, the original I3 consumer-chat baseline and separately dated fix/CI evidence. Later commits do not rewrite earlier deployed failures or blockers. PR [#482](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/482) was squash-merged as `86e5410` on 6 November; its required local regression evidence is 57 browser cases and seven real-API scenarios. Those results concern the two scoped fixes, not every app requirement, a human approval record or a native-device pass. The dated implementation reports below retain their pre-merge gate descriptions; the later Testing Documentation merge/CI chronology supplies the subsequent state.

| I3 finding / decision | Disposition and evidence boundary |
| --- | --- |
| First paid-order conversation unavailable after unfollowing (DEV-242) | Explicit authorized order association, entry initialization and context-scoped sends implemented in DEV-245–249; local closure is recorded in the order-chat report below |
| Reading position lost on farm A → B → A (DEV-243) | Metadata-only session store, measured anchor restoration and race guards implemented in DEV-250–253; local closure is recorded in the reading-position report below |
| Original ordering-oracle discrepancy (DEV-244) | Separate decision; preserve insertion sequence and KST grouping without changing the frozen evaluation expectation to manufacture a pass |
| Visual synchronization and producer notification replacement race | Follow-ups DEV-256 and DEV-257; the two chat fixes do not claim to resolve them |
| AI source quality and independent acceptance | See the I4 Testing Documentation for current results and the capability and regression evaluation plan. Review omissions, qualifiers and numeric OCR before applying output. |
| Native and production mutation scenarios | Shared implementation and browser tests do not establish physical-device background/keyboard behavior or an authenticated production mutation result |

**I3 demonstration.** The [iteration-3-demo README](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/iteration-3-demo/README.md) provides the runnable snapshot, environment, I3 progress and four [demo-i3 recordings](https://github.com/snuhcs-course/swpp-2026-project-team-06/releases/tag/demo-i3), also presented at [demo.farmclub.kr](https://demo.farmclub.kr/). The recorded product snapshot is `efa684b4`, before the later PR #482 chat fixes. The overall recording includes harvest and shipment; the role recordings and story are complementary views of the same controlled scenario. Local deposit-report/confirmation and transfer labels are simulations: no money moves, no bank reconciliation or courier delivery is demonstrated. The I2 branch and recordings remain historical artifacts.

I3 primary evidence: [authorized order-chat regression](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/docs/evaluation/dev-242-order-chat-regression.md), [reading-position regression](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/docs/evaluation/dev-243-scroll-restoration.md), [DEV-253 task and retained verification history](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/docs/evaluation/tasks/DEV-253.md), [source evaluation with historical denominators](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/docs/spec/validation/source-final-eval-i3-2026-11-01.md), and [independent source holdout v2 protocol](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/docs/spec/validation/source-final-holdout-i3-v2.md). No new app or model-quality evaluation was run for this document revision.

**I2 producer recovery:** empty AI strings/option arrays require review; manual creation excludes concurrent generation/retry; failed calls preserve text; missing origin/storage blocks initial supply submission. Failed browser sharing copies the server URL, while user cancellation is silent. Shipping saves carrier/tracking before a refresh retry and does not undo a successful shipment.

**Share boundary:** the public share endpoint renders escaped Open Graph metadata for approved visible farms. Ineligible/missing farms receive the same uncached 404 without private metadata. Share delivery and public visibility are distinct from product approval.

Sources: [PRD](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/prd.md), [functional criteria/rules](https://github.com/snuhcs-course/swpp-2026-project-team-06/tree/main/docs/spec/functional), [screen specification](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/screens.md), [source integration](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/source-integration.md), [source editor](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/source-editor.md), [UI 1.6](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/conversation-ui-1.6.md), [Design Documentation](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Design-Documentation). The later contracts' current-state notices take precedence over their retained historical proposals.

### DEV-179 producer workflow decisions (owner, 2026-11-02)
Representative photos are required before public application, but not before analysis. Variety remains mandatory and uses the existing basic-info save/flush from the AI sheet above the start button; the older workspace retains its basic-info card. Producer editors remove AI provenance badges and evidence buttons/lists, while evidence remains stored and returned by the review API for audit. Distinct normalized values for the same fact (specification/origin, composition/weight, piece count, or Brix) show the choice picker, including the current refined/basic-info value. Without a current refinement (including a pending refinement), multiple distinct safe raw candidates remain selectable for both fact and narrative fields. With no refinement requested, fact candidates that normalize to one value use a representative raw value and its evidence as ready/EXTRACTED/UNREVIEWED; while refinement is pending they stay missing. Successful refinement omissions stay missing. Refined complementary facts and combined narrative summaries/farm stories remain ready and auto-save as UNREVIEWED; outdated and explicit producer decisions are preserved.

The fixed editor-header buyer preview toggles the same view using the shared 18-module renderer and preserves unsaved edits. Start errors appear beside the start button and clear on a new attempt. Current run phases/status and available page counts indicate progress without an invented ETA; producers are told they can leave and return. OCR and chunk failures expose separate page-number lists and notices, and all UI retries require the displayed cost acknowledgement. Exclusion acknowledgement overwrites the latest version per producer/workspace/target in browser storage, migrating only the committed `farmclub-producer:excluded-seen:<batchId>:<refinementVersion>` sessionStorage acknowledgement once the session user is available, with an application-lifetime fallback; the chip remains available on demand. Reanalysis explains the editing lock, and the saved-draft review action is labeled “Review before publication.”

Deposit approval now requires a confirmation sheet showing the existing permitted name display, option × quantity and total amount; cancellation sends no approval request. Every producer order row shows the total already supplied by the API. No new order-detail screen is introduced. Shipped rows reuse the tracking editor for own-farm corrections (FEAT-17/SCR-29/R-19, AC-17-9). Carrier is required and the existing optional 50-character tracking format is retained. Version and idempotency checks prevent lost or duplicate changes. The consumer delivery lookup uses the latest value; status/shipped time stay unchanged. Every actual correction records previous/new values, time and actor atomically in the existing server audit mechanism. History is available only through DB/operator APIs and never appears in producer or consumer UI. Figma synchronization is follow-up **DEV-185**. Implementation and automated/static results are recorded separately from pending human Playwright verification.

Analysis requires at least one source; an empty batch disables the start action with the same reason returned by the API. The buyer preview uses the shared ProductPageBody/BrixReading renderers, and progress has one visible instance.


### HE source-input recovery (DEV-237)
An unsaved first text with non-whitespace content enables analysis while the input remains focused. Both producer editors flush that text and basic information before reading the current batch version and requesting analysis. An empty batch with no pending text remains disabled. A failed text save preserves input and does not request analysis. In the new-product composer, collapsed-sheet save/next failures use the existing error panel beside the footer actions, once; the expanded sheet retains its existing error location. Error wording, refresh eligibility and publication validation are unchanged.

### DEV-179 demo-recording follow-up (owner, 2026-11-02)
Both source editors share the composer's server `representativePhoto` field-reason mapping. In the workspace private-save/review/apply flow, a missing representative photo shows “대표 상품사진을 한 장 이상 올려 주세요.” beside the apply confirmation action. A new attempt or cancellation clears the prior error, and the apply reason is shown once inside the confirmation, not repeated in the page alert. Only input validation errors (400 with field reasons) hide server refresh; version or state conflicts (409), network failures and server errors keep it. Connection failures show Korean copy instead of the browser message. Before a new product has sale settings, its buyer preview hides the stock, deadline and shipping rows instead of showing "0 boxes left". Conflict pickers show one button per normalized value.

Retry consent keeps the existing uncertainty wording when any current-run item has `REQUEST_UNCERTAIN`, including mixed definite/uncertain failures. Otherwise it reads “다시 분석하면 비용이 다시 들 수 있어요. 확인했어요.” The consent gate still disables retries until checked, disables them again when unchecked, and resets after a successful start/retry. The new-product analysis view retains the current run progress and removes the redundant 220px loading block and its two skeleton lines; initial product loading retains its skeletons. Figma v6 synchronization remains follow-up DEV-185.

### Chat insertion order and handoff summaries (DEV-235, DEV-213)
Messages expose the existing persisted insertion sequence. Clients use that order even when question and AI reply timestamps match; pagination and read cursors retain their existing semantics. During a rolling API update, a missing sequence anywhere in a loaded set uses stable timestamp order for the entire set. Random message IDs do not reorder equal-time messages. Mock private/support chats preserve insertion order too. Forwarded notices have no model-reason source summary, including older saved notices; evidence summaries for normal answers remain.


### Private farm-chat reading positions (DEV-250–253)

After a freshly authorized head page verifies the consumer, farm and server thread, same-session farm A → private list → B → list → A restores the first visible message and its signed viewport offset, together with the loaded history boundary. Older pages are reloaded and merged by saved message sequence. Historical restores suppress initial latest scrolling and read advancement; same-viewport anchor drift must be at most 8 CSS px. Delayed photos, text reflow and prepends retain the anchor until intentional wheel/drag/scroll-key movement or the explicit latest action. New messages remain unread while the reader stays in history and expose the existing new-message control.

A removed anchor falls back to a saved surviving neighbor, then to clamped geometry in freshly authorized history. Transient failures expose retry; terminal authorization failure removes protected conversation state. Only IDs and geometry live in memory, bounded to 20 rooms and 30 idle minutes. Consumer/user/auth generation/thread/visit leases reject old callbacks. Logout, token loss/401, WRONG_APP and every new login clear the store synchronously, including equal-token relogin. Ordinary same-session auth.me refresh preserves it; a hard reload starts cleanly. Selected-order changes retain the thread reading identity while the composer keeps DEV-248's order/photo isolation. Browser regression results and deployment/native limitations are recorded separately under docs/evaluation.

DEV-287: The producer edits content inline in the final buyer layout. Only the selected field displays editing controls; page/pencil icons switch between buyer view and editing. Chat list headers use the brand logo.

DEV-287: Editable fields and photos retain warm orange highlights before selection; buyer view has no editing highlights.

DEV-287: The add-content tray uses existing section artwork, the module title, and a trailing plus. Intro and summary use the page icon; add actions remain unchanged.

DEV-287: Summary is part of the introduction, with no separate add control or divider; original fields and evidence are retained. Cover add/change opens a single-image picker without opening AI or starting analysis.

DEV-287: Adding a section enables it independently of focus. Multiple empty editor sections stay added; empty content remains omitted from buyer view.

DEV-287: Validation uses a compact footer message and scrolls to the invalid editor region, pulsing red three times before keeping a static border. Reduced-motion users receive a static border. The closed AI sheet uses a flat action footer.

DEV-287: AI retry uses a single action without a cost-confirmation checkbox. A three-second local click gate supplements existing server active-run and idempotency guards.

DEV-287: Header actions always display captions below their icons: 미리보기 (편집하기 in buyer view) and AI 초안.

DEV-287: Sales settings are edited inline within the product page using highlighted controls and a preview/edit toggle. Expected Brix entry is available in the composer. Next requires a prepared representative photo, while draft save permits none. A manual draft transfers photos without requiring AI analysis.

DEV-287: Brix entry and display use one 측정 당도 field. Existing measured values take precedence over legacy expected values. Edits and clearing synchronize both existing API fields; no schema migration is required.

DEV-287: Composer and AI draft variety controls share the same state. In-app back navigation saves edits before showing the saved toast and leaving; failure retains the current editor and inputs.

### DEV-289 chat interaction contract
Both participants can quote a message in the same private thread. Failed sends retain text, attachments and quote. A producer quote resolves only matching open escalations; order inquiries keep their separate completion action. One farm-wide AI toggle replaces room controls. Successful producer sends pause that room for ten minutes from the last send, extended by further sends, using server timestamps. Idempotent retries do not extend deadlines. Global OFF overrides expiry; resumption applies to new questions only and preserves sensitive-topic handoff. Legacy HUMAN states migrate using the latest producer timestamp. Explicit answer-confirmation buttons and broadcast/private composer wording replace ambiguous controls without visual redesign.

DEV-289 migration preserves permanent direct handling for legacy rooms with open order inquiries and farmclub support. Other legacy HUMAN rooms get the remaining ten-minute window from their latest producer message; deadlines are evaluated by server time.

DEV-289 compact controls: reply icons sit beside bubbles, cancellation uses a close icon, and the producer header contains one farm-wide AI icon with enabled/disabled visual states. Touch targets remain44px and accessible button names remain explicit. Timer text appears only while global AI is enabled.

### DEV-289 context actions and text edits
The AI icon is captioned AI 답변 ON/OFF. Reply and edit actions live in right-click or mobile long-press menus (since DEV-568 consumers can also tap a farm or AI bubble for a small Reply | Copy bar, or hover it on desktop; nothing is shown before that). Both private-chat participants and newsroom authors can edit their own text; edited bubbles show italic 수정됨 below the content. Photos, original creation time, visibility, reactions, read pointers and human-response deadline are retained. Edits do not resend or rerun AI. Own-author access, onboarding/consent, optimistic editVersion and idempotency are enforced. Quoted snapshots retain the original quoted text. Polling and saved responses never regress a newer edit; permission changes close edit/menu UI and discard stale responses.

Producer quote replies in news rooms are sent to all followers after audience/quote confirmation. Consumer originals remain private; only an anonymous, contact-masked text snapshot is included in the producer broadcast. Source authors, IDs and media are not exposed. Quotes remain fixed after source edits. A separate “1:1 채팅” context action opens the private conversation. Quote broadcasts do not trigger private chat AI or its human-response timer.

Quoted broadcast text and answers mask phone/account numbers and email addresses.

An OPEN order inquiry retains its separate HUMAN handoff with no timer after producer replies. Ordinary ten-minute pauses apply again to producer sends after all inquiries are resolved. News deletion and delete-and-rewrite are chosen in the confirmation sheet opened from the context menu.

### DEV-295 bubble-chat look (no server change)
News rooms and 1:1 chats now read like a private bubble chat (approved Figma review TEN0IqovZJenoRqSIma3wL 1:38, 7:75, 7:78, 7:90). Bubbles from the same sender in the same minute are grouped: avatar and name appear once on the first bubble and the time sits beside the last one. Dates are centered pills such as "10월 7일 수요일" in Korean time. Likes stay as the reaction (FEAT-15): consumers see a small heart beside the post without a count, and the producer sees one right-aligned "♥ N" line under each post. A consumer's own reply shows a lock and "농가만 봐요" (only the farm sees it); a producer's quoted reply shows the anonymous quote inside the bubble. The product shelf starts as one collapsed line in both apps. The 1:1 chat replaces the notice band with one system line, shows "읽음" from the read positions the API already returns, adds Copy to the long-press menu and opens photos full screen. On iOS the screen now moves up with the keyboard like on Android. Per-post read and reply counts with the fan reply sheet shipped in DEV-297 (below). News-room unread counts and "followed for N days" were dropped by the PM on 11/10; the producer list's "Me:" prefix (outside DEV-297) and optimistic send with a failed-bubble retry are follow-ups.

### DEV-467 news room post cards (no migration)
Each farm post in the news room (the producer's own room and the consumer's farm room) is now one white post card on the light gray feed (radius 16, no border, faint shadow, 12px between cards, 16px side gutters), approved from the local design option "refined A" on 2026-11-24. A card shows the author row (40px photo, farm name, time below), photos at the card's full width (one photo 4:3, two photos as two squares with a 2px gap and an "i/N" badge), the text, and a reaction row under a top border. Consumers get two equal halves, "좋아요 | 농가에 답장", with no counts; "농가에 답장" moves to the reply box, and the reply stays private to the farm (it is not a public comment, and other consumers' replies are never shown). The producer's row shows "읽음 N · 좋아요 N" on the left and "답장 N ›" on the right, which opens the existing fan reply sheet. The date pill, collapsed product shelf, composer, quoted reply, delete/rewrite menu and own-reply bubbles with "농가만 봐요" are unchanged.

After the first review (2026-11-24) two behaviors were added. **AC-15-12:** "농가에 답장" on a card now picks that post: the reply box shows "소식에 답장 · 농가만 봐요" with the post's first line and a cancel button, and the sent reply is linked to that post (optional `broadcastId` on the consumer room send; it must be a live post of that farm, otherwise 404). The producer's "답장 N" count and fan reply sheet therefore group it under the post the consumer answered. A reply sent without picking a post (or from an older app) still goes to the latest live post (AC-15-10). **AC-15-13:** consumers can attach up to three private photos to a news-room reply with the "+" tool, using the same private photo storage and limits as 1:1 chat (JPEG/PNG/WebP up to 10MB, metadata removed, used within 24 hours). Only the consumer who wrote the reply and that farm's producer can see the photos (M-19); they appear in the consumer's own reply bubble, the producer's news room and the fan reply sheet, and open full screen on tap. Videos are not supported. No database migration was needed: the reply-to-post link reuses the existing `room_replies.broadcast_id`, and reply photos reuse the existing private attachment table.

### DEV-297 per-post read counts and fan reply sheet
The producer's own news room now shows one right-aligned line under each own post: "읽음 N · ♥ N · 답장 N ›" (Figma review 7:90). A follower's read position moves forward when they are at the bottom of the room, and a post's read count is the number of followers whose position has reached it, so each follower counts once per post. Each consumer reply is linked, when it is sent, to the latest post the farm had not deleted; consumer replies carry no quote of their own (the DEV-289 quote goes the other way), so the bubble right above the reply is treated as what it answers. "답장 N ›" opens the fan reply sheet (Figma 7:93): title "답장 N", the post's opening words and date, "전체 N / 안 읽음 N" chips, and one row per reply with an initial avatar, masked name, a "예약 고객" tag for consumers with a paid order at this farm (not for withdrawn members), an unread dot, time, text, "모두에게 답장" (the DEV-289 anonymous quote flow, shown as "모두에게 답장함 ✓" once quoted) and "1:1 채팅". Opening the sheet marks the loaded replies as read while the dots and chips keep the state from when it opened. The "질문" filter, news-room unread counts and "followed for N days" are out of scope.


### I4 consumer order recovery (DEV-318)

For FEAT-09 AC-09-9/10, a new consumer payment report supersedes a retained earlier rejection in current status labels and warnings. The server keeps the historical reason; another producer rejection clears the report timestamp and becomes visible again. No payment, stock or authorization transition changes.

For FEAT-10 AC-10-9, order detail refreshes on screen/foreground return and every eight seconds while active. It pauses in the background, rejects reads started before a mutation or session/route change, and offers retry after a transient refresh failure while retaining the last information. Authorization denial removes protected data.

For FEAT-33 AC-33-5, an initial order lookup failure on the inquiry form has an explicit retry and failure label. Retrying retains the inquiry type, text and selected photos; sending requires a successfully loaded paid order. Figma synchronization is tracked in DEV-319.

### Evaluator entry retirement (DEV-367, 19 November 2026)

UAT participants and store reviewers now use private operator-created ID/password credentials. Release real-API consumer and producer apps neither request the seed-account list nor show seed choices, even if Kakao is disabled or its config fails. The old evaluator query, device mark and build flag cannot enable that UI. Development builds keep local seed login when Kakao is off/unavailable; explicit app Mock mode keeps its fixture chooser alongside Kakao. Existing Kakao, password-change, consent and consumer-return contracts remain unchanged. This UI boundary does not disable the server test-login endpoints: a human operator must keep MOCK_LOGIN_ENABLED=false and verify that both app-specific list endpoints return 404. Historical UAT records remain unchanged.

### Post-UAT ordering and chat

Deposit confirmation moves the order directly to the producer’s shipping queue. Customers may reserve up to the remaining option stock and approved sales weight. The farm’s AI reply appears on the right for producers and the left for consumers, with its AI label. Operators can retire identified UAT farms and disable tester access while retaining their order and conversation history.

### Per-product visibility in admin (DEV-479)

Admin → Users → Producer detail includes an independent visibility badge and Hide / Show again action for each published or hidden product. An inline confirmation identifies the product, explains the effect, and requires a reason. Cancellation does not mutate data; failed requests preserve the input. The authenticated, audited endpoint requires an idempotency key and the current product version. Stale edits return 409.

Hiding removes only that product from public discovery, detail, and general AI product context, and rejects new orders. Product and farm approval, sibling products, stock, prices, and all existing orders remain unchanged. Existing order lookup, payment instructions, fulfillment, refunds, and order inquiries continue. Restoring visibility never bypasses approval or sales eligibility. If a general AI reply is in progress when its product is hidden, the reply is discarded and the consumer question remains available for human response. Paid-order context is preserved. This flag is independent of test-account visibility (DEV-472).

What the farm sees (DEV-604, AC-23-24/25): the suspended notice now says what actually happens ("customers can't see the farm and its products right now; they come back as they were when the suspension ends") instead of promising order cancellation and refunds, which never happen because suspension is refused while pre-shipment orders exist. A farm hidden as a test farm sees "the operations team is checking and has hidden it for now" instead of the internal reserved reason. A product the operator hid shows an "Hidden by the operations team" label and the latest hide reason from the operator audit log (or an ask-us line when none is found) on the producer's product card, linking to the operations chat; no KakaoTalk notice is sent.

### Operator edits to a product page (DEV-592)

When a producer has photos and text but cannot build the page themselves, an operator can improve it through the admin API (Swagger, no screen) after getting the producer's consent. `PATCH /admin/products/{productId}/page` changes only the name, description, block page, product photos, and the text values and photos of an existing module page (or clears the module page). It uses the same validation as the producer's own edit and requires a version, a reason, and an idempotency key. Prices, options, stages, delivery, status, and capacity cannot be changed this way. Each real change bumps the version, adds an entry to the operator change history, and posts a farmclub notice in the farm's support chat. `POST /admin/farms/{farmId}/media` uploads a photo to the farm with the same checks as producer uploads (AC-23-16 to AC-23-18).

Since DEV-593 the same endpoint also changes variety, grade, expected Brix, the product information fields and the farmer's note. Measured Brix values stay producer-only, but `clearBrix` removes the Brix display from a page (expected and measured). On the section page it can add any of the 18 known sections and their fields, create a section page when there is none, hide or show page groups, and set a known illustration. `PATCH /admin/farms/{farmId}/profile` edits the farm's name, region, intro, photo and farm page with the same validation as the producer's own edit; bank account, contact phone and approval status cannot be changed there. Each change is audited and posts a farmclub notice to the farm (AC-23-19 to AC-23-21).

When a farm finds product setup too hard and sends the team its options, prices and supply, an operator can do the whole setup in the normal producer app (DEV-597). `POST /admin/users/{userId}/operator-login` adds a temporary ID login to a Kakao producer account that has a farm, with a reason; the password is shown once, the farmer's Kakao login keeps working, and the farm gets a farmclub notice. The operator then sets options, prices, supply and the deposit account with the producer app's own checks and approves the supply request through the existing admin endpoint. `POST /admin/users/{userId}/operator-login/revoke` removes the login and ends the operator's session (the farmer signs in with Kakao again). Both are audited without the password (AC-23-22, AC-23-23).

For the admin "Farms" menu (DEV-601), `GET /admin/farms/overview` lists farms in every status with the suspension kind (operator, test-hidden, withdrawn), reason, when and by whom the farm was suspended, the last status change, product and pre-shipment order counts, and one next action. It filters by status, search text and account kind. Each row also answers "Can consumers see it?" with the reasons that block it: farm suspended, farm not approved, test account (R-29), no product on sale, or every product on sale hidden by an operator. The answer uses the same conditions as the public pages, as a real consumer would see them. `GET /admin/farms/{farmId}/detail` adds every product (status, operator hiding, orders, its own visibility answer), the producer account (signup type, test flags, whether an operator login is attached, its username and when) and the farmclub support room. It returns no consumer names, phones, addresses or message bodies. `POST /admin/farms/{farmId}/lift-suspension` lifts an operator suspension or a test hiding from one entry point with a reason, records `UNSUSPENDED`, and still refuses withdrawn farms. Hidden products also carry `hiddenReason`, the reason from the latest successful operator hide, picked by the same rule as the producer card. The farm history now includes operator product hide and show-again entries with their reasons (AC-23-26 to AC-23-30). Hide reasons are stored only in the operator audit log; audit summaries show only whether a reason was given, and the reason text is read only by the producer card and these admin views (AC-23-14).

Operators can also hide a farm's news (DEV-602). `POST /admin/broadcasts/{broadcastId}/visibility` takes `isHidden`, the news body's edit `version` and a required reason (1 to 500 characters) with an `Idempotency-Key`, and is audited as `broadcast.hide` or `broadcast.restore`. The hidden time, operator and reason are stored on the news row and cleared when it is shown again. If the producer edited the body in between, the call returns 409 `VERSION_MISMATCH`; news the producer deleted returns 409 `BROADCAST_DELETED`, because deleted news is view-only for operators. Hidden news leaves every consumer view that already drops deleted news: the public farm news, followed news, the news room and its preview, likes, read positions, "my replies", and reply targets. It also stops counting toward the farm temperature. The producer still sees it in their own room, flagged with `operatorHidden` and `operatorHiddenReason`; the producer app does not show this yet. `GET /admin/farms/{farmId}/broadcasts` lists every news post, newest first and including deleted ones, with visibility, photo, video, like and reply counts, and its status (visible, hidden by an operator with when, who and why, or deleted by the farm with when). It returns reply counts only, never consumer reply text or names (N-05). Farm rows now carry `broadcastCount`, and the farm history adds `BROADCAST_HIDDEN` and `BROADCAST_RESTORED` entries with their reasons (AC-23-31 to AC-23-35).

For FEAT-02 and FEAT-07, product thumbnails and galleries fit the full photo inside their frame. Story images stay within the text margins. Buyers can open product and farm detail photos at their original aspect ratio and close the viewer to resume reading at the same position (DEV-507, DEV-508).
