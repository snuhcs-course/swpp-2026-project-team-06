// DEV-364 AC-FAN-3: ★ 우리 팬 주문에 농부님의 쪽지 쓰기·고치기·지우기. 출하 처리 전(배송 대기)에만.
import { track } from "@farmclub/analytics";
import { orders, type ProducerOrder } from "@farmclub/api";
import { Button, Icon, Input, Sheet, T, focusRing, tokens } from "@farmclub/ui";
import { useEffect, useState } from "react";
import { Pressable } from "react-native";

const MAX = 200;

/** 카드 안: 쓰기 전 점선 버튼, 쓴 뒤 첫 줄과 '고치기', 출하 뒤 '쪽지 담김' */
export function FarmerNoteRow({ order, onWrite, disabled }: { order: ProducerOrder; onWrite: () => void; disabled?: boolean }) {
  if (!order.topFan && !order.farmerNote) return null;
  if (order.status !== "PREPARING")
    return order.farmerNote ? <T variant="caption" muted>✉ 쪽지 담김</T> : null;
  if (!order.topFan) return null;
  return (
    <Pressable
      testID={`farmer-note-${order.orderNo}`}
      accessibilityRole="button"
      accessibilityLabel={`${order.orderNo} 농부님의 쪽지 ${order.farmerNote ? "고치기" : "쓰기"}`}
      disabled={disabled}
      onPress={onWrite}
      style={({ pressed, ...state }) => [
        order.farmerNote
          ? { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: tokens.radius.sm, backgroundColor: tokens.color.accentSoft }
          : { minHeight: tokens.touchTarget.min, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: tokens.radius.sm, borderWidth: 1.5, borderStyle: "dashed", borderColor: tokens.color.accent },
        pressed && { opacity: 0.7 },
        (state as { focused?: boolean }).focused && focusRing,
      ] as never}
    >
      {order.farmerNote ? (
        <>
          <T variant="sub" numberOfLines={1} style={{ flex: 1 }}>“{order.farmerNote}”</T>
          <T variant="sub" weight="semibold">고치기</T>
        </>
      ) : (
        <>
          <Icon name="page" size={16} color={tokens.color.accentPressed} />
          <T variant="sub" weight="semibold" color={tokens.color.accentPressed}>농부님의 쪽지 쓰기</T>
        </>
      )}
    </Pressable>
  );
}

export function FarmerNoteSheet({
  order,
  onClose,
  onSaved,
}: {
  order: ProducerOrder | null;
  onClose: () => void;
  onSaved: (next: ProducerOrder) => void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setText(order?.farmerNote ?? "");
    setError(null);
  }, [order?.orderId]);
  const trimmed = text.trim();
  async function run(fn: () => Promise<ProducerOrder>, after: (next: ProducerOrder) => void) {
    setBusy(true);
    setError(null);
    try {
      const next = await fn();
      after(next);
      onSaved(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "쪽지를 저장하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }
  const name = order?.recipientName ?? "";
  return (
    <Sheet visible={!!order} title={`${name} 님께 쪽지`} onClose={() => { if (!busy) onClose(); }}>
      {order ? (
        <>
          <T variant="sub" muted>
            {order.fanNumber}번째 손님이에요. 박스가 도착하면 {name} 님만 열어 볼 수 있어요. 출하 처리 뒤에는 고칠 수 없어요.
          </T>
          <Input
            label="쪽지"
            value={text}
            onChangeText={(v) => { setText(v); setError(null); }}
            multiline
            maxLength={MAX}
            counter
            hint="전화번호·계좌번호는 쓰지 말아 주세요"
            error={error ?? undefined}
            editable={!busy}
          />
          <Button
            label="쪽지 저장"
            size="producer"
            loading={busy}
            disabled={!trimmed}
            onPress={() =>
              void run(
                () => orders.saveFarmerNote(order.orderId, trimmed),
                () => track("farmer_note_saved", { orderId: order.orderId, length: [...trimmed].length }),
              )
            }
          />
          {order.farmerNote ? (
            <Button
              label="쪽지 지우기"
              variant="text"
              disabled={busy}
              onPress={() =>
                void run(
                  () => orders.deleteFarmerNote(order.orderId),
                  () => track("farmer_note_deleted", { orderId: order.orderId }),
                )
              }
            />
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}
