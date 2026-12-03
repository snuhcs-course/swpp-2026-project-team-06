// 농가 계좌·입금자명·기한(알린 뒤에는 알린 시각) 목록 (SCR-11·12·14, DEV-68, DEV-207). 기존 주문 상세·주문 완료와 같은 Row 목록 부품, 복사는 글자 버튼.
// 입금자명은 짧은 입금 코드(닉네임 앞 3글자 + 숫자, 예: 김민지76, DEV-342 · R-28). 은행 ‘받는 분 통장 표시’ 칸(대개 7자 안팎)에 들어간다. 없는 옛 주문은 주문 번호.
import type { Order } from "@farmclub/api";
import { Button, T, deadline, tokens, won } from "@farmclub/ui";
import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { canReportDeposit } from "./depositActions";
import { copyText } from "./views";

export function DepositCard({
  o,
  onCopy,
  onTransferCopyFeedback,
  style,
  hideAmount = false,
  hideHint = false,
}: {
  o: Order;
  onCopy: (text: string, what: string) => void;
  /** 송금 전 화면(SCR-11·14)에만 전달한다. 완료 화면에서는 복사 동작을 추가하지 않는다. */
  onTransferCopyFeedback?: (message: string, tone: "success" | "error") => void;
  style?: StyleProp<ViewStyle>;
  /** 위에 큰 금액(+ 복사)이 따로 있는 화면은 ‘입금액’ 줄을 뺀다(입금 안내 SCR-11, DEV-268 UX ④·DEV-356). 완료·주문 상세는 그대로 */
  hideAmount?: boolean;
  /** 아래 안내 한 줄을 뺀다. 입금 안내(SCR-11)는 같은 말을 입금자명 안내 상자(Notice)로 크게 보여 준다(DEV-356·DEV-342) */
  hideHint?: boolean;
}) {
  const a = o.depositAccount;
  const depositor = o.depositCode ?? o.orderNo;
  return (
    <View style={[{ paddingHorizontal: tokens.space.gutter }, style]}>
      {/* 계좌번호·입금자명의 개별 복사는 각각 원래 값 그대로 둔다. */}
      {hideAmount ? null : <Row k="입금액" v={won(o.totalAmount)} bold />}
      <Row k="계좌번호">
        <Value
          text={a ? `${a.bankName} ${a.accountNumber}` : "—"}
          bold
          masked
          onCopy={a ? () => onCopy(a.accountNumber, "계좌번호") : undefined}
        />
      </Row>
      <Row k="예금주" v={a ? `${a.accountHolder} (${o.farmName})` : "—"} masked />
      <Row k="입금자명">
        {/* 닉네임이 들어 있어 녹화에서 값을 가린다(N-05, DEV-342). 복사는 그대로 된다 */}
        <Value text={depositor} bold masked onCopy={() => onCopy(depositor, "입금자명")} />
      </Row>
      {/* 알린 뒤에는 기한 대신 알린 시각(DEV-207): 서버도 알린 주문은 기한으로 취소하지 않는다(AC-09-7) */}
      {o.depositReportedAt ? (
        <Row k="입금 알림" v={deadline(o.depositReportedAt)} last />
      ) : (
        <Row k="입금 기한" v={`${deadline(o.depositDueAt)}까지`} last />
      )}
      {onTransferCopyFeedback && canReportDeposit(o) && a?.bankName && a.accountNumber ? (
        <Button
          label="계좌·금액 함께 복사"
          variant="secondary"
          style={{ minHeight: tokens.height.buttonSecondary, marginTop: 12 }}
          onPress={async () => {
            const copied = await copyText(`${a.bankName} ${a.accountNumber} · ${won(o.totalAmount)}`, {
              requireConfirmedWrite: true,
            });
            if (copied) onTransferCopyFeedback("계좌와 금액을 함께 복사했어요.", "success");
            else onTransferCopyFeedback("복사할 수 없어요. 화면에서 값을 확인해 주세요.", "error");
          }}
        />
      ) : null}
      {hideHint ? null : (
        <T variant="caption" muted style={{ marginTop: 8 }}>
          은행 앱 ‘받는 분 통장 표시’에 입금자명을 그대로 적어 주세요
        </T>
      )}
    </View>
  );
}

function Value({
  text,
  bold,
  onCopy,
  masked,
}: {
  text: string;
  bold?: boolean;
  onCopy?: () => void;
  masked?: boolean;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}>
      <T variant="body" weight={bold ? "bold" : "regular"} style={{ flexShrink: 1, textAlign: "right" }} masked={masked}>
        {text}
      </T>
      {onCopy ? <Button label="복사" variant="text" onPress={onCopy} /> : null}
    </View>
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
        minHeight: tokens.height.row,
        paddingVertical: 8,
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
        <T variant="body" weight={bold ? "bold" : "regular"} style={{ flexShrink: 1, textAlign: "right" }} masked={masked}>
          {v}
        </T>
      )}
    </View>
  );
}
