// DEV-364 AC-FAN-3: 주문 상세의 농부님의 쪽지. 배송 중에는 있다는 것만(SEALED), 배송 완료 뒤 열어 본다(OPEN).
import { track } from "@farmclub/analytics";
import type { Order } from "@farmclub/api";
import { Button, Icon, Sheet, T, focusRing, tokens } from "@farmclub/ui";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

export function FarmerNote({ order, onReply }: { order: Order; onReply: () => void }) {
  const [open, setOpen] = useState(false);
  const note = order.farmerNote;
  if (!note) return null;
  if (note.state === "SEALED")
    return (
      <View testID="farmer-note-sealed" style={styles.teaser} accessible accessibilityLabel="이번 박스엔 농부님의 마음이 담겨 있어요. 도착하면 열어 볼 수 있어요.">
        <View style={styles.envelope}><Icon name="page" size={22} color={tokens.color.accent} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <T weight="semibold">이번 박스엔 농부님의 마음이 담겨 있어요</T>
          <T variant="sub" muted>도착하면 열어 볼 수 있어요</T>
        </View>
      </View>
    );
  return (
    <>
      <Pressable
        testID="farmer-note-open"
        accessibilityRole="button"
        accessibilityLabel="농부님의 쪽지가 도착했어요, 쪽지 열기"
        onPress={() => {
          setOpen(true);
          track("farmer_note_opened", { orderId: order.orderId, farmId: order.farmId });
        }}
        style={({ pressed, ...state }) => [styles.teaser, pressed && { opacity: 0.75 }, (state as { focused?: boolean }).focused && focusRing]}
      >
        <View style={styles.envelope}><Icon name="page" size={22} color={tokens.color.accent} /></View>
        <T weight="semibold" style={{ flex: 1 }}>농부님의 쪽지가 도착했어요</T>
        <T weight="semibold" color={tokens.color.accent}>쪽지 열기</T>
      </Pressable>
      <Sheet visible={open} title={`${order.farmName}에서 온 쪽지`} onClose={() => setOpen(false)}>
        <View testID="farmer-note-body" style={styles.letter}>
          <T>{note.body}</T>
          <T variant="sub" muted style={{ textAlign: "right" }}>{order.farmName}</T>
        </View>
        <Button label="농가에 답장하기" variant="secondary" onPress={() => { setOpen(false); onReply(); }} />
        <Button label="닫기" variant="text" onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  teaser: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8, padding: 16, minHeight: 72, borderRadius: tokens.radius.md, backgroundColor: tokens.color.accentSoft },
  envelope: { width: 44, height: 44, borderRadius: tokens.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: tokens.color.background },
  letter: { padding: 20, gap: 12, borderRadius: tokens.radius.md, backgroundColor: tokens.color.accentSoft },
});
