"""Source-bound owner decisions; callers hold the existing owning-batch lock."""

from sqlalchemy import select

from app.core.errors import conflict, invalid, not_found
from app.source_analysis import service as s
from app.source_analysis.models import (
    Asset,
    Item,
    Page,
    ReviewedField,
    Run,
    SourceCopyDecision,
)
from app.source_analysis.refinement import current_candidates, fields, payload


def decisions(db, batch, target_id):
    return list(
        db.scalars(
            select(SourceCopyDecision).where(
                SourceCopyDecision.batch_id == batch.id, SourceCopyDecision.target_id == target_id
            )
        )
    )


def choice(row):
    return {
        "bindingHash": row.binding_hash,
        "action": row.action,
        "value": row.value,
        "note": row.note,
        "module": row.module,
    }


def input_prices(db, target):
    """The producer entered prices on the combined setup page (DEV-452)."""
    from app.source_analysis.models import ProductWorkspace

    if not target.get("productId"):
        return False
    workspace = db.get(ProductWorkspace, target["productId"])
    setup = ((workspace.snapshot or {}).get("setupInputs") or {}) if workspace else {}
    terms = setup.get("terms")
    return any(
        (cell or {}).get("price") is not None
        for row in (terms or {}).get("rows") or []
        for cell in (row.get("options") or {}).values()
    )


def input_weights(db, target):
    """Box weights (kg) of the sale options entered on the combined setup page (DEV-452)."""
    from app.source_analysis.models import ProductWorkspace

    if not target.get("productId"):
        return ()
    workspace = db.get(ProductWorkspace, target["productId"])
    setup = ((workspace.snapshot or {}).get("setupInputs") or {}) if workspace else {}
    options = (setup.get("terms") or {}).get("options") or []
    return tuple(float(o["weightKg"]) for o in options if o.get("weightKg"))


def input_counts(db, target):
    """Box weights (kg) whose setup option note carries a fruit count, e.g. "8~11과" (round 2)."""
    from app.source_analysis.source_preserving import _NOTE_COUNT

    options = _setup_terms(db, target).get("options") or []
    return tuple(
        float(o["weightKg"])
        for o in options
        if o.get("weightKg") and _NOTE_COUNT.search(o.get("note") or "")
    )


def _setup_terms(db, target):
    from app.source_analysis.models import ProductWorkspace

    if not target.get("productId"):
        return {}
    workspace = db.get(ProductWorkspace, target["productId"])
    setup = ((workspace.snapshot or {}).get("setupInputs") or {}) if workspace else {}
    return setup.get("terms") or {}


def check_name(db, target):
    """Every name the product goes by now: variety, target, setup answers and the product row."""
    from app.catalog.models import Product
    from app.source_analysis.models import ProductWorkspace

    names = [(target.get("basicInfo") or {}).get("variety"), target.get("name")]
    if target.get("productId"):
        workspace = db.get(ProductWorkspace, target["productId"])
        setup = ((workspace.snapshot or {}).get("setupInputs") or {}) if workspace else {}
        product = db.get(Product, target["productId"])
        names += [setup.get("productName"), setup.get("productHint")]
        names += [product.name, product.variety] if product else []
    return " ".join(dict.fromkeys(n.strip() for n in names if n and n.strip()))


def input_labels(db, target):
    """Option labels entered on the combined setup page (DEV-452)."""
    return tuple(o.get("label") or "" for o in _setup_terms(db, target).get("options") or [])


def input_months(db, target):
    """Months of the delivery window entered on the combined setup page (DEV-452)."""
    from datetime import date

    window = _setup_terms(db, target).get("deliveryWindow") or {}
    try:
        start, end = date.fromisoformat(window["start"]), date.fromisoformat(window["end"])
    except (KeyError, TypeError, ValueError):
        return ()
    months, m = [], start.month
    for _ in range(12):
        months.append(m)
        if m == end.month:
            break
        m = m % 12 + 1
    return tuple(months)


def read_lines(db, sources):
    """The masked lines extraction was given, in source order (DEV-452 completeness step 2).

    Per page: the newest current item's vision ocrSpans, else the page spans the item was given.
    Only items that finished (SUCCEEDED/PARTIAL) on the current revision and masking count.
    """
    by_id = {a.id: a for a in sources}
    items = list(
        db.scalars(
            select(Item)
            .join(Run, Item.run_id == Run.id)
            .where(
                Item.asset_id.in_(list(by_id)),
                Item.phase == "EXTRACT",
                Item.status.in_(("SUCCEEDED", "PARTIAL")),
            )
            .order_by(Run.created_at, Item.id)
        )
    )
    vision, given = {}, {}
    for item in items:
        source = by_id[item.asset_id]
        if item.revision != source.revision or item.sanitization_version != (
            source.sanitization_version
        ):
            continue
        for page in item.pages or []:
            key = (source.id, page["number"])
            if "ocrSpans" in page:
                vision[key] = page["ocrSpans"]  # newest item wins
            else:
                given.setdefault(key, set()).update(page.get("spanIds") or [])
    pages = {
        (p.asset_id, p.number): p.redacted_spans or []
        for p in db.scalars(select(Page).where(Page.asset_id.in_(list(by_id))))
        if p.revision == by_id[p.asset_id].revision
    }
    lines = []
    for source in sorted(sources, key=lambda a: (a.created_at, a.id)):
        numbers = sorted({n for sid, n in {*vision, *given} if sid == source.id})
        for number in numbers:
            key = (source.id, number)
            spans = (
                vision[key]
                if key in vision
                else [s for s in pages.get(key, []) if s["id"] in given[key]]
            )
            lines.extend(
                {
                    "sourceId": source.id,
                    "revision": source.revision,
                    "sanitizationVersion": source.sanitization_version,
                    "page": number,
                    "spanId": span["id"],
                    "text": span.get("text") or "",
                }
                for span in spans
            )
    return lines


def baseline_plan(db, batch, target_id, *, choices=None):
    from app.source_analysis.source_preserving import build_plan

    target = next((t for t in batch.targets if t["id"] == target_id), None)
    if target is None:
        raise not_found()
    # Inventory includes common and other-target passages so ambiguous scope is accounted for.
    inventory = {}
    for tid in [None, *(t["id"] for t in batch.targets)]:
        for candidate in current_candidates(db, batch.id, tid):
            inventory[candidate.id] = candidate
    sources = list(
        db.scalars(select(Asset).where(Asset.batch_id == batch.id, Asset.deleted.is_(False)))
    )
    versions = {
        a.id: {"revision": a.revision, "sanitizationVersion": a.sanitization_version}
        for a in sources
        # DEV-452: photos found in documents are not text sources; keep the plan hash stable.
        if not (a.placement or {}).get("extracted")
    }
    arguments = {
        "source_versions": versions,
        "target_count": len(batch.targets),
        "input_prices": input_prices(db, target),
        "input_weights": input_weights(db, target),
        "input_labels": input_labels(db, target),
        "input_months": input_months(db, target),
        "input_counts": input_counts(db, target),
        "read_lines": read_lines(db, sources),
    }
    candidates = payload(list(inventory.values()))
    target = {**target, "checkName": check_name(db, target)}
    base = build_plan(target, candidates, **arguments)
    if choices is None:
        bindings = {p["bindingHash"] for p in base["passages"]}
        choices = [choice(r) for r in decisions(db, batch, target_id) if r.binding_hash in bindings]
    return build_plan(target, candidates, **arguments, decisions=choices)


def plan(db, batch, target_id, *, choices=None):
    base = baseline_plan(db, batch, target_id, choices=choices)
    from app.source_analysis.source_presentation import resolve

    target = next(t for t in batch.targets if t["id"] == target_id)
    return resolve(db, batch, target, base)


def get(db, batch, target_id):
    return {
        "plan": plan(db, batch, target_id),
        "reviewVersion": batch.review_version,
        "enabled": batch.source_copy_enabled,
    }


def save(db, batch, target_id, body, actor_id):
    s.version(batch.review_version, body.review_version)
    if not batch.source_copy_enabled:
        raise conflict("SOURCE_COPY_DISABLED", "원문 보존 검토를 먼저 시작해 주세요.")
    current = plan(db, batch, target_id)
    if current["planHash"] != body.plan_hash:
        raise conflict("SOURCE_PLAN_CHANGED", "자료가 바뀌었어요. 원문을 다시 확인해 주세요.")
    incoming = [c.model_dump(by_alias=True) for c in body.decisions]
    keys = [c["bindingHash"] for c in incoming]
    if len(keys) != len(set(keys)):
        raise invalid({"decisions": "같은 원문은 한 번만 확인해 주세요."})
    passages = {p["bindingHash"]: p for p in current["passages"]}
    if set(keys) - passages.keys():
        raise conflict("SOURCE_PLAN_CHANGED", "현재 원문 항목만 확인할 수 있어요.")
    # KEEP may merely acknowledge the presentation's already-visible placement.
    # Do not turn its implicit UI default into a new baseline placement decision:
    # that would invalidate the same presentation while the owner only confirmed it.
    if current.get("presentation", {}).get("status") == "APPLIED":
        for entry in incoming:
            passage = passages.get(entry["bindingHash"])
            if entry["action"] != "KEEP" or passage is None:
                continue
            shown = {
                module["module"]
                for module in current["modules"]
                for text in module["texts"]
                if passage["id"] in text.get("passageIds", [])
            }
            if len(shown) == 1 and entry.get("module") in shown:
                entry["module"] = passage["module"]
    existing = {r.binding_hash: r for r in decisions(db, batch, target_id)}
    proposed = {k: choice(r) for k, r in existing.items() if k in passages}
    proposed.update({c["bindingHash"]: c for c in incoming})
    # Validate the complete change before mutating any rows. The engine enforces safety,
    # owner-confirmation and placement rules equally for preview and persisted decisions.
    from app.source_analysis.source_preserving import SourcePlanError

    try:
        checked = plan(db, batch, target_id, choices=list(proposed.values()))
    except SourcePlanError as exc:
        messages = {
            "EDIT_REQUIRED": "그대로 쓸 수 없는 문구예요. 수정하거나 상세에서 빼 주세요.",
            "NOTE_REQUIRED": "현재도 맞는 내용인지 확인한 이유를 적어 주세요.",
            "UNSAFE_EDIT": "개인정보·건강 효능·다른 상품 표현을 확인해 수정해 주세요.",
            "PLACEMENT_REQUIRED": "문구를 넣을 상세 항목을 선택해 주세요.",
            "FIELD_LIMIT": "상세 항목의 글자 수를 줄이거나 일부 문구를 다른 항목으로 옮겨 주세요.",
            "STALE_DECISION": "자료가 바뀌었어요. 최신 원문을 불러와 다시 확인해 주세요.",
            "INVALID_DECISION": "수정할 문구와 확인 이유, 상세 항목을 다시 확인해 주세요.",
            "STALE_SOURCE": "자료가 바뀌었어요. 최신 원문을 불러와 다시 확인해 주세요.",
        }
        raise invalid(
            {"decisions": messages.get(exc.reason, "원문 검토 내용을 다시 확인해 주세요.")}
        ) from exc
    for value in incoming:
        key = value["bindingHash"]
        row = existing.get(key)
        if row is None:
            row = SourceCopyDecision(batch_id=batch.id, target_id=target_id, binding_hash=key)
            db.add(row)
        row.action, row.value, row.note, row.module = (
            value["action"],
            value["value"],
            value["note"],
            value["module"],
        )
        row.actor_id = actor_id
        evidence = passages[key]["evidence"]
        source_ids = {e["sourceId"] for e in evidence}
        row.source_binding = {
            "version": checked["version"],
            "evidence": evidence,
            "sources": {
                a.id: {"revision": a.revision, "sanitizationVersion": a.sanitization_version}
                for a in db.scalars(
                    select(Asset).where(Asset.id.in_(source_ids), Asset.batch_id == batch.id)
                )
            },
        }
    reconcile_owner_fields(db, batch, target_id, current, checked, set(keys))
    batch.review_version += 1
    db.flush()
    return {"plan": checked, "reviewVersion": batch.review_version, "enabled": True}


def enable(db, batch, body):
    s.version(batch.review_version, body.review_version)
    if batch.source_copy_enabled:
        from app.source_analysis.source_presentation import enqueue_completed

        if enqueue_completed(db, batch):
            batch.review_version += 1
            s.refresh_runs(db, batch.id)
        return s.review(db, batch)
    items = list(
        db.scalars(
            select(Item)
            .join(Run)
            .where(
                Run.batch_id == batch.id,
                Item.phase == "REFINE",
                Item.status.in_(["QUEUED", "RUNNING"]),
            )
        )
    )
    # A live lease may be inside a paid request. Do not revoke it behind the worker.
    if any(i.status == "RUNNING" for i in items):
        raise conflict("RUN_ACTIVE", "진행 중인 문구 정리가 끝난 뒤 다시 시도해 주세요.")
    for item in items:
        item.status, item.error = "CANCELLED", "SOURCE_COPY_ENABLED"
    batch.source_copy_enabled = True
    from app.source_analysis.source_presentation import enqueue_completed

    enqueue_completed(db, batch)
    batch.review_version += 1
    db.flush()
    s.refresh_runs(db, batch.id)
    return s.review(db, batch)


def refinements(db, batch):
    return {t["id"]: plan(db, batch, t["id"])["modules"] for t in batch.targets}


def stored_fields(db, batch):
    return {
        (tid, key, field["value"], frozenset(field["candidateIds"]))
        for tid, modules in refinements(db, batch).items()
        for key, field in fields(modules).items()
    }


def invalidate_source(db, batch_id, source_id):
    # Physically remove private owner text when its source is changed/deleted; bindings
    # independently prevent replay even if a caller only changes the source version.
    for row in db.scalars(
        select(SourceCopyDecision).where(SourceCopyDecision.batch_id == batch_id)
    ):
        if any(e.get("sourceId") == source_id for e in row.source_binding.get("evidence", [])):
            db.delete(row)


def decorate_editor_fields(db, batch, entries, protected):
    """Owner edits remain producer text, with provenance in the private decision log."""
    from app.ai.source_refine import TEXT_MODULE_FIELDS

    by_target = {t["id"]: plan(db, batch, t["id"]) for t in batch.targets}
    for entry in entries:
        field = entry["field"]
        key = (field["targetId"], field["fieldKey"])
        if key in protected:
            entry["field"] = {k: protected[key][k] for k in field}
            continue
        target_plan = by_target[field["targetId"]]
        generated = fields(target_plan["modules"]).get(field["fieldKey"])
        if not generated or field["value"] != generated["value"]:
            continue
        entry["status"] = "ready"
        if any(
            p["status"] == "READY"
            and p.get("decision", {})
            and p["decision"].get("action") == "EDIT"
            and TEXT_MODULE_FIELDS.get(p["module"]) == field["fieldKey"]
            for p in target_plan["passages"]
        ):
            field["provenance"] = "PRODUCER"
            field["candidateIds"] = []


def reconcile_owner_fields(db, batch, target_id, previous, updated, changed_bindings):
    """An explicit owner decision supersedes its unchanged saved suggestion.

    Producer fields are otherwise authoritative. This deliberately runs only on decision
    PUT, never on GET, reanalysis, source invalidation or automatic queue refresh.
    """
    from app.ai.source_refine import TEXT_MODULE_FIELDS

    affected = {
        p["module"]
        for plan_value in (previous, updated)
        for p in plan_value["passages"]
        if p["bindingHash"] in changed_bindings
    }
    old_owner_modules = {
        p["module"]
        for p in previous["passages"]
        if p["status"] == "READY" and p.get("decision") and p["decision"].get("action") == "EDIT"
    }
    new_owner_modules = {
        p["module"]
        for p in updated["passages"]
        if p["status"] == "READY" and p.get("decision") and p["decision"].get("action") == "EDIT"
    }
    prior_fields, new_fields = fields(previous["modules"]), fields(updated["modules"])
    for module in affected:
        key = TEXT_MODULE_FIELDS.get(module)
        old = prior_fields.get(key, {"value": ""})
        saved = db.scalar(
            select(ReviewedField).where(
                ReviewedField.batch_id == batch.id,
                ReviewedField.target_id == target_id,
                ReviewedField.field_key == key,
            )
        )
        # Replace only unchanged source-owned text (or explicitly fill empty text).
        # Media on the same field is independent and is deliberately preserved.
        if (
            saved is None
            or saved.provenance != "PRODUCER"
            or saved.candidate_ids
            or saved.state == "EXCLUDED"
            or saved.value != old["value"]
            or (
                module not in old_owner_modules and (module not in new_owner_modules or saved.value)
            )
        ):
            continue
        replacement = new_fields.get(key, {"value": "", "candidateIds": []})
        producer = module in new_owner_modules or not replacement["value"]
        candidate_ids = [] if producer else replacement["candidateIds"]
        provenance = "PRODUCER" if producer else "REFINED"
        if (
            saved.value == replacement["value"]
            and saved.candidate_ids == candidate_ids
            and saved.provenance == provenance
        ):
            continue
        saved.value = replacement["value"]
        saved.candidate_ids = candidate_ids
        saved.provenance = provenance
        saved.state = "UNREVIEWED"


def validate_publication(db, batch, target_id, texts):
    """Private evidence can be complete; only explicitly reviewed, safe text is public.

    Recompute under the caller's batch/product lock, including hidden and overflow items.
    A private save, checkbox or manual canvas edit cannot acknowledge source warnings.
    """
    from app.source_analysis.processing import require_complete

    require_complete(db, batch, target_id)
    if not batch.source_copy_enabled:
        return
    current = plan(db, batch, target_id)
    if any(p["reviewPending"] for p in current["passages"]):
        raise conflict(
            "SOURCE_REVIEW_PENDING",
            "공개 전 원문 검토가 필요해요. 표시된 항목을 확인·수정하거나 제외해 주세요.",
        )
    from app.source_analysis.source_reflow import contains_source_wording

    for passage in current["passages"]:
        decision = passage.get("decision")
        if not decision:
            continue
        removed = decision["action"] in {"OMIT", "TRANSFER_TO_SETTINGS"}
        changed = decision["action"] in {"EDIT", "ACCEPT_REPAIR"} and (
            not contains_source_wording(passage["originalValue"], passage["value"])
        )
        if (removed or changed) and any(
            contains_source_wording(passage["originalValue"], value) for value in texts
        ):
            raise conflict(
                "SOURCE_REVIEW_CHANGED",
                "수정·제외한 원문이 상세에 남아 있어요. 저장된 문구를 확인해 주세요.",
            )
    target = next(t for t in batch.targets if t["id"] == target_id)
    blocked = restricted_text(texts, target.get("name", ""))
    if blocked:
        raise invalid({"modules": blocked})


# What a restricted phrase is, in the owner's words (with the subject particle).
_RESTRICTED_LABELS = (
    ("PRIVATE_VALUE", "전화·계좌 번호 같은 개인정보로 보이는 숫자가"),
    ("HEALTH_CLAIM", "질병 예방·치료로 읽힐 수 있는 효능 표현이"),
    ("OTHER_PRODUCT", "다른 상품 설명이"),
)


def restricted_text(texts, target_name):
    """The first public text that cannot be published, as a message naming the sentence and why.

    DEV-452 (user 11/28): the old message did not say which text was the problem. The sentence is
    shown with private values masked, so the message never repeats a number it refuses.
    """
    import re

    from app.source_analysis.preprocess import scrub
    from app.source_analysis.source_preserving import _RESTRICTED, _safety

    # Round 2 (11/30): nothing else is restricted, but a personal value is never published.
    _blocked = set(_RESTRICTED) | {"PRIVATE_VALUE"}
    for value in texts:
        codes = _blocked.intersection(_safety(value, target_name))
        if not codes:
            continue
        sentences = [s for s in re.split(r"(?<=[.!?。])\s+|\n+", value) if s.strip()]
        hit = next((s for s in sentences if _blocked.intersection(_safety(s, target_name))), value)
        shown = re.sub(r"\s+", " ", scrub(hit)).strip()
        if len(shown) > 40:
            shown = shown[:40].rstrip() + "…"
        label = next(text for code, text in _RESTRICTED_LABELS if code in codes)
        return f"‘{shown}’에 {label} 있어 공개할 수 없어요. 고치거나 뺀 뒤 다시 반영해 주세요."
    return None
