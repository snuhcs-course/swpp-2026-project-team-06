import { allPages, messaging } from "@farmclub/api";
import {
  Button,
  ConversationRow,
  EmptyState,
  HeaderBar,
  Screen,
  Scroll,
  Skeleton,
  T,
  tokens,
  useLiveList,
} from "@farmclub/ui";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useSession } from "../../../lib/session";
import { chatViewState } from "../../../lib/chatViewState";
import { goBackOr } from "../../../lib/nav";

/**
 * 농가 소식 목록(DEV-518 보드 ⑥-1). 채팅 탭에 있던 ‘소식방’ 목록을 홈 아래 화면으로 옮겼다(PM 결정 B안의 베타 전 단계).
 * 홈 ‘농가 소식’ 전체와 옛 주소 /chats?view=news가 여기로 온다. 탭 바는 홈을 강조한다.
 */
export default function NewsList() {
  const router = useRouter();
  const { user, ready, chatViewScope } = useSession();
  const authorized = Boolean(user && chatViewScope && chatViewState.isCurrent(chatViewScope));
  const [active, setActive] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setActive(true);
      return () => setActive(false);
    }, []),
  );
  const loadRooms = useCallback(
    (cancelled: () => boolean) =>
      allPages((cursor) => messaging.rooms({ limit: 50, cursor }), cancelled),
    [],
  );
  const rooms = useLiveList(
    loadRooms,
    authorized ? `${user!.userId}:${chatViewScope!.generation}` : "",
    active && authorized,
    10000,
  );
  if (ready && !user)
    return <Redirect href={{ pathname: "/login", params: { next: "/news" } }} />;
  return (
    <Screen>
      <HeaderBar title="농가 소식" onBack={() => goBackOr(router, "/")} />
      {authorized ? (
        <Scroll bottom={tokens.height.tabBarClearance}>
          {rooms.error ? (
            <View style={{ paddingHorizontal: 20 }}>
              <T color={tokens.color.error}>{rooms.error}</T>
              <Button label="다시 시도" variant="text" onPress={rooms.retry} />
            </View>
          ) : null}
          {rooms.loading ? (
            <View style={{ padding: 20, gap: 24 }}>
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} height={64} width="100%" />
              ))}
            </View>
          ) : null}
          {rooms.data?.map((room) => (
            <ConversationRow
              key={room.farmId}
              name={room.farmName}
              photo={room.farmPhoto}
              // 사진·영상만 있는 소식은 서버가 '사진·영상 소식'으로 준다 → 사진 표시로 바꾼다(DEV-295)
              media={room.lastMessage === "사진·영상 소식" ? "사진·영상" : undefined}
              preview={room.lastMessage === "사진·영상 소식" ? "" : room.lastMessage ?? "아직 소식이 없어요"}
              at={room.lastAt}
              onPress={() => router.push(`/news/${room.farmId}?from=news`)}
            />
          ))}
          {rooms.data?.length === 0 ? (
            <EmptyState
              icon="news"
              title="농가의 첫 소식을 기다려요"
              body="여러 농가를 팔로우하고 일상을 함께해요."
              action={<Button label="농가 둘러보기" variant="text" onPress={() => router.push("/farms")} />}
            />
          ) : null}
        </Scroll>
      ) : null}
    </Screen>
  );
}
