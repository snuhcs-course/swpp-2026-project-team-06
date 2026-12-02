// 채팅 탭에서 상품 문의 시작(DEV-518 보드 ②-2, 완료 조건 ‘채팅 탭에서도 상품 문의를 시작할 수 있음’).
// 팔로우한 농가의 상품을 모아 보이고, 고르면 상품 화면 ‘채팅하기’와 같은 경로(/chats/[farmId]?start=1&productId=)로 간다.
// 채팅은 팔로우한 농가와만 열리므로(AC-12) 팔로우한 농가의 상품만 보인다. 서버 변경 없음.
import { farms, type ProductCard } from "@farmclub/api";
import { Button, Icon, Input, Photo, Sheet, Skeleton, T, tokens, useAsync, useSheetLeave } from "@farmclub/ui";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

/** 상품을 읽을 농가 수(팔로우 목록 첫 페이지). 팔로우가 많아도 시트가 느려지지 않게. 그 너머는 서버 검색 후속(DEV-540) */
export const FARM_LIMIT = 20;

export type FollowedProducts = { farmCount: number; products: ProductCard[] };

/** 팔로우한 농가들의 상품(판매 중 먼저). 시트를 열 때만 읽는다. 농가 상세를 하나도 못 읽으면 오류로 알린다 */
export async function followedProducts(): Promise<FollowedProducts> {
  const followed = (await farms.following({ limit: FARM_LIMIT })).items;
  const details = await Promise.all(followed.map((f) => farms.get(f.farmId).catch(() => null)));
  if (followed.length > 0 && details.every((d) => d === null)) throw new Error("농가 상품을 불러오지 못했어요");
  const products = details
    .flatMap((d) => d?.products ?? [])
    .sort((a, b) => Number(a.soldOut) - Number(b.soldOut));
  return { farmCount: followed.length, products };
}

/** 이름·농가로 거르기(앱 안, 공백 무시) */
export function filterProducts(list: ProductCard[], query: string): ProductCard[] {
  const q = query.replace(/\s+/g, "").toLowerCase();
  if (!q) return list;
  return list.filter((p) => `${p.name}${p.farmName}`.replace(/\s+/g, "").toLowerCase().includes(q));
}

export function InquiryStartSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const router = useRouter();
  const leave = useSheetLeave();
  const [query, setQuery] = useState("");
  const products = useAsync(() => (visible ? followedProducts() : Promise.resolve(null)), [visible]);
  // 닫으면 검색어를 비운다(다시 열 때 걸러진 채 보이지 않게)
  useEffect(() => {
    if (!visible) setQuery("");
  }, [visible]);
  const shown = useMemo(() => filterProducts(products.data?.products ?? [], query), [products.data, query]);
  const start = (p: ProductCard) =>
    leave.leave(onClose, () =>
      router.push({ pathname: "/chats/[farmId]", params: { farmId: p.farmId, start: "1", productId: p.productId } }),
    );
  return (
    <Sheet visible={visible} onClose={onClose} instant={leave.instant}>
      <T variant="heading" accessibilityRole="header">어떤 상품을 물어볼까요?</T>
      <Input
        value={query}
        onChangeText={setQuery}
        placeholder="상품·농가 검색"
        accessibilityLabel="상품·농가 검색"
        plain
        testID="inquiry-search"
      />
      {products.error ? (
        <View style={{ gap: 4 }}>
          <T color={tokens.color.error}>상품을 불러오지 못했어요</T>
          <Button label="다시 시도" variant="text" onPress={() => void products.reload()} />
        </View>
      ) : products.loading || !products.data ? (
        <View style={{ gap: 12 }}>
          {[0, 1, 2].map((i) => <Skeleton key={i} height={56} width="100%" />)}
        </View>
      ) : products.data.products.length === 0 ? (
        <View style={{ gap: 4 }}>
          <T muted>{products.data.farmCount === 0 ? "팔로우한 농가와 채팅할 수 있어요" : "팔로우한 농가에 아직 상품이 없어요"}</T>
          <Button
            label="농가 둘러보기"
            variant="text"
            onPress={() => leave.leave(onClose, () => router.push("/farms"))}
          />
        </View>
      ) : (
        <>
          <T variant="sub" weight="bold" muted>팔로우한 농가</T>
          <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
            {shown.length === 0 ? <T muted style={{ paddingVertical: 12 }}>찾는 상품이 없어요</T> : null}
            {shown.map((p) => (
              <Pressable
                key={p.productId}
                testID="inquiry-product"
                accessibilityRole="button"
                accessibilityLabel={`${p.name}, ${p.farmName}에 문의하기`}
                onPress={() => start(p)}
                style={({ pressed }) => ({
                  minHeight: 72,
                  paddingVertical: 8,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Photo uri={p.photo} width={56} height={56} alt="" kind="product" />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <T weight="semibold" numberOfLines={1}>{p.name}</T>
                  <T variant="sub" muted numberOfLines={1}>{p.farmName}</T>
                </View>
                <Icon name="chevron" size={20} color={tokens.color.textMuted} />
              </Pressable>
            ))}
          </ScrollView>
        </>
      )}
    </Sheet>
  );
}
