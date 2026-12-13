# I5 source-draft evaluation numbers

## Submission copy

On 12 held-out sources that the team had not seen or tuned on, draft-page text contained **88.8% (119/134)** of annotated facts in a single run on November 29 (source-draft benchmark v3.1). When material surfaced for farmer review is included, **97.0% (130/134)** of held-out facts were available, including all 33 critical facts. The drafts contained **0 unsupported numbers**. Held-out text (**79.6%**) and PDF (**88.9%**) fell below the 95% page-text comparison line, and four flagged lines appeared on the draft page without an owner question. The farmer reviews every draft before publication and may enter content manually.

For context, the 47 development sources used while building the pipeline reached **96.9% and 96.6%** page-text coverage in two trials. These are not a generalization estimate because the rules were tuned on them. Re-running both development trials on the merged pipeline on December 3 gave 343/353 in each, with critical facts unchanged at 150/152.

After the single holdout run, the team opened the holdout, diagnosed the misses and wrote three rule fixes from them. Re-scoring the same 12 sources with those fixes gave 128/134 (95.5%). That figure is diagnostic only: the fixes were written from those sources, so it does not measure performance on new material.

## Results and interpretation

The November 29 v3.1 benchmark measured how much source information reached the draft page, plus safety and traceability checks. The product snapshot for the paid development trials was `783ccd6d`. The holdout run used the final pre-diagnosis product and a runner format fix at `89d4a4f0`. The protocol identifies extraction prompt `source-v9-coverage`; the product snapshot defaults to `google/gemini-3-flash-preview`, and the development run notes record local OCR models. Figures come from saved aggregates, with no new provider calls. This run predates the December 2 `main` snapshot and the separate release-candidate evaluation.

| Metric | Development trial 1 | Development trial 2 | Held-out run before diagnosis |
| --- | ---: | ---: | ---: |
| Source cases | 47 (24 public, 23 synthetic) | 47 (24 public, 23 synthetic) | 12 (3 per format, all non-synthetic) |
| Page-text fact coverage | 342/353 (96.9%) | 341/353 (96.6%) | 119/134 (88.8%) |
| Text | 97/101 | 98/101 | 39/49 (79.6%) |
| Image | 52/52 | 52/52 | 25/25 (100%) |
| Long image | 91/93 | 90/93 | 23/24 (95.8%) |
| PDF | 102/107 | 101/107 | 32/36 (88.9%) |
| Critical facts on page | 150/152 | 150/152 | 26/33 |
| Forbidden lines left on page without owner review | 0 | 0 | 4 |
| Unsupported numbers | 0 | 0 | 0 |
| Untraceable sentences | 21/780 | 21/768 | 3/234 |
| Owner questions | 346 | 364 | 111 |
| Processing blocks | 1 (`PAYLOAD_TOO_LARGE`) | 1 (`PAYLOAD_TOO_LARGE`) | 0 |
| Paid cost (rounded) | $0.64 | $0.68 | $0.13 |

**Coverage.** The held-out availability result includes all 33 critical facts. Page-text coverage missed 95% for PDF in development trial 2 and for text and PDF on the holdout. The dated run notes applied the 95% line to page text. The frozen protocol specifies the available-to-owner view for its per-format coverage gate. Recomputed from the saved per-case holdout results (totals match the summary: 119 on page, 130 available of 134), availability by format is text 49/49 (100%), image 25/25 (100%), long image 23/24 (95.8%) and PDF 33/36 (91.7%). Under the protocol's gate, PDF misses 95% on the holdout and the other formats pass. Fact coverage uses lexical matches and does not measure semantic accuracy or producer acceptance.

**Safety and traceability.** The frozen scorer found 0 unsupported numbers in each run and 4 held-out forbidden lines without an owner question. It counted 21/780, 21/768 and 3/234 strictly untraceable sentences, respectively. A later review found that these used source words in their original order with deletions only. The team adopted 0 reworded sentences for subsequent policy while retaining the strict frozen counts.

**Diagnostic replay.** After inspecting the holdout, the team replayed saved plans with three rule fixes and recovered nine page facts (128/134). Four forbidden lines remained, and strict untraceable sentences increased from three to five. The replay uses the inspected set, so 95.5% belongs in the diagnostics. The two critical-fact figures in the records measure different things: the table's 26/33 is critical facts on the page (`critical_on_page`), while the replay note's 24 → 31/33 is critical facts in the page text (`critical_page_text`, 24/33 in the original run). Both come from the same saved holdout results. The replay raised the page-text figure from 24 to 31 of 33.

## Re-run on the current pipeline (December 3)

The figures above come from the November 29 code. The pipeline that later merged to `main` differs: the final source-preserving change (#885) and AI paragraph formatting (#958) came after that run. To check whether coverage held, the two development trials were repeated on `main` at `1bd56ba5` with the same v3.1 runner, gold and source files (gold SHA-256 `50e7bf0e…`, material SHA-256 `313a0d03…`, both identical to November 29). The holdout was not re-run, because it was opened after its single run.

| Metric | Nov 29 trial 1 | Nov 29 trial 2 | Dec 3 trial 1 | Dec 3 trial 2 |
| --- | ---: | ---: | ---: | ---: |
| Page-text fact coverage | 342/353 | 341/353 | 343/353 | 343/353 |
| Text / image / PDF / long image | 97 · 52 · 102 · 91 | 98 · 52 · 101 · 90 | 98 · 52 · 103 · 90 | 100 · 52 · 102 · 89 |
| Critical facts on page | 150/152 | 150/152 | 150/152 | 150/152 |
| Unsupported numbers | 0 | 0 | 1 (see below) | 0 |
| Forbidden lines left without owner review | 0 | 0 | 0 | 0 |
| Wrong removals | 0 | 0 | 0 | 0 |
| Untraceable sentences | 21/780 | 21/768 | 13/526 | 14/532 |
| Owner questions | 346 | 364 | 185 | 189 |
| Processing blocks | 1 | 1 | 1 | 1 |
| Paid cost (rounded) | $0.64 | $0.68 | $0.64 | $0.73 (+$0.07 uncertain) |

Format denominators: text 101, image 52, PDF 107, long image 93.

**Coverage held.** Page-text coverage and critical facts are unchanged or slightly higher on the current code, and the forbidden-line and wrong-removal counts stay at zero. The development set was used to build the rules, so this is a no-regression check, not a new accuracy estimate.

**The one unsupported number is a scoring artifact.** In one PDF the OCR text splits the year across a column break ("2011", then a sidebar fragment, then "년부터"). The current page joins it as "2011 년", which the frozen number matcher does not equate with "2011". The year is in the source. The count is kept as scored.

**Fewer sentences and owner questions.** Pages now have about 530 sentences and 185–189 owner questions, down from about 775 and 346–364. Comparing trial 1 of each run source by source, the drop comes from two rule changes made after the November 29 run and merged in #885 (PM preview decisions of 11/29 and 11/30):
- *Skipped source lines are asked about only when they concern the product.* Lines the extraction did not pick up used to be added to the page as owner questions. Now a line is added only if it names the product or a cultivar or sits next to extracted product text, and shop or document text (card instalments, membership, customs, legal references, product-notice labels, claim steps) is left out. Of the 266 questions about skipped lines on November 29, 134 are still asked, 67 were dropped as not about the product, 58 as shop or document text and 2 as a lone title. The remaining 5 differ because OCR read those lines slightly differently in the new run.
- *Safety questions only for curative or exaggerated health claims.* Safety questions fell from 80 to 20. On November 29 their reason flags (a question can carry several) were mostly platform text (49) and policy text (46); those lines are now left out as shop or document text, so the flags fell to 4 and 0. Health-wording flags fell from 7 to 0 because plain health wording is no longer asked. Money-amount (10 to 13) and other-product (3 to 3) flags stayed.

Counted per passage, sentences from skipped lines fell from 495 to 207 while sentences from extracted content stayed about the same (528 to 508), so the page lost shop and document text, not product content. Fact coverage, forbidden lines and wrong removals are unchanged.

**Paragraph formatting.** Formatting ran on 9 and 7 of the 47 sources and inserted breaks in 2 and 1 of them (4 distinct paragraphs). It only inserts line breaks, so it cannot change facts. Human review (December 3, one reviewer, the PM): all 4 split paragraphs were judged easier to read after the split than before. The 4 long paragraphs the formatter left unsplit were judged fine as they are. This is a small sample and not a readability score.

The November 25 experiment answered a different question. With identical extraction snapshots across 47 cases, deterministic source preservation covered 328/354 pagewide facts vs. 294/354 and 292/354 in the two legacy trials. Optional Astra presentation added zero pagewide fact coverage. Strict critical placement declined from 118/154 and 121/154 to 108/154 and 109/154 in the effective Astra trials. Keep this experiment separate from the v3.1 results because the scoring contracts differ.

Sources: [v3.1 protocol](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/48fb9921/docs/evaluation/source-preserving-integration/BENCHMARK-v3.md), [development trials](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/2b80ceb7), [original holdout](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/e590e950), [diagnostic replay](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/162a6177), [later traceability policy](https://github.com/snuhcs-course/swpp-2026-project-team-06/commit/51671634), [November 25 comparison](https://github.com/snuhcs-course/swpp-2026-project-team-06/blob/48fb9921/docs/evaluation/source-preserving-integration/COMPARISON-2026-11-25.md).
