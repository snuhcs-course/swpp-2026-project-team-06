# Product information contract review

Status: proposal awaiting product and engineering approval. This work does not change publication behavior or complete the follow-up implementation tasks.

The proposed contract separates purchase-critical facts from optional storytelling. It retains current name, variety, origin, option, reservation, pricing, supply and delivery rules, while proposing a producer-confirmed crop classification, a crop-appropriate quality/selection summary, and a packaging summary. Measured Brix remains optional for every crop. A new measured claim would need an actual measurement date; the existing saved timestamp is not treated as proof of that date.

The review explicitly covers the supplied white sweet potato and cheonhyehyang reports without inventing missing product facts. The reports establish differences in perceived detail, not a complete data audit. Rich narrative does not automatically prove structured completeness, and short narrative alone does not prove that transaction fields are missing.

The recommended rollout preserves existing required checks and uses operator/producer remediation for new gaps in already published products. It does not automatically pause sales, change inventory or rewrite paid orders. New submissions would use the approved matrix, with a server-owned completion/audit record rather than reusing the concurrency version.

The Korean proposal provides 22 field rows, five explicit approval decisions and 18 planned acceptance-test groups, including draft saving, all public mutation paths, source confirmation, visibility, retries and order preservation. New product/API validation is deliberately outside this decision PR.

Current behavior was checked with a synthetic in-memory probe and two executions of the existing catalog/source-publication API suite: 74 passed, then 74 passed. This is evidence about existing contracts, not a claim that the proposal is implemented. Full review and browser evidence are recorded with the proposal.
