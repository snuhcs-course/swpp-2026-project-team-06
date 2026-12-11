// SCR-14 주문 상세 (FEAT-10, 11, R-07, R-14, R-21, R-28 입금 대기 DEV-68) — design: scr-14, s-14-*
import {
  ApiError,
  carrierLabel,
  orders,
  serverNow,
  trackingUrl,
  type Order,
} from "@farmclub/api";
import {
  BottomBar,
  Button,
  HeaderBar,
  Notice,
  Icon,
  Photo,
  Screen,
  Scroll,
  Sheet,
  Skeleton,
  T,
  deadline,
  md,
  period,
  time,
  tokens,
  eulReul,
  won,
} from "@farmclub/ui";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";

import { DepositCard } from "../../../../lib/DepositCard";
import { cancelInBody, reportInBar } from "../../../../lib/depositActions";
import { PurchaseReview } from "../../../../lib/PurchaseReview";
import { FarmerNote } from "../../../../lib/FarmerNote";
import {
  STEPS,
  bottomSummary,
  canCancel,
  depositRefundSentence,
  statusTitle,
  stepIndex,
} from "../../../../lib/orderText";
import { useHideTabBar } from "../../../../lib/session";
import { isNetworkError, useToast } from "../../../../lib/toast";
import {
  Forbidden,
  LoadError,
  copyText,
  isStatus,
  openExternal,
} from "../../../../lib/views";
import { goBackOr, useHardwareBack } from "../../../../lib/nav";
import { orderChatTarget } from "../../../../lib/orderChat";
import { useOrderDetail } from "../../../../lib/useOrderDetail";
import { orderSummaryLabel, orderSummaryLine } from "../../../../lib/orderSummary";

const fmt = { md, deadline, time, won };

export default function OrderDetail() {
  useHideTabBar();
  // Android 뒤로 버튼도 헤더 뒤로와 같이: 앞 화면이 없으면 앱 종료 대신 주문 내역(DEV-513, AC-10-10)
  useHardwareBack("/orders");
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const router = useRouter();
  const {
    data: o,
    error,
    reload,
    mutate,
  } = useOrderDetail(orderId);
  const [cancelSheet, setCancelSheet] = useState(false);
  // 받는 시기 변경에 '전액 환불'로 답하기 전 확인(DEV-291). 되돌릴 수 없어 취소와 같은 시트를 거친다
  const [refundSheet, setRefundSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast(180);
  const [actionError, setActionError] = useState<string | null>(null);

  async function act(fn: () => Promise<Order>, success?: string) {
    setBusy(true);
    setActionError(null);
    try {
      const applied = await mutate(fn);
      if (applied && success) toast.show(success);
    } catch (e) {
      if (isNetworkError(e)) {
        // 연결 문제 → 공통 오류 토스트와 다시 시도
        toast.fail(e, () => void act(fn, success));
      } else {
        // 쓰기 뒤 최신 조회는 useOrderDetail이 맡는다(409도 포함).
        setActionError(
          e instanceof ApiError ? e.message : "잠시 뒤 다시 시도해 주세요.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  if (error && isStatus(error, 403)) return <Forbidden />;
  if (error && isStatus(error, 404)) {
    router.replace("/orders");
    return null;
  }

  const changing = o?.actions.includes("respondDeliveryWindow");
  const awaiting = o?.status === "AWAITING_DEPOSIT";
  const copy = async (text: string, what: string) =>
    (await copyText(text)) && toast.show(`${eulReul(what)} 복사했어요`);
  const title = !o
    ? ""
    : changing
      ? "받는 시기가\n바뀌었어요"
      : o.status === "CANCELED" && o.cancelReason === "입금 기한 초과"
        ? "입금 기한이 지나\n취소됐어요"
        : statusTitle(o);
  const sentence = !o
    ? ""
    : changing && o.proposedDeliveryWindow
      ? `농가 사정으로 받는 시기가 ${period(o.proposedDeliveryWindow.start, o.proposedDeliveryWindow.end)}로 바뀌었어요. 새 기간으로 받을 수 있어요. 예약을 취소하면 농가가 입금액을 모두 돌려드려요.`
      : o.status === "PREPARING"
        ? `입금이 확인됐어요. ${period(o.deliveryWindow.start, o.deliveryWindow.end)} 사이에 받아요.`
        : o.status === "SHIPPED"
          ? `${md(o.shippedAt)}에 보냈어요. ${trackingUrl(o.carrier, o.trackingNumber) ? "배송 조회로 위치를 볼 수 있어요." : "곧 도착해요."}`
          : o.status === "DELIVERED" || o.status === "COMPLETED"
            ? `${md(o.deliveredAt)}에 도착했어요.`
            : o.status === "REFUNDED" || o.status === "AWAITING_DEPOSIT"
              ? (depositRefundSentence(o, fmt, serverNow()) ?? "")
              : o.status === "CANCELED"
                ? "물량은 다른 분께 돌아갔어요. 다시 예약할 수 있어요."
                : `${period(o.deliveryWindow.start, o.deliveryWindow.end)} 사이에 받아요.`;

  return (
    <Screen>
      <HeaderBar title="주문 상세" onBack={() => goBackOr(router, "/orders")} />
      {!o ? (
        error ? (
          <LoadError error={error} onRetry={reload} />
        ) : (
          <View style={{ padding: tokens.space.gutter, gap: 12 }}>
            <Skeleton width="50%" height={22} />
            <Skeleton width="80%" height={16} />
          </View>
        )
      ) : (
        <Scroll bottom={170}>
          {error ? <LoadError error={error} onRetry={reload} /> : null}
          <View
            style={{
              paddingHorizontal: tokens.space.gutter,
              paddingTop: 8,
              gap: 8,
            }}
          >
            <T variant="sub" muted>
              {o.orderNo} · {md(o.createdAt)} 예약
            </T>
            <T variant="title" accessibilityRole="header">
              {title}
            </T>
            <T variant="body">{sentence}</T>
            {/* 무엇을 주문했는지 스크롤 없이(DEV-520, AC-10-11). 아래쪽 같은 상품 줄은 뺐다. 누르면 상품 화면 */}
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={orderSummaryLabel(o, won)}
              onPress={() => router.push(`/products/${o.productId}`)}
              style={{
                marginTop: 8,
                padding: 12,
                borderRadius: tokens.radius.md,
                backgroundColor: tokens.color.surface,
                flexDirection: "row",
                gap: 12,
                alignItems: "center",
              }}
            >
              <Photo
                uri={o.photo}
                width={tokens.thumb.summary}
                height={tokens.thumb.summary}
                alt={o.productName}
                kind="product"
              />
              <View style={{ flex: 1 }}>
                <T variant="body" weight="semibold" numberOfLines={1}>
                  {o.productName}
                </T>
                <T variant="body">{orderSummaryLine(o, won)}</T>
                <T variant="sub" muted numberOfLines={1}>
                  {o.farmName}
                </T>
              </View>
              <Icon name="chevron" color={tokens.color.textMuted} />
            </Pressable>
            {/* 상품 문제 문의는 주문 번호·제목 아래(DEV-293) */}
            {o.paidAt ? (
              <Button
                label="상품 문제 문의 · 사진 첨부"
                variant="outline"
                onPress={() => router.push(`/orders/${o.orderId}/inquiry`)}
                style={{ marginTop: 8, minHeight: tokens.height.buttonSecondary }}
              />
            ) : null}
            {o.status === "SHIPPED" ? (
              <>
                <T variant="sub" muted>
                  신선식품이라 보낸 뒤에는 단순 변심으로 반품할 수 없어요.
                </T>
                <T variant="sub" muted>
                  받은 상품에 문제가 있으면 받은 뒤 24시간 안에 알려 주세요.
                </T>
              </>
            ) : null}
            {/* DEV-364 AC-FAN-3: 농부님의 쪽지(배송 중 예고, 배송 완료 뒤 열기) */}
            <FarmerNote
              order={o}
              onReply={() => router.push(orderChatTarget(o.farmId, o.orderId, Boolean(o.paidAt)) as Href)}
            />
            {changing ? (
              <T variant="sub" muted>
                이전 {period(o.deliveryWindow.start, o.deliveryWindow.end)}
              </T>
            ) : null}
            {o.status === "REFUNDED" && o.refundReason ? (
              <T variant="sub" weight="semibold" style={{ marginTop: 8 }}>
                사유 · {o.refundReason}
              </T>
            ) : null}
            {o.status === "CANCELED" && o.cancelReason ? (
              <T variant="sub" weight="semibold" style={{ marginTop: 8 }}>
                사유 · {o.cancelReason}
              </T>
            ) : null}
            {/* 농가 미승인(DEV-68 AC-09-9·AC-17-8): 사유를 그대로 보여 준다 */}
            {awaiting && o.depositIssue && !o.depositReportedAt ? (
              <Notice
                title="농가가 입금을 확인하지 못했어요"
                body={`사유 · ${o.depositIssue}\n확인한 뒤 다시 입금했다고 알려 주세요. 궁금하면 농가에 물어보세요.`}
                style={{ marginTop: 8 }}
              />
            ) : null}
            {o.status === "REFUNDED" && o.refundIssue ? (
              <Notice
                title="환불 송금이 늦어지고 있어요"
                body={`사유 · ${o.refundIssue}\n궁금하면 농가에 물어보세요.`}
                style={{ marginTop: 8 }}
              />
            ) : null}
            {stepIndex(o) > 0 || awaiting ? (
              <View
                style={{ flexDirection: "row", gap: 8, marginTop: 16 }}
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={
                  stepIndex(o) > 0
                    ? `주문 단계 ${STEPS.length}개 중 ${stepIndex(o)}번째, 지금 ${STEPS[stepIndex(o) - 1]}`
                    : "입금 확인 전이에요. 농가가 입금을 확인하면 배송 대기로 바뀌어요"
                }
              >
                {STEPS.map((s, i) => {
                  const on = i < stepIndex(o);
                  return (
                    <View key={s} style={{ flex: 1, gap: 8 }}>
                      <View
                        style={{
                          height: 4,
                          borderRadius: 999,
                          backgroundColor: on
                            ? tokens.color.text
                            : tokens.color.border,
                        }}
                      />
                      <T
                        variant="caption"
                        weight={i === stepIndex(o) - 1 ? "semibold" : "regular"}
                        muted={!on}
                        numberOfLines={1}
                      >
                        {s}
                      </T>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>

          {actionError ? (
            <T
              variant="sub"
              color={tokens.color.error}
              style={{ marginHorizontal: tokens.space.gutter, marginTop: 16 }}
            >
              {actionError}
            </T>
          ) : null}

          {awaiting ? (
            <>
              <DepositCard o={o} onCopy={copy} onTransferCopyFeedback={toast.show} style={{ marginTop: 24 }} />
              {/* ‘입금을 마쳤어요’는 하단 바 주 버튼(DEV-521, AC-09-15) */}
            </>
          ) : null}

          <View style={{ paddingHorizontal: tokens.space.gutter, paddingTop: 24 }}>
            {o.status === "SHIPPED" && o.carrier ? (
              <Tracking
                o={o}
                onCopied={() => toast.show("송장 번호를 복사했어요")}
              />
            ) : null}
            <Row k="합계">
              <T
                variant="body"
                weight="bold"
                style={{ flexShrink: 1, textAlign: "right" }}
              >
                {won(o.totalAmount)}
                {o.shippingFee + o.remoteAreaFee === 0 ? (
                  <T variant="sub" muted weight="regular">
                    {" "}
                    무료배송
                  </T>
                ) : null}
              </T>
            </Row>
            <Row
              k="받는 사람"
              v={`${o.recipientName} · ${o.recipientPhone}`}
              masked
            />
            <Row
              k="주소"
              v={`${o.address}${o.addressDetail ? `, ${o.addressDetail}` : ""}`}
              masked
            />
            <Row k="배송 메모" v={o.deliveryNote ?? "없음"} last masked />
          </View>
          {o.status === "COMPLETED" && !o.refundedAt ? <PurchaseReview orderId={o.orderId} /> : null}
          {askInBar(o) ? null : (
            <Button
              label="농가에 물어보기 ›"
              variant="text"
              onPress={() => router.push(orderChatTarget(o.farmId, o.orderId, Boolean(o.paidAt)) as Href)}
              style={{ marginHorizontal: tokens.space.gutter, marginTop: 16 }}
            />
          )}
          {/* 입금 전 취소는 본문 끝 보조 글자 버튼(DEV-521, AC-09-15). 확인 시트는 그대로 */}
          {cancelInBody(o) ? (
            <View style={{ marginHorizontal: tokens.space.gutter, marginTop: tokens.space.lg }}>
              <T variant="sub" muted>
                {bottomSummary(o, fmt)}
              </T>
              {/* ‘농가에 물어보기 ›’와 구분되게 오류 글자색(tokens.color.error, PM 12/03). Button에는 글자색 옵션이 없어 글자 버튼을 직접 그린다 */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="예약 취소하기"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => setCancelSheet(true)}
                style={({ pressed }) => ({
                  alignSelf: "flex-start",
                  minHeight: tokens.touchTarget.min,
                  justifyContent: "center",
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <T variant="body" weight="semibold" color={tokens.color.error}>
                  예약 취소하기
                </T>
              </Pressable>
            </View>
          ) : null}
        </Scroll>
      )}

      {o ? (
        <Bar
          o={o}
          busy={busy}
          onCancel={() => setCancelSheet(true)}
          onRefund={() => setRefundSheet(true)}
          onAsk={() => router.push(orderChatTarget(o.farmId, o.orderId, Boolean(o.paidAt)) as Href)}
          act={act}
        />
      ) : null}

      <Sheet visible={cancelSheet} onClose={() => setCancelSheet(false)}>
        <T variant="heading">예약을 취소할까요?</T>
        {awaiting ? (
          <>
            <View style={{
              backgroundColor: tokens.color.surface,
              borderRadius: tokens.radius.md,
              paddingVertical: 12,
              paddingHorizontal: tokens.space.md,
            }}>
              <T variant="caption" muted>주문번호 {o.orderNo}</T>
              <T weight="bold" style={{ marginTop: 4, marginBottom: 2 }}>{o.productName}</T>
              <T>{o.optionLabel} × {o.quantity} · {won(o.totalAmount)}</T>
            </View>
            <T variant="sub">{"취소하면 이 수량을 다른 사람이 예약할 수 있어요.\n취소한 예약은 되돌릴 수 없어요."}</T>
            <T variant="sub" muted>
              이미 입금했다면 ‘입금을 마쳤어요’를 눌러 주세요.
            </T>
          </>
        ) : (
          <>
            <T variant="body">
              예약을 취소하면 농가에 환불 요청이 전달돼요.
            </T>
            <T variant="sub" muted>
              농가가 3영업일 안에 입금하신 계좌로 {won(o?.totalAmount)} 전액을 보내요. 수수료는 없어요.
            </T>
          </>
        )}
        <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
          <Button
            label={awaiting ? "돌아가기" : "닫기"}
            variant="secondary"
            onPress={() => setCancelSheet(false)}
            style={{ flex: 1 }}
          />
          <Button
            label="예약 취소하기"
            loading={busy}
            onPress={() => {
              setCancelSheet(false);
              void act(() => orders.cancel(orderId), awaiting ? "예약을 취소했어요" : "농가에 환불 요청을 전달했어요.");
            }}
            style={{ flex: 2 }}
          />
        </View>
      </Sheet>
      <Sheet visible={refundSheet} onClose={() => setRefundSheet(false)}>
        <T variant="heading">예약을 취소할까요?</T>
        {/* DEV-293(Figma 11:133 ①): 본문 한 줄 + 보조 한 줄, 왼쪽 ‘닫기’ */}
        <T variant="body">
          예약을 취소하면 농가에 환불 요청이 전달돼요.
        </T>
        <T variant="sub" muted>
          농가가 3영업일 안에 입금하신 계좌로 {won(o?.totalAmount)} 전액을 보내요. 수수료는 없어요.
        </T>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
          <Button
            label="닫기"
            variant="secondary"
            onPress={() => setRefundSheet(false)}
            style={{ flex: 1 }}
          />
          <Button
            label="취소하고 환불 요청하기"
            loading={busy}
            onPress={() => {
              setRefundSheet(false);
              void act(() => orders.respondDeliveryWindow(orderId, "refund"), "농가에 환불 요청을 전달했어요.");
            }}
            style={{ flex: 2 }}
          />
        </View>
      </Sheet>
      {toast.node}
    </Screen>
  );
}

/** 입금을 알린 뒤·환불 송금 전에는 하단 바에 ‘농가에 물어보기’를 둔다(DEV-207) */
const askInBar = (o: Order) =>
  (o.status === "AWAITING_DEPOSIT" && !!o.depositReportedAt) ||
  (o.status === "REFUNDED" && !o.refundSettledAt);

function Bar({
  o,
  busy,
  onCancel,
  onRefund,
  onAsk,
  act,
}: {
  o: Order;
  busy: boolean;
  onCancel: () => void;
  onRefund: () => void;
  onAsk: () => void;
  act: (fn: () => Promise<Order>, success?: string) => Promise<void>;
}) {
  // 입금 대기·알리기 전: 할 일 하나만 주 버튼으로. 취소는 본문 끝(DEV-521, AC-09-15)
  if (reportInBar(o))
    return (
      <BottomBar>
        <Button
          label="입금을 마쳤어요"
          loading={busy}
          onPress={() =>
            act(() => orders.depositReported(o.orderId), "농가에 입금했다고 알렸어요")
          }
        />
      </BottomBar>
    );
  if (o.actions.includes("respondDeliveryWindow"))
    return (
      <BottomBar summary="고르기 전까지 주문은 그대로 있어요.">
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button
            label="예약 취소"
            variant="secondary"
            disabled={busy}
            onPress={onRefund}
            style={{ flex: 1 }}
          />
          <Button
            label="새 기간으로 받기"
            loading={busy}
            onPress={() =>
              act(() => orders.respondDeliveryWindow(o.orderId, "accept"))
            }
            style={{ flex: 2 }}
          />
        </View>
      </BottomBar>
    );
  if (askInBar(o))
    return (
      <BottomBar summary={bottomSummary(o, fmt) ?? ""}>
        <Button label="농가에 물어보기" variant="outline" onPress={onAsk} />
      </BottomBar>
    );
  if (canCancel(o))
    return (
      <BottomBar
        summary={
          bottomSummary(o, fmt) ??
          "출하 전에는 언제든 취소할 수 있어요. 농가가 입금액을 모두 돌려드려요."
        }
      >
        <Button
          label="예약 취소하기"
          variant="outline"
          disabled={busy}
          onPress={onCancel}
        />
      </BottomBar>
    );
  if (o.actions.includes("confirm"))
    return (
      <BottomBar
        summary="배송 완료 8일 뒤 자동으로 확정돼요"
      >
        <Button
          label="구매 확정"
          loading={busy}
          onPress={() => act(() => orders.confirm(o.orderId))}
        />
      </BottomBar>
    );
  // 버튼 없는 하단 바는 두지 않는다(DEV-293). 배송 중 안내는 본문 한 줄, 환불 완료는 본문 문장이 같은 말
  return null;
}

/** 배송 중: 택배사 · 송장 번호 · 복사 · 배송 조회(결정 33, D-02). 송장이 없으면 택배사만, 배송 조회는 숨김 */
function Tracking({ o, onCopied }: { o: Order; onCopied: () => void }) {
  const url = trackingUrl(o.carrier, o.trackingNumber);
  return (
    <Row k="택배">
      <View style={{ alignItems: "flex-end", flexShrink: 1 }}>
        <T variant="body" style={{ textAlign: "right" }}>
          {carrierLabel(o.carrier)}
          {o.trackingNumber ? (
            <T variant="body" masked>{` · ${o.trackingNumber}`}</T>
          ) : null}
        </T>
        {o.trackingNumber ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="송장 번호 복사"
              onPress={async () =>
                (await copyText(o.trackingNumber ?? "")) && onCopied()
              }
              style={{
                minHeight: 48,
                minWidth: 48,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <T variant="sub" weight="semibold">
                복사
              </T>
            </Pressable>
            {url ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`${carrierLabel(o.carrier)} 배송 조회, 새 창`}
                onPress={() => openExternal(url)}
                style={{
                  minHeight: 48,
                  minWidth: 48,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <T variant="sub" weight="semibold">
                  배송 조회
                </T>
                <Icon name="external" size={16} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </Row>
  );
}

function Row({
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
        paddingVertical: 12,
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
