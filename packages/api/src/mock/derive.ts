import { publicationInformationView } from "../publicationInformation";
import { holdsStock, salesState } from "./sales";
import { availableOrderUndo } from "./orderUndo";
// 저장 레코드 → API 응답 모양으로 바꾸는 함수들
import type {
  ChatMessage,
  FarmCard,
  FarmSummary,
  NewsItem,
  Order,
  OrderAction,
  ProducerOrder,
  ProductCard,
  ProductDetail,
  Stage,
} from "../types";
import {
  TODAY,
  type DB,
  type FarmRec,
  type NewsRec,
  type OrderRec,
  type ProductRec,
} from "./db";

const day = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
export const daysBetween = (from: string, to: string) =>
  Math.round((day(to) - day(from)) / 86400000);

export function currentStage(p: ProductRec): Stage | null {
  return p.stages.find((s) => s.startsAt <= TODAY && TODAY <= s.endsAt) ?? null;
}
export function nextStage(p: ProductRec): Stage | null {
  return (
    p.stages
      .filter((s) => s.startsAt > TODAY)
      .sort((a, b) => a.seq - b.seq)[0] ?? null
  );
}
export function remaining(s: Stage, optionId: string) {
  const v = s.options[optionId];
  return v ? Math.max(0, v.quantity - v.reservedCount) : 0;
}

export function farmSummary(f: FarmRec): FarmSummary {
  return {
    farmId: f.farmId,
    name: f.name,
    region: f.region,
    photo: f.photo,
    followerCount: f.followerCount,
  };
}

export function productCard(d: DB, p: ProductRec): ProductCard {
  const cur = currentStage(p);
  const nxt = nextStage(p);
  const firstOpt = p.options[0]?.optionId ?? "";
  const state = salesState(d, p);
  // AC-07-3·R-27: 예약할 수 없으면 soldOut. 다음 기간 날짜는 기다리면 열릴 때만(서버 card()와 같음).
  const soldOut = state.availability !== "AVAILABLE";
  const waitsForNext =
    state.availability === "NOT_OPEN" || state.availability === "PERIOD_SOLD_OUT";
  return {
    ...state,
    productId: p.productId,
    name: p.name,
    farmId: p.farmId,
    farmName: d.farms[p.farmId]?.name ?? "",
    photo: p.photos[0] ?? null,
    currentPrice: cur?.options[firstOpt]?.price ?? null,
    nextPrice: nxt?.options[firstOpt]?.price ?? null,
    stageEndsAt: cur?.endsAt ?? null,
    dDay: cur ? daysBetween(TODAY, cur.endsAt) : null,
    deliveryWindow: p.deliveryWindow ?? { start: TODAY, end: TODAY },
    soldOut,
    nextStageStartsAt: waitsForNext ? (nxt?.startsAt ?? null) : null,
    // DEV-541: 판매 완료 카드의 '○월 ○일 예약 마감'(서버 card()와 같음)
    salesEndedAt:
      state.availability === "ENDED" && p.stages.length
        ? p.stages.reduce((last, s) => (s.endsAt > last ? s.endsAt : last), "")
        : null,
    reservedCount: p.reservedCount,
    expectedBrix: p.expectedBrix,
  };
}

type Listed = "AVAILABLE" | "TOTAL_SOLD_OUT" | "PERIOD_SOLD_OUT";
const LISTED: readonly string[] = ["AVAILABLE", "TOTAL_SOLD_OUT", "PERIOD_SOLD_OUT"];

/** 농가 대표 후보(AC-07-3, DEV-327). 예약 가능 상품이 마감 임박순으로 먼저, 품절 상품은 그 뒤.
 *  판매 중지·예약 시작 전·예약 종료는 뺀다(서버 farms.listed_cards와 같음). */
export function listedCards(cards: ProductCard[]) {
  return cards
    .filter((c) => LISTED.includes(c.availability))
    .sort(
      (a, b) =>
        Number(a.soldOut) - Number(b.soldOut) || (a.dDay ?? 1e6) - (b.dDay ?? 1e6),
    ) as (ProductCard & { availability: Listed })[];
}

// AC-07-3(DEV-541): 홈 '제철 상품' 묶음. 판매 중 → 예약 시작 전 → 품절 → 판매 완료, 판매 일시 중지는 뺀다.
const HOME_GROUP: Record<string, number> = {
  AVAILABLE: 0,
  NOT_OPEN: 1,
  TOTAL_SOLD_OUT: 2,
  PERIOD_SOLD_OUT: 2,
  ENDED: 3,
};

/** 홈 '제철 상품'(서버 farms.home_cards와 같음). 개수 한도 없음. 묶음 안에서는
 *  판매 중·품절은 지금 기간 끝이 이른 순, 예약 시작 전은 열리는 날이 이른 순, 판매 완료는 마감이 늦은 순. */
export function homeCards(cards: ProductCard[]) {
  const key = (c: ProductCard): [number, number, string] => {
    const g = HOME_GROUP[c.availability];
    if (g === 1) return [g, c.nextStageStartsAt ? 0 : 1, c.nextStageStartsAt ?? ""];
    if (g === 3) return [g, c.salesEndedAt ? 0 : 1, c.salesEndedAt ?? ""];
    return [g, c.dDay ?? 1e6, ""];
  };
  return cards
    .filter((c) => c.availability in HOME_GROUP)
    .map((c) => ({ c, k: key(c) }))
    .sort(
      (a, b) =>
        a.k[0] - b.k[0] ||
        a.k[1] - b.k[1] ||
        // 판매 완료만 늦은 날짜가 위
        (a.k[0] === 3 ? b.k[2].localeCompare(a.k[2]) : a.k[2].localeCompare(b.k[2])),
    )
    .map(({ c }) => c);
}

export function farmCard(d: DB, f: FarmRec): FarmCard {
  const listed = listedCards(
    Object.values(d.products)
      .filter((p) => p.farmId === f.farmId && p.status === "PUBLISHED")
      .map((p) => productCard(d, p)),
  );
  const top = listed[0];
  return {
    ...farmSummary(f),
    featured: top
      ? {
          productId: top.productId,
          name: top.name,
          currentPrice: top.currentPrice ?? 0,
          dDay: top.dDay ?? 0,
          availability: top.availability,
        }
      : null,
  };
}

export function newsItem(d: DB, n: NewsRec, userId: string | null): NewsItem {
  const f = d.farms[n.farmId];
  const mine =
    !!userId &&
    d.reactions.some(
      (r) => r.broadcastId === n.broadcastId && r.userId === userId,
    );
  const others = d.reactions.filter(
    (r) => r.broadcastId === n.broadcastId,
  ).length;
  return {
    replyTo: n.replyTo ?? null,
    broadcastId: n.broadcastId,
    farmId: n.farmId,
    farmName: f?.name ?? "",
    farmPhoto: f?.photo ?? null,
    createdAt: n.createdAt,
    body: n.body,
    emoticonId: n.emoticonId ?? null,
    photos: n.photos,
    visibility: n.visibility,
    reactionCount: n.baseReactions + others,
    myReaction: mine,
  };
}

export function productDetail(
  d: DB,
  p: ProductRec,
  userId: string | null,
): ProductDetail {
  const card = productCard(d, p);
  const f = d.farms[p.farmId];
  const cur = currentStage(p);
  return {
    ...card,
    variety: p.variety,
    description: p.description,
    ...(p.detailContent ? { detailContent: p.detailContent } : {}),
    grade: p.grade,
    measuredBrix: p.measuredBrix,
    measuredBrixAt: p.measuredBrixAt,
    publicationInformation: publicationInformationView(p),
    brixRecordCount: p.brixRecordCount,
    farmerNote: p.farmerNote,
    farmRegion: f?.region ?? "",
    farmPhoto: f?.photo ?? null,
    options: p.options,
    stages: p.stages,
    currentStageId: cur?.stageId ?? null,
    shippingFeeType: p.shippingFeeType,
    shippingFee: p.shippingFee,
    remoteAreaFee: p.remoteAreaFee,
    maxQuantityPerOrder: p.maxQuantityPerOrder,
    maxDelayUntil: p.maxDelayUntil ?? card.deliveryWindow.end,
    info: p.info,
    status: p.status,
  };
}

export function orderActions(o: OrderRec): OrderAction[] {
  const a: OrderAction[] = [];
  if (
    o.status === "AWAITING_DEPOSIT" ||
    o.status === "RESERVED" ||
    o.status === "PREPARING"
  )
    a.push("cancel");
  if (o.status === "AWAITING_DEPOSIT" && !o.depositReportedAt)
    a.push("reportDeposit");
  if (o.status === "DELIVERED") a.push("confirm");
  if (
    o.proposedDeliveryWindow &&
    (o.status === "RESERVED" || o.status === "PREPARING")
  )
    a.push("respondDeliveryWindow");
  return a;
}

export function order(d: DB, o: OrderRec): Order {
  const p = d.products[o.productId];
  const opt = p?.options.find((x) => x.optionId === o.optionId);
  const farm = d.farms[p?.farmId ?? ""];
  const owner = farm ? d.users[farm.ownerId] : undefined;
  const hasAccount =
    !!farm?.bankName && !!farm.accountNumber && !!farm.accountHolder;
  return {
    orderId: o.orderId,
    orderNo: o.orderNo,
    depositCode: o.depositCode ?? null,
    productId: o.productId,
    productName: p?.name.split(" / ")[0].replace(/\s\d+kg$/, "") ?? "",
    farmId: p?.farmId ?? "",
    farmName: d.farms[p?.farmId ?? ""]?.name ?? "",
    photo: p?.photos[0] ?? null,
    optionId: o.optionId,
    optionLabel: opt?.label ?? "",
    quantity: o.quantity,
    unitWeightGrams: o.unitWeightGrams,
    releasedQuantity: o.releasedQuantity,
    unitPrice: o.unitPrice,
    shippingFee: o.shippingFee,
    remoteAreaFee: o.remoteAreaFee,
    totalAmount: o.unitPrice * o.quantity + o.shippingFee + o.remoteAreaFee,
    status: o.status,
    deliveryWindow: o.deliveryWindow,
    proposedDeliveryWindow: o.proposedDeliveryWindow,
    deliveryNote: o.deliveryNote,
    carrier: o.carrier ?? null,
    trackingNumber: o.trackingNumber,
    createdAt: o.createdAt,
    paidAt: o.paidAt,
    shippedAt: o.shippedAt,
    deliveredAt: o.deliveredAt,
    refundedAt: o.refundedAt,
    refundReason: o.refundReason,
    // 계좌·판매자 정보는 입금 안내 이후(물량을 잡은 뒤)에만(DEV-68 결정 6)
    depositAccount:
      farm && hasAccount && holdsStock(o)
        ? {
            bankName: farm.bankName ?? "",
            accountNumber: farm.accountNumber ?? "",
            accountHolder: farm.accountHolder ?? "",
          }
        : null,
    sellerInfo:
      farm && holdsStock(o)
        ? {
            farmName: farm.name,
            ownerName: owner?.name ?? "",
            region: farm.region,
            phone: farm.phone,
          }
        : null,
    depositDueAt: o.depositDueAt,
    depositReportedAt: o.depositReportedAt,
    cancelReason: o.cancelReason,
    refundSettledAt: o.refundSettledAt,
    depositIssue:
      o.status === "AWAITING_DEPOSIT" ? (o.depositIssue ?? null) : null,
    refundIssue:
      o.status === "REFUNDED" && !o.refundSettledAt
        ? (o.refundIssue ?? null)
        : null,
    recipientName: o.recipientName,
    recipientPhone: o.recipientPhone,
    postalCode: o.postalCode,
    address: o.address,
    addressDetail: o.addressDetail,
    actions: orderActions(o),
    farmerNote: consumerFarmerNote(o),
  };
}

/** ★ 우리 팬(DEV-364 AC-FAN-2): 지금 팔로우 중 + 손님 번호 ≤ 10 → 번호, 아니면 null */
export const TOP_FAN_LIMIT = 10;
export function topFanNumber(d: DB, farmId: string, userId: string): number | null {
  if (!d.follows.some((f) => f.userId === userId && f.farmId === farmId)) return null;
  const receipt = (d.followReceipts ?? []).find((r) => r.userId === userId && r.farmId === farmId);
  return receipt && receipt.fanNumber <= TOP_FAN_LIMIT ? receipt.fanNumber : null;
}

/** AC-FAN-3: 출하 뒤 있음만, 배송 완료·구매 확정 뒤 내용, 그 밖(환불 포함)은 없음 */
export function consumerFarmerNote(o: OrderRec): Order["farmerNote"] {
  if (!o.farmerNote || o.refundedAt) return null;
  if (o.status === "SHIPPED") return { state: "SEALED" };
  if (o.status === "DELIVERED" || o.status === "COMPLETED") return { state: "OPEN", body: o.farmerNote };
  return null;
}

export function producerOrder(d: DB, o: OrderRec): ProducerOrder {
  const p = d.products[o.productId];
  const opt = p?.options.find((x) => x.optionId === o.optionId);
  // R-15: 배송 완료 뒤 환불돼도 수령인·배송 정보를 다시 노출하지 않는다.
  const delivered = !!o.deliveredAt || o.status === "DELIVERED" || o.status === "COMPLETED";
  const hide = delivered || !o.paidAt;
  return {
    undoAction: availableOrderUndo(d, o),
    orderId: o.orderId,
    orderNo: o.orderNo,
    depositCode: o.depositCode ?? null,
    productId: o.productId,
    stageId: o.stageId,
    productName: p?.name ?? "",
    trackingVersion: o.trackingVersion ?? 1,
    optionLabel: opt?.label ?? "",
    quantity: o.quantity,
    status: o.status,
    deliveryNote: hide ? null : o.deliveryNote,
    carrier: o.carrier ?? null,
    trackingNumber: o.trackingNumber,
    createdAt: o.createdAt,
    shippedAt: o.shippedAt,
    totalAmount: o.unitPrice * o.quantity + o.shippingFee + o.remoteAreaFee,
    depositDueAt: o.depositDueAt,
    depositReportedAt: o.depositReportedAt,
    refundSettledAt: o.refundSettledAt,
    depositIssue:
      o.status === "AWAITING_DEPOSIT" ? (o.depositIssue ?? null) : null,
    refundIssue:
      o.status === "REFUNDED" && !o.refundSettledAt
        ? (o.refundIssue ?? null)
        : null,
    deliveryWindow: o.deliveryWindow,
    recipientName: delivered ? "○○○" : o.recipientName,
    recipientPhone: hide ? "" : o.recipientPhone,
    postalCode: hide ? "" : o.postalCode,
    address: hide ? "" : o.address,
    addressDetail: hide ? "" : o.addressDetail,
    ...((fan) => ({ topFan: fan !== null, fanNumber: fan }))(
      p ? topFanNumber(d, p.farmId, o.consumerId) : null,
    ),
    farmerNote: o.farmerNote ?? null,
  };
}

/** 전화번호·계좌번호를 가린다(M-16) */
export function mask(text: string): { text: string; masked: boolean } {
  const re = /(01[016789][-\s]?\d{3,4}[-\s]?\d{4})|(\d{2,6}-\d{2,6}-\d{2,8})/g;
  let masked = false;
  const out = text.replace(re, (m) => {
    masked = true;
    return m.replace(/\d/g, "●");
  });
  return { text: out, masked };
}

/** Anonymous public reply snapshots: phone/account masking plus email redaction. */
export function maskBroadcastReply(text: string): string {
  return mask(text).text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[이메일 가림]");
}

export function chatMessage(
  partial: Partial<ChatMessage> &
    Pick<ChatMessage, "messageId" | "senderType" | "body" | "createdAt">,
): ChatMessage {
  return {
    photos: [],
    sourceSummary: null,
    handoffStatus: null,
    masked: false,
    reported: false,
    ...partial,
  };
}
