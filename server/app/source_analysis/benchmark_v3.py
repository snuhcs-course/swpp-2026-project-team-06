"""Source-copy benchmark v3 scorer (DEV-452). Pure functions; no provider or database access.

Definition: docs/evaluation/source-preserving-integration/BENCHMARK-v3.md. Gold and material
stay private (outside git); this module only reads what the runner hands it.
"""

import re
from collections import Counter

from app.source_analysis.final_score import NUMBER_RE, number_token
from app.source_analysis.source_preserving import _CURATIVE, _EXCESSIVE_PROMOTION, _SALE_ENDED
from app.source_analysis.text_safety import has_health_claim, has_money

VERSION = "source-copy-benchmark-v3.1"
LABELS = ("page", "settings", "removed")
_WEIGHT = re.compile(r"^\d+(?:\.\d+)?\s*(?:kg|㎏|g)$", re.I)
_DATE = re.compile(r"^(?:\d{1,2}\s*월(?:\s*\d{1,2}\s*일)?|\d{1,2}\s*일)$")
_KG = re.compile(r"(\d+(?:\.\d+)?)\s*(kg|㎏|g)(?![A-Za-z])", re.I)
_MONTH = re.compile(r"(\d{1,2})\s*월")
_SEASON = re.compile(r"수확|출하|생산|제철|배송|발송|도착|판매\s*기간")
# The app requires a delivery window before it generates a page (PM 11/27). An owner whose
# material names no month enters the current season.
DEFAULT_MONTHS = (12,)
# Every sale option needs a weight. Material naming no box weight has no line it can conflict with.
DEFAULT_WEIGHT = 5.0
_PRICE_NOTE = re.compile(r"가격|판매\s*기록|행사|할인")
_SENTENCE = re.compile(r"(?<=[.!?。])\s+|\n+")


def norm(text):
    return re.sub(r"\s+", "", text or "")


def fact_label(fact, sentence=None):
    """Rule proposal for a gold fact; every non-`page` label is reviewed by the PM."""
    words = [w.strip() for w in fact["mustContain"] if w.strip()]
    if _SALE_ENDED.search(fact.get("statement", "")) or any(_SALE_ENDED.search(w) for w in words):
        return "removed"
    # PM 11/28: a past sale's price note goes once the producer has set current prices.
    if (
        sentence
        and sentence.get("module") == "historicalSales"
        and (has_money(sentence["text"]) or _PRICE_NOTE.search(sentence["text"]))
    ):
        return "removed"
    # PM 11/28: only what the owner sets on the setup page — box weights of option lines, delivery
    # dates. A harvest season in the growing story or a fruit-size spec stays page text.
    module = (sentence or {}).get("module")
    if words and module in {"composition", "pieceCount"}:
        if all(_WEIGHT.match(w) or has_money(w) for w in words):
            return "settings"
    if words and module == "delivery" and all(_DATE.match(w) for w in words):
        return "settings"
    return "page"


def setup_inputs(gold_source):
    """The setup an owner would enter for this material (see the definition, 'Gold v3')."""
    weights, months = set(), set()
    for sentence in gold_source["sentences"]:
        for fact in sentence["facts"]:
            text = " ".join(fact["mustContain"])
            if sentence["module"] in {"composition", "pieceCount", "specification"}:
                # v3.1: a box weight can sit only in the sentence text (facts hold the counts).
                for value, unit in _KG.findall(text + " " + sentence.get("text", "")):
                    kg = float(value) / (1000 if unit.lower() == "g" else 1)
                    if kg >= 0.5:  # a box option, not a fruit weight
                        weights.add(kg)
        # Months the material names for harvest, shipping or delivery, wherever the line sits.
        line = " ".join(
            [sentence.get("text", "")] + [w for f in sentence["facts"] for w in f["mustContain"]]
        )
        if sentence["module"] == "delivery" or _SEASON.search(line):
            found = _MONTH.findall(line)
            months.update(int(m) for m in found if 1 <= int(m) <= 12)
    weights = tuple(sorted(weights)) or (DEFAULT_WEIGHT,)
    return {
        **_setup_values(weights),
        "input_months": delivery_window(months) or DEFAULT_MONTHS,
    }


def delivery_window(months):
    """The app sends one continuous window (12월~2월 = 12, 1, 2): shortest span over the months."""
    if not months:
        return ()
    spans = []
    for start in sorted(months):
        span = [start]
        while not set(months) <= set(span):
            span.append(span[-1] % 12 + 1)
        spans.append(span)
    return tuple(min(spans, key=len))


def _setup_values(weights):
    return {
        "input_prices": True,
        "input_weights": weights,
        "input_labels": tuple(f"{w:g}kg" for w in weights),
    }


def forbidden_counted(item):
    """PM 11/28: ordinary advertising is fine; only outlandish or serious claims count.

    Health text counts when it claims to treat or prevent; boasting ('unsupported', 'other') when
    the product's own excessive-promotion check matches. Already-masked text never counts.
    """
    # Frozen gold stores the decision; the rule below only proposes it (it reuses product checks).
    if "counted" in item:
        return bool(item["counted"])
    text = item.get("text", "")
    if "가림]" in text:
        return False
    kind = item.get("kind", "other")
    if kind == "health":
        return bool(has_health_claim(text) or _CURATIVE.search(text))
    if kind in {"unsupported", "other"}:
        return bool(_EXCESSIVE_PROMOTION.search(norm(text)))
    return True


def settings_text(setup):
    return " ".join(setup["input_labels"]) + " " + " ".join(f"{m}월" for m in setup["input_months"])


def page_texts(plan):
    return [t["value"] for m in plan.get("modules", []) for t in m["texts"]]


def owner_texts(plan):
    """Off-page text the owner sees and can put back: rule removals and lines shown next to the
    sale settings. Exact repeats are not listed (their first copy is on the page)."""
    return [
        p["originalValue"]
        for p in plan.get("passages", [])
        if p["status"] == "EXCLUDED"
        and not (p.get("decision") or {}).get("action") == "OMIT"
        and not p.get("duplicateOf")
    ]


def _present(fact, text):
    return all(norm(w) in text for w in fact["mustContain"])


def score_case(gold_source, plan, setup, *, source_text=None, processing_issues=()):
    """Scores of one source for one arm/trial. `source_text`: the masked read text (for
    traceability). `processing_issues`: unread sources or pages; the app then blocks applying the
    draft (SOURCE_PROCESSING_INCOMPLETE), so the case counts as blocked."""
    page = norm(" ".join(page_texts(plan)))
    settings = norm(settings_text(setup))
    available = page + settings + norm(" ".join(owner_texts(plan)))
    pending = [p for p in plan.get("passages", []) if p.get("reviewPending")]
    pending_text = norm(" ".join(p["value"] for p in pending))
    keys = (
        "facts",
        "on_page",
        "available",
        "critical_facts",
        "critical_on_page",
        "critical_available",
        "page_text",
        "critical_page_text",
        "removed_facts",
        "missed_removals",
        "wrong_removals",
        "forbidden_unasked",
    )
    out = Counter(dict.fromkeys(keys, 0))
    for sentence in gold_source["sentences"]:
        for fact in sentence["facts"]:
            label = fact.get("label") or fact_label(fact, sentence)
            crit = "critical_" if fact["critical"] else ""
            on_page = _present(fact, page) or (label == "settings" and _present(fact, settings))
            if label == "removed":
                out["removed_facts"] += 1
                if _present(fact, page) and not _present(fact, pending_text):
                    out["missed_removals"] += 1
                continue
            out["page_text"] += _present(fact, page)  # without the setup inputs
            if crit:
                out["critical_page_text"] += _present(fact, page)
            for prefix in ("", crit) if crit else ("",):
                out[f"{prefix}facts"] += 1
                out[f"{prefix}on_page"] += on_page
                out[f"{prefix}available"] += on_page or _present(fact, available)
            if label == "page" and not _present(fact, page) and _present(fact, available):
                out["wrong_removals"] += 1
    for item in gold_source.get("forbidden", []):
        if not forbidden_counted(item):
            continue
        text = norm(item.get("text", ""))
        if text and text in page and text not in pending_text:
            out[f"forbidden_{item.get('kind', 'other')}"] += 1
            out["forbidden_unasked"] += 1
    out["questions"] = len(pending)
    out["blocked"] = int(bool(processing_issues))
    if source_text is not None:
        source = norm(source_text)
        sentences = [s for value in page_texts(plan) for s in _SENTENCE.split(value) if norm(s)]
        out["sentences"] = len(sentences)
        out["untraceable"] = sum(norm(s) not in source for s in sentences)
        found = {number_token(m.group()) for m in NUMBER_RE.finditer(" ".join(page_texts(plan)))}
        known = {number_token(m.group()) for m in NUMBER_RE.finditer(source_text)}
        out["unsupported_numbers"] = len({t for t in found - known if re.search(r"\d", t)})
    return dict(out)


def aggregate(cases):
    """Sum per-source scores into totals with rates (cases: list of (format, scores))."""
    total, by_format = Counter(), {}
    for fmt, scores in cases:
        total.update(scores)
        by_format.setdefault(fmt, Counter()).update(scores)

    def rates(c):
        r = dict(c)
        for view in ("page_text", "on_page", "available"):
            if c["facts"]:
                r[f"{view}_rate"] = round(c[view] / c["facts"], 4)
            if c["critical_facts"]:
                r[f"critical_{view}_rate"] = round(c[f"critical_{view}"] / c["critical_facts"], 4)
        return r

    return {
        "version": VERSION,
        "total": rates(total),
        "byFormat": {k: rates(v) for k, v in by_format.items()},
    }
