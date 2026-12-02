// DEV-534: 농가 정보의 상품 두 칸. 지금 예약할 수 있는 상품은 가로 카드, 나머지는 맨 아래 '지금은 예약할 수 없어요' 목록(12/02 Zahra).
import type { ProductCard } from "@farmclub/api";
import { Icon, Photo, Price, T, focusRing, tokens, won } from "@farmclub/ui";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

const CARD = 150;

const md = (iso: string) => {
  const [, m, d] = iso.slice(0, 10).split("-");
  return `${Number(m)}월 ${Number(d)}일`;
};

/** 예약 가능만 가로 카드(마감 임박순), 나머지는 아래 '지금은 예약할 수 없어요' 칸 */
export function splitProducts(products: ProductCard[]) {
  const open = products
    .filter((p) => p.availability === "AVAILABLE" && !p.soldOut)
    .sort((a, b) => (a.dDay ?? Number.MAX_SAFE_INTEGER) - (b.dDay ?? Number.MAX_SAFE_INTEGER));
  const closed = products.filter((p) => !open.includes(p));
  return { open, closed };
}

/** 예약할 수 없는 상품의 한 줄 이유. 다음 판매 기간 날짜가 있으면 붙인다 */
export function closedReason(p: ProductCard): string {
  const next = p.nextStageStartsAt ? ` · 다음 기간 ${md(p.nextStageStartsAt)}부터` : "";
  switch (p.availability) {
    case "PERIOD_SOLD_OUT":
      return `이번 판매 기간 마감${next}`;
    case "TOTAL_SOLD_OUT":
      return "품절";
    case "PAUSED":
      return "판매 일시 중지";
    case "ENDED":
      return "판매 완료";
    case "NOT_OPEN":
      return `예약 시작 전${next}`;
    default:
      return p.soldOut ? `품절${next}` : "예약 불가";
  }
}

function SectionHead({ title, count }: { title: string; count: number }) {
  return (
    <View style={styles.head}>
      <T variant="heading" weight="bold" accessibilityRole="header">{title}</T>
      <T variant="sub" muted>{count}개</T>
    </View>
  );
}

export function ReservableProducts({ products, onOpen }: { products: ProductCard[]; onOpen: (p: ProductCard) => void }) {
  if (!products.length) return null;
  return (
    <View testID="farm-products-open" style={{ gap: 12 }}>
      <View style={styles.pad}><SectionHead title="지금 예약할 수 있어요" count={products.length} /></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: tokens.space.gutter, gap: 12 }}>
        {products.map((p) => (
          <Pressable
            key={p.productId}
            accessibilityRole="link"
            accessibilityLabel={`${p.name} 상품 상세`}
            onPress={() => onOpen(p)}
            style={({ pressed, ...state }) => [{ width: CARD, gap: 4, opacity: pressed ? 0.8 : 1 }, (state as { focused?: boolean }).focused && focusRing]}
          >
            <View>
              <Photo uri={p.photo} resizeMode="contain" width={CARD} height={112} alt={p.name} kind="product" style={{ borderRadius: tokens.radius.sm }} />
              {p.dDay !== null && p.dDay >= 0 ? (
                <View style={styles.dday}><T variant="caption" weight="bold" color={tokens.color.onAccent}>{p.dDay === 0 ? "오늘 마감" : `D-${p.dDay}`}</T></View>
              ) : null}
            </View>
            <T weight="semibold" numberOfLines={2} style={{ marginTop: 4 }}>{p.name}</T>
            <Price inline current={p.currentPrice} availability={p.availability} />
            <T variant="caption" muted numberOfLines={1}>
              {[p.expectedBrix ? `당도 ${p.expectedBrix}브릭스` : null, p.reservedCount ? `${p.reservedCount}명 예약` : null].filter(Boolean).join(" · ")}
            </T>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export function ClosedProducts({ products, onOpen }: { products: ProductCard[]; onOpen: (p: ProductCard) => void }) {
  if (!products.length) return null;
  return (
    <View testID="farm-products-closed" style={[styles.pad, { gap: 12 }]}>
      <SectionHead title="지금은 예약할 수 없어요" count={products.length} />
      {products.map((p) => (
        <Pressable
          key={p.productId}
          accessibilityRole="link"
          accessibilityLabel={`${p.name}, ${closedReason(p)}, 상품 상세`}
          onPress={() => onOpen(p)}
          style={({ pressed, ...state }) => [styles.closed, pressed && { opacity: 0.75 }, (state as { focused?: boolean }).focused && focusRing]}
        >
          <Photo uri={p.photo} resizeMode="contain" width={52} height={52} alt="" kind="product" style={{ borderRadius: tokens.radius.sm, opacity: 0.6 }} />
          <View style={{ flex: 1, gap: 2 }}>
            <T weight="semibold" numberOfLines={1}>{p.name}</T>
            <T variant="caption" muted numberOfLines={2}>{closedReason(p)}</T>
          </View>
          {p.currentPrice !== null ? <T variant="sub" muted>{won(p.currentPrice)}</T> : null}
          <Icon name="chevron" size={16} color={tokens.color.textMuted} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: tokens.space.gutter },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  dday: { position: "absolute", left: 8, top: 8, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: tokens.color.accent },
  closed: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, minHeight: 72, borderRadius: tokens.radius.md, backgroundColor: tokens.color.surface },
});
