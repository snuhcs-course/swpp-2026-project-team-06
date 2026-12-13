# Design Documentation

Team 6 | Farmclub | Iteration 5 | 13 December 2026

**I5 reading guide.** I5 implementation reference: [`fa7aae5e`](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/fa7aae5e) (main on 13 December 2026). Section 2.10 describes the I5 design changes, written at `a18080d7` (4 December) with later notes, and Section 2.11 links the Figma v6 frames. Section 3 presents two design patterns, each with a diagram, a code excerpt and a justification. The I4 text below is kept as the I4 record.

This document describes the implemented architecture and cites the [I4 product snapshot at `77b2be33`](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/77b2be3326ebed5fd728c93669c202eec4a1cd1b). It retains the architecture figures and records from earlier iterations. Section 2.9 describes the I4 changes to runtime boundaries, editing, and order data. Test evidence is in the [Testing Documentation](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Testing-Documentation).

## Table of Contents

- [Document Revision History](#document-revision-history)
- [1. System Architecture](#1-system-architecture)
- [2. Design Details](#2-design-details)
- [2.9 Iteration 4 design changes](#29-iteration-4-design-changes)
- [2.10 Iteration 5 design changes](#210-iteration-5-design-changes)
- [2.11 Figma v6 frames for I5 screens](#211-figma-v6-frames-for-i5-screens)
- [3. Design Patterns](#3-design-patterns)
- [4. Implementation Status](#4-implementation-status)
- [5. Running Locally and Source Map](#5-running-locally-and-source-map)

## Document Revision History

| Version | Date | Author | Major changes |
| --- | --- | --- | --- |
| 0.1 | 2026-10-07 | Team 6 | Initial sitemaps, flows, data model and order states |
| 0.2 | 2026-10-07 | Team 6 | Replace Django plan with FastAPI and operator API (ADR 0007/0008) |
| 0.3 | 2026-10-07 | Team 6 | Separate accounts, screen/state details and seed contracts |
| 0.4 | 2026-10-08 | Team 6 | Synchronize design frames with specs 1.2-1.5 |
| 1.0 | 2026-10-09 | Team 6 | Submission edition: architecture, ER diagrams, API, AI and concurrency details |
| 1.1 | 2026-10-09 | Team 6 | Table of contents, frontend and backend class diagrams, AI answer sequence diagram, API request/response examples, design-pattern section, restructured to the course guideline |
| 1.2 | 2026-10-18 | Team 6 | DEV-68: bank transfer to the farm's account replaces the simulated card payment. `AWAITING_DEPOSIT` state, deposit deadline, producer deposit confirmation, refund settlement by the farm, farm bank account fields |
| 1.3 | 2026-10-18 | Team 6 | PostHog analytics in both web apps (DEV-71): US Cloud, screen events, purchase funnel up to the deposit report, masked session replay |
| 1.4 | 2026-10-21 | Team 6 | DEV-104: session replays mask only personal fields on account, order and checkout screens |
| 1.5 | 2026-10-23 | Team 6 | DEV-125: PostHog starts only on the production hosts (farmclub.kr, farm.farmclub.kr); Vercel preview, demo and localhost visits are not collected |
| 2.0 | 2026-10-22 | Team 6 | I2 implementation snapshot: deployed clients/API/worker, Kakao onboarding, operator UI, private source workspace, media boundaries, bank-transfer lifecycle, schema 0019 and current diagrams |
| 2.1 | 2026-10-23 | Team 6 | DEV-33: consumer and producer apps move to EAS native builds (ADR 0013); platform split of web-only code, Kakao return through the app scheme |
| 3.0 | 2026-11-06 | Minsun Kim; existing Team 6 and owner contributions retained | DEV-158: schema 0026, paid-order conversation association, session/anchor lifecycle, AI save-time race checks, two-stage source pipeline and reproducible I3 demo boundary |
| 3.1 | 2026-11-09 | Team 6 | DEV-293: shared UI tokens and headers follow the DEV-292 audit baseline; consumer home, product detail, checkout, orders, me and login simplified (per-option boxes left, hidden tab bar on purchase screens) |
| 3.2 | 2026-11-12 | Team 6 | DEV-312: the producer app sends PostHog events for product registration, AI draft requests and results, sale start requests, deposit decisions, invoices, shipments, chat replies and error notices (IDs, enum codes, flags and durations only); pilot metrics for the two-farm pilot are defined in the tracking plan |
| 4.0 | 2026-11-19 | Team 6 | I4 account, order and editor design with testing-driven decisions |
| 4.1 | 2026-11-21 | Team 6 | DEV-377: installed app names match the store titles (`farmclub`, `farmclub 농가`); identifiers unchanged |
| 4.2 | 2026-11-22 | Team 6 | DEV-435: no iPad support; unused Android permissions blocked before store review |
| 4.3 | 2026-11-26 | Team 6 | DEV-436: PostHog events also from the store builds of the apps (no replay); privacy policy updated, effective 2026-11-27 |
| 4.4 | 2026-11-28 | Team 6 | DEV-496: crash and ANR telemetry through PostHog (uncaught JS errors as `$exception`, 5-second JS freezes as `app_not_responding`); privacy policy updated, effective 2026-11-29 |
| 4.5 | 2026-11-28 | Team 6 | DEV-498: unexpected server errors (HTTP 500) are also reported to PostHog as `$exception` from the server (route template, error type, first line of the scrubbed message without SQL or parameters, and stack frames only; no request data; off when no key is set) |
| 4.6 | 2026-11-29 | Team 6 | DEV-497: the iOS/Android apps report Android ANRs, native crashes and JS errors to Sentry (DSN only from the EAS environment, no default PII, internal user ID only, no screenshots, replay or tracing); PostHog freeze events stay as the backup. The privacy policy change is tracked in #890 |
| 4.7 | 2026-12-01 | Team 6 | DEV-503: the privacy policy names Sentry (Functional Software, Inc., US) for app crash and ANR records: what is sent, no IP address stored, 90-day retention, effective 2026-12-01 |
| 5.0 | 2026-12-04 | Team 6 | DEV-399: I5 edition. Reference `a18080d7`; Section 2.10 I5 design changes (migrations 0037–0043); Section 2.11 Figma v6 frames from DEV-430; Section 3 completes two design patterns (Strategy for notification senders, Memento for producer order undo); Section 4 I5 status |
| 5.1 | 2026-12-04 | Team 6 | DEV-570: Section 2.10 notes the Korean service name and business footer on the consumer welcome screen (#1024), added after the reference commit |
| 5.2 | 2026-12-04 | Team 6 | DEV-424: Sections 3.1 and 3.2 explain why each pattern was chosen over the alternatives |
| 5.3 | 2026-12-10 | Team 6 | DEV-588: the producer iOS/Android app records PostHog session replays only after the user agrees in the app (withdrawable in Settings); inputs, text and images are masked and personal-data screens are masked whole. DEV-590: the consumer app does the same (asked only after login, never while browsing logged out; withdrawable in 내 정보), with the consent sheet and storage shared by both apps |
| 5.4 | 2026-12-13 | Team 6 | DEV-630: final edition, reference `fa7aae5e`. Migration range and schema head updated to `0045` (Sections 1, 2.3, 2.10 and 5.2); Analytics row notes consented app replay; the DEV-588/590 entry, first numbered 4.1, renumbered 5.3 and put in date order; Sentry and OneStore status as of 10 December; notification templates registered on 11 December |
| 5.5 | 2026-12-13 | Team 6 | DEV-387: farmer OneStore build status updated from DEV-598. The 10 December resubmission was canceled; a later farmer build with session replay was approved on 11 December at 14:33 KST and released on 11 December at 21:32 KST |


## 1. System Architecture

Farmclub has separate consumer and producer Expo applications with web outputs and an EAS native build path, plus an operator web interface. OneStore first approved both apps on 25 November (consumer) and 27 November (farmer); store approval does not establish physical-device verification. A modular FastAPI API owns authorization, transaction rules and persistence. A separately deployed worker processes private source-analysis jobs using the same PostgreSQL database and private storage. The browser never calls an AI provider or receives its credentials.

![Iteration 2 system architecture](images/i2-system-architecture.png)

Figure 1. Retained I2 component overview; the current tables and I3 lifecycle sections describe the changes since this figure. Solid arrows represent runtime calls or data access; the deployment arrow represents the release pipeline. The original I1 architecture is retained in repository history.

| Component | Responsibility | Interface / deployment |
| --- | --- | --- |
| Consumer | Discovery, Kakao onboarding, checkout, deposit reporting, orders, farm rooms and private inquiries | Expo Router / React Native Web; `farmclub.kr` on Vercel |
| Producer | Application gate, farm settings and bank account, private product workspace, sales, deposit/refund confirmation, messaging and help tour | Separate Expo build/session namespace; `farm.farmclub.kr` on Vercel |
| Operator | Farm approval, initial/increased capacity, test-farm visibility, user support, farmclub inbox and AI cost by feature | Static HTML/JavaScript plus server-side Vercel proxy; `admin.farmclub.kr` |
| Shared packages | Typed API transport, UI/detail renderer, web analytics | npm workspaces: `packages/api`, `packages/ui`, `packages/analytics` |
| API | HTTP validation, role/ownership checks, transactions, chat AI, job submission and explicit publication | FastAPI / Uvicorn; `api.farmclub.kr` on Railway |
| Source worker | Claim jobs, prepare documents, extract/validate candidates, persist partial/final results and cost ledger | `python -m app.source_analysis.worker`; separate Railway process/image |
| PostgreSQL 16 | Relational business data, job leases, private inquiry attachments, immutable snapshots, idempotency and spend records | SQLAlchemy + psycopg; Alembic migrations `0001`–`0045` |
| Cloudflare R2 | Private source originals/prepared files; public-media objects delivered through application routes | Server-only S3-compatible credentials; source bucket is not public |
| AI providers | Anthropic Claude Haiku 4.5 for existing text drafting/CS; OpenRouter Gemini 3 Flash Preview for source analysis | Separate adapters/configuration, structured outputs, validation and explicit failure states |
| PostHog | Client page/funnel events, producer workflow events for the pilot metrics (DEV-312), masked replay and heatmaps when enabled at build time, on the production hosts only; the store builds of the iOS/Android apps send the same events (key in the EAS production and preview environments, because the OneStore apps are internal builds on the preview channel; team test installs are filtered out by the test-account flag, DEV-436). Replay in the apps: both apps, only after a logged-in user agrees in a one-time prompt (withdrawable in producer Settings, DEV-588, and consumer 내 정보, DEV-590); never while browsing logged out | US Cloud; internal user identifier, no network/console recording (app replay: all inputs, text and images masked; producer chat/shipping/bank-account/application screens and consumer chat/me/addresses/orders/checkout/news-room/login screens masked whole; no Logcat or iOS network telemetry); event properties are IDs, enum codes, flags and durations, never names, message text, tracking numbers or rejection reasons. Error tracking (DEV-496): uncaught JS errors and promise rejections on web and apps, with emails, 4+ digit numbers and URL queries removed from messages and messages cut to 200 characters; the apps also report JS freezes of 5 s or more as `app_not_responding` (backup ANR rate = sessions with one / all sessions). Native crashes and Android ANRs go to Sentry (next row) |
| Sentry | Android ANRs (UI thread blocked 5 s), Java/Kotlin and NDK crashes and JS errors from the iOS/Android store builds (DEV-497); release, build number and update channel on every event. Not in the web apps | Starts only when the EAS environment has `EXPO_PUBLIC_SENTRY_DSN`; `sendDefaultPii` off, internal user ID only, no screenshots, view hierarchy, replay or tracing; JS error messages and breadcrumbs scrubbed with the same rules as PostHog, console breadcrumbs dropped. ANR rate = users with an ANR / all users (Sentry release health). US region, IP addresses not stored (project setting), 90-day retention; named in the privacy policy from 2026-12-01 (DEV-503) |

### 1.1 External libraries and runtime

| Layer | Libraries / runtime | Design role |
| --- | --- | --- |
| Clients | Node 24, Expo, React Native, Expo Router, React, TypeScript | Shared mobile web implementation with independently routed consumer/producer apps |
| API | Python 3.12, FastAPI, Pydantic v2, pydantic-settings, Uvicorn | Typed boundaries and generated OpenAPI |
| Persistence | PostgreSQL 16, SQLAlchemy, psycopg, Alembic | Transactions, row locks, constraints and forward schema evolution |
| Authentication | PyJWT, HTTP client for Kakao OAuth | Server-issued role-specific sessions; Kakao state/return handling; local test login flag |
| Media/documents | Pillow, Pillow-HEIF, pypdfium2, python-multipart, boto3 | Format/size checks, EXIF removal, HEIC/PDF handling, object storage |
| Source OCR | RapidOCR 3.10.0 and ONNX Runtime 1.31.0 in the worker image | Pinned preprocessing/OCR assets; model manifest checked before work; current source pipeline also uses Gemini OCR for selected source crops |
| AI | Anthropic SDK; OpenAI-compatible SDK for OpenRouter | Provider-specific transport behind server adapters |
| Analytics | posthog-js / posthog-react-native | Web events with masked replay on allowed hosts; native screen events, and masked app replay only after a logged-in user agrees (DEV-588, DEV-590) |

Exact package versions are locked in `package-lock.json` and `server/uv.lock`. `server/Dockerfile` installs the API without development dependencies; `server/Dockerfile.worker` adds OCR dependencies and provisioned, verified model files. The API owns migrations; the worker checks schema readiness before processing. A worker must share the API's database and storage configuration.

### 1.2 Architectural decisions

| Decision | Rationale | Consequence / trade-off |
| --- | --- | --- |
| Separate consumer and producer applications (ADR 0001/0010) | Different journeys, permissions and account states | Separate routing/token namespaces; server role checks remain mandatory |
| Modular FastAPI backend (ADR 0007, replacing ADR 0002) | Typed contracts with a small deployable service | Domain services own transactions; routers do not duplicate business rules |
| Operator API extended with a browser proxy | A browser needs operational tools without exposing an admin bearer token | Password-derived session cookie at proxy; server-only admin token; smaller allowlisted action surface |
| Relational transactions for capacity and deposits | Concurrent buyers must not reserve the same supply | Product/allocation locks, rechecks and idempotent release; higher contention is preferable to overselling |
| Private source workspace plus explicit apply | Analysis must not silently alter a selling product | Independent drafts/versions; publication copies only approved public content and photos |
| Worker for source analysis | OCR and provider calls may exceed an interactive request | Persisted jobs, leases, progress and retry states; API and worker deployments must remain compatible |
| Two AI workflows | Legacy CS and source-document extraction have different evidence, latency and cost needs | `app/ai/service.py` and `app/ai/source_analysis.py` remain distinct; changing the source model does not change CS |
| REST polling | Current traffic and operational simplicity | Open chat screens poll about every two seconds; no real-time socket or push guarantee |
| Direct farm bank transfer (DEV-68) | I2 scope uses the farm's existing account | Farmclub records instructions/confirmation; no bank reconciliation or payment custody |
| Fixed public domains (ADR 0012) | Kakao returns, share previews and links require stable origins | Consumer `/s/*` forwards to API-generated Open Graph pages; approved farm links return to the consumer app |
| Native store apps from the same Expo code (ADR 0013, DEV-33) | Both apps must reach the iOS and Android stores while the web keeps changing weekly; a TWA covers only Android and a WebView shell risks App Store 4.2 | EAS Build for native changes, EAS Update (`fingerprint` runtime policy, `preview`/`production` channels) for JS; web-only code lives in `*.native.ts` pairs or `Platform.OS` branches, tokens in SecureStore, and the Kakao web return page hands the code to the app scheme so the server contract is unchanged. The installed names are `farmclub` and `farmclub 농가`, matching the store titles; the web title and PWA name come from `public/` and are not affected (DEV-377). Before store review the apps are iPhone-only (`supportsTablet: false`) and block Android permissions they never use (draw over other apps, vibrate, biometrics, Play install referrer), keeping storage access because photo picking requests it on Android 12 and older (DEV-435) |

ADRs retain their original decisions and dates. Historical statements about I1-only operator APIs or a planned source model are superseded here by the implemented boundaries at this document’s reference commit.

## 2. Design Details

### 2.1 Frontend structure

Expo Router route modules render components from `src/`. They call typed endpoint functions through `packages/api`; `configureApi('consumer'|'producer')` gives each app a separate persisted token namespace. `request<T>()` attaches authorization and maps non-success responses into `ApiError(status, code, message, details)`. UI state preserves the user's draft when validation, network or version conflicts occur.

| Module | Responsibility and interaction |
| --- | --- |
| Route screens + `useAsync` | Load data, retain displayed state during reload, expose retry and permission redirects |
| `useLiveList` / room screens | Poll active rooms, merge by ID and persisted insertion sequence, stop hidden-room polling and retain composer text when folding the shelf |
| Consumer private-chat route + shared `ChatThread` | Initialize and freshly authorize the exact thread before rendering/sending; apply session-scoped reading metadata; isolate selected-order attachments, retries and stale async completions |
| `Storefront` / shared UI | News carousel and two-column product grid, farm rooms, fixed product purchase controls, brand assets and detail blocks. Shared tokens follow the DEV-292 baseline (Daangn SEED sizes): 16 gutter, body 16 / secondary 14 / meta 12, section 18, tab-screen title 22, 52 buttons, 32 chips with a 48 hit area, 56 headers (tab roots left-aligned 22, sub-screens Back + left-aligned 18) |
| Source-analysis screen/editor | Save basic information before upload, separate source files from product photos, observe the latest run, edit shared detail-renderer modules, save privately and explicitly apply |
| Product page workspace | Initialize from a product snapshot; protect direct edits, representative photo and section/item visibility through versioned saves |
| Producer help tour | First-visit walkthrough; help-button restart; skip unavailable support-room steps instead of blocking navigation |
| Shared analytics | Screen/funnel events and route/field masking, disabled without a build key |

The current UI contract is [UI 1.6](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/conversation-ui-1.6.md), extended by [source-editor](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/source-editor.md). The I1 frontend class diagram in history is an earlier module view, not a current screen reference.

### 2.2 Backend structure and trust boundaries

Each domain contains routers, Pydantic schemas, service functions and SQLAlchemy models. `core` supplies settings, sessions, errors, JWT checks, time, storage and idempotency. The API response is derived from persisted state; clients do not decide prices, stock, role or AI-report status.

| Domain | Owns / coordinates |
| --- | --- |
| `accounts` | User, consents, address book, test/Kakao login, producer application and account-state gates |
| `farms` | Farm profile, bank account, following, AI settings/history and share information |
| `catalog` | Products/options, reservation periods, prices/allocations, capacity requests and legacy text drafts |
| `orders` | Order/payment/refund state, stock accounting, deposit deadlines/reports/issues, fulfillment and settlement history |
| `messaging` | Broadcasts/reactions, private room replies, threads, AI/handoff/reporting, inquiries/attachments and farmclub support |
| `admin` | Producer/capacity decisions, refund/recovery actions, visibility/tester operations, user lookup and inbox through services |
| `source_analysis` | Private batches/assets/pages/jobs/candidates, reviewed values, drafts/workspaces, publication and global spend reservations |
| `media` | Validated public upload metadata and controlled delivery of public media |
| `ai` | Legacy text/CS provider adapter and independently configured source extraction adapter |

**Operator session:** `/login` checks `ADMIN_WEB_PASSWORD`; the proxy signs an approximately 12-hour HttpOnly, SameSite=Strict cookie (Secure on HTTPS). Mutations check Origin and an allowlisted path/method. `ADMIN_TOKEN` remains in the server environment and authenticates proxy-to-API calls. Backend admin authorization is still required. Operations currently share the `u-admin` identity: this is not individual operator attribution or multi-operator assignment. Routes include producer approval, capacity, farms, users/user detail and inbox. Private support photos are represented by counts in the inbox, not rendered there.

**Farmclub support:** approving a producer ensures one support `Thread` with non-login account `u-farmclub` and an operator welcome message; migration `0019` also provisions existing approved farms. The producer's 1:1 list sorts it by recent activity. Operator messages use sender type `OPERATOR`. Consumer lists and ordinary user search omit the support identity. AI mode and order panels do not apply to this room; hidden/suspended farms retain their history for support. Suspended and rejected farms reach their own room through `/messaging/producer/support/*` (DEV-209): a messaging-router dependency accepts approved, suspended or rejected farms only, the room is created on first open with a status-specific operator message, and attachment checks allow that room for its own producer. The producer app gate opens `/support` for those two states and nothing else.

**Consumer farmclub support (DEV-150).** One `SupportThread` per consumer and its `SupportMessage` rows are separate from farm-bound `Thread` conversations. Consumer/operator sender types and independent read positions keep this operator exchange out of farm AI and farm order context. Producer farmclub support continues to use the special `u-farmclub` participant in `Thread`; these two support stores are not interchangeable. Source: [support models](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/server/app/messaging/models.py#L184).

### 2.3 Database model

![Iteration 2 domain relationships](images/i2-domain-model.png)

Figure 2. Retained I2 principal-relationship overview; the I3 association below extends communication without replacing the commerce or formal-inquiry model. Labels show one-to-many relationships; composite uniqueness and cross-domain checks are detailed below. This is a readable domain view, not a complete physical-column listing; actual columns/indexes are defined by models and migrations.

| Data group | Structures and invariants |
| --- | --- |
| Identity | `User`, `UserConsent`, `ShippingAddress`; role/app gates; shipping details exposed only to authorized participants |
| Farm | `Farm`, `Follow`, `FarmAiSettings`, `FarmAiSettingsHistory`; farm owner and versioned settings; approval distinct from public visibility and suspension |
| Catalog | `Product`, `Option`, `Stage`, `StagePrice`, `StageAllocation`, `CapacityRequest`, `ProductDraft`; period/option composite keys, approved grams and sales limits, product version |
| Commerce | `Order`, `Payment`, `Refund`; unique order number; short depositor code (`deposit_code`, name + digits, unique among one farm's awaiting orders, DEV-342); payment unique per order; copied unit price/weight/address/consents; refund history separate from fulfillment |
| Communication | `Broadcast`, `Reaction`, `RoomReply`, `Thread`, `ThreadMessage`, `Escalation`, `OrderInquiry`, `PrivateAttachment`, `ThreadOrderContext`, `SupportThread`, `SupportMessage`; unique farm/consumer thread and per-thread sequence; participant-filtered reads |
| Source analysis | `Batch`, `Asset`, `Page`, `Run`, `Item`, `Candidate`, `ReviewedField`, `Draft`, `RequestRecord`, `PublicPhoto`, `Spend`, `ProductWorkspace`; farm ownership, source revisions, job leases and product-bound draft snapshots |
| Operations / media / retry | `ManagerEvent`, `PublicMedia`, `IdempotencyRecord`; action history, validated object metadata, unique user/scope/key with body hash and stored response |

Source drafts use schemaVersion 1 and 18 content modules. `hiddenSectionIds` and item `enabled` flags are independent: turning a section back on does not restore excluded items. `Product.moduleDetail` stores applied modules; legacy `detailContent` remains compatible. Private provenance/validation metadata is omitted from public responses. `ProductWorkspace` stores the editable product snapshot, including an explicitly nullable representative photo.

Schema head at the I3 reference was **0026**; at `fa7aae5e` it is **0045** (`0045_broadcast_operator_hide`). The retained I2 sequence covers baseline (0001), messaging/settings/capacity/storefront (0002–0005), source/manager/AI reporting (0006–0008), publication/preprocessing/workspace/photo placement/diagnostics (0009–0013), bank transfer/deposit issues (0014–0015), onboarding (0016), public media (0017), operational tester flag (0018), and support room (0019). I3 adds account deletion (0020), AI usage (0021), consumer support (0022), source refinement (0023), tracking corrections/version (0024), news soft deletion (0025), and paid-order conversation context (0026). I4 adds 0027–0036 (notice reads, chat reply pause, message edits, news quotes, room reads and replies, escalation resolution, source product photo, deposit code, product draft history and password login), and I5 adds 0037–0045 (Section 2.10). Migration files define the physical columns, constraints and upgrade/downgrade behavior; this document did not rerun migrations.

![I3 paid-order context relationships](images/i3-order-context.svg)

Figure 2a. I3 paid-order entry records a context independently of messages and formal problem inquiries. `ThreadOrderContext` has composite primary key `(thread_id, order_id)`, creation time, cascading foreign keys to thread/order, an order lookup index, and `source` (`CONSUMER` | `PRODUCER`, NOT NULL, default `CONSUMER`, added in migration 0034 by DEV-342). `CONSUMER` rows are the consumer's paid-order entries and form the chat's linked orders; `PRODUCER` rows come from a producer's '채팅하기' on an awaiting-deposit order and only grant the buyer visibility and ordinary replies regardless of follow. The association is a retained entry record; it grants no authority without current owner/farm checks, and it counts only while the order has payment history or is awaiting a deposit. Existing valid `OrderInquiry` links remain readable without a mutating GET or data backfill. Source: [0026 migration](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/server/migrations/versions/0026_thread_order_contexts.py) and [current eligibility checks](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/server/app/messaging/order_context.py).

### 2.4 API specification

FastAPI generates the complete request/response schemas at `/docs` and `/openapi.json`. Prefixes distinguish public/authenticated `/api` resources from operator-only `/admin` resources. Typical errors are `400` invalid input, `401` missing/expired session, `403` role/ownership denial, `404` inaccessible resource and `409` conflict with machine-readable `details.reason`. Error bodies follow `{code, message, details}`. A proxy denial is a separate boundary from an API denial.

| Method / resource group | Caller | Contract |
| --- | --- | --- |
| `/api/auth/*` | Public / current user | Kakao start/return, current profile/onboarding and consents, producer application, addresses; seeded accounts only with test-login flag |
| `GET /api/home`, `/api/farms`, `/api/products/{id}` | Public | Only eligible visible published material; private drafts remain inaccessible |
| `/api/farms/me`, AI settings, follow routes | Owner / consumer | Bank/profile edits, versioned AI settings and follow state |
| `/api/products/*`, stages, sales settings, capacity requests | Approved owning producer | Validate required details, period pricing, limits and versions; request approval before public sale |
| `POST /api/orders` | Consumer | Validate current terms/consents; copy order values; no stock hold yet |
| `POST /api/orders/{id}/deposit`, `/deposit-reported` | Order owner | Issue instructions/hold stock idempotently; separately record the buyer's declaration |
| `POST /api/orders/{id}/confirm-deposit`, `/refund-settled` | Owning producer | Record checked deposit or completed farm refund transfer; neither route performs a bank transfer |
| Order cancel/receipt/window-response, producer dashboard/ship routes | Owner / owning producer | Enforce state transitions and retain paid snapshots |
| `POST /api/messaging/chats` with optional `orderId` | Onboarded consumer | General start retains automatic follow; an owned paid-order context starts/reuses the same farm/consumer thread without following, records the association idempotently, and creates no message, inquiry or AI call |
| Room/news/reaction/chat routes under `/api/messaging` | Authorized viewer / farm owner | Filter private rows before paging; private reply, handoff and wrong-answer report; producer support thread through existing conversation flow |
| `/api/messaging/attachments`, order inquiries | Participants / paid-order owner | Private validated images and order-bound problem report |
| `/api/source-analysis/config`, batches/sources/runs/review/drafts | Approved producer | Feature flag, farm-owned uploads, persisted asynchronous analysis, versioned private review/drafts |
| `POST /api/source-analysis/batches/{bid}/drafts/{did}/apply` | Owning producer | Idempotency key and product/draft versions; explicit copy to product detail, without changing price, stock or public status |
| `POST /api/media` | Authorized uploader | Validate and store public media; return application-served URI |
| `/admin` producers/capacity/orders/refunds/recovery | Operator | Approval, exception recovery, delivery and refund records; permission checks and action history |
| `/admin/farms`, users/lookup/tester routes, inbox | Operator | Controlled test-farm hiding, privacy-limited support lookup and producer support replies/read state |

**Example — create an order.** `POST /api/orders` includes an `Idempotency-Key`, product/option/stage, quantity, address and four recorded consent flags. A successful response contains the server's price and `status: "PENDING_PAYMENT"`. A later `POST .../deposit` returns `AWAITING_DEPOSIT`, `depositAccount`, `sellerInfo` and `depositDueAt`. `POST .../confirm-deposit` records the payment and returns `RESERVED`. If terms changed, `409` explains a reason such as `PRICE_CHANGED` or `SOLD_OUT`; the UI retains input and asks for reconfirmation.

**Example — a private question.** A consumer posts `{ "text": "배송은 언제예요?", "attachmentIds": [], "orderId": null, "productId": "p-house" }` to `/api/messaging/chats/{farmId}/messages`. `productId` is optional: the consumer app sends it when the chat was opened from a product page, so the AI answers from that product even when the farm sells more than one. It must be a published product of this farm, or the request returns 404 and the message is not saved. It is used only as AI evidence and is not stored; if `orderId` is also sent, the order's product wins. Evidence sufficient for a factual answer produces a labeled AI reply with `sourceSummary`; a sensitive or uncertain question instead has a forwarded handoff state and no fabricated answer. A wrong-answer report references the exact AI message and preceding question; repeat reports reuse the existing open escalation.

**Example — ship.** `POST /api/orders/{id}/ship` receives carrier and tracking number from the owning producer. It requires `PREPARING`; an invalid transition returns `409`. Reserved orders reach `PREPARING` through `POST /api/orders/producer/harvest-orders` with the selected `orderIds` and an `Idempotency-Key`, called from the Reserved tab of the orders screen (DEV-361). Only the farm's own orders are accepted (any other id returns `404` with no change); orders that are no longer `RESERVED` are skipped and the response reports the real moved count. The older per-period `harvest-start` endpoint (DEV-231) stays for older app builds.

### 2.5 Transaction and state flows

![Iteration 2 order lifecycle](images/i2-order-state.png)

Figure 3. Deposit, cancellation, fulfillment and refund transitions. The preparation edge is the producer's Start harvest action on the selected reserved orders (DEV-361, formerly per sale period in DEV-231); there is no automatic transition. Partial refunds are history/payment changes, not a new fulfillment state.

1. Checkout copies price, quantity, unit weight, recipient, address, delivery window and four consents into `PENDING_PAYMENT`.
2. Issuing deposit instructions locks product/allocation rows, rechecks terms and the farm's account, reserves boxes/grams, and starts a 24-hour `AWAITING_DEPOSIT` deadline.
3. A buyer's deposit report is a declaration, not verification. The farm checks its bank statement and confirms, creating `Payment` and `RESERVED`.
4. Unreported overdue deposits expire on access or an operator expiry call and release stock once. **Reported deposits are excluded from automatic expiry**; they remain awaiting confirmation/exception handling. Producer issue reasons are recorded without pretending confirmation succeeded.
5. Full cancellation before shipment releases eligible unshipped capacity once. Refund history records the amount and farm settlement. Partial refunds leave the order's fulfillment status and quantities unchanged; only a final full refund ends fulfillment.
6. Start harvest on the Reserved tab moves the selected `RESERVED` orders to `PREPARING` in one go, regardless of sale period, since a product has a single delivery window (DEV-361; idempotent, audited, unselected orders and awaiting deposits untouched). Shipping then works on those preparing orders. Shipment records carrier/tracking and moves reserved weight into shipped weight. Operator delivery confirmation precedes consumer receipt confirmation.

Repeated requests use the same idempotency key. Reusing a key with a different body is refused. Idempotency records expire after 24 hours; retry safety at that boundary also relies on persisted business state and unique constraints.

### 2.6 AI and source-analysis algorithms

**Existing text drafting and customer service.** `app/ai/service.py` removes personal contact/account data from selected input and requests structured output from Claude Haiku 4.5 when configured. Product prices and operational dates remain outside generated fields. Missing keys, invalid output or timeout permit manual drafting; no fallback is represented as real model output. CS answers simple known facts through rules first, sends only selected evidence to the provider, and hands pesticide/growing claims, subjective quality, compensation and uncertain delivery promises to the producer. Private shipping information and inquiry photos are excluded. The HTTP request is synchronous, but the service does **not** hold the thread row lock over the provider call (DEV-180). It first captures thread mode/version and farm AI enabled/settings version, calls the provider, then locks and refreshes before saving. Current paid-order ownership/farm/payment eligibility or following is checked again. Only unchanged mode and both versions permit the generated reply to commit; a takeover or a round trip through settings/mode discards the old answer and retains a direct-response-needed question. The configured answer timeout defaults to 7.5 seconds; network/provider failure still follows the explicit handoff path. This is distinct from the asynchronous source worker.

The full customer-service pipeline, answer checks, tests and known limitations are on [[AI Customer Support|AI-Customer-Support]].

![I3 AI reply authorization and version fence](images/i3-ai-reply-fence.svg)

Figure 4. Save-time fencing prevents late model results from overriding producer action; a provider response is not itself permission to persist it. Source: [consumer send transaction](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/server/app/messaging/service.py#L1015).

**Private source pipeline.**

1. An approved producer names target products, enters required variety/optional size/expected Brix, and uploads text/TXT, supported images/HEIC or PDF. Basic information is saved before attachment actions to avoid a race. Source files and product photos are separate inputs.
2. The current editor instructs the uploader to remove personal information before upload. New sources proceed without the former redaction-approval gate. Retained prepared-file/version protections do not make this a guarantee of automatic personal-data removal.
3. The worker claims persisted jobs with a lease and verifies source/revision/parser/prompt identity. Preprocessing handles orientation, PDF pages and bounded image crops; resource/format failures remain per-item failures. Preprocessor identity is `source-parser-v4`; extraction uses `source-v8-exact-numbers`, followed by refinement `source-refine-v7-farm-common`. Versioned, validated extraction candidates remain the input boundary for the second stage.
4. PDF processing admits the first 20 pages under the existing batch limits and reports skipped pages. OCR and stage-1 extraction use the shared bounded executor (default concurrency 4); extraction packs up to 4,000 characters and four source pages, retaining page/span citations. Non-hard page/chunk failures preserve successful candidates as PARTIAL, with separate OCR-page and extraction-chunk retry information. Authentication, budget, cancellation and stale-source fences remain hard failures; no uncertain paid call is automatically replayed. The current real provider is OpenRouter `google/gemini-3-flash-preview`; source images/PDF crops use the adopted Gemini OCR path and extraction. High-cost vision and automatic OpenAI fallback are disabled. Original product photos are not sent for visual inference; their optional one-line descriptions support placement only and do not become product facts or public captions.
5. Candidate-level evidence/revision/span/quotation, numeric and certification checks accept valid candidates only. Mixed acceptance ends `PARTIAL`, all rejected ends `FAILED`; an empty valid response is distinct. Diagnostics remain private. OCR quotation consistency does not establish that the original number was read correctly.
6. Merge duplicates while preserving provenance, then refine supported candidates into buyer-shaped modules under the shared evidence/numeric/content validators. Refinement records used/excluded candidates and a freshness identity; a changed candidate set invalidates old refinement. One-product batches may use permitted farm-common facts without turning them into product-specific facts. Expose conflicting/old claims for review; normalized distinct values require an explicit choice rather than an arbitrary winner. Direct producer edits outrank basic information, which outranks extraction. Reanalysis preserves direct edits and excluded items. Successful old results are not reused across incompatible parser/prompt versions.
7. Render 18 modules in the same detail renderer used by the buyer. Preserve section visibility, item exclusions, photo order and representative photo. Missing information remains empty; no price, stock, period, order or unsupported claim is invented.
8. A private save does not publish. Explicit apply checks farm ownership and batch/source/review/draft/product versions and copies permitted content/public-photo assets. A new product still needs required commercial details, bank account and supply approval for sale.

**Cost and failure control.** A PostgreSQL advisory lock reserves a conservative cost before transmission. Defaults cap evaluation at $1 and total feature spend at $5; actual use settles the reservation, while unknown cost/uncertain responses keep it reserved. Deleting a source does not delete spend history. Canceled/late work is discarded using lease/version checks. Retries are explicit when cost may have been incurred; failures never turn into mock success. The 120-second parser bound is not an end-to-end source-analysis latency promise. General extraction accuracy and farmer acceptance remain separate product questions. Development-set refinement comparisons do not establish end-to-end OCR/extraction quality. The I4 testing record reports measures for draft development and regression work and describes the evaluation tracks agreed with the TA. Sources: [preprocessor identity](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/server/app/source_analysis/preprocess.py#L22), [extraction prompt](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/server/app/ai/source_analysis.py#L43), [refinement prompt](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/server/app/ai/source_refine.py#L23), and [holdout v2 protocol](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/docs/spec/validation/source-final-holdout-i3-v2.md).

### 2.7 Concurrency, storage and privacy decisions

| Problem | Implemented mechanism | Consequence |
| --- | --- | --- |
| Last remaining box | Lock product, then period/option allocation; recheck limits in the transaction | Prevent overselling across competing deposits |
| Edits after order/payment | Persist copied unit price/weight/address/consents | Later catalog edits do not rewrite paid orders |
| Repeated cancellation/refund | Release counters, shipment guards and history | Eligible stock released once; shipped stock not restored |
| Concurrent product/settings edits | Optimistic versions, `STALE_VERSION` | Keep local input and reload latest version before retry |
| Duplicate request | User/scope/key, body hash and saved response | Same body replays; mismatched body conflicts |
| Late AI/source result | Thread mode/settings versions; source lease/revision checks | Producer takeover/direct edits are not silently overwritten |
| Private paging and previews | Filter by authorized viewer before counts/cursors | Other consumers' replies do not leak through lists |
| Inquiry photos | MIME/size checks, EXIF removal, participant checks, PostgreSQL storage; unbound expiry | Private attachments do not become public product media |
| Public/source media | Public uploads and independent applied photos use application routes; raw sources remain private R2 | Public-content lifecycle does not expose source documents |
| Replay analytics | Mask all inputs; mask personal text/fields on relevant routes; no network/console capture | Build-key opt-in only; this does not replace application authorization |

### 2.8 Paid-order entry and private reading lifecycle (DEV-245–253)

**Entry and command boundary.** The consumer order detail passes the farm and selected paid order into an explicit start command before reading history or enabling text/photos. The service ensures the unique farm/consumer thread and inserts `ThreadOrderContext` with conflict-safe reuse. A repeated request uses the same complete body/key and still revalidates authorization before replay. An unfollowed send must include an eligible `orderId`: absent context is 403; nonexistent, unpaid, foreign-consumer or wrong-farm orders are 404. Refunded/cancelled orders with payment history remain eligible. A context record does not create a formal inquiry, message, follow, AI result or mode/version change. GET list/history/photo paths remain read-only and participant-filtered; read advancement uses the existing authorized PUT command.

The route loads a fresh authorized head page and verifies consumer, farm and server `threadId` before consulting retained view metadata. One linked order is selected automatically; multiple linked orders require a choice. The composer stays disabled through initialization, preserves the correct source Back target, scopes upload/pending-send state to the selected order, retains text while removing the prior order’s photos on a context change, and distinguishes send retry from post-send read retry. Transient poll failures do not erase a failed send’s recovery action.

**In-memory ownership.** The consumer session owns `ChatViewStateStore`, bounded to 20 rooms and 30 idle minutes. Whitelisted snapshots contain message/thread/farm IDs, visible-neighbor offsets, oldest/newest loaded IDs, unseen/bottom flags, geometry and capture time. They contain no message body, private-photo URL/bytes, composer draft, token or recipient information. A consumer user/auth generation and exact visit lease guard saves and async results. Every new login, including equal-token relogin, logout, token loss/401 and WRONG_APP synchronously invalidates old authority. An ordinary same-session profile refresh preserves geometry; a hard reload starts with no retained view state. Terminal denial clears protected state, and a late rejection from an old visit cannot clear the new visit’s lease.

**Layout-driven restoration.** The shared `ChatThread` starts with the fresh head page. A historical snapshot loads fresh cursor pages until both the saved anchor/neighbor and oldest loaded boundary are found or authorized history ends. Cursor trails reject cycles/nonprogress; there is no arbitrary page-count cutoff. Merge/dedup retains saved message-sequence order and polling gap catch-up. Row positions are computed from measured heights and layout spacing, since a photo may change preceding height without triggering a later row’s position observer. Restoration applies the signed viewport offset, clamped to the current content/viewport, and completes through layout/scroll observations rather than a fixed sleep.

Initial scroll-to-end and read advancement are gated while restoring history. New arrivals retain the reader’s place and expose the existing latest-message control; bottom-pinned views stay latest. Delayed photo/text layout and prepends compensate the retained anchor until intentional wheel, drag, touch/scroll-key movement or choosing latest ends that old anchor correction. A missing primary ID uses a surviving saved visible neighbor, then documented clamped geometry in the same freshly authorized thread. An emptied history becomes a bottom-pinned empty view. Transient history failure exposes retry without overwriting the pending snapshot; auth failure removes it. Blur/unmount captures current metadata only through the current lease.

![I3 authorized private-chat restoration lifecycle](images/i3-chat-restoration.svg)

Figure 5. Authorization precedes metadata reuse. Read advancement occurs only under the visible/latest rules after restoration, and old-session callbacks never acquire a new lease.

| Responsibility | Source at this document’s reference |
| --- | --- |
| Start, order checks and current eligibility | [service.py](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/server/app/messaging/service.py#L761), [order_context.py](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/server/app/messaging/order_context.py) |
| Route initialization, order scope and visit guards | [consumer private-chat route](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/apps/consumer/src/app/%28tabs%29/chats/%5BfarmId%5D.tsx) |
| Session invalidation and response isolation | [session controller](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/apps/consumer/src/lib/chatSession.ts), [session provider](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/apps/consumer/src/lib/session.tsx), [API client](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/packages/api/src/client.ts) |
| Geometry, snapshot whitelist, bounded store and rendering | [chatViewState.ts](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/packages/ui/src/chatViewState.ts), [ChatThread.tsx](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/packages/ui/src/ChatThread.tsx) |
| Executed regression evidence and limits | [order chat](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/docs/evaluation/dev-242-order-chat-regression.md), [reading restoration](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/docs/evaluation/dev-243-scroll-restoration.md), [Testing Documentation](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/28feb94ac47b259b6a6299e9fd742b75e756a33d/docs/wiki/Testing-Documentation.md) |

### 2.9 Iteration 4 design changes

| Boundary | Implemented design and reason | Source |
| --- | --- | --- |
| Identity | The account service issues an operator-created credential and a restricted first-login session. Password changes invalidate previous sessions, followed by the existing consent gates. Migration `0036_password_login` adds the password-login schema. Removing the release evaluator UI leaves local development and UAT on their own setup paths. | [#675](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/675) · [#680](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/680) |
| Order and bank transfer | The short payment reference is allocated per farm for orders awaiting deposits. The producer still confirms the transfer against the bank record. A prefilled chat message starts a follow-up without sending automatically. Stable reservation-period identity and refresh on return reduce stale checkout data. | [#648](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/648) · [#649](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/649) · [#664](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/664) |
| Delivery data | Producer order responses redact recipient details once delivery is complete, including later refund states. Write paths continue to store canonical data. An invoice retry keeps its idempotent tracking result while applying the current privacy view. | [#676](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/676) |
| Editor persistence | The producer composer keeps saved drafts private, restores them when reopened and applies product and sales changes together after review. Pre-sale products use the selling request screen after editing. Save feedback and field-level scroll and highlighting help producers see what changed. | [#607](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/607) · [#666](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/666) · [#667](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/667) · [#673](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/673) · [#687](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/687) |
| AI drafts and chat | The source pipeline drafts editable content for producer review. Chat rules route supported questions to answers and hand off other requests under the defined policy. Capability checks track fixes for observed failures. Regression checks protect existing behavior. Producers review generated drafts before applying them. | [#637](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/637) · [#672](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/672) |


### 2.10 Iteration 5 design changes

The I5 changes add two server modules (`notifications`, `engagement`) and seven migrations (`0037`–`0043`) by December 4. Two more followed: `0044_thread_message_seq_index` (an index for the latest message per chat, #1046) and `0045_broadcast_operator_hide` (operators can hide a news post, #1091). The following decisions draw on the team's meeting records, reviews, specs and merged PRs through December 4. Implementation, distribution and verification may be at different stages. The matching user stories and acceptance criteria are in Section 5 of the [Requirements and Specifications](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Requirements-and-Specifications#5-functional-requirements).

| Boundary | Implemented design and reason | Source |
| --- | --- | --- |
| Producer order notifications (FEAT-18) | Order transactions only insert a `notifications` row (migration `0040_notifications`) in the same commit. A separate leased sender loop delivers it later, so a provider outage never changes an order. Farmers reported missing new orders. The team chose KakaoTalk first and SMS as fallback for failed KakaoTalk delivery or an SMS preference. NAVER Cloud SENS fits the current Railway deployment, which has no fixed outbound IP for the earlier provider. The provider sits behind a `Sender` interface (Section 3.1). Phone numbers are masked in logs and admin responses. Production sending is off (`NOTIFY_PROVIDER=none`) until templates and variables are set by a human; delivery in production is **not yet verified**. | [#875](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/875) · [#892](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/892) · [Team notes, Nov 27](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/wiki/meetings/2026-11-27-order-notifications-and-onestore-release.md) · [Team notes, Nov 29](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/wiki/meetings/2026-11-29-anr-telemetry-and-notification-provider.md) · [Order Notifications](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Order-Notifications) |
| Producer order cards and undo | Each producer order action records a before/after snapshot of transaction state in the existing audited `ManagerEvent` table. Undo restores the snapshot only if the order still matches the recorded "after" state (Section 3.2). Addresses and phone numbers are not copied into the snapshot. | [#819](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/819) · [Producer Order Undo](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Producer-Order-Undo) |
| Post-UAT order flow | Deposit confirmation moves an order straight to the shipping queue. Operators can retire UAT farms while keeping their history (migration `0037_post_uat`). | [#778](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/778) |
| Visibility | Test-account visibility (R-29) is applied in the read queries for farms, products, news, shares and AI context. Per-product hiding (migration `0039_product_visibility`) is a separate, audited flag that requires an idempotency key and the current product version. | [#827](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/827) · [#841](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/841) |
| Customer engagement | The `engagement` module stores follow receipts with a fan number allocated under a farm row lock. The first-follow welcome gives consumers a durable fan number and a reason to return. Temperature uses an explicit formula in integer tenths, and achievement progress derives from saved activity. Ratings require a completed, non-refunded order. Reports affect temperature after review. The release adds farm-specific badges and a private order note for qualifying top fans. Seasonal ranking and point scores are deferred (migrations `0042_customer_engagement`, `0043_farmer_notes`). | [#814](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/814) · [#931](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/931) · [Team/TA decisions, Nov 25](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/wiki/meetings/2026-11-25-ta-meeting-user-analysis.md) · [Customer Engagement](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Customer-Engagement) |
| Chat attachments | Emoticons are a fixed server-side catalogue (migration `0038_message_emoticons`). Consumer news replies reuse the private attachment table and its limits. | [#820](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/820) · [#835](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/835) |
| Source-preserving drafts | Representative-page review found that drafts could retain facts while losing the farmer's voice and connecting language. The combined setup keeps the source copy in a private draft and asks the producer to resolve source-bound checks before public application. Producers review every draft before publication, and manual entry stays available. The later OpenRouter Haiku step proposes paragraph boundaries for eligible prose. The server inserts blank lines only and falls back to the existing copy if validation or budget checks fail. | [#885](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/885) · [#958](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/958) · [Team review of generated pages, Nov 24](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/wiki/meetings/2026-11-24-pr-795-and-generated-page-review.md) · [Source-Preserving Drafts](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Source-Preserving-Drafts) |
| Monitoring | PostHog measures feature usage and JavaScript failures. A screen crash shows a retry screen, and server HTTP 500 reporting uses scrubbed error text without request data. For OneStore, native Android ANRs and crashes use Sentry in new builds because PostHog's Android ANR import depends on Google Play. The December 2 check verified web PostHog reporting. *(Updated 13 December.)* The store builds made on 2 December (consumer v13, farmer v10) include Sentry for Android ANRs and native crashes. Receipt in Sentry was confirmed only from a throwaway test build on an emulator on 7 December. OneStore approved the consumer build on 7 December, and it was released on 8 December. The farmer build (v10) was rejected on 7 December because the reviewer could not log in with the review account, resubmitted on 8 December, rejected again on 9 December for the same reason, and resubmitted on 10 December after the password was reset (Linear DEV-598). That request was canceled the same day and replaced by a later farmer build that also adds session replay; OneStore approved it on 11 December at 14:33 KST and it was released at 21:32 KST. Crash and ANR receipt from the store apps themselves is not yet confirmed, so PostHog JavaScript-thread freezes stay the fallback ([DEV-497 record](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/c0b79a0d/packages/analytics/tasks/DEV-497.md), [#1060](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1060)). | [#843](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/843) · [#877](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/877) · [#882](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/882) · [#899](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/899) · [Team notes, Nov 29](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/wiki/meetings/2026-11-29-anr-telemetry-and-notification-provider.md) · [Beta plan](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/wiki/Beta-Testing-Plan.md) |
| Consumer login and discovery | The welcome screen introduces the service on first entry. Protected actions open a sign-in sheet, and logged-out users can also sign in from the home header. Back navigation skips the intro. Home adds a farm browse row, and the profile emphasizes the farm photo, intro and story, with reservable products for visitors who want to buy. After the reference commit, the welcome screen also shows the Korean name 팜클럽 under the logo and the business-information footer below the fold, because the Kakao business channel review checks the website's first screen. | [#930](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/930) · [#938](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/938) · [#941](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/941) · [#947](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/947) · [#1024](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1024) |
| Producer sales terms and checkout | Sales terms stay on the product card so producers can edit dates without rebuilding a period. Periods with orders keep their IDs and order history and cannot be deleted. Capacity is managed by option rather than entered again for each period. Checkout asks the buyer to accept price, period or weight changes, and combines remaining stock with the 10-box cap. When + stops at the limit, the quantity sheet says why, and its total includes any separate shipping fee, so the number matches checkout. | [Capacity contract](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/spec/capacity-1.4.md) · [#802](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/802) · [#860](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/860) · [#862](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/862) · [#963](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/963) · [#1022](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1022) |
| Private chat and farm news | Farmers and three Alpha testers reported confusion between news and private questions. Consumers start product inquiries from Chats and open the news feed from farm views. The 24-hour support chip follows the server-reported AI reply mode. News replies stay private and can be opened by post. Producers can quote a forwarded question directly from its reply request. Copy applies to the selected message. Consumers can tap a farm or AI message to get a reply and copy bar, or hover on desktop; nothing is shown before that, keeping the rule against always-visible bubble icons. A producer toast timer dismisses only the toast instance that created it, so a stale timer cannot hide a more recent confirmation. | [Alpha triage, Nov 30](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/wiki/meetings/2026-11-30-alpha-testing-and-fix-triage.md) · [Conversation UI contract](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/spec/conversation-ui-1.6.md) · [#802](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/802) · [#949](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/949) · [#951](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/951) · [#957](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/957) · [#969](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/969) · [#1021](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1021) |
| One product editor | Every product opens in the combined product editor, including products a farmer typed in by hand, so producers learn one screen and the older editor is no longer maintained. | [#974](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/974) |
| Consumer home order and order details | The home farm row lists farms with citrus in season first, and upcoming or ended products stay in the home list with a status overlay instead of disappearing. On order details awaiting deposit, reporting the deposit is the main action and cancelling is a secondary link that names the reservation first; Back stays inside the app when there is no browser history. These came from Alpha and UAT feedback. | [#1008](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1008) · [#1015](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1015) · [#995](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/995) · [#1013](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1013) · [#989](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/989) |
| Product and farm photos | Farmer QA found that a fixed crop hid parts of product photos. Product detail and farm views fit landscape and portrait images and reuse the fullscreen viewer. Producer photo selection gives a specific message for denied permission or picker failure. Figma sync remains pending. | [Farmer QA, Nov 26](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/wiki/meetings/2026-11-26-beta-farms-and-onestore-status.md) · [#950](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/950) |
| Native store builds and uploads | The Android store build limits permissions to features the apps use. Bundled postcode search avoids relying on the web-only picker, and native multipart uploads use XMLHttpRequest with corrected image types after the store review exposed failures. Store builds require business information, and the browser remains the Alpha/Beta fallback. | [Native builds ADR](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/spec/tech-design/adr/0013-eas-native-builds.md) · [Team/TA decisions, Nov 25](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/wiki/meetings/2026-11-25-ta-meeting-user-analysis.md) · [#767](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/767) · [#830](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/830) · [#837](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/837) · [#869](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/869) |
| Beta measurement and outage response | The team defined each metric from a user task and records what it measures. The web and OneStore channels have distinct telemetry coverage, with test traffic and message content excluded from evaluation metrics. During an outage the team checks logs, restores a verified deployment if necessary, verifies a core task and updates testers. Chat falls back to the farmer and drafting retains input for retry or manual entry. Failover is manual. | [Team/TA decisions, Nov 25](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/wiki/meetings/2026-11-25-ta-meeting-user-analysis.md) · [Beta plan](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/docs/wiki/Beta-Testing-Plan.md) |

### 2.11 Figma v6 frames for I5 screens

Source: the [Figma v6 debt register](https://linear.app/sswp6/issue/DEV-430), completed sync issue records and PR `Figma:` lines checked on December 2 and updated on December 4. The status below reports the source records. File: [Farmclub Figma v6](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G).

| Screens | Figma v6 frame | Status |
| --- | --- | --- |
| Producer product editor (in-place edit, added-item highlight) | [770-7216](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=770-7216) | Synced (DEV-288, DEV-373) |
| Chat interaction controls | [766-7427](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=766-7427) | Synced (DEV-290) |
| Sold-out notice, depositor name, chat entry | [768-7149](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=768-7149) | Synced (DEV-347) |
| Admin ID-login setup for an existing producer | [766-3820](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=766-3820) | Synced (DEV-439) |
| Producer shipping queue and farm AI reply | [767-7466](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=767-7466) | Synced (DEV-443) |
| Consumer farm AI reply | [767-7569](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=767-7569) | Synced (DEV-443) |
| Brand assets | [770-3860](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=770-3860) | Present; visual differences under design review (DEV-357) |
| Follow welcome, customer challenges | [787-4021](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=787-4021) · [787-3820](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=787-3820) · [780-3821](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=780-3821) | Synced (DEV-465, #814) |
| Login and account states | [Consumer login](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=752-8404) · [Producer login](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=752-8622) · [Consumer account labels](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=760-3785) · [Consumer account screen](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=656-2) | Synced per the relevant design issue. |
| Producer account settings and guide | [Account settings](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=667-66) · [Password states](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=762-7124) · [Help and guide](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=764-7149) | Synced per the relevant design issue. |
| Support and operator inbox | [Consumer support row](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=654-2) · [Empty support state](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=110-1744) · [Support conversation](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=586-6598) · [Operator inbox](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=486-6165) · [Consumer badge](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=762-7285) | Synced per the relevant design issue. |
| Privacy excerpts and postcode search | [Consumer privacy excerpt](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=481-7756) · [Producer privacy excerpt](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=481-8176) · [Checkout address](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=118-2309) · [Saved address](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=118-2935) · [Search states](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=762-7176) | Synced per the relevant design issue. |
| Checkout change confirmation, handoff reply request | — | **Pending** (DEV-430) |
| Producer order cards, news post cards, emoticons, attachment panel | — | **Pending** (DEV-470) |
| Error retry screen, chat safety notice | — | Implementation merged. Figma sync still unverified in the issue record. |
| Admin product hide/show | — | **Pending** (DEV-480) |
| Sales management sheet | — | **Pending** (DEV-488) |
| Product and farm photo layout, fullscreen viewer and photo-picker errors | — | **Pending** in the Figma debt register (December 2) |
| Consumer welcome screen (SCR-00) | — | **Pending** (DEV-526) |
| Fan card badges, farmer's note, redesigned farm profile | [Consumer fan card and note](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=824-4001) · [Consumer farm profile](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=824-4002) · [Producer top fan and note](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G?node-id=824-7332) | Sync issue records actual app captures in Figma on December 2. |
| Consumer home farm browse row | — | **Pending** (DEV-533) |
| Combined product setup (source-preserving flow) | — | **Pending** (DEV-502) |
| Consumer farm profile after the stat, follow-sheet and link changes | — | **Pending** (DEV-563) |
| Quantity sheet limit reason and shipping-inclusive total | — | **Pending** (follow-up recorded in PR #1022) |
| Consumer chat reply bar and desktop reply icon | — | **Pending** (follow-up recorded in PR #1021) |
| Producer share card (DEV-369), Figma node CI check (DEV-89) | — | Not synced: design decision and tooling remain open; excluded in the DEV-430 triage |

## 3. Design Patterns

This section presents two patterns from the I5 code in full: Strategy (3.1) and Memento (3.2). Each has a class diagram, a code excerpt, the problem it solves and the reason for choosing it. Code excerpts are shortened (`...`) and link to the I5 reference. Section 3.3 keeps the earlier candidate table.

### 3.1 Strategy — notification senders (FEAT-18)

**Problem.** The server must send KakaoTalk Alimtalk messages to producers through an outside provider. The provider can change, and it did: on 29 November the team replaced SOLAPI with NAVER Cloud SENS because SOLAPI required a fixed outbound IP that Railway does not have ([Order Notifications](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Order-Notifications)). Local runs, CI and production before template approval must not send anything. The sender loop's retry and lease logic must not depend on any one provider.

**Design.** `Sender` is the strategy interface. `SensSender` and `NoopSender` are concrete strategies. The sender loop (`worker.run_once`) is the context: it calls only `sender.send()` and turns the returned `SendResult` into a retry, `SENT` or `FAILED`. `build_sender` picks the strategy from the `NOTIFY_PROVIDER` setting. Tests pass in a `FakeSender`.

```mermaid
classDiagram
    class Sender {
        <<Protocol>>
        +send(message: OutgoingMessage) SendResult
        +close() None
    }
    class SensSender {
        +send(message) SendResult
        +close() None
    }
    class NoopSender {
        +send(message) SendResult
        +close() None
    }
    class FakeSender {
        <<test>>
        +send(message) SendResult
    }
    class worker {
        +run_once(sender: Sender) int
        +start()
    }
    class build_sender {
        <<factory>>
        +build_sender(settings) Sender
    }
    Sender <|.. SensSender
    Sender <|.. NoopSender
    Sender <|.. FakeSender
    worker --> Sender : uses
    build_sender ..> SensSender : NOTIFY_PROVIDER=sens
    build_sender ..> NoopSender : otherwise
```

Code ([`sender.py`](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/server/app/notifications/sender.py), [`worker.py`](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/server/app/notifications/worker.py)):

```python
# server/app/notifications/sender.py
class Sender(Protocol):
    def send(self, message: OutgoingMessage) -> SendResult: ...
    def close(self) -> None: ...

class NoopSender:
    """NOTIFY_PROVIDER=none. Sends nothing."""
    def send(self, message: OutgoingMessage) -> SendResult:
        return SendResult("skipped", "provider_disabled")
    def close(self) -> None:
        return None

def build_sender(settings: Settings, transport=None) -> Sender:
    if settings.notify_provider == "sens":
        from app.notifications.sens import SensSender
        return SensSender(access_key=..., secret_key=..., service_id=..., transport=transport, ...)
    return NoopSender()

# server/app/notifications/worker.py
def run_once(sender: Sender, batch: int = BATCH) -> int:
    jobs = claim(batch)
    for job in jobs:
        try:
            result = sender.send(job.message)
        except Exception as exc:  # a sender bug must not stop the loop
            result = SendResult("retry", type(exc).__name__)
        finish(job, result)
    return len(jobs)
```

**Why Strategy over the alternatives.** An `if provider == ...` branch inside the sender loop would mix provider code with the lease and retry logic, and every provider change would touch the loop. Calling the provider directly from the order code would make an order depend on an outside service, which AC-18-3 forbids. With Strategy, the loop only knows the `Sender` interface, the choice is made once in `build_sender`, and tests can pass in a fake sender.

**Justification and benefits.**
- *Provider change stayed local.* The SENS switch ([#892](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/892)) added `sens.py` and changed `build_sender`. The lease, retry schedule and `finish` logic in the loop, and all order code, did not change. The worker did change how it builds the message, because SENS needs the full template text instead of variables only.
- *Errors become values.* Every strategy returns one of `sent`, `retry`, `failed` or `skipped` instead of raising. The context keeps one retry policy (1, 5, 30 minutes) for all providers (AC-18-6).
- *Safe by default.* Without `NOTIFY_PROVIDER=sens`, `NoopSender` records `SKIPPED` and nothing leaves the server. This covers local runs, CI and production before template approval (AC-18-3).
- *Testable.* `tests/test_notifications.py` injects a `FakeSender` and a `Broken` subclass to check retries and loop survival without network calls. `tests/test_notifications_sens.py` tests `SensSender` with a fake transport.

**Trade-off.** The interface fits one message shape (`OutgoingMessage`: template code, finished body, buttons). A provider that needs a very different request would change that shape and the code that builds it, as SENS did.

### 3.2 Memento — producer order undo (FEAT-09, FEAT-17)

**Problem.** Producers asked to undo a mistaken deposit confirmation, rejection, shipment or refund mark ([Producer Order Undo](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Producer-Order-Undo)). Each action changes many fields on `Order`, `Payment` and `Refund`, and may release or reclaim stock. Writing a hand-made inverse for each action would be error-prone. An undo must also never overwrite a later change, such as a new tracking number or another order taking the released stock.

**Design.** `undo.record_action` is the originator wrapper. It takes a snapshot (the memento) of the order's transaction state before and after running the action, and stores both in an audited `ManagerEvent` row (the caretaker). `undo_action` restores the "before" memento only if the order still equals the stored "after" memento and a restore check (`_restore_blocker`) passes. Otherwise it returns `409 UNDO_CONFLICT`. A newer action marks the older memento `SUPERSEDED`, so only the last action can be undone.

```mermaid
classDiagram
    class Order {
        <<originator state>>
        status, paid_at, shipped_at, ...
        carrier, tracking_number, released_quantity
    }
    class Snapshot {
        <<memento>>
        order: STATE_FIELDS
        payment: PAYMENT_FIELDS
        refunds: id, settled_at
    }
    class ManagerEvent {
        <<caretaker>>
        event_type = orders.producer_action
        result = before, after
        status = SUCCEEDED | SUPERSEDED | UNDONE
    }
    class undo {
        +record_action(db, farm_id, actor_id, order_id, kind, run)
        +undo_action(db, farm_id, actor_id, order_id, action_id)
        -_snapshot(db, order) dict
        -_restore_blocker(...) str
    }
    class router {
        confirm_deposit / reject_deposit / ship / refund ...
    }
    router --> undo : wraps each action
    undo --> Snapshot : creates and restores
    undo --> ManagerEvent : stores before/after
    Snapshot ..> Order : copy of
```

Code ([`undo.py`](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/server/app/orders/undo.py), [`router.py`](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/a18080d7/server/app/orders/router.py)):

```python
# server/app/orders/undo.py
# Only transaction state is kept. Addresses, phones and recipient names are not copied.
STATE_FIELDS = ("status", "paid_at", "shipped_at", ..., "carrier", "tracking_number", "released_quantity", ...)

def _snapshot(db: Session, order: Order, ...) -> dict:
    return jsonable_encoder({
        "order": {key: getattr(order, key) for key in STATE_FIELDS},
        "payment": {key: getattr(payment, key) for key in PAYMENT_FIELDS} if payment else None,
        "refunds": [{"id": row.id, "settled_at": row.settled_at} for row in refunds],
    }, ...)

def record_action(db, farm_id, actor_id, order_id, kind, run) -> ProducerOrder:
    order = _locked_order(db, farm_id, order_id)          # row lock
    before = _snapshot(db, order)
    run()
    db.flush()
    after = _snapshot(db, order)
    if before != after:
        ...  # mark the previous action SUPERSEDED
        db.add(ManagerEvent(event_type=EVENT, target_id=order_id, status="SUCCEEDED",
                            result={"before": before, "after": after}, ...))
    ...

def undo_action(db, farm_id, actor_id, order_id, action_id) -> dict:
    order = _locked_order(db, farm_id, order_id)
    event = db.get(ManagerEvent, action_id)
    ...
    if event.status != "SUCCEEDED" or event.result["after"] != _snapshot(db, order):
        raise conflict("UNDO_CONFLICT", "다른 처리가 이어져 실행 취소할 수 없어요. ...")
    before = event.result["before"]
    if blocker := _restore_blocker(db, order, farm_id, before["order"], lock=True):
        raise conflict("UNDO_CONFLICT", blocker)
    ...  # restore fields from `before`, reclaim stock if needed

# server/app/orders/router.py
result = undo.record_action(db, farm.id, user.id, order_id, "confirm_deposit",
    lambda: service.confirm_deposit(db, order_id, farm_id=farm.id, confirmed_by="PRODUCER"))
```

**Why Memento over the alternatives.** The Command pattern would give each action its own undo method, so every new producer action would need a matching inverse, and each inverse would be a new place to forget a field or a stock change. Full event sourcing would let us replay any history but would require storing orders as event streams, a much larger change than one undo button needs. A snapshot of the transaction fields works for every action the same way, and comparing it with the current state is a simple check for later changes.

**Justification and benefits.**
- *One undo for every action.* Each route wraps its existing service call in `record_action`. The undo does not need to know what the action did, so adding a new producer action needs no new inverse code.
- *A safe restore.* Comparing the current state with the stored "after" memento detects any later change (a tracking edit, a new deposit report or another undo) and refuses with `409` instead of overwriting it. `_restore_blocker` rejects a restore that would break other invariants, for example when stock released by a cancellation was already reserved by another order.
- *Privacy and audit.* The memento holds transaction fields only, so the audit row stores no recipient names, addresses or phone numbers. The existing `ManagerEvent` table keeps who acted and when, and no new table was needed.
- *Tested.* `tests/test_producer_order_undo.py` covers the restore and conflict paths, for example `test_AC_09_9_cancel_undo_refuses_atomically_when_other_order_consumed_capacity` and `test_AC_17_9_tracking_edit_invalidates_shipment_undo_atomically`.

**Trade-off.** The memento lists its fields explicitly in `STATE_FIELDS`. A new transaction column on `Order` must be added there, or undo will silently not restore it. Only the last action per order can be undone.

### 3.3 Other patterns in the code (candidates from I3)

| Pattern | Problem and participating code | Benefit / trade-off |
| --- | --- | --- |
| Adapter | Legacy AI callers use `app/ai/service.py`; source workers use `app/ai/source_analysis.py`, with structured provider responses | Provider details stay server-side and isolated; adapters still need strict output validation |
| Service layer | Routers delegate to domain `service.py` functions | Shared invariant/transaction logic across operator and owner routes; service boundaries must avoid circular coupling |
| Optimistic concurrency | Product, source workspace and AI settings versions | Detect stale saves without long editing locks; clients must preserve input and reconcile |
| Idempotent command | `core/idempotency.py` plus stored result/hash | Retry safely after response loss; bounded retention and business constraints remain necessary |
| Snapshot | `Order` copied commercial/delivery fields; private `ProductWorkspace` | Stable transaction terms and deliberate publication; requires explicit update semantics |

The two I5 patterns above are the full discussion. The idempotent-command and optimistic-concurrency candidates still apply to the I5 code: for example, the admin product hide/show endpoint ([#841](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/841)) requires both an idempotency key and the current product version.

## 4. Implementation Status

| Capability in the I4 reference | Current implementation boundary |
| --- | --- |
| Account entry and onboarding | Kakao and operator-issued ID/password entry feed shared consent, consumer profile and producer application gates. Local seed sign-in is available in development and Mock. |
| Direct bank transfer | Instructions, deposit report/confirmation, deadline exceptions, issue reasons and farm refund-settlement records; no automatic bank reconciliation or custody |
| Source workspace | API/worker and editor integrated; private save, explicit apply, original-photo placement and compatible legacy renderer; manual verification of omissions/numeric OCR remains necessary |
| Operator tools | Browser session/proxy plus producer/capacity/farm/user/inbox operations and a read-only AI cost view by feature (server AI calls are recorded on call; CI reports spec-check tokens with a dedicated token); shared admin identity and limited attachment presentation |
| Media/share/brand | Public media storage/delivery, private source storage, approved-farm Open Graph preview and approved brand assets |
| Communication | Wrong-answer reports, consumer/producer farmclub support, news confirmation/soft delete, insertion-sequence ordering, authorized paid-order entry and session-scoped reading restoration; source-aware Back and explicit order/photo context |
| Deployment/analytics | Vercel clients/admin and Railway API/worker; build-key-enabled PostHog client events and masked replay |
| Remaining scope | Automatic deposit matching, courier integration, notifications, automatic eight-day completion/scheduled refunds, individual operator attribution, Sentry/Langfuse and server PostHog events are not wired |
| Fulfillment | `RESERVED` → `PREPARING` happens only when the producer starts harvest on the selected orders in the Reserved tab (DEV-361; all selected by default); there is no per-order status button or automatic transition |

The [I4 testing record](https://github.com/snuhcs-course/swpp-2026-project-team-06/wiki/Testing-Documentation#iteration-4--hardening-and-user-acceptance-testing) records the functional checks, pilot observations and participant outcomes for this implementation.

**I5 changes to the table above (reference `a18080d7`).**
- *Notifications:* producers now get Alimtalk for new orders and deposit reports (FEAT-18). *(Updated 13 December.)* The two templates were registered on 11 December and are awaiting Kakao review; production sending stays off until then, and production delivery is **not yet verified**. Consumer notifications, app push and web push remain out of scope.
- *Monitoring:* Server failures go to PostHog. The December 2 check verified web PostHog reporting. *(Updated 13 December.)* The store builds made on 2 December (consumer v13, farmer v10) include Sentry for Android ANRs and native crashes. Receipt in Sentry was confirmed only from a throwaway test build on an emulator on 7 December. OneStore approved the consumer build on 7 December, and it was released on 8 December. The farmer build (v10) was rejected on 7 December because the reviewer could not log in with the review account, resubmitted on 8 December, rejected again on 9 December for the same reason, and resubmitted on 10 December after the password was reset (Linear DEV-598). That request was canceled the same day and replaced by a later farmer build that also adds session replay; OneStore approved it on 11 December at 14:33 KST and it was released at 21:32 KST. Crash and ANR receipt from the store apps themselves is not yet confirmed, so PostHog JavaScript-thread freezes stay the fallback ([DEV-497 record](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/c0b79a0d/packages/analytics/tasks/DEV-497.md), [#1060](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/1060)). Langfuse remains pending.
- *Fulfillment:* deposit confirmation now moves an order straight to the shipping queue (DEV-443), and producers can undo their last order action (Section 3.2).
- *Still out of scope:* automatic deposit matching, courier integration, automatic eight-day completion and scheduled refunds, and individual operator attribution.

## 5. Running Locally and Source Map

### 5.1 Reproduce the system

Use Node 24 with npm workspaces, Python 3.12 with uv, and PostgreSQL 16. Run `npm ci` at the root and `uv sync --frozen` under `server/`. Set a disposable local `DATABASE_URL`, migrate with `uv run alembic upgrade head`, then seed only that database with `uv run python -m app.core.seed --reset`. Set `MOCK_LOGIN_ENABLED=true` and `FIXED_NOW=2026-10-07T10:00:00+09:00` for the seeded scenario. Start `uv run uvicorn app.main:app --host 127.0.0.1 --port 8000` under `server/`.

Start the apps directly with Expo CLI and `EXPO_PUBLIC_API_MOCK=0`, API URL `http://127.0.0.1:8000`, consumer/producer URLs on ports 8081/8082, and an empty shared-Mock URL. **Root `npm run dev` intentionally starts the shared Mock instead**, regardless of a requested real-API flag; it is the lighter UI demonstration path.

For local operator tools, generate an admin token against the same disposable database with `uv run python -m app.accounts.admin_token`, keep it in a local environment variable, choose `ADMIN_WEB_PASSWORD`, and start `node scripts/admin-web/server.mjs` with `FARMCLUB_API_URL` set to the local API. Open port 8090 `/login`. Do not commit credentials.

Optional source jobs require `SOURCE_ANALYSIS_ENABLED=true`, an API and worker with the same database/storage and a deliberately chosen provider. Local mock analysis accepts only the documented fixed mock fixture, not arbitrary uploaded documents. Real source analysis requires server credentials, budget and model/OCR provisioning; it is not enabled by ordinary Mock startup. With the feature disabled, the legacy product editor/manual route remains available. Detailed deployment/configuration instructions are in [server/README](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/server/README.md).

**Reproduce the recorded I3 demonstration.** Use the separate [iteration-3-demo README](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/iteration-3-demo/README.md), whose product snapshot is `efa684b4`, rather than assuming the recording represents later main changes. It documents `make setup`, `make db` and the named disposable demo database startup, required runtime/configuration and manual/AI fallback labels. The [demo-i3 release](https://github.com/snuhcs-course/swpp-2026-project-team-06/releases/tag/demo-i3) and [static demo site](https://demo.farmclub.kr/) retain the existing story/consumer/producer/operator videos. The recorded harvest/shipment flow uses fictional seeded data and no actual bank transfer. This documentation audit checked published artifacts without starting/resetting a database or rerecording.

### 5.2 Source navigation

| Topic | Primary source |
| --- | --- |
| Router registration / configuration | `server/app/main.py`, `server/app/core/config.py` |
| Identity / roles | `server/app/accounts/`, `server/app/core/security.py` |
| Catalog / transaction invariants | `server/app/catalog/`, `server/app/orders/` |
| Messaging / support / private media | `server/app/messaging/`, `server/app/admin/` |
| Source jobs / publication | `server/app/source_analysis/worker.py`, `service.py`, `models.py`, `preprocess.py`, `budget.py` |
| Provider adapters | `server/app/ai/service.py`, `server/app/ai/source_analysis.py`, `server/app/ai/source_refine.py` |
| Operator UI / proxy | `scripts/admin-web/` |
| Public media | `server/app/media/` |
| Database evolution | `server/migrations/versions/0001`–`0045` |
| Clients / shared code | `apps/consumer/`, `apps/producer/`, `packages/api/src/`, `packages/ui/src/`, `packages/analytics/src/` |
| Product contracts | `docs/spec/functional/`, `docs/spec/source-integration.md`, `docs/spec/source-editor.md`, `docs/spec/conversation-ui-1.6.md` |

Where older source documents contain dated decisions, use their current-contract notices and the implemented code at this document's commit. Diagram sources (`images/i2-*.dot`) are retained alongside exported figures for future maintenance.


### Reservation period identity (DEV-336, AC-05-4)

Period updates match existing rows by stageId, reject unknown or duplicate IDs, and delete only omitted IDs. Rows without an ID create new periods. Date order determines sequential labels; reservations and order snapshots remain attached to the original period ID. Deletion locks (since DEV-489 dates of a period with orders may change) and allocated-stock checks use that ID.


### Consumer price freshness (DEV-337, AC-08-8)

Returning to home/product reloads current prices and availability. Product reservation stays disabled during refresh/failure, with retry on failure. Checkout displays an informational old/new unit-price notice when its initial authoritative load differs from the product price. Subsequent changes still use the existing server conflict response and explicit “Reserve at updated price” action, preserving form inputs.


### Chat navigation history (DEV-340, FEAT-12)

A conversation header consumes an existing back-stack entry. If opened directly, it replaces the route with the product, farm-info or order fallback. Repeated product → chat → Back → Back leaves the product rather than returning to the same chat.


### Message order and oracle version (DEV-244, AC-12-8)

Private 1:1 messages, page boundaries and read watermarks follow persisted sequence, including equal timestamps and opposing lexical IDs. Dates still derive from createdAt. News pagination retains its timestamp/ID contract. The prospective v1.1 oracle in docs/evaluation/i3-journeys/versions/v1.1 preserves the complete frozen v1.0 record and historical failure, and awaits PM adoption for future UAT.
