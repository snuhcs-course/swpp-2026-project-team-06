# Wiki evidence-writing decisions

Product behavior remains defined by `docs/spec/`. Evaluation documents are English and publish from `docs/wiki/` through the existing Wiki sync workflow.

| Reference | Implementation decision |
| --- | --- |
| Release Readiness Guidelines, Section 4; Beta Plan Sections 6–7; N-03/N-05 | Preserve exact build/time/source boundaries, failed observations and missing evidence. Issue status, implementation, verification, deployment and independent retest are separate facts. |
| Section 4 contribution | Retain the standalone section and supporting registers as detailed evidence. The user’s later full-report revision request authorizes editing all five report sections while preserving historical Beta measurements. |
| Evidence images | Use Vercel default domains for read-only live captures. Mark local synthetic screenshots explicitly; exclude private tester data, credentials and business registry details. |
| Release coverage assessment | Focus the release assessment on consumer and producer applications and shared application code. Treat the temporary supplementary operator UI separately from app release criteria. Derive any combined app figure by summing covered and total lines from the same collector/date; retain original source measurements. |
| Full-report clarity and summary | Lead each of the five required report sections with its conclusion. Put a compact project/decision summary first, with one sentence each for motivation, problem, challenges, solution and evaluation. Keep numerical evidence and caveats beside the claims, with detailed registers linked instead of repeated. |
| PDF counterpart | Build from the reviewed English content; inspect every rendered page. Keep generated submission artifacts outside the mirrored Wiki source. |

Task records contain the exact document scope and evidence cutoff.
