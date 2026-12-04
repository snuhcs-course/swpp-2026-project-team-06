import { validateDetail } from "./detailContent";
// /api/home, /api/farms Mock (FEAT-02, 06, 19)
import type { FollowState, Home, MyFarm } from "../types";
import { farmCard, farmSummary, homeCards, productCard } from "./derive";
import type { Ctx } from "./router";
import { fail, notFound, paginate, register } from "./router";
import { setFollow } from "./followState";

// Mock에는 /s 미리보기 서버가 없으니 배포된 소비자 앱의 농가 주소로 공유한다
declare const process: { env: { EXPO_PUBLIC_CONSUMER_URL?: string } };
const SHARE_BASE = `${(process.env.EXPO_PUBLIC_CONSUMER_URL || "https://farmclub.kr").replace(/\/+$/, "")}/farms`;

function approvedFarms(ctx: Ctx) {
  return Object.values(ctx.db.farms).filter((f) => f.status === "APPROVED");
}

/** FEAT-06 정렬: 예약 가능 대표가 있는 농가(지금 단계가 가장 일찍 끝나는 순) → 대표가 품절인 농가
 *  → 대표 없는 농가(DEV-327, 서버 farm_cards와 같음) */
function sortedFarmCards(ctx: Ctx) {
  const rank = (f: { featured: { availability: string; dDay: number } | null }) =>
    f.featured ? (f.featured.availability === "AVAILABLE" ? 0 : 1) : 2;
  return approvedFarms(ctx)
    .map((f) => farmCard(ctx.db, f))
    .sort(
      (a, b) =>
        rank(a) - rank(b) || (a.featured?.dDay ?? 0) - (b.featured?.dDay ?? 0),
    );
}

/** 지금 제철 품목(감귤류) 이름. 서버 farms.SEASONAL_ITEM_WORDS와 같다(AC-06-13, DEV-566). */
const SEASONAL_ITEM_WORDS = [
  "귤",
  "밀감",
  "만감",
  "조생",
  "한라봉",
  "천혜향",
  "레드향",
  "황금향",
  "카라향",
  "청견",
  "진지향",
  "남진해",
  "세토카",
  "신예감",
  "한라향",
];

/** 홈 농가 둘러보기(AC-06-13, DEV-566, 서버 home_farm_cards와 같음): 감귤 상품이 있는 농가 →
 *  공개 상품이 없는 농가 → 감귤 아닌 상품만 있는 농가, 묶음 안은 팬 수 많은 순, 같으면
 *  sortedFarmCards 순서. 농가 목록·검색(GET /api/farms)은 쓰지 않는다. */
function homeFarmCards(ctx: Ctx) {
  const group = (farmId: string) => {
    const texts = Object.values(ctx.db.products)
      .filter((p) => p.farmId === farmId && p.status === "PUBLISHED")
      .flatMap((p) => [p.name, p.variety]);
    if (!texts.length) return 1;
    const seasonal = texts.some((t) => {
      const compact = t.replace(/\s+/g, "");
      return SEASONAL_ITEM_WORDS.some((w) => compact.includes(w));
    });
    return seasonal ? 0 : 2;
  };
  // Array.prototype.sort는 안정 정렬이라 같으면 sortedFarmCards 순서가 남는다
  return sortedFarmCards(ctx)
    .map((c) => ({ c, g: group(c.farmId) }))
    .sort((a, b) => a.g - b.g || b.c.followerCount - a.c.followerCount)
    .map(({ c }) => c);
}

function myFarm(ctx: Ctx) {
  const u = ctx.me();
  const f = u.farmId ? ctx.db.farms[u.farmId] : null;
  if (!f) fail(403, "FORBIDDEN", "생산자만 볼 수 있어요.");
  return f;
}

function follow(ctx: Ctx, on: boolean): FollowState {
  const u = ctx.me();
  const f = ctx.db.farms[ctx.params.farmId];
  if (!f || f.status !== "APPROVED") notFound("찾을 수 없는 농가예요.");
  return setFollow(ctx.db, u.userId, f.farmId, on);
}

register({
  "GET /api/home": (ctx): Home => {
    // AC-07-3(DEV-541): 판매 중 → 예약 시작 전 → 품절 → 판매 완료, 한도 없음. 중지는 뺀다. 히어로는 예약 가능할 때만.
    const listed = homeCards(
      Object.values(ctx.db.products)
        .filter(
          (p) =>
            p.status === "PUBLISHED" &&
            ctx.db.farms[p.farmId]?.status === "APPROVED",
        )
        .map((p) => productCard(ctx.db, p)),
    );
    const heroId = "p-house";
    return {
      hero: {
        label: "10월 · 수확 전 예약",
        title: "서귀포 하우스 귤이\n지금 익어가고 있어요",
        caption: "강씨네 귤밭 · 하우스 감귤 5kg 보러 가기",
        photo: "/photos/orchard-crate.jpg",
        productId: listed.some(
          (c) => c.productId === heroId && c.availability === "AVAILABLE",
        )
          ? heroId
          : null,
      },
      recommended: listed,
      farms: homeFarmCards(ctx).slice(0, 6),
    };
  },

  "GET /api/farms": (ctx) => {
    const q = (ctx.query.q ?? "").trim();
    let cards = sortedFarmCards(ctx);
    if (q) {
      cards = cards.filter((c) => {
        const f = ctx.db.farms[c.farmId];
        // 판매 중(PUBLISHED) 상품의 상품명·품종만 본다. 서버 search_farms와 같다(AC-06-2, DEV-217)
        const varieties = Object.values(ctx.db.products)
          .filter((p) => p.farmId === c.farmId && p.status === "PUBLISHED")
          .map((p) => `${p.name} ${p.variety}`)
          .join(" ");
        return `${f.name} ${f.region} ${f.mainItems} ${varieties}`.includes(q);
      });
    }
    return paginate(cards, ctx.query);
  },

  "GET /api/farms/following": (ctx) => {
    const uid = ctx.me().userId;
    const list = ctx.db.follows
      .filter((x) => x.userId === uid)
      .map((x) => farmSummary(ctx.db.farms[x.farmId]));
    return paginate(list, ctx.query);
  },

  "GET /api/farms/me": (ctx): MyFarm => {
    const f = myFarm(ctx);
    return {
      ...farmSummary(f),
      intro: f.intro,
      bankName: f.bankName,
      accountNumber: f.accountNumber,
      accountHolder: f.accountHolder,
      ...(f.detailContent ? { detailContent: f.detailContent } : {}),
      status: f.status,
      shareUrl: f.status === "APPROVED" ? `${SHARE_BASE}/${f.farmId}` : null,
    };
  },

  "PATCH /api/farms/me": (ctx): MyFarm => {
    const f = myFarm(ctx);
    const b = ctx.body as Partial<{
      name: string;
      region: string;
      intro: string;
      photo: string | null;
      bankName: string;
      accountNumber: string;
      accountHolder: string;
    }>;
    const fields: Record<string, string> = {};
    if (b.name !== undefined && !b.name.trim())
      fields.name = "농가 이름을 적어 주세요";
    if (b.region !== undefined && !b.region.trim())
      fields.region = "지역을 적어 주세요";
    // 입금 계좌 세 칸은 함께(DEV-68). 계좌번호는 숫자·하이픈 6~32자
    const account = ["bankName", "accountNumber", "accountHolder"] as const;
    if (account.some((k) => b[k] !== undefined)) {
      if (!(b.bankName ?? "").trim()) fields.bankName = "은행을 골라 주세요";
      if (!/^[0-9][0-9-]{4,30}[0-9]$/.test((b.accountNumber ?? "").trim()))
        fields.accountNumber = "계좌번호는 숫자와 하이픈으로 6~32자예요";
      if (!(b.accountHolder ?? "").trim())
        fields.accountHolder = "예금주를 적어 주세요";
    }
    if (Object.keys(fields).length)
      fail(400, "VALIDATION_ERROR", "빈 칸을 채워 주세요.", { fields });
    const detail =
      "detailContent" in ctx.body
        ? validateDetail(ctx.body.detailContent)
        : undefined;
    for (const key of ["name", "region", "intro", "photo"] as const) {
      if (key in b) Object.assign(f, { [key]: b[key] });
    }
    if (b.accountNumber !== undefined) {
      f.bankName = (b.bankName ?? "").trim();
      f.accountNumber = (b.accountNumber ?? "").trim();
      f.accountHolder = (b.accountHolder ?? "").trim();
    }
    if (detail) f.detailContent = detail;
    return {
      ...farmSummary(f),
      intro: f.intro,
      bankName: f.bankName,
      accountNumber: f.accountNumber,
      accountHolder: f.accountHolder,
      ...(f.detailContent ? { detailContent: f.detailContent } : {}),
      status: f.status,
      shareUrl: f.status === "APPROVED" ? `${SHARE_BASE}/${f.farmId}` : null,
    };
  },

  "GET /api/farms/:farmId": (ctx) => {
    const f = ctx.db.farms[ctx.params.farmId];
    if (!f || f.status !== "APPROVED") notFound("찾을 수 없는 농가예요.");
    const uid = ctx.user?.userId;
    return {
      ...farmSummary(f),
      intro: f.intro,
      ...(f.detailContent ? { detailContent: f.detailContent } : {}),
      isFollowing:
        !!uid &&
        ctx.db.follows.some((x) => x.userId === uid && x.farmId === f.farmId),
      products: Object.values(ctx.db.products)
        .filter((p) => p.farmId === f.farmId && p.status === "PUBLISHED")
        .map((p) => productCard(ctx.db, p))
        .sort(
          (a, b) =>
            Number(a.soldOut) - Number(b.soldOut) ||
            (a.dDay ?? 99) - (b.dDay ?? 99),
        ),
      shareUrl: `${SHARE_BASE}/${f.farmId}`,
    };
  },

  "PUT /api/farms/:farmId/follow": (ctx) => follow(ctx, true),
  "DELETE /api/farms/:farmId/follow": (ctx) => follow(ctx, false),
});
