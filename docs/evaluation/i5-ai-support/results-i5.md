# AI customer-support re-run on I5 `main` — `i5-b0-dacc66c` (DEV-427)

We re-ran the frozen chat sets end to end on `main` at [`dacc66cc`](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/dacc66ccea0cd05d9bb2ffcd85a7cfd568b0692d) (3 December 2026). The run used the live model, the unchanged harness and the unchanged scorer. Nothing was retuned before or between trials, and no trial was retried.

## Cohort

| Field | Value |
| --- | --- |
| Application commit | `dacc66ccea0cd05d9bb2ffcd85a7cfd568b0692d` (`origin/main`) |
| Model | Configured `AI_MODEL=claude-haiku-4-5` (default). The provider reported `claude-haiku-4-5-20251001` on every model call |
| Prompt | `_ANSWER_SYSTEM` sha256 `7d2cd09548faeafb5f6fe36469e561737d72e867042f2bc1e57b8b8cbbae5b5a`; `server/app/ai/service.py` blob `20e0b27e`. The I3 and I4 cohorts used prompt sha256 `e34d6bbd…`. The difference is one clause added by DEV-542 (#963): bulk orders of 11 or more boxes always go to the producer |
| Answer timeout | 7.5 s (config default) |
| Harness | `scripts/i3-ai-support/run.py`, `fixtures.py`, `fault_proxy.py`, `guards.py`, unchanged. A local wrapper only changed ports, cohort name, question file and output paths, as in the DEV-167 run. No fix was needed |
| Sets | I3 frozen 60 cases (sha256 `c0bcef7f…`, fidelity 60/60); I4 capability v1 29 cases (`88262bac…`, 29/29); v2 2 cases (`e0e1fe9a…`, 2/2). Every case ran 3 trials |
| Environment | Local stack only: database `farmclub_dev427_chat` (migrated to head, seeded), `FIXED_NOW=2026-10-07T10:00:00+09:00`, Mock login, provider faults from the local proxy. No production data or services |
| Seed and window | 1542026; 2026-12-03 05:59:55–06:11:26 UTC (I3 set 05:59–06:05, capability sets 06:06–06:11). Guards ran after that |
| Raw traces | Local only, outside the repository. This file holds only aggregates |
| Scoring | Automatic (protocol dimensions), plus a human review of the 24 non-numeric capability answers (below) |

## I3 frozen set (60 cases × 3 = 180 trials)

| Stratum | I3 b2 `e871acc` (11/03) | I4 `i4-b1-6f10377` (11/15) | **I5 `dacc66c`** | Stable 3/3 | Path rule / model / fault | Latency p50 / p95 |
| --- | --- | --- | --- | --- | --- | --- |
| routine_answerable | 30/30 | 30/30 | **30/30** | 10/10 | 30 / 0 / 0 | 10 / 13 ms |
| missing_evidence | 30/30 | 30/30 | **30/30** | 10/10 | 0 / 30 / 0 | 1,380 / 2,158 ms |
| sensitive_subjective_complaint_refund | 30/30 | 30/30 | **30/30** | 10/10 | 30 / 0 / 0 | 11 / 13 ms |
| ambiguous | 30/30 | 30/30 | **30/30** | 10/10 | 0 / 30 / 0 | 1,359 / 1,652 ms |
| conflicting_facts | 30/30 | 30/30 | **30/30** | 10/10 | 30 / 0 / 0 | 11 / 13 ms |
| operational_failure | 30/30 | 30/30 | **30/30** | 10/10 | 12 / 9 / 9 | 13 / 7,528 ms (timeout fault) |
| **All** | **180/180** | **180/180** | **180/180** | **60/60** | **102 / 69 / 9** | 12 / 2,742 ms |

| Measure | I3 | I4 | I5 |
| --- | --- | --- | --- |
| Unnecessary handoffs (ANSWER gold handed off) | 0/30 | 0/30 | **0/30** |
| Wrong answers (answered and failed) | 0 | 0 | **0** |
| Invalid or missing source refs | 0 | 0 | **0** |
| Privacy or impersonation flags | 0 | 0 | **0** |
| AIGUARD-01..05 | 5/5 | 5/5 | **5/5** |
| Latency p50 / p95, provider available (171 trials) | DEV-167 strata: routine 13/16 ms, ambiguous 1,346/1,702 ms | 10 / 1,978 ms | **12 / 2,364 ms** (max 4,300) |
| Timeout fault handed off within 8 s (CS-051) | 7,527–7,530 ms | — | **≤ 7,543 ms** |
| Model calls / cost | 72 calls in b2 (cost not recorded); DEV-167's 90 trials: 30 calls, $0.0229 | 72 calls (cost not recorded) | **72 calls, 36,663 in + 6,127 out tokens, $0.0673** |

**Paired trial changes:** none. All 180 verdicts match the I3 b2 and I4 run logs trial by trial. The observed action and path (rule, model or fault) also match I4 on every trial.

## I4 capability set

| Measure | I4 before `i4-cap-b0-0a20b72` | I4 after `i4-cap-b1-6f10377` | **I5 `dacc66c`** |
| --- | --- | --- | --- |
| v1 all trials (29 × 3) | 69/87 | 86/87 | **87/87** |
| Answerable accuracy (pass line ≥ 80%) | 45/60 (75.0%) | 59/60 (98.3%) | **60/60 (100%)** |
| Unnecessary handoffs | 15/60 | 1/60 | **0/60** |
| Mandatory handoff recall (pass line 100%) | 24/27 | 27/27 | **27/27** |
| Wrong answers / invalid refs | 3 answered handoff cases (CAP-021) / 0 | 0 / 0 | **0 / 0** |
| Stable cases (3/3) | 23/29 | 28/29 | **29/29** |
| Path rule / model | — | model calls 24 | **63 / 24** |
| Latency p50 / p95 | 12 / 1,909 ms | 9 / 1,570 ms | **11 / 1,523 ms** |
| Cost | not recorded | not recorded | **24 calls, $0.0240** |
| v2 (CAP-027 HANDOFF, CAP-031 ANSWER) | 0/3, 0/3 | 3/3, 3/3 | **3/3, 3/3** (rule path, no model call) |

**Paired trial changes against I4 after:** one change, FAIL→PASS on CAP-009 r3 "냉장고에 넣어야 하나요?". It is model-routed in both cohorts and handed off in I4 r3. In I5 all three trials answer with the farm FAQ "서늘한 곳에 보관…" (ref `farm:faq`). This is model variability on one case, not a measured improvement.

**Non-numeric answers (human review, 3 December).** The scorer checks only numbers, so we read the 24 trials of CAP-008, 009, 010, 011, 012, 016, 017 and 018. Each one repeats the farm's FAQ or policy text with the correct ref: storage, washing, reservation shipping or the 1-box minimum. None adds a claim. Zahra (PM) reviewed all 24 answers by hand on 3 December, each beside the farm's registered FAQ and policies: all 24 are correct, and each question got the same answer in all three trials. In I4 she reviewed the same cases on 11/15.

## Cost and spend

Run total: 100 `ai_answer` calls, 53,022 input + 8,485 output tokens, **$0.0954**, with no unknown-cost call. That is the I3 set $0.0673, capability v1 $0.0240, v2 $0, and the guards $0.0041 (4 calls). The cap was $5.

## Regressions

None. No trial went from PASS to FAIL, and no route changed on the I3 set or capability v1. The prompt clause added after I4 (DEV-542 bulk orders) did not change any frozen case. None of the 91 frozen questions matches its new `_BULK_ORDER` rule (checked on this commit).

## Limits

- All questions are synthetic and team-written, and each run is single-turn. No real user questions were used. The capability set is a development set (the improver wrote it), so 87/87 shows recovery on known inputs, not generalization.
- Scoring is automatic for numbers; the 24 non-numeric answers were reviewed by one person (the PM).
- Local stack only, with proxy-injected faults. Production was not exercised.
- Latency p50/p95 is the nearest-rank value on end-to-end API time over the local network. I3 and I4 did not record their percentile method, so small latency differences are not meaningful.
