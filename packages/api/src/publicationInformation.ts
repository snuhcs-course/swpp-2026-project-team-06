import type { PublicationInformationInput, PublicationInformation } from "./types";

export const INFORMATION_LABELS: Record<string, string> = {
  "publicationInformation.categoryCode": "품목 분류",
  "publicationInformation.categoryOtherLabel": "실제 작물명",
  "publicationInformation.qualitySummary": "품질·선별 기준",
  "publicationInformation.packagingSummary": "포장 구성",
  "publicationInformation.measuredBrixOn": "실제 측정일",
  "publicationInformation.confirm": "상품 사실 확인",
};
export const INFORMATION_KEYS = ["categoryCode", "categoryOtherLabel", "qualitySummary", "packagingSummary", "measuredBrixOn"] as const;
export const informationInput = (info?: PublicationInformation): PublicationInformationInput => ({
  ...Object.fromEntries(INFORMATION_KEYS.map(key => [key, info?.[key] ?? null])),
  confirm: info?.confirmed ?? false,
});
const placeholders = new Set(["", "-", "미정", "해당없음", "모름", "n/a", "tbd"]);
export const realInformationText = (value: unknown, max?: number) => {
  const text = String(value ?? "").trim();
  return !placeholders.has(text.replace(/\s/g, "").toLowerCase()) && (max == null || [...text].length <= max);
};
export type PublicationProduct = {
  name: string; variety: string; info: { origin: string; storage: string };
  expectedBrix: number | null; measuredBrix: number | null;
  shippingFeeType: string; shippingFee: number; remoteAreaFee: number;
  options: { label: string; weightKg: number }[]; photos: string[];
  publicationInformation?: PublicationInformationInput & Partial<PublicationInformation> & { confirmationKey?: string };
};
/** Equality key for current facts; only the server/Mock may store a confirmation key. */
export function publicationFactsKey(p: PublicationProduct): string {
  const info = p.publicationInformation;
  return JSON.stringify([
    ...INFORMATION_KEYS.map(key => info?.[key] ?? null),
    p.name, p.variety, p.info.origin ?? null, p.info.storage ?? null,
    p.expectedBrix, p.measuredBrix, p.shippingFeeType, p.shippingFee, p.remoteAreaFee,
  ]);
}
const validDate = (value: string) => !value.startsWith("0000") && /^\d{4}-\d\d-\d\d$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
export function publicationInformationErrors(p: PublicationProduct, today: string,
  confirmed = p.publicationInformation?.confirmed ?? false): Record<string, string> {
  const info = p.publicationInformation ?? {}, errors: Record<string, string> = {};
  for (const [key, value, label, limit] of [
    ["name", p.name, "상품명", 200], ["variety", p.variety, "품종", 100],
    ["info.origin", p.info.origin, "원산지", undefined], ["info.storage", p.info.storage, "보관 방법", 1000],
  ] as const) {
    if (!realInformationText(value, limit)) errors[key] = label + "을 실제 확인한 내용으로 적어 주세요." + (limit ? " (" + limit + "자 이내)" : "");
  }
  if (!["CITRUS", "SWEET_POTATO", "OTHER"].includes(info.categoryCode ?? ""))
    errors["publicationInformation.categoryCode"] = "품목 분류를 선택해 주세요.";
  if (info.categoryCode === "OTHER" && !realInformationText(info.categoryOtherLabel, 100))
    errors["publicationInformation.categoryOtherLabel"] = "실제 작물명을 100자 이내로 적어 주세요.";
  for (const key of ["qualitySummary", "packagingSummary"] as const)
    if (!realInformationText(info[key], 1000))
      errors["publicationInformation." + key] = INFORMATION_LABELS["publicationInformation." + key] + "을 실제 확인한 내용으로 적어 주세요. (1,000자 이내)";
  for (const key of ["expectedBrix", "measuredBrix"] as const) {
    const value = p[key];
    if (value != null && (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100))
      errors[key] = "당도는 0~100 사이의 숫자로 적어 주세요.";
  }
  if (info.measuredBrixOn != null || p.measuredBrix != null) {
    const value = info.measuredBrixOn ?? "";
    if (!validDate(value) || value > today)
      errors["publicationInformation.measuredBrixOn"] = "오늘까지의 실제 측정일을 적어 주세요. 등록일을 대신 쓰지 마세요.";
  }
  if (!p.options.length || p.options.some(o => !realInformationText(o.label, 50)
    || !Number.isFinite(o.weightKg) || o.weightKg < 0.1 || o.weightKg > 100
    || Math.abs(o.weightKg * 10 - Math.round(o.weightKg * 10)) > 1e-8))
    errors.options = "중량은 0.1~100kg, 소수 한 자리로 적고 옵션 이름을 확인해 주세요.";
  if ((p.shippingFeeType === "FREE" && p.shippingFee !== 0)
    || (p.shippingFeeType === "SEPARATE" && (!Number.isSafeInteger(p.shippingFee) || p.shippingFee <= 0))
    || !["FREE", "SEPARATE"].includes(p.shippingFeeType))
    errors.shippingFee = "무료 배송은 0원, 별도 배송비는 확인한 양의 정수 금액을 적어 주세요.";
  if (!Number.isSafeInteger(p.remoteAreaFee) || p.remoteAreaFee < 0)
    errors.remoteAreaFee = "도서산간 추가 운임을 확인해 주세요. 추가금이 없으면 0원이에요.";
  if (!p.photos.length || p.photos.length > 10)
    errors.photos = "대표 상품사진을 한 장 이상 넣어 주세요. 사진은 10장까지예요.";
  if (!confirmed) errors["publicationInformation.confirm"] = "현재 상품 사실을 직접 확인한 뒤 확인란을 선택해 주세요.";
  return errors;
}
export function informationMutationErrors(p: PublicationProduct, before: PublicationProduct | undefined,
  today: string, initial = false) {
  const confirmed = p.publicationInformation?.confirmationKey === publicationFactsKey(p);
  const current = publicationInformationErrors(p, today, confirmed);
  const info = p.publicationInformation;
  const strict = initial || info?.requiresV1 || (info?.contractVersion ?? 0) >= 1
    || (before != null && (before.publicationInformation?.categoryCode !== info?.categoryCode
      || before.publicationInformation?.confirmationKey !== info?.confirmationKey));
  if (strict) return current;
  const previous = before ? publicationInformationErrors(before, today,
    before.publicationInformation?.confirmationKey === publicationFactsKey(before)) : current;
  return Object.fromEntries(Object.entries(current).filter(([key]) => !(key in previous)
    || (key === "publicationInformation.measuredBrixOn" && (before?.measuredBrix !== p.measuredBrix
      || (before?.publicationInformation?.measuredBrixOn !== info?.measuredBrixOn && info?.measuredBrixOn != null)))));
}
export function publicationInformationView(p: PublicationProduct): PublicationInformation {
  const info = p.publicationInformation;
  return { ...Object.fromEntries(INFORMATION_KEYS.map(key => [key, info?.[key] ?? null])),
    requiresV1: info?.requiresV1 ?? false, contractVersion: info?.contractVersion ?? 0,
    confirmed: info?.confirmationKey === publicationFactsKey(p) };
}
