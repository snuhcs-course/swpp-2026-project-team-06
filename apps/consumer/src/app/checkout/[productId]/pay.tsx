// SCR-11 입금 안내 (FEAT-09 개정, DEV-68, R-01·R-02·R-28, policy 6장)
// 소비자는 농가 계좌로 직접 입금한다. 이 화면은 주문서에서 받은 입금 대기 주문을 보여 주기만 하고, 돈을 받지 않는다.
import { privateArea, track } from "@farmclub/analytics";
import { ApiError, orders } from "@farmclub/api";
import {
  BottomBar,
  Button,
  HeaderBar,
  Notice,
  Screen,
  Scroll,
  T,
  tokens,
  useAsync,
  eulReul,
  won,
} from "@farmclub/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { useToast } from "../../../lib/toast";
import { DepositCard } from "../../../lib/DepositCard";
import { depositorNameTitle } from "../../../lib/orderText";
import { LoadError, copyText } from "../../../lib/views";
import { useGoBack } from "../../../lib/nav";

export default function DepositGuide() {
  const { productId, orderId, optionId, quantity } = useLocalSearchParams<{
    productId: string;
    orderId: string;
    optionId?: string;
    quantity?: string;
  }>();
  const router = useRouter();
  // 새로고침·직접 열기면 그 주문 상세(DEV-224 c1, 주문은 이미 입금 대기)
  const back = useGoBack();
  const {
    data: o,
    error,
    reload,
    setData,
  } = useAsync(() => orders.get(orderId), [orderId]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  // 기한이 지나 취소된 주문은 주문서로 돌려보낸다(R-28)
  const expired = o?.status === "CANCELED";
  useEffect(() => {
    if (!expired) return;
    router.replace({
      pathname: "/checkout/[productId]",
      params: {
        productId,
        optionId: optionId ?? "",
        quantity: quantity ?? "1",
        changed: "1",
      },
    });
  }, [expired, router, productId, optionId, quantity]);
  if (expired) return null;

  // 완료 화면으로 갈 때 주문서·입금 안내를 스택에서 걷어 낸다. 남겨 두면 끝난 주문서가 뒤로·로그아웃 때 다시 나온다(DEV-222)
  function toDone(orderId: string) {
    if (router.canDismiss()) router.dismissAll();
    router.replace(`/orders/${orderId}/done`);
  }

  async function reported() {
    if (!o) return;
    setBusy(true);
    try {
      const next = o.actions.includes("reportDeposit")
        ? await orders.depositReported(o.orderId)
        : o;
      // 구매 퍼널 4단계: 입금했어요(DEV-71). 입금 확인(order_paid)은 생산자 확인 뒤 서버가 보낸다
      if (next !== o) track("deposit_reported", { orderId: o.orderId });
      setData(() => next);
      toDone(o.orderId);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) await reload();
      else toast.fail(e, () => void reported());
    } finally {
      setBusy(false);
    }
  }

  const copy = async (text: string, what: string) =>
    (await copyText(text)) && toast.show(`${eulReul(what)} 복사했어요`);

  return (
    <Screen>
      <HeaderBar title="입금 안내" onBack={back} />
      {error && !o ? (
        <LoadError error={error} onRetry={reload} />
      ) : (
        <Scroll bottom={170}>
          <View
            style={{
              paddingHorizontal: tokens.space.gutter,
              paddingTop: tokens.space.lg,
              gap: 4,
            }}
          >
            <T variant="sub" muted>
              입금할 금액
            </T>
            {/* 금액은 한 번 + 복사(DEV-268 UX ④, DEV-356). 은행 앱에 손으로 옮기지 않게 숫자만 복사한다 */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <T variant="title" style={{ flexShrink: 1 }}>
                {o ? won(o.totalAmount) : " "}
              </T>
              {o ? (
                <Button
                  label="복사"
                  variant="text"
                  accessibilityLabel="입금할 금액 복사"
                  onPress={() => void copy(String(o.totalAmount), "입금할 금액")}
                />
              ) : null}
            </View>
            <T variant="sub" muted>
              {o
                ? `${o.productName} ${o.optionLabel} × ${o.quantity} · ${o.farmName}`
                : ""}
            </T>
          </View>

          {o ? (
            <>
              <DepositCard
                o={o}
                onCopy={copy}
                onTransferCopyFeedback={toast.show}
                hideAmount
                hideHint
                style={{ marginTop: 12 }}
              />
              {/* ‘입금자명: 주문 번호’ 캡션을 행동 지시 두 문장으로(UX ④). 은행 앱 용어 ‘받는 분 통장 표시’를 그대로 쓴다.
                  입금자명은 짧은 입금 코드(DEV-342), 이 상자가 카드 아래 안내 한 줄을 대신한다 */}
              {/* 제목에 입금자명(닉네임 앞 3글자)이 들어 있어 세션 녹화에서 가린다(N-05) */}
              <View {...privateArea}>
                <Notice
                  title={depositorNameTitle(o.depositCode ?? o.orderNo)}
                  body="농가가 이 이름으로 입금을 찾아요. 이름이 다르면 확인이 늦어질 수 있어요."
                  style={{ marginHorizontal: tokens.space.gutter, marginTop: 16 }}
                />
              </View>

              <View
                style={{
                  paddingHorizontal: tokens.space.gutter,
                  paddingTop: tokens.space.xl,
                  gap: 4,
                }}
              >
                <T variant="heading">판매자</T>
                <T variant="body">
                  {o.sellerInfo?.farmName ?? o.farmName}
                  {o.sellerInfo?.ownerName
                    ? ` · 대표 ${o.sellerInfo.ownerName}`
                    : ""}
                </T>
                <T variant="sub" muted>
                  {[o.sellerInfo?.region, o.sellerInfo?.phone]
                    .filter(Boolean)
                    .join(" · ")}
                </T>
                <Notice
                  title="farmclub은 통신판매중개자예요"
                  bodyVariant="caption"
                  body={`거래 당사자가 아니에요.\n상품·배송·환불의 책임은 판매자인 ${o.sellerInfo?.farmName ?? o.farmName}에 있어요.`}
                  style={{ marginTop: 12 }}
                />
                {/* 구매안전서비스 고지(전자상거래법 13조② 10호): 권유 없이 사실만 한 줄 */}
                <T variant="caption" muted style={{ marginTop: 12 }}>
                  구매안전서비스(은행 에스크로이체)는 소비자가 원할 때 자기
                  은행에서 이용할 수 있어요. 가격은 같아요.
                </T>
              </View>
            </>
          ) : null}
        </Scroll>
      )}
      <BottomBar>
        <Button
          label="입금을 마쳤어요"
          disabled={!o}
          loading={busy}
          onPress={reported}
        />
        <Button
          label="나중에 입금할게요"
          variant="text"
          disabled={!o || busy}
          onPress={() => o && toDone(o.orderId)}
          style={{ alignSelf: "center" }}
        />
      </BottomBar>
      {toast.node}
    </Screen>
  );
}
