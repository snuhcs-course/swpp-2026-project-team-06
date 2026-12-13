# Risk Management

## Release risks (Iteration 5, updated 13 December 2026)

Likelihood and owners are the team's estimate at the end of Beta (7–11 December). Evidence comes from the [Release Readiness Report](Release-Readiness-Report) (Section 2 telemetry and production counts, Section 5.2 remaining risks) and the [Meeting Logs](Meeting-Logs).

| ID | Risk | Likelihood | Impact | Mitigation | Owner | Status |
| -- | -- | -- | -- | -- | -- | -- |
| R6 | **Alpha and Beta run on the shared production server and database.** Test data and test orders can mix with real farms' data, and metrics can include the team | Medium: during Beta a tester ordered a product listed by a team member, so the product could not be hidden (12/8) | High: wrong orders or polluted numbers reach real farms and the report | Test accounts are flagged (`is_test_account`, operator-marked `ops_tester`, PostHog `isTester`) and left out of every metric. Test farms are hidden from regular users (R-29). Only people run production database queries and shells, and Beta counts came from a read-only query. No test orders are created in production | Jinwoo (test farm and accounts) | Open, mitigated |
| R7 | **Telemetry cannot show everything the release needs.** OneStore apps get no ANR data from PostHog, the farmer Sentry build was not approved during Beta, and only 12 Beta sessions came from the store apps | High: happened in Beta | Medium: ANR and crash results cannot be shown with confidence (no ANR or crash was seen, but the sample is too small to show an ANR rate below 1%) | PostHog freeze and error reporting as the fallback; Sentry in the consumer store app from 12/8; production counts by read-only query; counts instead of rates when fewer than 5 testers. AI drafting events did not arrive in PostHog during Beta and are still to be checked | Zahra | Open |
| R8 | **Android distribution depends on OneStore review.** A fix that needs a new native build waits for review; the farmer build with Sentry was rejected twice because the reviewer could not log in, and was resubmitted on 12/10 | Medium | High: native fixes and crash reporting reach users late | JavaScript changes go out over the air with EAS Update; the web apps (`farmclub.kr`, `farm.farmclub.kr`) serve iPhone and PC; the review account stays active during a review (12/8) | Hyun | Open |
| R9 | **Store builds and OneStore submissions depend on one member** (build bus factor): in I5 Hyun built the store apps and handled the OneStore submissions and resubmissions | Medium | High: no store release if that member is unavailable | Builds run on EAS in the cloud with the steps written down ([ADR 0013](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/main/docs/spec/tech-design/adr/0013-eas-native-builds.md), DEV-497 task record), so another member can follow them | Hyun | Open |
| R10 | **Farmers cannot finish product setup on their own.** In Beta, farmers lost input by leaving without saving and were blocked by empty required fields without knowing why | High: farmers often asked the team to do it for them (12/8) | High: open self-serve sign-up would fail | Operator login to set up products for a farm (DEV-597); keep unsaved input and point to the missing field (DEV-589); guides and onboarding; no open self-serve sign-up yet (Release Readiness Report Section 1) | Jinwoo | Open |

## Earlier risks (Iteration 1, October 2026)

| ID | Risk | Likelihood | Impact | Mitigation | Owner | Status |
| -- | -- | -- | -- | -- | -- | -- |
| R1 | The I1 schedule is short for its scope | TBD | Demo is not finished | Follow the cut order in the release plan: protect S-2 (reservation order) and S-3 (communication and AI) first, then drop FEAT-14, then FEAT-11 | TBD | Closed: I1 was delivered on 9 October |
| R2 | Producers do not send photos and news regularly | TBD | Not enough consumer trust and content | Text-first input; check in producer interviews (SWPP-12) | TBD | Open: real farms posted no news during Beta (production counts, 7–11 December) |
| R3 | AI gives wrong information | TBD | Consumer complaints and disputes | AI rules M-05–M-08; forward to the farm when there is no evidence | TBD | Open: 0 unsafe answers on the frozen synthetic sets; one unsafe case (a haggling request answered with the fee) on a new synthetic set, fixed only in an open PR. In Beta the AI answered 0 of 5 real questions and handed all 5 to the farm (Release Readiness Report) |
| R4 | Card disputes because delivery is months after payment | TBD | Chargebacks once real payment starts | Show terms before payment (R-03, R-05) and progress updates | TBD | Superseded: since 18 October payment is a direct bank transfer to the farm's account, and Farmclub never holds money (DEV-68) |
| R5 | Farms with loyal fans move to direct trade outside Farmclub | TBD | Platform loses value | Stage pricing; keep the communication channel inside the platform (Q-08) | TBD | Open |

## Assumptions

- A-01. Tangerines have a long enough pre-harvest period for stage pricing.
- A-02. Farms can measure sweetness themselves at harvest and enter it.
- A-03. We can use real text from beta farms in the demo (consent needed).
- A-04. In I1, one order holds one weight option, and the quantity is chosen within the producer's limit (Q-14, R-23).
- A-05. Producers send a message to their followers at least once a week. If this is wrong, we will consider a feature where AI suggests message drafts that match the stage schedule.
- A-06. Consumers who see the measured sweetness reserve more. We check this by comparing the order conversion rate of people who saw sweetness on the product detail page with those who did not.

## Constraints

- C-01. I1 is due Oct 9, 23:59, and the team has four members.
- C-02. Real payment is possible only after the company is set up and the payment gateway review (1–3 weeks) passes. Until then, payment is mocked.
- C-03. The wiki must be in English, and the repository is public.
- C-04. Produce is sold as harvested. No repacking into smaller units.

## Dependencies

- D-01. P13 decision (SWPP-17): feature priorities may change.
- D-02. Tech stack decision (P19): AI and analytics tools must be chosen before building FEAT-03, FEAT-13, and the success metrics.
- D-03. More research: producer interviews (SWPP-12) and an additional consumer survey (SWPP-13).

Source of truth: `docs/spec/prd.md` (Korean).
