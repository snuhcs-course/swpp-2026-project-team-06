// DEV-452 (PM 11/27): check sheet for the generated page. A section opens as its whole paragraph with
// every question below it (PM 11/29); photos and unplaced sentences are still checked one at a time.
// Lists what still needs the producer's eye — photos taken from the material and flagged
// passages — and saves each answer right away. Same decisions and rules as SourceCopyReview.
import { josa } from "./josa";
import {
  sourceAnalysis,
  type SourceAsset,
  type SourceBatch,
  type SourceCopyAction,
  type SourceCopyDecision,
  type SourceCopyPassage,
  type SourceCopyReview as SourceCopyData,
} from "@farmclub/api";
import { Button, Input, SOURCE_MODULES, Sheet, T, tokens } from "@farmclub/ui";
import { useEffect, useMemo, useState } from "react";
import { Image, View } from "react-native";

import { reasonMessages, requiresNote } from "./SourceCopyReview";
import { sourcePhotoUrl } from "./sourcePhoto";

// Cannot be kept as written. Other-product wording is red but may be kept (PM preview 11/29).
const RESTRICTED = ["PRIVATE_VALUE", "HEALTH_CLAIM"];
const CRITICAL = [...RESTRICTED, "OTHER_PRODUCT"];
const hasSafety = (unit: SourceCopyPassage[], codes: string[]) => unit.some((u) => u.reasonCodes.SAFETY.some((r) => codes.includes(r)));
/** Red card (critical) and whether "괜찮아요" is offered (not restricted). */
export const flagOf = (unit: SourceCopyPassage[]) => ({ critical: hasSafety(unit, CRITICAL), restricted: hasSafety(unit, RESTRICTED) });
const EDIT_NOTE = "원문과 현재 정보를 확인하고 문구를 직접 바로잡았어요.";
const KEEP_NOTE = "원문과 현재 사용 내용을 확인했어요.";
const ERROR_MESSAGES: Record<string, string> = {
  UNSAFE_EDIT: "아직 고쳐야 할 표현이 남아 있어요. 문장을 바꾸거나 빼 주세요.",
  NOTE_REQUIRED: "지금도 맞는 내용인지 확인한 이유를 적어 주세요.",
  EDIT_REQUIRED: "그대로 쓸 수 없는 문구예요. 문장을 고치거나 빼 주세요.",
  PLACEMENT_REQUIRED: "문구를 넣을 곳을 골라 주세요.",
  STALE_DECISION: "자료가 바뀌었어요. 다시 열어 확인해 주세요.",
  STALE_SOURCE: "자료가 바뀌었어요. 다시 열어 확인해 주세요.",
};
/** A clear message for a failed answer: by server reason code when one is present, else the server's own text. */
export function answerError(e: unknown): string {
  if (!(e instanceof Error)) return "저장하지 못했어요. 다시 시도해 주세요.";
  const d = (e as { details?: unknown }).details;
  const hay = `${(e as { code?: string }).code ?? ""} ${typeof d === "string" ? d : JSON.stringify(d ?? {})} ${e.message}`;
  const code = Object.keys(ERROR_MESSAGES).find((k) => hay.includes(k));
  if (code) return ERROR_MESSAGES[code];
  const detail = d && typeof d === "object" ? Object.values(d as Record<string, unknown>).find((v) => typeof v === "string") : null;
  return (detail as string | undefined) || e.message || "저장하지 못했어요. 다시 시도해 주세요.";
}
const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫", "⑬", "⑭", "⑮", "⑯", "⑰", "⑱", "⑲", "⑳"];
const sectionTitle = (id: string | null) => SOURCE_MODULES.find(([m]) => m === id)?.[1] ?? "넣을 곳 정하기";

type TextItem = { kind: "text"; key: string; passage: SourceCopyPassage; unit: SourceCopyPassage[]; module: string | null };
/** [before, asked part, after] when the asked sentence is only part of the shown paragraph. */
export function highlightPart(shown: string, value: string): [string, string, string] | null {
  const f = findPart(shown, value);
  if (!f || f.len >= shown.trim().length) return null;
  return [shown.slice(0, f.at), shown.slice(f.at, f.at + f.len), shown.slice(f.at + f.len)];
}
/** Where `value` sits in `text`, ignoring all whitespace (a value with line breaks still matches a paragraph joined by spaces). */
export function findPart(text: string, value: string): { at: number; len: number } | null {
  const strip = (t: string) => { let flat = ""; const map: number[] = []; for (let i = 0; i < t.length; i++) if (!/\s/.test(t[i])) { flat += t[i]; map.push(i); } return { flat, map }; };
  const a = strip(text), b = strip(value);
  if (!b.flat) return null;
  const k = a.flat.indexOf(b.flat);
  if (k < 0) return null;
  const at = a.map[k], end = a.map[k + b.flat.length - 1] + 1;
  return { at, len: end - at };
}

// One question per passage: a critical one, then one about meaning, before spelling or spacing.
const COPY_EDIT_CODES = ["OCR_SPLIT", "POSSIBLE_SPACING", "POSSIBLE_FRAGMENT", "EXACT_REPETITION"];
const rank = (q: { severity?: string; code: string }) =>
  q.severity === "critical" ? 0 : COPY_EDIT_CODES.includes(q.code) ? 2 : 1;
type Item = { kind: "photo"; key: string; source: SourceAsset } | TextItem;
type Related = { action: "EDIT" | "KEEP"; phrase: string; replacement?: string; items: { item: TextItem; before: string; after: string }[] };

/** Date/time expressions the date reasons flag (e.g. "10년", "작년", "올해"). */
const TIME_PHRASE = /\d+\s*(?:년|개월|주|일)\s*(?:전|째|동안|간)?|올해|작년|내년|지난해|이번\s*(?:주|달|해)/g;
const TIME_REASONS = ["RELATIVE_TIME", "DATED_OR_HISTORICAL", "SEASON_OR_AVAILABILITY"];

/** The part of a sentence the producer changed: shared start and end are removed. */
export function changedPart(before: string, after: string) {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let end = 0;
  while (end < before.length - start && end < after.length - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  return { removed: before.slice(start, before.length - end).trim(), added: after.slice(start, after.length - end).trim() };
}

/**
 * Other open items with the same phrase as the one just answered. EDIT: the changed phrase
 * (2–30 characters) is replaced the same way; KEEP: the same flagged date/time phrase with a
 * shared date reason. Only offered to the producer, never applied on its own.
 */
export function relatedItems(data: SourceCopyData, done: TextItem, action: SourceCopyAction, before: string, after: string): Related | null {
  const open = (checkItems(data, [], null).filter((i) => i.kind === "text" && i.key !== done.key)) as TextItem[];
  if (action === "EDIT") {
    const { removed, added } = changedPart(before, after);
    // A whole-sentence rewrite is not a phrase fix; nothing to carry over.
    if (removed.length < 2 || removed.length > 30 || removed === before.trim()) return null;
    const items = open
      .map((item) => ({ item, before: shownText(item.passage, data.plan) }))
      .filter(({ before: text }) => text.includes(removed))
      .map(({ item, before: text }) => ({ item, before: text, after: text.split(removed).join(added) }));
    return items.length ? { action: "EDIT", phrase: removed, replacement: added, items } : null;
  }
  if (action === "KEEP") {
    const reasons = done.unit.flatMap((u) => Object.values(u.reasonCodes).flat()).filter((r) => TIME_REASONS.includes(r));
    const phrase = reasons.length ? before.match(TIME_PHRASE)?.[0]?.trim() : undefined;
    if (!phrase) return null;
    const items = open
      .filter((item) => item.unit.some((u) => Object.values(u.reasonCodes).flat().some((r) => TIME_REASONS.includes(r))))
      .filter((item) => !flagOf(item.unit).critical)
      .map((item) => ({ item, before: shownText(item.passage, data.plan), after: shownText(item.passage, data.plan) }))
      .filter(({ before: text }) => text.includes(phrase));
    return items.length ? { action: "KEEP", phrase, items } : null;
  }
  return null;
}

/** Section a passage is shown in now (presentation placement first, as in SourceCopyReview). */
export function currentModule(p: SourceCopyPassage, plan: SourceCopyData["plan"]) {
  return (
    plan.modules.find((m) => m.texts.some((t) => t.passageIds?.includes(p.id)))?.module ??
    p.optionAssembly?.module ??
    p.autoRepair?.module ??
    p.module
  );
}

/** Things to check, photos first, then passages in page order; optionally one section only. */
export function checkItems(
  data: SourceCopyData | null,
  photos: SourceAsset[],
  only?: string[] | null,
): Item[] {
  const items: Item[] = only ? [] : photos.map((source) => ({ kind: "photo" as const, key: `photo-${source.id}`, source }));
  if (!data) return items;
  const seen = new Set<string>();
  for (const p of data.plan.passages) {
    if (!p.reviewPending) continue;
    const ids = p.autoRepair?.passageIds;
    const unit = ids?.length
      ? ids.map((id) => data.plan.passages.find((x) => x.id === id)).filter((x): x is SourceCopyPassage => !!x)
      : [p];
    const key = unit.map((x) => x.bindingHash).join("/");
    if (seen.has(key)) continue;
    seen.add(key);
    const module = currentModule(p, data.plan);
    if (only && !(module && only.includes(module))) continue;
    items.push({ kind: "text", key, passage: p, unit: unit.length ? unit : [p], module });
  }
  return items;
}

/** DEV-452 section check: a sentence the paragraph marks with its question number. */
export type Mark = { n: number; value: string; critical: boolean };
export type Seg = { text: string; n?: number; critical?: boolean };
/** Splits a paragraph into plain and numbered parts; a sentence no longer in it (left out, rewritten) is skipped. */
export function paragraphSegments(text: string, marks: Mark[]): Seg[] {
  const found = marks
    .flatMap((m) => { const f = findPart(text, m.value); return f ? [{ ...m, at: f.at, len: f.len }] : []; })
    .sort((a, b) => a.at - b.at);
  const out: Seg[] = [];
  let pos = 0;
  for (const m of found) {
    if (m.at < pos) continue;
    if (m.at > pos) out.push({ text: text.slice(pos, m.at) });
    out.push({ text: text.slice(m.at, m.at + m.len), n: m.n, critical: m.critical });
    pos = m.at + m.len;
  }
  if (pos < text.length) out.push({ text: text.slice(pos) });
  return out;
}

/** The section paragraph: the shown text of its modules, in page order. */
export function sectionParagraph(data: SourceCopyData | null, only: string[]): string {
  if (!data) return "";
  return data.plan.modules.filter((m) => only.includes(m.module)).flatMap((m) => m.texts.map((t) => t.value)).join("\n\n").trim();
}

/** Cards of a section sheet: everything seen so far keeps its place, so an answered card stays as one line. */
export function mergeCards(seen: Item[], current: Item[]): TextItem[] {
  const now = current.filter((i): i is TextItem => i.kind === "text");
  const old = seen.filter((i): i is TextItem => i.kind === "text");
  return [...old.map((o) => now.find((c) => c.key === o.key) ?? o), ...now.filter((c) => !old.some((o) => o.key === c.key))];
}

export const answerLabel = (action: SourceCopyAction) =>
  action === "KEEP" ? "괜찮아요" : action === "OMIT" ? "뺐어요" : action === "EDIT" ? "고쳤어요" : action === "ACCEPT_REPAIR" ? "제안대로 고쳤어요" : "답했어요";

const shownText = (p: SourceCopyPassage, plan: SourceCopyData["plan"]) =>
  plan.modules.flatMap((m) => m.texts).find((t) => t.passageIds?.includes(p.id))?.value ?? p.value;

export function CheckSheet({
  batch,
  targetId,
  photos,
  only,
  title,
  onEditParagraph,
  onClose,
  beforeMutation,
  onChanged,
  onConfirmPhoto,
  onRemovePhoto,
  live = false,
}: {
  batch: SourceBatch;
  targetId: string;
  /** Extracted photos the page uses that still need confirmation. */
  photos: SourceAsset[];
  /** Only these sections (opened from a section's "확인 N"). */
  only?: string[] | null;
  title?: string;
  /** Section mode: opens the whole-paragraph editor; locked while questions are open. */
  onEditParagraph?: () => void;
  onClose: () => void;
  /** Saves unsaved page edits first; false stops the decision. */
  beforeMutation: () => Promise<boolean>;
  /** After any saved answer: reload the page and counts. */
  onChanged: () => Promise<void>;
  onConfirmPhoto: (s: SourceAsset) => Promise<void>;
  onRemovePhoto: (s: SourceAsset) => Promise<void>;
  /** A product buyers already see: the last step is '상품에 반영', not a sale request (DEV-543). */
  live?: boolean;
}) {
  const [data, setData] = useState<SourceCopyData | null>(null);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [errorKey, setErrorKey] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null), [draft, setDraft] = useState("");
  const [place, setPlace] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState("");
  const [related, setRelated] = useState<Related | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  // Section mode: cards seen so far and the answer given to each (shown as a one-line card).
  const [seen, setSeen] = useState<TextItem[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const reload = () => sourceAnalysis.sourceCopy(batch.id, targetId).then(setData);
  useEffect(() => { reload().catch((e: unknown) => setError(e instanceof Error ? e.message : "불러오지 못했어요.")); }, [batch.id, targetId]);
  const items = useMemo(() => checkItems(data, photos, only), [data, photos, only]);
  useEffect(() => { if (only) setSeen((old) => mergeCards(old, items)); }, [items]);
  const total = items.length;
  const at = Math.min(index, Math.max(0, total - 1));
  const item = items[at];
  useEffect(() => { setEditing(null); setPlace(null); setError(""); }, [item?.key]);
  useEffect(() => {
    if (item?.kind !== "photo") return;
    let alive = true, made = "";
    sourcePhotoUrl(batch, item.source, "display").then((url) => { if (url.startsWith("blob:")) made = url; if (alive) setPhotoUrl(url); }).catch(() => undefined);
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [item?.key]);

  // DEV-452 QA 11/28: a PDF can bring 7+ photos; show them together so they can be confirmed at once.
  const pendingPhotos = items.flatMap((i) => (i.kind === "photo" ? [i.source] : []));
  const photoKey = pendingPhotos.map((s) => s.id).join(",");
  useEffect(() => {
    if (pendingPhotos.length < 2) return;
    let alive = true;
    const made: string[] = [];
    for (const s of pendingPhotos)
      sourcePhotoUrl(batch, s, "thumb").then((url) => {
        if (url.startsWith("blob:")) made.push(url);
        if (alive) setThumbs((old) => ({ ...old, [s.id]: url }));
      }).catch(() => undefined);
    return () => { alive = false; made.forEach((u) => URL.revokeObjectURL(u)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoKey]);
  const run = async (work: () => Promise<void>, key: string | null = null) => {
    if (busy) return;
    setBusy(true); setError(""); setErrorKey(null);
    try {
      await work();
      await onChanged();
      await reload();
    } catch (e) {
      setError(answerError(e)); setErrorKey(key);
    } finally {
      setBusy(false);
    }
  };
  /** Decisions for one item (auto-joined units answer together, as in SourceCopyReview). */
  const decisionsFor = (it: TextItem, action: SourceCopyAction, plan: SourceCopyData["plan"], value?: string, module?: string | null): SourceCopyDecision[] => {
    const live = it.unit.map((u) => plan.passages.find((x) => x.bindingHash === u.bindingHash));
    if (live.some((x) => !x)) throw new Error("자료가 바뀌었어요. 다시 열어 주세요.");
    const notes = [...new Set((it.passage.reviewPrompts ?? []).map((q) => q.confirmation))].join(" ") || KEEP_NOTE;
    return live.map((u) => {
      const sub = action === "EDIT" && u!.id !== it.passage.id;
      const where = module ?? currentModule(u!, plan);
      return {
        bindingHash: u!.bindingHash,
        action: sub ? "OMIT" : action,
        ...(where ? { module: where } : {}),
        ...(action === "EDIT" && !sub ? { value } : {}),
        ...(sub ? { note: "같은 문단의 직접 수정으로 대체했어요." }
          : action === "EDIT" ? { note: EDIT_NOTE }
          : action === "KEEP" ? { note: notes }
          : action === "ACCEPT_REPAIR" ? { note: "최소 수정 제안을 사용해요." } : {}),
      };
    });
  };
  const decide = (it: TextItem, action: SourceCopyAction, value?: string, module?: string | null) =>
    run(async () => {
      if (!(await beforeMutation())) throw new Error("고친 페이지를 먼저 저장하지 못했어요. 다시 시도해 주세요.");
      const latest = await sourceAnalysis.sourceCopy(batch.id, targetId);
      const before = shownText(it.passage, latest.plan);
      const saved = await sourceAnalysis.saveSourceCopy(batch.id, targetId, {
        reviewVersion: latest.reviewVersion,
        planHash: latest.plan.planHash,
        decisions: decisionsFor(it, action, latest.plan, value, module),
      });
      // DEV-452 (PM 11/27): offer the same answer for the same phrase elsewhere — never applied silently.
      setRelated(relatedItems(saved, it, action, before, value ?? ""));
      setAnswers((a) => ({ ...a, [it.key]: answerLabel(action) }));
      setEditing(null);
    }, it.key);
  const applyRelated = (r: Related) =>
    run(async () => {
      if (!(await beforeMutation())) throw new Error("고친 페이지를 먼저 저장하지 못했어요. 다시 시도해 주세요.");
      const latest = await sourceAnalysis.sourceCopy(batch.id, targetId);
      const decisions = r.items.flatMap(({ item, after }) =>
        decisionsFor(item, r.action, latest.plan, r.action === "EDIT" ? after : undefined));
      await sourceAnalysis.saveSourceCopy(batch.id, targetId, {
        reviewVersion: latest.reviewVersion,
        planHash: latest.plan.planHash,
        decisions,
      });
      setRelated(null);
    });

  let body = null;
  if (related) body = (
    <View style={{ gap: 12 }} testID="related-offer">
      <T weight="semibold">
        {related.action === "EDIT"
          ? `${josa(`‘${related.phrase}’`, "이가")} ${related.items.length}곳 더 있어요. 같이 ${josa(`‘${related.replacement}’`, "으로")} 바꿀까요?`
          : `${josa(`‘${related.phrase}’`, "이가")} 들어간 확인 항목이 ${related.items.length}곳 더 있어요. 모두 괜찮아요로 할까요?`}
      </T>
      {related.items.map(({ item, before, after }) => (
        <View key={item.key} style={{ padding: 12, borderRadius: 12, backgroundColor: "#FBF7EE", gap: 4 }}>
          <T variant="caption" muted>{sectionTitle(item.module)}</T>
          {related.action === "EDIT" ? <><T variant="sub" muted>{before}</T><T variant="sub">{`→ ${after}`}</T></> : <T variant="sub">{before}</T>}
        </View>
      ))}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button label={related.action === "EDIT" ? "모두 바꾸기" : "모두 괜찮아요"} style={{ flex: 2 }} disabled={busy} loading={busy} onPress={() => void applyRelated(related)} />
        <Button label="하나씩 볼게요" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => setRelated(null)} />
      </View>
    </View>
  );
  else if (!data && !error) body = <T muted>불러오는 중이에요.</T>;
  else if (only) {
    const cards = mergeCards(seen, items);
    const live = (c: TextItem) => data!.plan.passages.find((x) => x.bindingHash === c.passage.bindingHash) ?? c.passage;
    const marks: Mark[] = cards.flatMap((c, i) => answers[c.key] ? [] : [{ n: i + 1, value: live(c).value, critical: flagOf(c.unit).critical }]);
    const text = sectionParagraph(data, only);
    const open = cards.filter((c) => !answers[c.key]).length;
    body = (
      <View style={{ gap: 12 }} testID="section-check">
        <View style={{ padding: 14, borderRadius: 12, backgroundColor: "#FBF7EE" }}>
          {text ? (
            <T>
              {paragraphSegments(text, marks).map((g, i) => g.n ? (
                <T key={i} style={{ backgroundColor: g.critical ? "#FFD3CC" : "#FFD9A0", fontWeight: "600" }}>{`${g.text}${CIRCLED[g.n - 1] ?? `(${g.n})`}`}</T>
              ) : <T key={i}>{g.text}</T>)}
            </T>
          ) : <T muted>이 섹션에는 아직 글이 없어요.</T>}
        </View>
        {cards.length ? <T variant="caption" muted>{open ? `남은 확인 ${open}개` : "이 섹션의 확인을 모두 마쳤어요."}</T> : <T weight="semibold">이 섹션에서 확인할 것이 없어요.</T>}
        {cards.map((c, i) => {
          const p = live(c);
          const mark = CIRCLED[i] ?? `(${i + 1})`;
          if (answers[c.key]) return (
            <View key={c.key} testID={`check-done-${p.id}`} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 10, borderRadius: 12, backgroundColor: "#EDF4E8" }}>
              <T variant="sub" style={{ flex: 1 }}>{`${mark} ✓ ${answers[c.key]}`}</T>
              <Button compact variant="text" label="되돌리기" disabled={busy} onPress={() => setAnswers((a) => { const { [c.key]: _gone, ...rest } = a; return rest; })} />
            </View>
          );
          const { critical, restricted } = flagOf(c.unit);
          const prompts = [...new Map(c.unit.flatMap((u) => u.reviewPrompts ?? []).map((q) => [q.question, q])).values()].sort((a, b) => rank(a) - rank(b));
          const reasonLines = [...new Set(c.unit.flatMap((u) => Object.values(u.reasonCodes).flat()).map((r) => reasonMessages[r]).filter(Boolean))];
          const repair = p.repairValue && p.repairValue !== p.originalValue && !p.reasonCodes.OWNER_CONFIRMATION.length && !p.reasonCodes.SAFETY.length ? p.repairValue : null;
          return (
            <View key={c.key} testID={`check-passage-${p.id}`} style={{ gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: critical ? "#E9A79C" : "#E9B980" }}>
              <T variant="caption" muted>{mark}</T>
              <T variant="sub">{p.value}</T>
              {prompts.slice(0, 1).map((q) => (
                <View key={q.question} style={{ gap: 4 }}>
                  <T weight="semibold" color={q.severity === "critical" ? tokens.color.error : undefined}>{q.question}</T>
                  <T variant="sub" muted>{q.detail}</T>
                </View>
              ))}
              {!prompts.length ? reasonLines.slice(0, 1).map((m) => <T key={m} variant="sub">{m}</T>) : null}
              {repair ? <T variant="sub">{`제안: ${repair}`}</T> : null}
              {error && errorKey === c.key ? (
                <View accessibilityRole="alert" testID={`check-error-${p.id}`}
                  ref={(el) => { const n = el as unknown as { scrollIntoView?: (o: object) => void } | null; n?.scrollIntoView?.({ block: "nearest" }); }}
                  style={{ padding: 10, borderRadius: 10, backgroundColor: "#FDECEA" }}>
                  <T variant="sub" color={tokens.color.error}>{error}</T>
                </View>
              ) : null}
              {editing === c.key ? (
                <View style={{ gap: 8 }}>
                  <Input label="이렇게 바꿀게요" multiline value={draft} onChangeText={setDraft} editable={!busy} />
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Button label="저장" style={{ flex: 2 }} disabled={busy || !draft.trim()} loading={busy} onPress={() => void decide(c, "EDIT", draft.trim())} />
                    <Button label="취소" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => setEditing(null)} />
                  </View>
                </View>
              ) : (
                <>
                  <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                    {!restricted && !p.reasonCodes.PLACEMENT.includes("COMMON_SCOPE_UNCONFIRMED") ? (
                      <Button label="괜찮아요" style={{ flex: 1 }} disabled={busy} onPress={() => void decide(c, "KEEP")} />
                    ) : null}
                    <Button label="고치기" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => { setDraft(p.value); setEditing(c.key); }} />
                    <Button label="빼기" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => void decide(c, "OMIT")} />
                  </View>
                  {repair ? <Button label="제안대로 고치기" variant="secondary" disabled={busy} onPress={() => void decide(c, "ACCEPT_REPAIR")} /> : null}
                  {requiresNote(p) && !restricted ? <T variant="caption" muted>‘괜찮아요’를 누르면 지금도 맞는 내용인지 확인했다고 기록해요.</T> : null}
                </>
              )}
            </View>
          );
        })}
        {onEditParagraph ? (
          <View style={{ gap: 6 }}>
            {items.length ? <T variant="caption" muted>질문에 먼저 답해 주세요. 직접 고친 내용은 질문의 답이 되지 않아요.</T> : null}
            <Button label="문단 직접 고치기" variant="outline" disabled={busy || items.length > 0} onPress={onEditParagraph} />
          </View>
        ) : null}
        <Button label="다 했어요" onPress={onClose} />
      </View>
    );
  }
  else if (!item) body = (
    <View style={{ gap: 12 }}>
      <T weight="semibold">{only ? "이 섹션에서 확인할 것을 모두 마쳤어요." : "확인할 것을 모두 마쳤어요."}</T>
      <T variant="sub" muted>{live ? "페이지를 한 번 훑어보고 고친 내용을 상품에 반영해 주세요." : "페이지를 한 번 훑어보고 판매 시작을 요청해 주세요."}</T>
      <Button label="닫기" onPress={onClose} />
    </View>
  );
  else if (item.kind === "photo") {
    const info = item.source.placement?.extracted;
    body = (
      <View style={{ gap: 12 }} testID="check-photo">
        <T variant="caption" muted>사진</T>
        <View style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 12, overflow: "hidden", backgroundColor: "#F2EEE6" }}>
          {photoUrl ? <Image source={{ uri: photoUrl }} resizeMode="contain" style={{ width: "100%", height: "100%" }} accessibilityLabel="자료에서 가져온 사진" /> : null}
        </View>
        <T>
          {`자료(${batch.sources.find((s) => s.id === info?.sourceId)?.filename ?? "자료"}${info ? ` ${info.page}쪽` : ""})에서 가져온 사진이에요. 이 상품 사진이 맞고, 개인정보가 보이지 않으면 페이지에 써 주세요.`}
        </T>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button label="이 사진 쓸게요" style={{ flex: 2 }} disabled={busy} loading={busy} onPress={() => void run(() => onConfirmPhoto(item.source))} />
          <Button label="빼기" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => void run(() => onRemovePhoto(item.source))} />
        </View>
        {pendingPhotos.length > 1 ? (
          <View testID="check-photo-all" style={{ gap: 8, paddingTop: 4 }}>
            <T variant="caption" muted>{`자료에서 가져온 사진 ${pendingPhotos.length}장이 남았어요. 모두 이 상품 사진이 맞고 개인정보가 보이지 않으면 한 번에 쓸 수 있어요.`}</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {pendingPhotos.map((s) => (
                <View key={s.id} style={{ width: 56, height: 56, borderRadius: 8, overflow: "hidden", backgroundColor: "#F2EEE6", borderWidth: s.id === item.source.id ? 2 : 0, borderColor: tokens.color.accent }}>
                  {thumbs[s.id] ? <Image source={{ uri: thumbs[s.id] }} resizeMode="cover" style={{ width: "100%", height: "100%" }} accessibilityLabel="자료에서 가져온 사진" /> : null}
                </View>
              ))}
            </View>
            <Button label={`사진 ${pendingPhotos.length}장 모두 쓸게요`} variant="outline" disabled={busy}
              onPress={() => void run(async () => { for (const s of pendingPhotos) await onConfirmPhoto(s); })} />
          </View>
        ) : null}
      </View>
    );
  } else {
    const p = item.passage;
    const reasons = item.unit.flatMap((u) => Object.values(u.reasonCodes).flat());
    const { critical, restricted } = flagOf(item.unit);
    const prompts = [...new Map(item.unit.flatMap((u) => u.reviewPrompts ?? []).map((q) => [q.question, q])).values()];
    const shown = shownText(p, data!.plan);
    const repair = p.repairValue && p.repairValue !== p.originalValue && !p.reasonCodes.OWNER_CONFIRMATION.length && !p.reasonCodes.SAFETY.length ? p.repairValue : null;
    const needsPlace = item.module === null;
    body = (
      <View style={{ gap: 12 }} testID={`check-passage-${p.id}`}>
        <T variant="caption" muted>{sectionTitle(item.module)}</T>
        <View style={{ padding: 14, borderRadius: 12, backgroundColor: critical ? "#FFF0ED" : "#FBF7EE" }}>
          {/* In a joined paragraph, mark the sentence this question is about (user 11/28). */}
          {(() => {
            const part = highlightPart(shown, p.value);
            return part ? (
              <T>
                {part[0]}
                <T style={{ backgroundColor: "#FFD9A0", fontWeight: "600" }}>{part[1]}</T>
                {part[2]}
              </T>
            ) : <T>{shown}</T>;
          })()}
        </View>
        {/* Show the original only when the words differ, not just spacing or line breaks. */}
        {p.originalValue.replace(/\s+/g, "") !== shown.replace(/\s+/g, "") ? <T variant="caption" muted>{`원문: ${p.originalValue}`}</T> : null}
        {prompts.length
          ? // One question per passage reads naturally; a critical one comes first (user 11/28).
            [...prompts].sort((a, b) => rank(a) - rank(b)).slice(0, 1).map((q) => (
              <View key={q.question} style={{ gap: 4 }}>
                <T weight="semibold" color={q.severity === "critical" ? tokens.color.error : undefined}>{q.question}</T>
                <T variant="sub" muted>{q.detail}</T>
              </View>
            ))
          : [...new Set(reasons.map((r) => reasonMessages[r]).filter(Boolean))].slice(0, 1).map((m) => <T key={m} variant="sub">{m}</T>)}
        {repair ? <T variant="sub">{`제안: ${repair}`}</T> : null}
        {editing === item.key ? (
          <View style={{ gap: 8 }}>
            <Input label="이렇게 바꿀게요" multiline value={draft} onChangeText={setDraft} editable={!busy} />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button label="저장" style={{ flex: 2 }} disabled={busy || !draft.trim()} loading={busy} onPress={() => void decide(item, "EDIT", draft.trim(), place)} />
              <Button label="취소" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => setEditing(null)} />
            </View>
          </View>
        ) : (
          <>
            {needsPlace ? (
              <View style={{ gap: 6 }}>
                <T variant="sub">어느 섹션에 넣을까요?</T>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {SOURCE_MODULES.filter(([id]) => !["sizePhoto", "crossSectionPhoto", "packagePhoto", "farmPhotos", "hero"].includes(id)).map(([id, label]) => (
                    <Button key={id} compact variant={place === id ? "primary" : "outline"} label={label} disabled={busy} onPress={() => setPlace(id)} />
                  ))}
                </View>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {!restricted && (!needsPlace || place) && !p.reasonCodes.PLACEMENT.includes("COMMON_SCOPE_UNCONFIRMED") ? (
                <Button label={needsPlace ? "여기에 넣기" : "괜찮아요"} style={{ flex: 1 }} disabled={busy} loading={busy}
                  onPress={() => void decide(item, "KEEP", undefined, place)} />
              ) : null}
              <Button label="고치기" variant="outline" style={{ flex: 1 }} disabled={busy || (needsPlace && !place)}
                onPress={() => { setDraft(shown); setEditing(item.key); }} />
              {/* PM 11/27: 괜찮아요 / 고치기 / 빼기 are the three main answers. */}
              <Button label="빼기" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => void decide(item, "OMIT")} />
            </View>
            {repair && !needsPlace ? <Button label="제안대로 고치기" variant="secondary" disabled={busy} onPress={() => void decide(item, "ACCEPT_REPAIR")} /> : null}
            {needsPlace && !place ? <T variant="caption" muted>섹션을 고르면 넣거나 고칠 수 있어요.</T> : null}
            {requiresNote(p) && !restricted ? <T variant="caption" muted>‘괜찮아요’를 누르면 지금도 맞는 내용인지 확인했다고 기록해요.</T> : null}
          </>
        )}
      </View>
    );
  }

  return (
    // Closing is always allowed; an answer being saved finishes in the background and the page refreshes.
    <Sheet visible onClose={onClose} title={title ?? (only ? "확인·고치기" : total ? `확인 ${at + 1} / ${total}` : "확인")}>
      <View style={{ gap: 14 }}>
        {body}
        {error && !(only && errorKey) ? <View accessibilityRole="alert"><T color={tokens.color.error}>{error}</T></View> : null}
        {!only && total > 1 ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Button label="‹ 이전" variant="text" disabled={busy || at === 0} onPress={() => setIndex(at - 1)} />
            <T variant="caption" muted>{`${at + 1} / ${total}`}</T>
            <Button label="다음 ›" variant="text" disabled={busy || at >= total - 1} onPress={() => setIndex(at + 1)} />
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}
