import { apiUrl } from "@farmclub/api";
// SCR-04 상품 상세 (FEAT-07) — design: scr-04, s-04-soldout, s-04-ended, scr-04-sheet
import { track } from "@farmclub/analytics";
import { allPages, catalog, farms, getToken, orders, referencePrice } from "@farmclub/api";
import {
  BottomBar,
  Button,
  defaultOptionId,
  EmptyState,
  HeaderBar,
  PRODUCT_PHOTO_HEIGHT,
  ProductPageBody,
  Screen,
  Scroll,
  useSheetLeave,
  Skeleton,
  T,
  tokens,
  useAsync,
} from "@farmclub/ui";
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Share, View } from "react-native";

import { useHideTabBar, useSession } from "../../../lib/session";
import { useToast } from "../../../lib/toast";
import { useFarmChat } from "../../../lib/farmChat";
import { LoadError, OptionSheet, copyText, isStatus } from "../../../lib/views";
import { goBackOr, useHardwareBack } from "../../../lib/nav";
import { usePricingBoundary } from "../../../lib/usePricingBoundary";
import { useFocusedAsync } from "../../../lib/useFocusedAsync";
import { useFollowWelcome } from "../../../lib/FollowWelcome";
import { useEngagementSession } from "../../../lib/engagementSession";
import {
  MyReservationError,
  myReservationHref,
  myReservationLine,
} from "../../../lib/myReservation";

declare const process: { env: { EXPO_PUBLIC_CONSUMER_URL?: string } };

/** 상품 공유(결정 26): 웹은 공유 시트, 없으면 주소 복사. 앱은 OS 공유 시트 */
async function shareProduct(
  name: string,
  path: string,
  onCopied: () => void,
): Promise<void> {
  const base =
    Platform.OS === "web" && typeof location !== "undefined"
      ? location.origin
      : (process.env.EXPO_PUBLIC_CONSUMER_URL || "https://farmclub.kr").replace(/\/+$/, "");
  const url = `${base}${path}`;
  if (Platform.OS !== "web") {
    try {
      await Share.share({ message: `${name} ${url}`, url });
    } catch {
      // OS 공유 시트를 못 열면 링크 복사로
      if (await copyText(url)) onCopied();
    }
    return;
  }
  const nav = (globalThis as { navigator?: { share?: (d: object) => Promise<void> } }).navigator;
  if (nav?.share) {
    try {
      await nav.share({ title: name, url });
      return;
    } catch (e) {
      // 사용자가 닫았으면(AbortError) 끝, 그 밖의 실패는 복사로 넘어간다
      if ((e as { name?: string })?.name === "AbortError") return;
    }
  }
  if (await copyText(url)) onCopied();
}

export default function ProductPage() {
  // 구매 화면은 하단 탭 바를 숨기고 CTA만 둔다(DEV-293)
  useHideTabBar();
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const router = useRouter();
  const { user, ready, requireLogin, resume, clearResume } = useSession();
  const {
    data: p,
    error,
    reload,
    loading,
  } = useFocusedAsync(() => catalog.product(productId), [productId]);
  const pricingFresh = usePricingBoundary(p, reload);
  // 판매자 줄 ‘팬 n명’(DEV-348): 상품 응답에 팔로워 수가 없어 공개 농가 API를 한 번 더 읽는다. 실패하면 수만 뺀다.
  // 판매 완료·예약 시작 전의 ‘팔로우’/‘소식방 보기’도 이 값(isFollowing)을 쓰므로 로그인이 바뀌면 다시 읽는다(DEV-541)
  const farmId = p?.farmId;
  const farm = useAsync(
    async () => (farmId ? farms.get(farmId) : null),
    [farmId, user?.userId],
  );
  const welcome = useFollowWelcome(`product:${productId}`);
  const session = useEngagementSession();
  // 이미 예약한 사람이면 'n번째' 대신 '이미 예약했어요 · 내 예약 보기 ›'(SCR-04, DEV-379).
  // 로그인했을 때만 이 상품 주문을 읽는다(로그인 안 하면 요청 없음). 상품과 함께 읽고, 화면에 돌아오면 다시 읽는다(취소 반영).
  // 답·실패에 누구·어느 상품 것인지(key) 붙여 옛 답으로 그리지 않고, 화면을 벗어나거나 키가 바뀌면 남은 페이지를 읽지 않는다.
  // 무엇을 보일지는 lib/myReservation.ts의 myReservationLine이 정한다
  const userId = user?.userId;
  const mineKey = `${userId}:${productId}`;
  const mineKeyNow = useRef(mineKey);
  mineKeyNow.current = mineKey;
  const focused = useRef(true);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
      };
    }, []),
  );
  const mine = useFocusedAsync(async () => {
    if (!userId) return null;
    const key = mineKey;
    const stop = () => !focused.current || mineKeyNow.current !== key;
    let items;
    try {
      items = await allPages(
        (cursor) => orders.list({ productId, limit: 50, cursor }),
        stop,
      );
    } catch (e) {
      throw new MyReservationError(stop() ? null : key, e);
    }
    // 중간에 멈췄으면 일부만 읽은 것이라 답으로 쓰지 않는다(앞 답은 그대로 남는다)
    if (stop()) throw new MyReservationError(null);
    return { key, href: myReservationHref(items, productId) };
  }, [mineKey]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [optionId, setOptionId] = useState<string>("");
  const [qty, setQty] = useState(1);
  const toast = useToast();
  // 시트에서 주문서·채팅으로 갈 때 시트를 바로 닫고 이동한다(DEV-225)
  const sheetLeave = useSheetLeave();
  // 채팅하기: 팔로우한 농가면 바로 채팅, 아니면 ‘팔로우하고 대화를 시작해요’ 확인(SCR-03과 같다)
  const farmChat = useFarmChat(productId, sheetLeave, (e, retry) => toast.fail(e, retry));
  const chatNow = farmChat.open;
  const here = `/products/${productId}`;

  useEffect(() => {
    // 첫 옵션이 품절이면 살 수 있는 옵션을 먼저 고른다(DEV-291)
    if (p && !optionId) setOptionId(defaultOptionId(p));
  }, [p, optionId]);

  useEffect(() => {
    if (!pricingFresh) setSheetOpen(false);
  }, [pricingFresh]);

  // 구매 퍼널 1단계(트래킹 플랜 product_viewed, DEV-71)
  const viewedId = p?.productId;
  const viewedFarm = p?.farmId;
  useEffect(() => {
    if (viewedId && viewedFarm)
      track("product_viewed", { productId: viewedId, farmId: viewedFarm });
  }, [viewedId, viewedFarm]);

  function goCheckout(o: string, q: number) {
    router.push({
      pathname: "/checkout/[productId]",
      params: {
        productId, optionId: o, quantity: String(q),
        seenUnitPrice: String(p?.stages.find(s => s.stageId === p.currentStageId)?.options[o]?.price ?? ""),
      },
    });
  }

  // 판매 완료·예약 시작 전의 하단 ‘팔로우’(DEV-541). 이미 팔로우 중이면 값만 맞춘다
  async function followFarm(id: string) {
    try {
      const f = await farms.get(id);
      const result = f.isFollowing
        ? { following: true, followerCount: f.followerCount }
        : await welcome.change(f, true);
      if (result)
        farm.setData((prev) =>
          prev
            ? { ...prev, isFollowing: result.following, followerCount: result.followerCount }
            : prev,
        );
    } catch (e) {
      toast.fail(e, () => void followFarm(id));
    }
  }

  // 로그인 뒤 ‘팔로우’를 잇는다. 세션이 확인된 뒤에만(농가 정보와 같다)
  useEffect(() => {
    if (!user || !p || !session.valid() || resume?.next !== here || resume.action !== "follow") return;
    clearResume();
    void followFarm(p.farmId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.userId, session.key, resume, p?.productId]);

  // 로그인 뒤 돌아오면 누른 행동을 잇는다(결정 25, D-17): 예약은 고른 옵션·수량 그대로 주문서, 채팅은 채팅 시작
  useEffect(() => {
    // ‘팔로우’는 위 효과가 세션 확인 뒤에 잇는다. 여기서 먼저 지우면 확인 전에 사라진다(DEV-541)
    if (!user || !resume || resume.next !== here || !p || resume.action === "follow") return;
    clearResume();
    if (resume.action === "reserve") {
      const o = resume.data?.optionId ?? defaultOptionId(p);
      const q = Number(resume.data?.quantity ?? 1) || 1;
      setOptionId(o);
      setQty(q);
      goCheckout(o, q);
    } else if (resume.action === "chat") {
      void chatNow(p.farmId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.userId, resume, p?.productId]);

  // 결제 흐름 뒤(주문 완료 → 뒤로) 상품이 스택 바닥에 남는다. Android 뒤로도 헤더처럼 그 농가(못 불러왔으면 홈), 앱 종료 대신(DEV-513, AC-10-10)
  useHardwareBack(p ? `/farms/${p.farmId}` : "/");
  if (error && isStatus(error, 404)) return <Ended />;
  if (!p)
    return (
      <Screen>
        {error ? (
          <>
            <HeaderBar onBack={() => goBackOr(router, "/")} />
            <LoadError error={error} onRetry={reload} />
          </>
        ) : (
          <View>
            <Skeleton width="100%" height={PRODUCT_PHOTO_HEIGHT} radius={0} />
            <View style={{ padding: tokens.space.gutter, gap: 12 }}>
              <Skeleton width="60%" height={22} />
              <Skeleton width="40%" height={22} />
            </View>
          </View>
        )}
      </Screen>
    );

  const opt = p.options.find((o) => o.optionId === optionId) ?? p.options[0];
  // 판매 완료·예약 시작 전은 예약하기 대신 ‘팔로우’, 팔로우 중이면 ‘소식방 보기’(DEV-541, AC-07-3)
  const waiting = p.availability === "ENDED" || p.availability === "NOT_OPEN";
  const following = !!farm.data?.isFollowing;

  // 예약하기 → 옵션·수량 시트. 로그인 관문은 시트의 ‘주문서로’에서 띄운다(D-17)
  function reserve() {
    if (!pricingFresh || loading || error) return;
    setSheetOpen(true);
  }

  return (
    <Screen>
      {/* 머리 없이 사진이 곧 머리: 사진 위 뒤로·공유(결정 26, DEV-293) */}
      <Scroll bottom={120}>
        {error ? <LoadError error={error} onRetry={reload} /> : null}
        <ProductPageBody
          pricingFresh={pricingFresh}
          p={{ ...p, farmFollowerCount: farm.data?.followerCount ?? null }}
          reference={(o) => referencePrice(p, o)}
          mediaUrl={(uri) => (uri.startsWith("/") ? apiUrl + uri : uri)}
          onFarmPress={() => router.push(`/farms/${p.farmId}`)}
          onBack={() => goBackOr(router, `/farms/${p.farmId}`)}
          onShare={() =>
            void shareProduct(p.name, here, () =>
              toast.show("링크를 복사했어요"),
            )
          }
          myReservation={(() => {
            const line = myReservationLine({
              soldOut: p.soldOut,
              sessionReady: ready,
              hasToken: !!getToken(),
              userId,
              key: mineKey,
              answer: mine.data,
              error: mine.error,
            });
            return line?.state === "reserved"
              ? { state: "reserved", onPress: () => router.push(line.href as Href) }
              : (line ?? undefined);
          })()}
        />
      </Scroll>

      <BottomBar>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button
            label="채팅"
            variant="secondary"
            onPress={() =>
              requireLogin("chat", here, () => void chatNow(p.farmId))
            }
            style={{ flex: 1 }}
          />
          {waiting ? (
            <Button
              label={following ? "소식방 보기" : "팔로우"}
              disabled={farm.loading || welcome.busy}
              onPress={() =>
                following
                  ? router.push(`/farms/${p.farmId}`)
                  : requireLogin("follow", here, () => void followFarm(p.farmId))
              }
              style={{ flex: 2 }}
            />
          ) : (
            <Button
              label="예약하기"
              disabled={p.soldOut || loading || !!error || !pricingFresh}
              onPress={reserve}
              style={{ flex: 2 }}
            />
          )}
        </View>
      </BottomBar>

      <OptionSheet
        visible={sheetOpen}
        product={p}
        optionId={opt.optionId}
        quantity={qty}
        onChange={(o, q) => {
          setOptionId(o);
          setQty(q);
        }}
        onClose={() => setSheetOpen(false)}
        instant={sheetLeave.instant}
        // 10박스 넘게 필요하면 농가 1:1 채팅(상품 문맥 유지, DEV-542)
        onAskFarm={() =>
          sheetLeave.leave(
            () => setSheetOpen(false),
            () => requireLogin("chat", here, () => void chatNow(p.farmId)),
          )
        }
        onSubmit={() =>
          sheetLeave.leave(
            () => setSheetOpen(false),
            // 비로그인이면 여기서 관문 → 로그인 뒤 고른 옵션·수량 그대로 주문서(결정 25)
            () =>
              requireLogin(
                "reserve",
                here,
                () => goCheckout(opt.optionId, qty),
                { optionId: opt.optionId, quantity: String(qty) },
              ),
          )
        }
      />
      {farmChat.confirm}
      {welcome.node}
      {toast.node}
    </Screen>
  );
}

function Ended() {
  const router = useRouter();
  return (
    <Screen>
      <HeaderBar
        onBack={() =>
          goBackOr(router, "/")
        }
      />
      <EmptyState
        icon="box"
        title="판매 중이 아닌 상품이에요"
        body="판매가 끝났거나 아직 승인 전이에요."
        action={
          <Button
            label={router.canGoBack() ? "농가 페이지로" : "농가 둘러보기"}
            variant="outline"
            onPress={() =>
              goBackOr(router, "/farms")
            }
            style={{ marginTop: 12, alignSelf: "center" }}
          />
        }
      />
    </Screen>
  );
}
