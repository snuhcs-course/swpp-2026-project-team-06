import { allPages, messaging } from "@farmclub/api";
import {
  Button,
  ConversationRow,
  EmptyState,
  BrandHeader,
  IconButton,
  Screen,
  Scroll,
  Skeleton,
  SupportAvatar,
  T,
  tokens,
  useLiveList,
} from "@farmclub/ui";
import {
  Redirect,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useSession } from "../../../lib/session";
import { chatViewState } from "../../../lib/chatViewState";
import { InquiryStartSheet } from "../../../lib/InquiryStartSheet";

/**
 * 채팅 탭 = 1:1만(DEV-518 PM 결정 B안, 보드 ②-1). 농가 소식은 홈 아래 소식 화면(/news)으로 옮겼다.
 * 머리 오른쪽 새 문의 아이콘 → 상품 문의 시트(②-2).
 */
export default function Chats() {
  const router = useRouter(),
    { view } = useLocalSearchParams<{ view?: string }>();
  const { user, ready, chatViewScope } = useSession();
  const authorized = Boolean(user && chatViewScope && chatViewState.isCurrent(chatViewScope));
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setActive(true);
      return () => setActive(false);
    }, []),
  );
  const loadChats = useCallback(
    (cancelled: () => boolean) =>
      allPages((cursor) => messaging.chats({ limit: 50, cursor }), cancelled),
    [],
  );
  const chats = useLiveList(
    loadChats,
    authorized ? `${user!.userId}:${chatViewScope!.generation}` : "",
    active && authorized && view !== "news",
    2000,
  );
  // 옛 주소 /chats?view=news(업적 바로가기·저장된 링크)는 소식 화면으로(DEV-518)
  if (view === "news") return <Redirect href="/news" />;
  if (ready && !user)
    return <Redirect href={{ pathname: "/login", params: { next: "/chats" } }} />;
  // farmclub 문의 대화방(DEV-150)은 늘 있어서, 농가 대화가 없을 때 빈 안내를 함께 보인다
  const empty = !!chats.data && !chats.data.some((c) => !c.isSupport);
  return (
    <Screen>
      <BrandHeader
        logo="icon"
        title="채팅"
        right={
          authorized ? (
            <IconButton icon="chatPlus" label="상품 문의 시작" testID="chat-start-inquiry" onPress={() => setStarting(true)} />
          ) : undefined
        }
      />
      {authorized ? (
        <Scroll bottom={tokens.height.tabBarClearance}>
          {chats.error ? (
            <View style={{ paddingHorizontal: 20 }}>
              <T color={tokens.color.error}>{chats.error}</T>
              <Button label="다시 시도" variant="text" onPress={chats.retry} />
            </View>
          ) : null}
          {chats.loading ? (
            <View style={{ padding: 20, gap: 24 }}>
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} height={64} width="100%" />
              ))}
            </View>
          ) : null}
          {chats.data?.map((chat) => (
            <ConversationRow
              key={chat.farmId}
              testID={chat.isSupport ? "chat-row-farmclub" : undefined}
              avatar={chat.isSupport ? <SupportAvatar /> : undefined}
              name={chat.farmName}
              photo={chat.farmPhoto}
              // 사진만 보낸 메시지는 본문이 비어 있다 → 사진 표시(DEV-295)
              media={chat.lastMessage ? undefined : `${chat.lastSenderType === "CONSUMER" ? "나: " : ""}사진`}
              preview={chat.lastMessage ? `${chat.lastSenderType === "CONSUMER" ? "나: " : ""}${chat.lastMessage}` : ""}
              at={chat.lastAt}
              unread={chat.unreadCount}
              onPress={() => router.push(chat.isSupport ? "/chats/support" : `/chats/${chat.farmId}`)}
            />
          ))}
          {/* 1:1은 farmclub 행 아래에 빈 안내를 둔다(SCR-15) */}
          {empty ? (
            <EmptyState
              icon="chat"
              title="아직 농가와 나눈 1:1 대화가 없어요"
              body="궁금한 상품을 골라 물어보세요."
              action={<Button label="상품 문의 시작" variant="text" onPress={() => setStarting(true)} />}
            />
          ) : null}
        </Scroll>
      ) : null}
      <InquiryStartSheet visible={starting} onClose={() => setStarting(false)} />
    </Screen>
  );
}
