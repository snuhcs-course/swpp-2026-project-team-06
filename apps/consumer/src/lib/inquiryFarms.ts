import type { FarmDetail, FarmSummary, ProductCard } from "@farmclub/api";

/** Page size, not a cap on the number of eligible followed farms. */
export const FARM_LIMIT = 20;
const DETAIL_BATCH = 5;
export type InquiryFarm = { farmId: string; farmName: string; products: ProductCard[] };
export type InquiryFarms = { farmCount: number; groups: InquiryFarm[]; failedCount: number };
type FarmReader = {
  following: (q: { limit: number; cursor?: string }) => Promise<{ items: FarmSummary[]; nextCursor: string | null }>;
  get: (id: string) => Promise<FarmDetail>;
};

/** Read each identity once, including repeated records across cursor pages. */
export async function loadInquiryFarms(api: FarmReader): Promise<InquiryFarms> {
  const followed = new Map<string, FarmSummary>();
  const cursors = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await api.following({ limit: FARM_LIMIT, ...(cursor ? { cursor } : {}) });
    for (const farm of page.items) followed.set(farm.farmId, farm);
    cursor = page.nextCursor ?? undefined;
    if (cursor && cursors.has(cursor)) throw new Error("농가 목록을 불러오지 못했어요");
    if (cursor) cursors.add(cursor);
  } while (cursor);
  const groups: InquiryFarm[] = [];
  let failedCount = 0;
  const ids = [...followed.keys()];
  for (let i = 0; i < ids.length; i += DETAIL_BATCH) {
    const batch = await Promise.all(ids.slice(i, i + DETAIL_BATCH).map(async farmId => {
      try {
        const detail = await api.get(farmId);
        if (detail.farmId !== farmId) throw new Error("농가 정보가 일치하지 않아요");
        if (!detail.isFollowing) return null;
        const unique = new Map<string, ProductCard>();
        for (const product of detail.products) {
          if (product.farmId === farmId) unique.set(product.productId, product);
        }
        const products = [...unique.values()].sort((a, b) => Number(a.soldOut) - Number(b.soldOut));
        return products.length ? { farmId, farmName: detail.name, products } : null;
      } catch {
        failedCount++;
        return null;
      }
    }));
    for (const group of batch) if (group) groups.push(group);
  }
  if (ids.length && failedCount === ids.length) throw new Error("농가 상품을 불러오지 못했어요");
  return { farmCount: followed.size, groups, failedCount };
}

export function filterInquiryFarms(groups: InquiryFarm[], query: string): InquiryFarm[] {
  const normalize = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  const q = normalize(query);
  if (!q) return groups;
  return groups.flatMap(group => {
    const products = normalize(group.farmName).includes(q)
      ? group.products : group.products.filter(p => normalize(p.name).includes(q));
    return products.length ? [{ ...group, products }] : [];
  });
}
