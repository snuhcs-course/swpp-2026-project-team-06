# Wiki evidence-writing decisions

Product behavior remains defined by `docs/spec/`. Evaluation documents are English and publish from `docs/wiki/` through the existing Wiki sync workflow.

| Reference | Implementation decision |
| --- | --- |
| Release Readiness Guidelines, Section 4; Beta Plan Sections 6–7; N-03/N-05 | Preserve exact build/time/source boundaries, failed observations and missing evidence. Issue status, implementation, verification, deployment and independent retest are separate facts. |
| Section 4 contribution | Keep a standalone section and supporting registers while the full-report draft is owned by another author. Do not replace its other sections or rewrite historical Beta measurements. |
| Evidence images | Use Vercel default domains for read-only live captures. Mark local synthetic screenshots explicitly; exclude private tester data, credentials and business registry details. |
| PDF counterpart | Build from the reviewed English content; inspect every rendered page. Keep generated submission artifacts outside the mirrored Wiki source. |

Task records contain the exact document scope and evidence cutoff.
