// 상품 문맥을 지닌 농가 1:1 채팅 열기(SCR-04 '채팅', 옵션 시트·주문서의 '농가에 문의하기', DEV-542).
// 팔로우한 농가면 바로 채팅(start=1, productId), 아니면 '팔로우하고 대화를 시작해요' 확인을 먼저 띄운다.
// 채팅 시작은 팔로우를 켜므로(서버 start_chat) 확인 없이 몰래 팔로우하지 않는다.
import { farms } from "@farmclub/api";
import { Button, Sheet, T, type useSheetLeave } from "@farmclub/ui";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";

type SheetLeave = ReturnType<typeof useSheetLeave>;

export function useFarmChat(
  productId: string,
  sheetLeave: SheetLeave,
  onError: (error: unknown, retry: () => void) => void,
): { open: (farmId: string) => Promise<void>; confirm: ReactNode } {
  const router = useRouter();
  const [farmId, setFarmId] = useState<string | null>(null);
  const go = (id: string) =>
    router.push({ pathname: "/chats/[farmId]", params: { farmId: id, start: "1", productId } });

  async function open(id: string) {
    try {
      const f = await farms.get(id);
      if (f.isFollowing) go(id);
      else setFarmId(id);
    } catch (e) {
      onError(e, () => void open(id));
    }
  }

  const confirm = (
    <Sheet visible={!!farmId} onClose={() => setFarmId(null)} instant={sheetLeave.instant}>
      <T variant="heading">팔로우하고 대화를 시작해요</T>
      <T variant="body">채팅은 팔로우한 농가와만 할 수 있어요.</T>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
        <Button
          label="닫기"
          variant="secondary"
          onPress={() => setFarmId(null)}
          style={{ flex: 1 }}
        />
        <Button
          label="시작하기"
          onPress={() => {
            const id = farmId;
            sheetLeave.leave(
              () => setFarmId(null),
              () => id && go(id),
            );
          }}
          style={{ flex: 2 }}
        />
      </View>
    </Sheet>
  );
  return { open, confirm };
}
