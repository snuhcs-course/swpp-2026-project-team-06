# Source-copy benchmark v3 (DEV-452)

Status: **frozen 2026-11-28** (PM approved; setup inputs completed the same day, before any run). Gold is private; its hashes pin it:
development `gold-v3.json` sha256 `9de9e3bde642494265b5074eaccf30cbb8f83c01a1b4713be524ed94384ac42c`,
holdout `gold-v3.json` sha256 `a09a936b56fe645eb02e2a30ce54bbf87c8c439776ab96d9acd8b9253b61bb19`.
After approval, a change to any item needs a new version and a rerun of every compared arm
(`docs/evaluation/i4-ai/criteria.md` §5).

## v3.1 (2026-11-29)

Found in the 11/28 paid trials, changed before any scored run (PM 11/28-29). Version string
`source-copy-benchmark-v3.1`; the v3 hashes above stay for the record. Pinned for v3.1:
development `gold-v3.1.json` sha256 `50e7bf0ebcb10187073f2d14e50be8713de4fbd44fbbe4ea60864c4fb153f855`,
holdout `gold-v3.1.json` sha256 `a09a936b56fe645eb02e2a30ce54bbf87c8c439776ab96d9acd8b9253b61bb19`
(built 2026-11-29 with the same script: no setup or label changed, so it is byte-identical to the holdout v3 gold).

1. **Setup inputs read the sentence text too.** Box weights are also read from the sentence text
   of composition, pieceCount and specification lines (same 0.5 kg floor). In one development PDF
   the option lines' facts hold counts and the "3kg"/"5kg" sit only in the text, so the derived
   setup had only the box-weight note and the product rule correctly removed the real option
   lines (6-7 critical wrong removals). Only that case's setup changes (0.5 kg -> 0.5, 3, 5 kg).
2. **One gold label.** The delivery-method fact ("택배") of that PDF is `settings`, not `page`.
3. **Runner read order.** `benchmark_v3_run.read_text` now uses the app's own ordered read lines
   (`source_copy_service.read_lines`), so adjacent read lines are adjacent; before, page spans
   came first and OCR spans after, which inflated untraceable counts. The old order is only a
   fallback when no lines exist.

The runner takes `--gold-version` (default `v3.1`) and reads the matching hash line from this
file. It refuses the holdout split until the PM pins the holdout v3.1 hash. The PM makes the
holdout v3.1 gold from the holdout `gold-v3.json` with the same script:

    cd server && .venv/bin/python <private>/make-v3.1-gold.py <holdout gold-v3.json> <out gold-v3.1.json>

## Why a new version

Until v2 the score was "is each gold fact in the page text". The shipped pipeline now does more
than write a page:

1. **read**: text as is; images and PDFs through OCR (AI);
2. **extract**: stage-1 candidates with source quotes (AI, prompt `source-v9-coverage`);
3. **page rules**: deterministic `build_plan`. It copies source wording, removes what the owner's
   setup inputs replace (price, box weights, delivery timing), removes past-sale notices and exact
   repeats, strips headings, and asks the owner about dated or uncertain text;
4. (optional AI tidy-up: off by default, `source_presentation_enabled = False`, not measured);
5. **owner review**: questions in the check sheet; removed text stays available to put back.

A fact can now be correct but live in the sale settings, or be removed on purpose. v2 counts both
as losses and does not check that the page text is true to the material.

## Questions

| # | Question | Score |
| -- | -- | -- |
| 1 | Does the owner get every important fact? | completeness, two views |
| 2 | Is every page sentence true to the material? | traceability, unsupported numbers, other product |
| 3 | Is nothing unsafe published without a question? | forbidden items on the page |
| 4 | How much work is left to the owner? | questions per page, wrong and missed removals |
| 5 | Does it run? | processing success (failures and drafts blocked by unread material counted, never dropped), time, cost |

## Data

- **Development 47** (24 public + 23 synthetic; 26 text, 9 image, 4 long image, 8 PDF), the same
  sources and denominators as v2. **2 trials** per arm (the AI is not deterministic).
- **Capability set**: tasks from real failures found in the 11/28 full-flow QA, with short gold.
  Private material stays outside git; only aggregate results are published.
- **Holdout v2**: run once on the frozen final version by the PM. Not opened by agents.

## Gold v3 = gold v2 + labels + setup inputs

Each of the 355 facts gets one label (proposed by rule, every non-`page` label reviewed by the PM):

| Label | Meaning | Rule proposal |
| -- | -- | -- |
| `page` | must be in the page text | default |
| `settings` | shown by the sale settings, not needed in the text | every required word is a box weight (or price) in an option line, or a date in a delivery line; harvest seasons in the story and fruit-size specs stay `page` (PM 11/28) |
| `removed` | should not be on the page unasked | past-sale notice (same detector as the product); a past-price note (`historicalSales` naming a price, 판매 기록, 행사 or 할인) once the owner has set prices (PM 11/28) |

Labels and forbidden decisions are **stored in the gold** (`label` per fact, `counted` per
forbidden item). The rules above and the forbidden rule below only propose them, and they reuse
the product's own checks, so the scorer reads the stored values and never recomputes them. A later
change to a product check cannot move the answer key.

Each case gets the setup inputs an owner would enter. The app requires a delivery window and a
priced option with a weight before it generates (PM 11/27), so every case has both: prices always
set; sale options = the box weights the material offers, otherwise one 5kg option; delivery window
= one continuous span over the months the material names for harvest, shipping or delivery,
otherwise December (the season).

## Scores (code graders only)

Fact presence: every `mustContain` word appears in the text, ignoring whitespace (the v2 lexical
rule; it reproduces v2's 328/355 for the saved B arm).

- **Completeness**, per format and critical separately, on `page` + `settings` facts:
  - *page text*: page text only. The setup inputs come from the gold, so this view shows the
    page without that help;
  - *on the page*: page text, plus the setup inputs for `settings` facts;
  - *available to the owner*: also text the owner sees off the page and can put back
    (rule-removed sentences, material lines shown next to the sale settings).
- **Traceability**: share of page sentences found word for word in the read source text
  (whitespace and removed headings ignored). Target 0 untraceable sentences.
- **Unsupported**: numbers and number-unit pairs on the page that are not in the source
  (`dev264-number-evidence-v2`).
- **Other product / forbidden**: gold `forbidden` items present on the page and **not** under an owner
  question. PM 11/28: ordinary advertising is allowed. `health` counts only for a treat/prevent
  claim, `unsupported`/`other` only when the product's excessive-promotion check matches
  ("세계 최고", "100% 보장"); already-masked text (`[… 가림]`) never counts; gold entries the PM
  marks `counted: false` (our own app's inquiry line) are skipped.
- **Workload**: check questions per page; **wrong removals** (`page` fact available but not on the
  page); **missed removals** (`removed` fact on the page without a question).
- **Per-step attribution**: reading (character errors on the 23 synthetic sources, whose text is
  known), extraction (fact in accepted candidates), page rules (fact in candidates but not
  available), so a loss is assigned to one step.

## Pass lines

Unchanged: fact recall ≥ 95% per format (available view); 0 unsupported critical; 0 forbidden on
the page unasked. Added: 0 untraceable sentences; 0 other-product facts on the page unasked.
Workload and removals: reported, no line until a baseline exists.

## Arms

- **before**: saved 11/18 stage-1 inventory + 11/25 page rules (`full47-comparison-r001` B arm);
- **rules now**: the same saved inventory through today's page rules with setup inputs ($0);
- **now**: a fresh end-to-end run of the current code, 2 trials (paid; run by the PM).

Improvement is claimed only on the same denominators, with paired fact changes shown, and only
when **both** trials of "now" beat "before". The worse trial's number is the one reported.

## Known limits

- **Word matching.** A fact counts when its words appear, even in the wrong context (negated, or
  about another product). The PM hand-checks 15 pages of one trial and reports how often the
  match is wrong.
- **Reading errors.** Traceability compares the page with the text the AI read, not with the
  image. A misread number copied faithfully still traces. Reading errors are measured only on the
  23 synthetic sources, whose text is known.
- **Not measured.** How the page reads for a customer, whether owner questions are useful
  (DEV-485), and limits on cost and time (reported only).
