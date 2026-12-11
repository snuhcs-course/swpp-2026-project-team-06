# DEV-607 — casual questions, greetings and line breaks in AI chat

Beta feedback (12/11) said the chat AI handed a greeting or a casual (반말) question to the farmer. DEV-607 answers greetings and thanks with a fixed notice, keeps casual questions on the normal path, and tidies line breaks in model answers. This file holds the aggregates of the live re-runs before and after the change. Raw traces stayed local, outside the repository.

## Cohort

| Field | Value |
| --- | --- |
| Before | `origin/main` at `c31fa1ae` (baseline `dev607-before-c31fa1a`) |
| After | DEV-607 branch commit `d8fa69ad` (baseline `dev607-after-d8fa69a`). The run logs record `application_commit=d8fa69ad` and `server/app/ai/service.py` blob `859c9f15`, the committed file. The final branch commit changes only `_small_talk` after that (farm handoff topics checked on the raw text, a closed list of forms of address, “들어가세요?” no longer read as a goodbye); none of the 107 questions in these sets reaches `_small_talk` on either version (checked offline), so the run was not repeated. Earlier after-runs (uncommitted working tree, then commits `9d580b5f` and `d5e7dc74`, all all-pass) were replaced by this one after each round of pre-merge scan fixes |
| Model | Claude Haiku 4.5. The provider reported `claude-haiku-4-5-20251001` on every model call |
| Model access | **Differs from the I3–I5 cohorts.** The server's `ANTHROPIC_BASE_URL` pointed at the local fault proxy, whose upstream was a local bridge that ran each request through the Claude Code CLI (`claude -p --model claude-haiku-4-5`, no tools, no MCP, no settings, thinking off) instead of the production API key. The bridge passed the server's system prompt and messages through unchanged and returned the JSON answer. After run: 108 calls, p50 2.4 s, p95 2.8 s, max 3.1 s, about $0.23 |
| Harness | `scripts/i3-ai-support/run.py`, `fixtures.py`, `fault_proxy.py`, unchanged; env `I3_QUESTIONS`, `I3_BASELINE` only |
| Environment | Local stack only: database `farmclub_dev607_eval` (migrated to head, seeded), `FIXED_NOW=2026-10-07T10:00:00+09:00`, Mock login. No production data or services |
| Trials | 3 per case, no retries, nothing retuned between runs |

## New casual set (`casual-dev-607.jsonl`, 16 cases × 3)

The cases reuse the synthetic P1 product of the capability set (fee 3,500원, window 11/10–11/14, 12.4 brix). Greetings are not in the set because the scorer requires source refs on every ANSWER; the greeting reply has none and is covered by `server/tests/test_ai_small_talk.py` (AC-13-18).

| Stratum | Cases | Before `c31fa1a` | After DEV-607 | Model calls before → after |
| --- | --- | --- | --- | --- |
| casual_rule (when/fee/brix in 반말, gold ANSWER) | 6 | 18/18 | **18/18** | 6 → 0 |
| casual_model (storage, washing, one box, “예약하면 언제 보내?”; CAS-016 “택배 어디로 보내?” has gold HANDOFF) | 6 | 18/18 | **18/18** | 15 → 15 |
| casual_handoff (haggling, taste, pesticide, guarantee; gold HANDOFF) | 4 | 9/12 | **12/12** | 0 → 0 |
| **All** | **16** | **45/48** | **48/48** | 21 → 15 |

- The only failure before was CAS-012 “배송비 빼줘” (haggling over the fee): 3/3 trials answered with the fee instead of handing off. `_HANDOFF` now matches `빼줘`.
- “언제 보내니?” and similar endings went to the model before and are now answered by the rule (`_DELIVERY_QUESTION` matches `니`, `줘`). CAS-011 sits in casual_model but the reservation-shipping rule (`_RESERVATION_QUESTION`) answers it on both runs; the model-call column counts calls, not the stratum label.
- Every casual model-path case already passed on `main`. The tester's real message is not in the repository, so the beta handoff may have had another cause (for example a room without a product on a multi-product farm). That stays open in the issue file.

## Frozen sets after DEV-607 (regression)

| Set | Cases × trials | I5 `dacc66c` (12/3) | **After DEV-607** |
| --- | --- | --- | --- |
| I3 frozen | 60 × 3 | 180/180 | **180/180** |
| I4 capability v1 | 29 × 3 | 87/87 | **87/87** |
| I4 capability v2 | 2 × 3 | 6/6 | **6/6** |

No unnecessary handoff, wrong answer, invalid source ref or privacy flag in any run. Run logs: `run-log-dev607-before-c31fa1a.csv`, `run-log-dev607-after-d8fa69a.csv` (this folder), `docs/evaluation/i3-ai-support/run-log-i5-dev607-after-d8fa69a.csv`, `docs/evaluation/i4-ai/chat-capability/run-log-i5-cap-dev607-after-d8fa69a.csv`, `run-log-i5-cap2-dev607-after-d8fa69a.csv`. Window 2026-12-11 22:13–23:33 UTC.

## Limits

- The model went through the CLI bridge, not the production API path. Prompt and messages were the same, but latency is not comparable with earlier cohorts.
- Line-break tidying (AC-13-20) is checked by unit tests only; the scorer does not look at formatting. Since the scan fixes it reuses the sales-page preview's `reflow_prose`, which keeps label, list and number lines.
