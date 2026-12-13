import { track } from "@farmclub/analytics";
import {
  farms, messaging, newIdempotencyKey, privateImage, uploadAttachment,
  getToken, isMock, ApiError, type ChatPage,
} from "@farmclub/api";
import {
  Button, ChatThread, ConversationHeader, Screen, Sheet, T, useAsync,
  type ChatViewLease, type ChatViewSnapshot,
} from "@farmclub/ui";
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useHideTabBar, useSession } from "../../../lib/session";
import { roomBackTarget } from "../../../lib/backTargets";
import { goBackOr, useHardwareBack } from "../../../lib/nav";
import { chatEntry, chatRequest, initialOrderId } from "../../../lib/orderChat";
import { chatViewState } from "../../../lib/chatViewState";
import { matchesChatIdentity } from "../../../lib/chatSession";
import { chatResponseNotice, effectiveReplyMode } from "../../../lib/chatResponseMode";
import { copyText } from "../../../lib/views";

type Head = {
  page: ChatPage; epoch: number; owner: string; entry: string;
  lease: ChatViewLease; snapshot: ChatViewSnapshot | null;
};
export default function Chat() {
  useHideTabBar();
  const params = useLocalSearchParams<{
    farmId: string; start?: string; orderId?: string; productId?: string;
    from?: string; fromOrder?: string; context?: string;
  }>();
  const { farmId, productId, requestedOrderId, shouldStart, generalOrderEntry } = chatEntry(params);
  const router = useRouter(), { user, chatViewScope } = useSession();
  // Android 뒤로도 헤더 뒤로와 같은 곳(연 화면, 없으면 채팅 목록). 스택 바닥이면 앱 종료 대신 그리로(DEV-513)
  useHardwareBack(roomBackTarget(params) ?? "/chats");
  const farm = useAsync(() => farms.get(farmId), [farmId]);
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [responseFailed, setResponseFailed] = useState(false);
  const [head, setHead] = useState<Head | null>(null);
  const [page, setPage] = useState<ChatPage | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | undefined>();
  const [orderSheet, setOrderSheet] = useState(false);
  const [composerBusy, setComposerBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const focused = useRef(false), epoch = useRef(0);
  const responseRequest = useRef(0);
  const startRequest = useRef<{ body: string; key: string } | null>(null);
  const currentUser = useRef(user?.userId);
  currentUser.current = user?.userId;
  const entry = JSON.stringify({ farmId, requestedOrderId, productId, shouldStart });
  const currentEntry = useRef(entry);
  currentEntry.current = entry;
  const currentHead = useRef(head);
  currentHead.current = head;
  const token = getToken();
  const authGeneration = chatViewScope?.generation;

  useFocusEffect(useCallback(() => {
    focused.current = true;
    setActive(true);
    return () => {
      focused.current = false;
      epoch.current++;
      setActive(false);
    };
  }, []));

  useEffect(() => {
    if (!active || !user || !chatViewScope || !chatViewState.isCurrent(chatViewScope)) {
      setHead(null);
      setPage(null);
      return;
    }
    let alive = true;
    const attempt = ++epoch.current, owner = user.userId, attemptToken = getToken();
    const scope = chatViewScope;
    const valid = () => alive && focused.current && epoch.current === attempt &&
      currentUser.current === owner && getToken() === attemptToken &&
      currentEntry.current === entry && chatViewState.isCurrent(scope);
    const body = JSON.stringify({ owner, authGeneration, farmId, orderId: requestedOrderId });
    if (startRequest.current?.body !== body)
      startRequest.current = { body, key: newIdempotencyKey() };
    setPhase("loading"); setError(""); setHead(null); setPage(null); setResponseFailed(false);
    setOrderSheet(false); setComposerBusy(false);
    void (async () => {
      try {
        if (shouldStart)
          await chatRequest(messaging.startChat(farmId, startRequest.current!.key,
            requestedOrderId === undefined ? undefined : { orderId: requestedOrderId }));
        if (!valid()) return;
        const fresh = await chatRequest(messaging.messages(farmId));
        if (!valid()) return;
        if (!matchesChatIdentity(fresh.thread, owner, farmId))
          throw new ApiError(403, { code: "FORBIDDEN", message: "대화의 계정과 농가를 확인할 수 없어요." });
        const selected = initialOrderId(requestedOrderId, fresh.orders);
        if (requestedOrderId !== undefined && selected === undefined)
          throw new Error("연결된 주문을 확인할 수 없어요. 주문 상세에서 다시 열어 주세요.");
        // Never read/apply retained geometry until this fresh page has authorized the exact thread.
        const visit = chatViewState.open(scope, farmId, fresh.thread.threadId);
        if (!visit || !valid()) return;
        setSelectedOrderId(selected);
        setPage(fresh);
        setHead({ page: fresh, epoch: attempt, owner, entry, ...visit });
        setPhase("ready");
      } catch (e) {
        if (!valid()) return;
        if (e instanceof ApiError && [401, 403, 404].includes(e.status))
          chatViewState.clearFarm(scope, farmId);
        setHead(null); setPage(null);
        setError(e instanceof Error ? e.message : "대화를 열지 못했어요. 다시 시도해 주세요.");
        setPhase("error");
        if (e instanceof ApiError && e.status === 403 && requestedOrderId === undefined &&
            e.details.reason !== "ONBOARDING_REQUIRED" && e.details.reason !== "WRONG_APP")
          router.replace(`/farms/${farmId}` as Href);
      }
    })();
    return () => { alive = false; epoch.current++; };
  }, [active, user?.userId, token, authGeneration, entry, farmId, requestedOrderId, shouldStart, retry]);

  const assertVisit = useCallback(() => {
    if (!head || !focused.current || head.epoch !== epoch.current ||
        currentHead.current?.lease !== head.lease || currentEntry.current !== head.entry ||
        currentUser.current !== head.owner || !chatViewState.isCurrentLease(head.lease))
      throw new Error("대화가 바뀌었어요.");
    return head;
  }, [head]);
  const denied = useCallback((e: unknown) => {
    // An earlier visit's rejection must never clear a newer lease for the same room.
    if (!head || !chatViewState.isCurrentLease(head.lease)) return;
    chatViewState.clearConversation(head.lease.scope, head.lease.threadId);
    if (currentHead.current?.lease !== head.lease) return;
    setHead(null); setPage(null); setPhase("error");
    setOrderSheet(false);
    setError(e instanceof Error ? e.message : "대화를 볼 권한을 확인해 주세요.");
  }, [head]);
  const withVisit = useCallback(async <T,>(
    request: () => Promise<T>, terminalFailure = false,
  ): Promise<T> => {
    assertVisit();
    try {
      const result = await request();
      assertVisit();
      return result;
    } catch (e) {
      if (terminalFailure && e instanceof ApiError && [401, 403, 404].includes(e.status)) denied(e);
      throw e;
    }
  }, [assertVisit, denied]);
  const load = useCallback(async (cursor?: string) => {
    const visit = assertVisit();
    const responseSerial = cursor ? null : ++responseRequest.current;
    let fresh: ChatPage;
    try {
      fresh = await withVisit(() => chatRequest(messaging.messages(farmId, { cursor })), true);
    } catch (e) {
      if (responseSerial === responseRequest.current && currentHead.current?.lease === visit.lease && chatViewState.isCurrentLease(visit.lease))
        setResponseFailed(true);
      throw e;
    }
    if (!matchesChatIdentity(fresh.thread, visit.owner, farmId) ||
        fresh.thread.threadId !== visit.lease.threadId) {
      const error = new Error("대화가 바뀌었어요. 다시 시도해 주세요.");
      denied(error);
      throw error;
    }
    if (responseSerial === responseRequest.current) { setPage(fresh); setResponseFailed(false); }
    return fresh;
  }, [farmId, assertVisit, withVisit, denied]);
  // Keep image loaders stable across polling/order-selection renders.
  const loadPhoto = useCallback(async (id: string) => {
    assertVisit();
    const url = await privateImage(id);
    try { assertVisit(); }
    catch (e) {
      if (url.startsWith("blob:") && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
      throw e;
    }
    return url;
  }, [assertVisit]);

  const selected = page?.orders.find(o => o.orderId === selectedOrderId);
  const needsSelection = Boolean(page?.orders.length && !selected);
  const lostOrder = selectedOrderId !== undefined && !selected;
  const ready = active && user && phase === "ready" && head?.owner === user.userId &&
    head.epoch === epoch.current && head.entry === entry && head.lease.farmId === farmId &&
    chatViewState.isCurrentLease(head.lease);
  const replyMode = ready && !responseFailed ? effectiveReplyMode(page?.farmReply?.mode) : null;
  const replyTime = replyHoursLabel(page?.farmReply?.typicalReplyHours);
  const forwardStatus = `농가에 전달했어요 · ${replyTime ? `보통 ${replyTime} 안에 답해요` : "답이 오면 여기에 보여요"}`;
  const sendScope = JSON.stringify({ farmId, orderId: selected?.orderId, productId });
  const farmName = farm.data?.farmId === farmId ? farm.data.name : "농가";
  const farmPhoto = farm.data?.farmId === farmId ? farm.data.photo : undefined;
  // FEAT-13: 확인된 실효 모드만 표시한다. 공지·과거 AI 라벨·전달 상태와는 별개다.
  const aiBadge = page && replyMode === "AI" ? "24시간 상담" : undefined;
  const systemLine = isMock ? "Mock AI" : "";
  return (
    <Screen>
      <ConversationHeader
        name={farmName}
        photo={farmPhoto}
        badge={aiBadge}
        // 사진·이름을 누르면 농가(‘농가 보기’ 글자 버튼은 없앰, DEV-518)
        onProfile={() => router.push(`/farms/${farmId}` as Href)}
        onBack={() => {
          const target = roomBackTarget(params);
          goBackOr(router, target ?? "/chats");
        }}
      />
      <View style={{ paddingHorizontal: 12, gap: 8 }}>
        {ready ? (
          <View testID="chat-response-notice" accessibilityLiveRegion="polite" style={{ paddingVertical: 8, gap: 4 }}>
            <T>{chatResponseNotice(replyMode)}</T>
            {!replyMode ? <Button label="응대 방식 다시 확인" variant="text"
              onPress={() => { void load().catch(() => undefined); }} /> : null}
          </View>
        ) : null}
        {generalOrderEntry ? <T variant="caption" muted style={{ paddingTop: 8 }}>
          결제 확인 전에는 일반 대화로 물어봐요. 팔로우하지 않았다면 팔로우하고 대화를 시작해요.
        </T> : null}
        {ready && page && page.orders.length > 0 ? (
          <View style={{ gap: 4 }}>
            <T variant="caption" numberOfLines={2}>
              {selected
                ? `문의할 주문 · ${selected.productName} ${selected.optionLabel} · ${selected.quantity}개 (${selected.orderId})`
                : "문의할 주문을 선택해 주세요."}
            </T>
            {page.orders.length > 1 || !selected ? (
              <Button label={selected ? "주문 바꾸기" : "주문 선택"} variant="text"
                disabled={composerBusy} onPress={() => setOrderSheet(true)} />
            ) : null}
          </View>
        ) : null}
        {lostOrder && ready ? <T variant="caption">연결된 주문을 확인할 수 없어요. 주문 상세에서 다시 열어 주세요.</T> : null}
        {phase === "error" ? (
          <View accessibilityRole="alert" style={{ gap: 8 }}>
            <T>{error}</T>
            <Button label="다시 시도" onPress={() => setRetry(n => n + 1)} />
            <T variant="caption" muted>주문 문의는 본인의 결제된 주문 상세에서 대화를 열어 주세요.</T>
            <Button label="내 주문 보기" variant="text" onPress={() => router.navigate("/orders")} />
          </View>
        ) : null}
      </View>
      {ready && head && page ? (
        <ChatThread
          emoticons
          key={`${head.lease.scope.generation}:${farmId}:${head.lease.threadId}:${head.epoch}`}
          active={active} initialPage={head.page} load={load}
          viewState={{ farmId, threadId: head.lease.threadId, snapshot: head.snapshot,
            // Blur/unmount capture is allowed; the lease rejects stale visits and auth generations.
            onChange: snapshot => { chatViewState.save(head.lease, snapshot); } }}
          composerEnabled={!needsSelection && !lostOrder}
          sendScope={sendScope} onBusyChange={busy => {
            if (chatViewState.isCurrentLease(head.lease) && currentHead.current?.lease === head.lease)
              setComposerBusy(busy);
          }} onAccessDenied={denied}
          read={id => withVisit(() => messaging.read(farmId, id), true)} makeKey={newIdempotencyKey}
          loadPhoto={loadPhoto}
          upload={file => withVisit(() => uploadAttachment(file, selected
            ? { orderId: selected.orderId } : { threadId: page.thread.threadId }))}
          edit={(id, text, version, key) => withVisit(() => messaging.editChatMessage(id, text, version, key))}
          replies
          send={(text, ids, key, replyToMessageId, emoticonId) => {
            const sent = withVisit(() => messaging.send(
              farmId, text, ids, selected?.orderId, key, productId, replyToMessageId, emoticonId,
            ));
            // 보낸 뒤에만 센다. 글자는 보내지 않는다(DEV-492)
            void sent.then(
              () =>
                track("consumer_message_sent", {
                  farmId,
                  room: "direct",
                  contentKind: emoticonId ? "sticker" : ids.length ? "photo" : "text",
                  aboutOrder: Boolean(selected?.orderId),
                }),
              () => {},
            );
            return sent;
          }}
          report={(id, key) => withVisit(() => messaging.reportAiAnswer(farmId, id, key))}
          forwardStatus={forwardStatus}
          systemLine={systemLine}
          peer={{ name: farmName, photo: farmPhoto }}
          peerReadMessageId={page.thread.producerLastReadMessageId}
          copy={copyText}
          // 주의·제재 안내 띠(DEV-475). 시트의 ‘운영팀에 알리기’는 farmclub 문의 대화방
          notice={{ onSupport: () => router.push("/chats/support" as Href) }}
        />
      ) : phase === "loading" ? <T muted>대화를 여는 중…</T> : null}
      <Sheet visible={Boolean(ready && orderSheet)} onClose={() => setOrderSheet(false)}>
        <T variant="heading">문의할 주문 선택</T>
        <ScrollView style={{ maxHeight: 360 }}>
          <View style={{ gap: 8 }}>
            {page?.orders.map(order => (
              <Button key={order.orderId} variant="outline" disabled={composerBusy}
                label={`주문 ${order.orderId} · ${order.productName} ${order.optionLabel} · ${order.quantity}개`}
                onPress={() => { setSelectedOrderId(order.orderId); setOrderSheet(false); }} />
            ))}
          </View>
        </ScrollView>
      </Sheet>
    </Screen>
  );
}
function replyHoursLabel(hours?: number | null) {
  if (!hours) return "";
  return hours >= 24 ? `${Math.round(hours / 24)}일` : `${hours}시간`;
}
