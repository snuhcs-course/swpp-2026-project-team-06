// DEV-364 AC-FAN-1: 농가 소개의 '내 팬 카드' — 손님 번호, ★ 우리 팬, 이 농가 배지 4개, 받은 쪽지.
// 배지는 서버가 저장된 기록으로 매번 계산한다. 앱은 완료를 저장하거나 미리 채우지 않는다.
import { engagement, type FanBadge, type FanBadgeId, type FanNote } from "@farmclub/api";
import { Button, Icon, type IconName, Notice, Sheet, Skeleton, T, focusRing, tokens } from "@farmclub/ui";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useFocusedAsync } from "./useFocusedAsync";

const BADGE_ICON: Record<FanBadgeId, IconName> = {
  first_reservation: "box",
  early_bird: "sparkles",
  first_review: "starFill",
  regular: "heartFill",
};

export function FanCard({ farmId, farmName }: { farmId: string; farmName: string }) {
  const card = useFocusedAsync(() => engagement.fanCard(farmId), [farmId]);
  const [badge, setBadge] = useState<FanBadge | null>(null);
  const [notes, setNotes] = useState(false);
  const data = card.data;
  if (card.error)
    return (
      <Notice
        title="팬 카드를 불러오지 못했어요"
        tone="error"
        action={<Button label="팬 카드 다시 불러오기" variant="text" onPress={() => void card.reload()} />}
      />
    );
  if (!data) return card.loading ? <Skeleton width="100%" height={168} /> : null;
  // 팔로우한 적 없는 농가에는 카드를 그리지 않는다
  if (data.fanNumber === null) return null;
  return (
    <View testID="fan-card" style={styles.card}>
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="sub" muted>내 팬 카드</T>
          <T variant="heading">{data.fanNumber}번째 소중한 손님</T>
        </View>
        {data.topFan ? (
          <View style={styles.star} accessibilityLabel="우리 팬">
            <Icon name="starFill" size={12} color={tokens.color.accentPressed} />
            <T variant="sub" weight="semibold" color={tokens.color.accentPressed}>우리 팬</T>
          </View>
        ) : null}
      </View>
      <View style={styles.badges}>
        {data.badges.map((b) => (
          <Pressable
            key={b.id}
            testID={`fan-badge-${b.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${b.title}, ${b.earned ? "받음" : "아직"}, 얻는 방법 보기`}
            onPress={() => setBadge(b)}
            style={({ pressed, ...state }) => [styles.badge, pressed && { opacity: 0.7 }, (state as { focused?: boolean }).focused && focusRing]}
          >
            <View style={[styles.dot, b.earned ? styles.dotOn : styles.dotOff]}>
              <Icon name={BADGE_ICON[b.id]} size={22} color={b.earned ? tokens.color.onAccent : tokens.color.textMuted} />
            </View>
            <T variant="sub" muted={!b.earned} style={{ textAlign: "center" }}>{b.title}</T>
          </Pressable>
        ))}
      </View>
      {data.notes.length ? (
        <Pressable
          testID="fan-card-notes"
          accessibilityRole="button"
          onPress={() => setNotes(true)}
          style={({ pressed, ...state }) => [styles.notesRow, pressed && { opacity: 0.7 }, (state as { focused?: boolean }).focused && focusRing]}
        >
          <T weight="semibold">받은 쪽지 {data.notes.length}장</T>
          <Icon name="chevron" size={18} color={tokens.color.textMuted} />
        </Pressable>
      ) : null}
      <Sheet visible={badge !== null} title={badge?.title} onClose={() => setBadge(null)}>
        <T>{badge?.description}</T>
        <T variant="sub" muted>
          {badge?.earned ? "이미 받은 배지예요." : "아직 받지 않았어요."} 저장된 예약·구매 기록으로 정해지고, 취소·환불되면 다시 빠져요.
        </T>
        <Button label="알겠어요" onPress={() => setBadge(null)} />
      </Sheet>
      <Sheet visible={notes} title={`${farmName}에서 온 쪽지`} onClose={() => setNotes(false)}>
        <View style={{ gap: 12 }}>
          {data.notes.map((n: FanNote) => (
            <View key={n.orderId} style={styles.letter}>
              <T variant="sub" muted>{n.productName}</T>
              <T>{n.body}</T>
            </View>
          ))}
        </View>
        <Button label="닫기" variant="secondary" onPress={() => setNotes(false)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 16, borderRadius: tokens.radius.md, backgroundColor: tokens.color.surface },
  top: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  star: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: tokens.radius.full, backgroundColor: tokens.color.accentSoft },
  badges: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  badge: { flex: 1, alignItems: "center", gap: 6, minHeight: 48, borderRadius: tokens.radius.sm },
  dot: { width: 52, height: 52, borderRadius: tokens.radius.full, alignItems: "center", justifyContent: "center" },
  dotOn: { backgroundColor: tokens.color.accent },
  dotOff: { backgroundColor: tokens.color.background, borderWidth: 1.5, borderStyle: "dashed", borderColor: tokens.color.border },
  notesRow: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: tokens.color.border, paddingTop: 12 },
  letter: { padding: 16, gap: 6, borderRadius: tokens.radius.md, backgroundColor: tokens.color.accentSoft },
});
