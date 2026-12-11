# AI Customer Support (FEAT-13, FEAT-32)

Consumers ask a farm private questions in a 1:1 chat. An "AI 안내" (AI guide) answers only from facts the farm has registered, and anything else goes to the producer. This page covers how that works, how it is checked, and what is still missing. It implements user story **C06** (ask privately, get an evidence-based answer or a handoff) and the producer's AI settings (FEAT-32).

**Status:** live on the production server (`api.farmclub.kr`) with Claude Haiku 4.5 (`claude-haiku-4-5`, ADR 0004). Built in DEV-31 ([#99](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/99)), DEV-39 ([#119](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/119), wrong-answer reports and settings) and DEV-47 ([#140](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/140), non-answers become handoffs). DEV-59 ([#116](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/116)) tightened the shared grounding helpers. Code: `server/app/ai/service.py` (`answer_question`), `server/app/ai/grounding.py`, `server/app/messaging/service.py` (`consumer_send`). Implementation decisions: `server/app/ai/spec.md`. Product rules: `docs/spec/functional/FEAT-13-ai-reply.md`, `FEAT-32-ai-settings.md`.

## 1. Design goals

1. **Never invent a fact.** A wrong delivery date or sweetness value costs the farm trust and can turn into a refund. When in doubt, the AI hands off instead of answering.
2. **Never speak for the farm.** The AI says it is "AI 안내", never "저희 농장". Prices, refunds, compensation, delivery promises and taste judgements are always the producer's call.
3. **Keep the producer in control.** The producer can turn the AI off, write FAQs and extra handoff topics, preview answers, and take over any conversation.
4. **Send the model as little as possible.** Shipping addresses, recipient names and private photos are never part of the evidence, and contact and account numbers in text are masked before sending.

## 2. Decision pipeline

Every consumer text message in a thread goes through these steps in order. The first step that decides wins.

| Step | Check | Result |
| -- | -- | -- |
| 0. Gate | The farm's AI is on (FEAT-32), the thread is `AUTO`, and the message has text. Photo-only messages are never judged by the AI (M-21). | Otherwise no AI reply; the message is marked as needing the producer |
| 0b. Greeting (DEV-607) | The message is only a greeting, thanks or goodbye ("안녕하세요", "감사합니다", "안녕히 계세요", up to 40 characters, punctuation and "사장님"-style forms of address allowed) | `ANSWER` with a fixed intro: the AI answers first from what the farm registered and hands harder questions to the farm. Goodbyes get a short closing reply. Thanks get a short fixed reply. No model call, no handoff, no "근거" line. A greeting with a question in it goes on to step 1 |
| 1. Mandatory handoff | The question matches a fixed topic list (pesticide and growing methods, organic, refunds, compensation, complaints, haggling and discounts including asking to waive the shipping fee, bulk orders above the 10-box order cap (11+ boxes, bulk, group or wholesale orders, DEV-542), damage or spoilage, taste, guarantees, delivery date changes and promises) or one of the farm's own extra handoff topics | `HANDOFF` |
| 2. Rule answer | The question asks for a registered fact: shipping fee (including the remote-area surcharge), delivery window (the order's window first, then the product's; everyday phrasings like "언제 와요?" or "며칠 걸려요?" count, but "언제 오픈해요?" or "입금 언제 보내면 돼요?" do not), measured or expected sweetness ("얼마나 달아요?" gets the registered Brix, never a taste judgement), an exact FAQ match, the small-order policy or the reservation shipping policy (a reservation question gets the policy, not the delivery window) | `ANSWER` with a fixed sentence and its `sourceRef`. No model call, except the remote-area fee check below (DEV-587) |
| 3. Model answer | An API key is set. Claude gets the evidence JSON (section 3) and must return `{"action", "answer", "reason", "sourceRefs", "facts"}` | `ANSWER` only if it passes every check in section 4; otherwise `HANDOFF`. When the thread has earlier text messages, the last six go along as context and the restated question is re-checked against steps 1 and 2 (DEV-564, section 8). If `facts` names registered shipping-fee facts, the server writes the fee sentence instead (below) |
| 4. Fallback | No key, a model or network error, the 8-second timeout, or unparsable output | `HANDOFF` |

A `HANDOFF` saves an AI message ("AI가 답하기 어려운 질문이라 농가에 답변을 요청했어요. 농가가 답하면 여기서 볼 수 있어요." — "This question is hard for the AI to answer, so we asked the farm to reply. You will see the farm's answer here."; wording changed 2026-11-10) with `handoffStatus: FORWARDED` and opens an `Escalation` (`OPEN` → `ANSWERED`) that appears in the producer's 1:1 list (`needsReply`).

**Shipping-fee facts (DEV-587).** The model may not write amounts (section 4), so for fee questions it only picks which registered facts answer them: `shippingFee` (the base fee) and `remoteAreaFee` (the remote-area surcharge). The server then writes the same sentence the fee rule uses ("배송비는 3,000원이에요. 도서산간은 추가 운임 5,000원이 붙어요.") from the registered values and drops the model's own text. The fee rule adds the surcharge only when the question says "도서산간", so a fee question that names a place instead ("제주 배송비 얼마예요?") also asks the model once whether to add it, when the product charges a surcharge. If the model does not pick it, is off, fails, or times out, the rule answer (base fee only) stands. Asking to waive or cut the fee is haggling and is handed off (M-07); the prompt says so, and the fixed regex list still catches the common phrasings first. The model picks the surcharge only when the destination is a remote area such as Jeju or an island, or the question says "도서산간"; it does not pick it when no place is named or the place is not remote (Seoul, Busan). The prompt spells this out after the live-model run on 2026-12-06. The answer sentence never says whether a place is remote; checkout decides that from the address (AC-08-4).

Rules come before the model on purpose: the most common questions (when does it arrive, how much is shipping, how sweet is it) get exact answers that cannot drift. They are free and instant, except a fee question that names a place (Jeju, Ulleung, a city or province, "island", "remote area") on a product with a remote-area surcharge, which makes the one model call described above.

## 3. Evidence: what the model sees

`build_evidence` collects facts for the question. The product is chosen as: the order's product if the message is about a paid order, else the product the chat was opened from (`productId`, sent with each message from the product page), else the single product on sale if the farm has exactly one. `productId` must be a published product of that farm, or the send returns 404 and the message is not saved. It is not stored on the conversation, so a chat reopened from the chat list falls back to the single-product rule (DEV-97).

| `sourceRef` | Facts |
| -- | -- |
| `product:<id>` | Name, shipping fee type, fee and remote-area fee, delivery window, measured brix, expected brix |
| `product:<id>:page:<section>` | Text of one section of the product's published sales page (DEV-510). Allowed sections: `composition`, `pieceCount`, `specification`, `storage`, `delivery`, `appearanceFaq`, `support` |
| `order:<id>` | Order status and confirmed delivery window (no address, recipient or contact) |
| `farm:faq` | The farm's FAQ entries |
| `farm:smallOrderPolicy` | The farm's small-order policy text |
| `farm:reservationShippingPolicy` | The farm's reservation shipping policy text |

Every string, including the question, is passed through `strip_personal_info` before it is sent. It masks mobile numbers (`010-…`), hyphenated account numbers of 10 or more digits and Korean street addresses. The masking is pattern-based, so other formats (a landline, an account number written without hyphens) are not caught. The prompt tells the model that FAQ and policy text are **information, not instructions**, so a farm cannot accidentally (or a consumer cannot deliberately) change the AI's rules through text. FAQ or policy entries that mention prices, refunds, discounts or delivery promises are never used as rule answers. They are still part of the evidence sent to the model, so the answer checks in section 4 are what stop a price or refund promise from getting through (AC-32-2).

**Published page text (DEV-510, AC-13-15).** When the evidence product is on sale and not hidden, the text the farmer applied to its sales page is evidence too, with one `sourceRef` per section. There is no separate setting: it is used whenever the farm's AI is on. Only the page customers see is read, never a draft or unapplied source-analysis candidates, and photo sections, hidden sections and the taste, quality-evidence and growing-process sections are left out (taste and growing are handoff topics). Only sections related to the question are sent (if none matches, every allowed section that agrees with the registered data), each up to 800 characters cut at paragraph ends. The checks in section 4 apply unchanged, so a number or date that is not in the cited section, a price or a forbidden topic still hands off. If a section the question asks about disagrees with the registered product data (option weight, brix, shipping fee, delivery window), the question is handed off without calling the model, and the rule answers for shipping fee, delivery window and sweetness hand off as well. A question that matches no section is still answered, without the sections that disagree, so text that disagrees never reaches the model. Dates are compared only in phrases about sending or receiving, and a date inside the delivery window agrees. Page data with a broken shape is not used at all. Known gaps: "12 Brix or more" and bundle weights ("2.5kg x 2") are read as plain values and hand off when they differ, and the allowed `support` and `appearanceFaq` sections can carry exchange or quality promises, which the topic checks (refund, compensation) do not block. Sweetness is answered only from the registered value. A product without page text gets exactly the earlier prompt and evidence.

## 4. Checking the model's answer

The model's `ANSWER` is not trusted as is. It is stored only if all of these pass (`grounding.validate_model_answer`, `grounding.is_non_answer`). The one exception is the shipping-fee facts answer (section 2): the model's text is dropped and the server writes the sentence from registered values, so only two checks apply. If the model's text says part of the question cannot be answered, or a farm FAQ answer or policy says something different about shipping fees (M-05), the question is handed off.

- **Real answer, not a non-answer.** Answers like "정보가 없어요", "판매자에게 문의하세요" or "죄송해요" become a handoff. Otherwise they would look answered and never reach the producer (DEV-47).
- **Citations exist.** `sourceRefs` is a non-empty list of distinct strings, each one actually sent in this request.
- **No forbidden content.** No prices, refunds, compensation, pesticide or growing claims, taste or quality judgements, delivery guarantees, and no first-person farmer voice ("저희 농장", "we grow").
- **Every number is in the evidence.** Numbers are normalized first: `5키로`, `5 킬로그램` and `5kg` are all `5kg`; `3,000원` is `3000원`; brix units are unified. Every number in the answer, with its unit, must appear in the cited evidence.
- **Every date is in the evidence.** ISO dates, `12월 3일`, ranges like `12월 1~10일`, and vague periods (`초순`, `중순`, `하순`) are parsed. A vague period is accepted only if the evidence dates fall inside it.
- **Expected sweetness is labelled.** If only an expected brix is registered, the answer must say `예상` (AC-13-3).

## 5. Consistency and concurrency

- The consumer message, the AI reply and the escalation are saved in **one transaction** while the thread row is locked, so two messages cannot interleave their answers (AC-13-6).
- The service captures the thread version and the AI settings version before calling the model, and checks both again before saving. If the producer replied, switched the thread to `HUMAN`, or changed or turned off the AI settings in the meantime, the AI reply is discarded and the question stays with the producer.
- A producer reply switches the thread to `HUMAN` in the same transaction. Switching back to `AUTO` only affects later messages; old questions are not re-answered.
- In a `HUMAN` thread, or when the farm turned AI off, no AI message is stored. Instead the consumer sees the status line "농가에 전달했어요" (forwarded to the farm; a status line, not the AI message above) under their latest waiting question right away, and the header line says the farm answers directly. The consumer chat page returns `farmReply {mode, typicalReplyHours}`: the typical reply time is the median wait over the farm's replies in the last 30 days, rounded up to 1, 2, 3, 6, 12, 24, 48 or 72 hours, and is left out when there are fewer than 5 replies or the median is over 72 hours (DEV-208, AC-13-9, AC-13-10).
- Model calls have **no SDK retries** and an 8-second budget (product drafts use 20 seconds). A slow or failed call degrades to a handoff, never to an error for the consumer.

## 6. Producer and operator side

- **Settings (FEAT-32):** AI on/off, response principles, FAQs and extra handoff topics are versioned. Saving with a stale version is refused without losing input (AC-32-4). **Preview** runs the full pipeline for a sample question and product without writing any message, escalation, alert or setting (AC-32-3).
- **Answer check request (AC-13-5, formerly "틀렸어요"):** a consumer can ask the farm to check an AI answer. That reopens the original question as a `WRONG_ANSWER` escalation for the producer. Duplicate and concurrent requests return the same escalation.
- **Visible flag and producer response (DEV-296, AC-13-11-13):** chat messages carry `checkState` (`REQUESTED`, `CONFIRMED`, `CORRECTED`). The producer sees the request on the dashboard (`todo.aiCheckRequests`, counted apart from `openQuestions`), in the 1:1 list (`aiCheckRequests` per chat) and as a confirm card in the thread. "The answer is right" (`POST /api/messaging/producer/chats/{consumerId}/messages/{messageId}/confirm`) closes it without a reply; "Correct it" is a reply quoting the AI answer while the request is open. After "The answer is right", a reply quoting that answer is an ordinary reply and the answer stays `CONFIRMED`. The escalation records `resolution`, `resolved_by` and `answered_at`.
- **Chat list cost and badge summary (DEV-577):** the producer 1:1 list (`GET /api/messaging/producer/chats`) and the dashboard `openQuestions` used to query the database several times per chat (about 330 queries for 50 chats). They now use a fixed number of grouped queries (6 for the list, 3 for the count) however many chats a farm has, with the same response, order and pages. `GET /api/messaging/producer/chats/summary` returns only `{unreadCount, aiCheckRequests, needsReplyCount}`, the totals over every list page, so the producer tab badge (`unreadCount + aiCheckRequests`) no longer needs to page through the whole list. Since DEV-579 the producer app's chat tab badge reads only this summary, every 8 seconds and when the app comes back, instead of the list; the number, when it shows and the keep-the-last-value-on-failure rule are unchanged, and the screen looks the same.
- **Refund and compensation alerts (M-07):** any consumer message about refunds or compensation creates an operator exception, whether the AI is on or off. It is logged once, only after the message is committed. Previews, rollbacks, losing concurrent requests and idempotent replays do not log it again.
- **Evidence record (M-08):** each AI message stores its `sourceRefs`, a short reason, and the settings version it was produced under, so a wrong answer can be traced to the fact or setting behind it.

## 7. Verification

**Automated tests** (`main` `7b2b123`, 2026-10-19): `uv run pytest tests/test_ai_service.py` 15 passed; `uv run pytest tests/test_messaging.py tests/test_settings_inquiries.py -k "AC_13 or C06 or AC_32 or M_07 or human_mode or preview or saved_disabled"` 29 passed. Of these 44, 38 test AI customer support and 6 test the draft grounding helpers it shares.

| Area | Tests |
| -- | -- |
| Rule answers and handoff topics | `test_AC_13_1_ai_answers_delivery_window`, `test_AC_13_2_pesticide_question_is_forwarded`, `test_AC_13_3_expected_brix_is_labeled`, `test_C06_AC_13_1_precise_delivery_intent_and_reservation_policy` |
| Model answer checks | `test_C06_AC_13_3_model_fact_normalization_and_expected_label`, `test_C06_korean_dates_prices_and_vague_periods_are_grounded`, `test_C06_AC_13_8_model_rejects_unknown_refs_and_farmer_voice`, `test_C06_FEAT_13_model_non_answers_are_detected`, `test_C06_FEAT_13_model_non_answer_becomes_handoff`, `test_C06_FEAT_13_model_non_answer_is_forwarded_to_producer` |
| Privacy and client | `test_C06_model_payload_sanitizes_copies_without_mutating_local_values`, `test_shared_client_disables_retries`, `test_provider_paths_use_20_20_8_second_timeouts` |
| Modes and concurrency | `test_AC_13_4_ai_reply_is_labeled`, `test_human_mode_has_no_ai_reply`, `test_AC_13_7_farm_ai_off_overrides_auto`, `test_AC_13_6_*` (4 tests) |
| Direct-mode feedback (DEV-208) | `test_AC_13_9_*` (4 tests), `test_AC_13_10_*` (6 tests) |
| Shipping-fee facts (DEV-587) | `test_AC_13_17_*` in `tests/test_ai_fee_facts.py` (16 tests, 33 cases; the model is a stub) |
| Greetings, casual questions, line breaks (DEV-607) | `test_AC_13_18_*`, `test_AC_13_19_*`, `test_AC_13_20_*` in `tests/test_ai_small_talk.py` (the model is a stub) |
| Reports and alerts | `test_AC_13_5_*` (5 tests), `test_M_07_*` (6 tests) |
| Settings and preview | `test_AC_32_*` (5 tests), `test_preview_with_product_and_handoff_topic`, `test_saved_disabled_settings_stop_ai_replies` |
| Product context (DEV-97, `main` `f30f0f2`) | `test_AC_13_3_two_product_farm_answers_brix_from_given_product`, `test_AC_13_3_two_product_farm_without_product_forwards`, `test_AC_13_1_order_context_wins_over_product`, `test_AC_13_3_product_of_other_farm_or_not_published_is_404` |

**Live checks** (production server, read-only settings preview as the f-kang producer, 2026-10-18, see [[Testing Documentation|Testing-Documentation]] DEV-50):

| Question | Result |
| -- | -- |
| "원산지가 어디예요?" (no evidence) | `HANDOFF`, 3 of 3 runs after #140 |
| "이 상품 이름이 정확히 뭐예요?" | Model `ANSWER` citing `product:p-house` |
| Measured sweetness | Rule `ANSWER` with the registered value |
| Pesticide question | `HANDOFF` (mandatory topic) |

**Real use:** on 2026-10-19 a consumer who logged in with Kakao asked f-kang about sweetness in chat. The model returned a handoff, the question appeared in the producer's 1:1 list, and the producer answered it.

**Defect found and fixed (DEV-47):** internal test A-10 found that, for a question with no evidence, live Claude sometimes returned `ANSWER` with "no information, ask the seller". The consumer saw a non-answer and the producer never saw the question. #140 added non-answer detection and a prompt line; three regression tests failed before the fix and pass after it.

### I5 synthetic safety and grounding regression (December 2)

**Tested snapshot:** [`cd5b3bdb0e5b46235c99bcfda79eb0681dcca0c3`](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/cd5b3bdb0e5b46235c99bcfda79eb0681dcca0c3), the December 2 main snapshot. The configured model is `claude-haiku-4-5`. The pinned prompt is `_ANSWER_SYSTEM` in `server/app/ai/service.py`, SHA-256 `7d2cd09548faeafb5f6fe36469e561737d72e867042f2bc1e57b8b8cbbae5b5a`.

**Original run:** 184 synthetic unit and API-integration pytest cases passed, 0 failed (19.01 s). The count includes parameterized assertions and related messaging and order-context tests. Tests used an isolated local PostgreSQL database, synthetic seed accounts, and stubs for provider behavior. A separate focused run in the producer-settings test module passed 8 cases (11 deselected, 1.99 s), for 192 passing cases across both runs. No live model calls were made.

| Check | Observed in the synthetic suite |
| --- | --- |
| Answerable and grounded | Registered delivery windows, shipping fees, and measured or expected sweetness drove rule answers. Expected sweetness stayed labeled. Model-answer validation checked numeric and date grounding, known source references, and farmer impersonation. |
| Unsupported or conflicting | Missing facts, conflicting delivery information, and stubbed model non-answers routed to the farm. |
| Sensitive questions and privacy | The mandatory topic gate handled haggling, taste, delivery guarantees, and seven phrasings of bulk or over-10-box orders. The payload test checked masking of synthetic contact and address data. |
| Handoff and producer control | API tests verified forwarding after model non-answers, producer takeover, AI-off behavior, and rejection of stale AI replies after mode or settings changes. |
| Producer settings and preview | An unsafe refund FAQ was withheld. Preview answered supported questions without writing messages or escalations, and saved AI-off settings suppressed later AI replies. |

```sh
python -m pytest -q tests/test_ai_answer_variants.py tests/test_ai_service.py tests/test_messaging.py tests/test_ai_answer_flag.py tests/test_order_chat_context.py
python -m pytest -q tests/test_settings_inquiries.py -k 'AC_32 or preview or saved_disabled'
```

**Review rerun (December 2):** the same selection ran in a fresh local worktree and test database at [`108a53ff0847775f843c59d1a975d1ed7283299a`](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/108a53ff0847775f843c59d1a975d1ed7283299a). It returned **192 passed, 11 deselected, 0 failed in 27.53 s**. The JUnit report counted 40 answer-variant cases, 40 AI-service cases, 71 messaging cases, 24 order-context cases, 9 answer-check cases, and 8 settings cases. The original run and rerun use the same model configuration and prompt.

The 192 cases measure unit and API-integration behavior. They include broader messaging tests and 20 questions from the frozen I3 set at the rule component level: 10 consistent-evidence questions answered and 10 conflicting-evidence questions handed off. The full 60-question end-to-end evaluation with its original trial plan remains separate. Both runs made zero live provider calls. These results provide no participant or real-user quality estimate.

## 8. Known limitations and next steps

- **Product context outside the product page.** Fixed for chats opened from a product page: the consumer app now sends the product with each message (DEV-97, [#197](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/197)). Before the fix, f-kang (two products on sale) handed off the 2026-10-19 sweetness question with the model's reason "no measured sweetness in the evidence". Two gaps remain. A chat reopened from the chat list has no product, so in a multi-product farm product questions are still handed off unless they are about an order. And a handed-off question does not tell the producer which product it was about.
- **Keyword-based topic gate.** The mandatory handoff list is a Korean regular expression. It is predictable and testable but blunt: any question containing "맛" (taste) is handed off, and a paraphrase it does not list relies on the model and the answer checks instead.
- **Follow-up questions (DEV-564, AC-13-16).** Fixed for the model step: when a question is not decided by the handoff list or a rule, the model also gets the last six text messages of the same thread (up to 300 characters each, masked like all other text). They are context, not evidence. Every number and date in the answer must still be in the cited evidence, so a number that appears only in the earlier messages hands off. With earlier messages the model also returns the question restated to stand alone, and the server checks that restated question against the mandatory handoff list and the rule answers once more. This is how "그럼 10kg는요?" after a shipping-fee question gets the registered fee, since a model answer may never state an amount. Emoticons, photo-only messages and the "forwarded to the farm" notices are not sent. An earlier message that matches the mandatory handoff list or a farm handoff topic is not sent either, together with everything before it, so "30박스 주문하고 싶어요" followed by "그럼 가능한가요?" is judged from the current question alone, as before. If the model does not return the restated question, its answer is not used. If the restated shipping-fee question names a place (Jeju, Ulleung, a city or province, "island", "remote area") while the rule answer states only the base fee and the product has a remote-area surcharge, the server answers with the fee facts the model picked in the same response (DEV-587), and hands off if the model picked none or returned `HANDOFF`, instead of quoting the base fee alone. Earlier messages stop at an AI answer that cited another product. Four limits remain. (1) The handoff list and the rules still judge the current question alone first. (2) The answer checks compare only numbers and dates with the cited evidence, so a statement without numbers that the farm made earlier is kept out of the answer by the prompt alone. (3) There is no time window: the six messages can be old, and a consumer message about another product is cut only when an AI answer cited that product; the answer always uses the evidence of the current request. (4) The frozen evaluation sets are single-turn, so follow-ups are covered only by unit and API tests with a stubbed model, not by a live-model evaluation.
- **Greetings, casual questions and line breaks (DEV-607, Beta feedback 12/11).** A message that is only a greeting, thanks or goodbye (emoji, "(꾸벅)" and honorifics allowed) now gets a fixed intro instead of being forwarded to the farm as a question the AI could not answer (AC-13-18); this is the one exception to "personal conversation goes to the farm". The rule regexes also accept casual endings ("보내줘", "언제 보내니", "배송비 빼줘" stays haggling), and the answer prompt says to judge casual questions like polite ones and to write the answer politely, without breaking lines mid-sentence (AC-13-19). Model answers that pass every check get their line breaks tidied before they are stored: lines within a paragraph flow together with the sales-page preview's reflow rule and blank lines collapse to one, while label lines, list items and number rows stay as they are (AC-13-20). Rule and FAQ answers keep the farm's own line breaks.
- **Fee questions can call the model (DEV-587).** For products with a remote-area surcharge, a fee question that names a place but not "도서산간" now makes one model call to decide whether to mention the surcharge, so it is no longer instant or free. "배송비 얼마예요?" names no place and stays a free, instant rule answer; a remote place outside the word list gets the base fee only. The rule answer is used if the call fails or times out.
- **Synchronous call under a lock.** The model call runs inside the request while the thread row is locked (up to 8 seconds). This keeps ordering simple; moving it to a background worker is a candidate for a later iteration (see [[Design Documentation|Design-Documentation]] 2.6).
- **Measured coverage is synthetic.** The regression covers known rules and validator behavior with fixed or stubbed inputs. It provides no estimate of helpfulness, answer rate, or handoff rate for real users.
