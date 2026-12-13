// FEAT-12: 농가별 상품 문의. 같은 농가의 상품은 한 머리 아래 두고 상품 문맥은 유지한다.
// 팔로우한 농가의 상품을 모아 보이고, 고르면 상품 화면 ‘채팅하기’와 같은 경로(/chats/[farmId]?start=1&productId=)로 간다.
// 채팅은 팔로우한 농가와만 열리므로(AC-12) 팔로우한 농가의 상품만 보인다. 서버 변경 없음.
import { farms, type ProductCard } from "@farmclub/api";
import { Button, Icon, Input, Photo, Sheet, Skeleton, T, tokens, useAsync, useSheetLeave } from "@farmclub/ui";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

export { FARM_LIMIT } from "./inquiryFarms";
import { filterInquiryFarms, loadInquiryFarms } from "./inquiryFarms";
import { useSession } from "./session";

export function InquiryStartSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const router = useRouter();
  const leave = useSheetLeave();
  const { user, chatViewScope } = useSession();
  const owner = user && chatViewScope?.userId === user.userId ? `${user.userId}:${chatViewScope.generation}` : null;
  const currentOwner = useRef(owner);
  currentOwner.current = owner;
  const opening = useRef(false);
  const [query, setQuery] = useState("");
  const products = useAsync(async () => visible && owner
    ? { ...(await loadInquiryFarms(farms)), owner } : null, [visible, owner]);
  const data = visible && owner && products.data?.owner === owner ? products.data : null;
  // 닫으면 검색어를 비운다(다시 열 때 걸러진 채 보이지 않게)
  useEffect(() => {
    setQuery("");
    opening.current = false;
  }, [visible, owner]);
  const shown = useMemo(() => filterInquiryFarms(data?.groups ?? [], query), [data, query]);
  const start = (p: ProductCard) => {
    if (!visible || !data || opening.current) return;
    opening.current = true;
    const requestedOwner = owner;
    leave.leave(onClose, () => {
      if (requestedOwner === currentOwner.current)
        router.push({ pathname: "/chats/[farmId]", params: { farmId: p.farmId, start: "1", productId: p.productId } });
    });
  };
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
      ) : products.loading || !data ? (
        <View style={{ gap: 12 }}>
          {[0, 1, 2].map((i) => <Skeleton key={i} height={56} width="100%" />)}
        </View>
      ) : data.groups.length === 0 && data.failedCount === 0 ? (
        <View style={{ gap: 4 }}>
          <T muted>{data.farmCount === 0 ? "팔로우한 농가와 채팅할 수 있어요" : "팔로우한 농가에 아직 상품이 없어요"}</T>
          <Button
            label="농가 둘러보기"
            variant="text"
            onPress={() => leave.leave(onClose, () => router.push("/farms"))}
          />
        </View>
      ) : (
        <>
          {data.failedCount > 0 ? (
            <View accessibilityRole="alert" style={{ gap: 4 }}>
              <T>일부 농가 상품을 불러오지 못했어요</T>
              <Button label="다시 시도" variant="text" onPress={() => void products.reload()} />
            </View>
          ) : null}
          <T variant="sub" weight="bold" muted>팔로우한 농가</T>
          <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
            {shown.length === 0 && data.groups.length > 0 ? <T muted style={{ paddingVertical: 12 }}>찾는 상품이 없어요</T> : null}
            {shown.map(group => (
              <View key={group.farmId} testID={`inquiry-farm-${group.farmId}`}
                style={{ paddingVertical: 8, gap: 4 }}>
                <T weight="semibold" accessibilityRole="header">{group.farmName}</T>
                {group.products.map(p => (
                  <Pressable key={p.productId} testID="inquiry-product" accessibilityRole="button"
                    accessibilityLabel={`${p.name}, ${group.farmName}에 문의하기`}
                    onPress={() => start(p)}
                    style={({ pressed }) => ({ minHeight: 72, paddingVertical: 8, paddingLeft: 12,
                      flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.7 : 1 })}>
                    <Photo uri={p.photo} width={56} height={56} alt="" kind="product" />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T>{p.name}</T>
                    </View>
                    <Icon name="chevron" size={20} color={tokens.color.textMuted} />
                  </Pressable>
                ))}
              </View>
            ))}
          </ScrollView>
        </>
      )}
    </Sheet>
  );
}
