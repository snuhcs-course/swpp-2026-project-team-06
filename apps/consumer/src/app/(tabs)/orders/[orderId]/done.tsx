// SCR-12 주문 접수·입금 확인 중 (FEAT-09 개정 DEV-68, 06) — design: scr-12, s-12-detailfail
// 입금 대기면 「입금 대기」(알린 뒤 「입금 확인 중」, DEV-207)와 계좌·입금자명·기한을, 확인된 뒤에 열면 현재 주문 상태를 보여 준다.
import { track } from "@farmclub/analytics";
import { farms, orders, serverNow } from "@farmclub/api";
import {
  Button,
  FollowButton,
  Icon,
  Screen,
  Scroll,
  T,
  deadline,
  eulReul,
  md,
  period,
  time,
  tokens,
  useAsync,
  won,
} from "@farmclub/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";

import { DepositCard } from "../../../../lib/DepositCard";
import { depositRefundSentence, statusTitle } from "../../../../lib/orderText";
import { useHideTabBar } from "../../../../lib/session";
import { useToast } from "../../../../lib/toast";
import { Avatar, copyText } from "../../../../lib/views";
import { useFollowWelcome } from "../../../../lib/FollowWelcome";
import { useHardwareBack } from "../../../../lib/nav";

export default function Done() {
  useHideTabBar();
  // 입금 안내에서 replace로 와 내 주문 스택 바닥일 수 있다. Android 뒤로는 앱 종료 대신 주문 내역(DEV-513, AC-10-10)
  useHardwareBack();
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const router = useRouter();
  const {
    data: o,
    error,
    reload,
  } = useAsync(() => orders.get(orderId), [orderId]);
  const farm = useAsync(
    () => (o ? farms.get(o.farmId) : Promise.resolve(null)),
    [o?.farmId],
  );
  const toast = useToast(40);
  const welcome = useFollowWelcome(o?.farmId ?? orderId);
  // 팔로우 권유 카드는 처음부터 팔로우 중이면 숨긴다(D-01). 여기서 팔로우하면 카드는 남기고 ‘팔로잉’으로 바꾼다
  const [showFollow, setShowFollow] = useState<boolean | null>(null);
  const [following, setFollowing] = useState(false);
  useEffect(() => {
    if (farm.data && showFollow === null) {
      setShowFollow(!farm.data.isFollowing);
      setFollowing(farm.data.isFollowing);
    }
  }, [farm.data, showFollow]);

  async function setFollow(on: boolean) {
    const f = farm.data;
    if (!f) return;
    try {
      const r = await welcome.change(f, on);
      if (!r) return;
      setFollowing(r.following);
      if (on)
        track("farm_followed", { farmId: f.farmId, via: "order_done", followerCount: r.followerCount });
      else track("farm_unfollowed", { farmId: f.farmId, via: "order_done" });
      // 확인 없이 끊고 되돌리기를 준다(FEAT-06 4, DEV-230 HE-X4)
      if (!on)
        toast.act("팔로우를 끊었어요", "되돌리기", () => void setFollow(true));
    } catch (e) {
      toast.fail(e, () => void setFollow(on));
    }
  }
  const toggleFollow = () => setFollow(!following);

  const awaiting = !o || o.status === "AWAITING_DEPOSIT";
  // 기한이 지나 취소됐거나 환불된 주문을 다시 열면 '예약 완료'가 아니라 그 상태를 보인다(DEV-291, SCR-14와 같은 문구)
  const ended =
    !!o &&
    (o.status === "CANCELED" ||
      o.status === "REFUNDED" ||
      o.status === "PARTIALLY_REFUNDED");
  const title = !o
    ? "입금 대기"
    : o.status === "CANCELED" && o.cancelReason === "입금 기한 초과"
      ? "입금 기한이 지나 취소됐어요"
      : statusTitle(o);
  const sentence = !o
    ? "주문을 접수했어요."
    : awaiting
      ? `농가가 입금을 확인하면 배송 대기로 바뀌어요. ${period(o.deliveryWindow.start, o.deliveryWindow.end)} 사이에 받아요.`
      : o.status === "CANCELED"
        ? // 다시 예약은 문장 대신 아래 ‘다시 예약하기’ 버튼(DEV-293, Figma 11:133 ③)
          "물량은 다른 분께 돌아갔어요"
        : ended
          ? (depositRefundSentence(o, { md, deadline, time, won }, serverNow()) ?? "")
          : `${period(o.deliveryWindow.start, o.deliveryWindow.end)} 사이에 받아요.`;
  const copy = async (text: string, what: string) =>
    (await copyText(text)) && toast.show(`${eulReul(what)} 복사했어요`);
  return (
    <Screen>
      <Scroll bottom={60}>
        <View
          style={{
            paddingHorizontal: tokens.space.gutter,
            paddingTop: tokens.space.lg,
            gap: 8,
          }}
        >
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 999,
              backgroundColor: ended ? tokens.color.surface : tokens.color.text,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name={ended ? "close" : "check"} size={24} color={ended ? tokens.color.textMuted : "#FFFFFF"} />
          </View>
          <T
            variant="title"
            style={{ marginTop: 8 }}
            accessibilityRole="header"
          >
            {title}
          </T>
          {sentence ? <T variant="body">{sentence}</T> : null}
        </View>

        {o && awaiting ? (
          <DepositCard o={o} onCopy={copy} style={{ marginTop: 32 }} />
        ) : null}

        {o ? (
          <View
            style={{
              paddingHorizontal: tokens.space.gutter,
              // 입금 정보 아래 안내 한 줄(DEV-342)과 붙지 않게 조금 띄운다
              paddingTop: awaiting ? tokens.space.md : tokens.space.lg,
            }}
          >
            {/* 입금 대기면 합계(=입금액)는 위 입금 정보와 겹쳐 뺀다. 입금자명은 주문 번호와 따로라(DEV-342) 주문 번호는 늘 보인다 */}
            <KV k="주문 번호" v={o.orderNo} />
            <KV
              k="상품"
              v={`${o.productName} ${o.optionLabel} × ${o.quantity}`}
            />
            {!awaiting ? <KV k="합계" v={won(o.totalAmount)} bold /> : null}
            <KV
              k="배송지"
              v={`${o.recipientName} · ${o.address}${o.addressDetail ? `, ${o.addressDetail}` : ""}`}
              last
              masked
            />
          </View>
        ) : error ? (
          // 결제는 끝났고 상세 조회만 실패 → 완료 화면 유지, 다시 시도
          <View
            style={{
              margin: tokens.space.gutter,
              marginTop: tokens.space.lg,
              padding: tokens.space.md,
              borderRadius: 16,
              backgroundColor: tokens.color.surface,
              alignItems: "center",
              gap: 8,
            }}
          >
            <T variant="body" weight="semibold" center>
              주문 내용을 불러오지 못했어요
            </T>
            <T variant="sub" muted center>
              주문 내역에서도 볼 수 있어요.
            </T>
            <Button
              label="다시 시도"
              variant="outline"
              onPress={reload}
              style={{ marginTop: 8 }}
            />
          </View>
        ) : null}

        {farm.data && showFollow ? (
          <View
            style={{
              margin: tokens.space.gutter,
              marginTop: tokens.space.xl,
              padding: tokens.space.md,
              borderRadius: 16,
              backgroundColor: tokens.color.surface,
              gap: 16,
            }}
          >
            <View
              style={{ flexDirection: "row", gap: 12, alignItems: "center" }}
            >
              <Avatar
                uri={farm.data.photo}
                name={farm.data.name}
                size={tokens.thumb.summary}
              />
              <View style={{ flex: 1 }}>
                <T variant="body" weight="semibold">
                  {eulReul(farm.data.name)} 팔로우할까요?
                </T>
                <T variant="sub" muted>
                  농가 소식을 받아 볼 수 있어요
                </T>
              </View>
            </View>
            <FollowButton
              following={following}
              loading={welcome.busy}
              onPress={() => void toggleFollow()}
              // 세로 카드 안: 높이 52 유지, 팔로잉 면색이 카드 면색과 겹치지 않게 흰 바탕
              style={[
                { flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
                following && { backgroundColor: tokens.color.background },
              ]}
            />
          </View>
        ) : null}

        {/* 주문 상세로 바로 가는 버튼(DEV-293) */}
        {o ? (
          <View
            style={{
              flexDirection: "row",
              gap: 8,
              paddingHorizontal: tokens.space.gutter,
              paddingTop: 16,
            }}
          >
            <Button
              label={o.status === "CANCELED" ? "주문 상세" : "주문 상세 보기"}
              variant="secondary"
              onPress={() => router.replace(`/orders/${o.orderId}`)}
              style={{ flex: 1 }}
            />
            {/* 취소된 주문은 같은 옵션·수량으로 바로 다시 예약(감사 23번 재구매 버튼, DEV-293) */}
            {o.status === "CANCELED" ? (
              <Button
                label="다시 예약하기"
                onPress={() =>
                  router.push({
                    pathname: "/checkout/[productId]",
                    params: {
                      productId: o.productId,
                      optionId: o.optionId,
                      quantity: String(o.quantity),
                    },
                  })
                }
                style={{ flex: 1 }}
              />
            ) : null}
          </View>
        ) : null}
        <View
          style={{
            flexDirection: "row",
            paddingHorizontal: tokens.space.gutter,
            paddingTop: 8,
          }}
        >
          <Button
            label="주문 내역"
            variant="text"
            onPress={() => router.replace("/orders")}
            style={{ flex: 1, alignSelf: "center", alignItems: "center" }}
          />
          <Button
            label="홈으로"
            variant="text"
            onPress={() => router.replace("/")}
            style={{ flex: 1, alignSelf: "center", alignItems: "center" }}
          />
        </View>
      </Scroll>
      {toast.node}
      {welcome.node}
    </Screen>
  );
}

function KV({
  k,
  v,
  children,
  bold,
  last,
  masked,
}: {
  k: string;
  v?: string;
  children?: ReactNode;
  bold?: boolean;
  last?: boolean;
  /** 값이 개인정보면 녹화에서 값만 가린다(DEV-104) */
  masked?: boolean;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 16,
        minHeight: 48,
        borderTopWidth: 1,
        borderTopColor: tokens.color.border,
        borderBottomWidth: last ? 1 : 0,
        borderBottomColor: tokens.color.border,
      }}
    >
      <T variant="body" muted>
        {k}
      </T>
      {children ?? (
        <T
          variant="body"
          weight={bold ? "bold" : "regular"}
          style={{ flexShrink: 1, textAlign: "right" }}
          masked={masked}
        >
          {v}
        </T>
      )}
    </View>
  );
}
