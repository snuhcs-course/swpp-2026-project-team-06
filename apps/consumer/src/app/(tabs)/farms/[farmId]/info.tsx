import { farms } from "@farmclub/api";
import {
  Button,
  Sheet,
  HeaderBar,
  Icon,
  Photo,
  Screen,
  Scroll,
  T,
  focusRing,
  safe,
  tokens,
  FollowButton,
} from "@farmclub/ui";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useEffect, useState } from "react";
import { useSession } from "../../../../lib/session";
import { LoadError, copyText } from "../../../../lib/views";
import { useToast } from "../../../../lib/toast";
import { goBackOr } from "../../../../lib/nav";
import { useFocusedAsync } from "../../../../lib/useFocusedAsync";
import { useFollowWelcome } from "../../../../lib/FollowWelcome";
import { FarmReportForm, FarmTemperature } from "../../../../lib/FarmTemperature";
import { useEngagementSession } from "../../../../lib/engagementSession";
import { FanCard } from "../../../../lib/FanCard";
import { ClosedProducts, ReservableProducts, splitProducts } from "../../../../lib/FarmProfileProducts";
export default function FarmInfo() {
  const { farmId } = useLocalSearchParams<{ farmId: string }>();
  const router = useRouter();
  const { user, requireLogin, resume, clearResume } = useSession();
  const farm = useFocusedAsync(() => farms.get(farmId), [farmId, user?.userId]);
  const [confirm, setConfirm] = useState(false);
  const [report, setReport] = useState(false);
  const [followError, setFollowError] = useState("");
  const welcome = useFollowWelcome(farmId);
  const session = useEngagementSession();
  const here = `/farms/${farmId}/info`;
  const start = () => router.push(`/chats/${farmId}?start=1&from=info`);
  const chat = () => (farm.data?.isFollowing ? start() : setConfirm(true));
  useEffect(() => { setReport(false); setFollowError(""); setConfirm(false); }, [session.key, farmId]);
  useEffect(() => {
    if (
      user &&
      farm.data &&
      !farm.loading &&
      resume?.next === here &&
      resume.action === "chat"
    ) {
      clearResume();
      chat();
    }
  }, [user?.userId, farm.data, farm.loading, resume]);
  useEffect(() => {
    if (session.valid() && user && farm.data && !farm.loading && resume?.next === here && resume.action === "follow") {
      clearResume();
      if (!farm.data.isFollowing) void follow();
    }
  }, [user?.userId, farm.data, farm.loading, resume]);
  useEffect(() => {
    if (session.valid() && user && resume?.next === here && resume.action === "report") {
      clearResume();
      setReport(true);
    }
  }, [user?.userId, resume]);
  async function follow() {
    if (!farm.data) return;
    setFollowError("");
    try {
      const result = await welcome.change(farm.data, !farm.data.isFollowing);
      if (result) farm.setData((p) => p ? { ...p, isFollowing: result.following, followerCount: result.followerCount } : p);
    } catch (e) {
      setFollowError(e instanceof Error ? e.message : "팔로우를 변경하지 못했어요.");
    }
  }
  const toast = useToast();
  const share = async () =>
    toast.show(
      (await copyText(farm.data!.shareUrl)) ? "링크를 복사했어요" : farm.data!.shareUrl,
    );
  const back = () => goBackOr(router, `/farms/${farmId}`);
  const products = farm.data ? splitProducts(farm.data.products) : { open: [], closed: [] };
  const openProduct = (productId: string) => router.push(`/products/${productId}` as Href);
  const hasStory = !!farm.data?.detailContent?.blocks.length;
  // DEV-534 시안 A(12/02 승인): 사진 머리 → 숫자 띠 → 버튼 줄 → 농가 소개 → 예약 가능 상품 → 팬 카드 → 지금은 예약할 수 없어요 → 작은 링크
  return (
    <Screen fullBleed={!!farm.data}>
      {farm.data ? null : <HeaderBar title="농가 정보" onBack={back} />}
      <Scroll bottom={tokens.height.tabBarClearance}>
        {farm.error ? (
          <LoadError error={farm.error} onRetry={farm.reload} />
        ) : null}
        {farm.data ? (
          <View style={{ gap: 24 }}>
            <View>
              <View testID="farm-hero" style={[styles.hero, !farm.data.photo && styles.heroEmpty]}>
                {farm.data.photo ? (
                  <Photo viewable resizeMode="contain" uri={farm.data.photo} width="100%" height={HERO} alt={`${farm.data.name} 사진`} kind="farm" style={StyleSheet.absoluteFill} />
                ) : null}
                {farm.data.photo ? <View pointerEvents="none" style={styles.shade} /> : null}
                <View pointerEvents="box-none" style={[styles.heroBar, { paddingTop: safe("top", 8) }]}>
                  <HeroButton icon="back" label="뒤로" onPress={back} light={!!farm.data.photo} />
                  <HeroButton icon="share" label="농가 링크 공유" onPress={() => void share()} light={!!farm.data.photo} />
                </View>
                <View pointerEvents="none" style={styles.heroId}>
                  <T variant="title" weight="bold" accessibilityRole="header" color={farm.data.photo ? "#FFFFFF" : tokens.color.text}>{farm.data.name}</T>
                  <T variant="sub" color={farm.data.photo ? "#FFFFFF" : tokens.color.textMuted}>{farm.data.region}</T>
                </View>
              </View>
              <View style={styles.stats}>
                <FarmTemperature key={`${farmId}:${session.key}:${farm.data.isFollowing}`} farmId={farmId} compact />
                <Stat value={`${farm.data.followerCount.toLocaleString("ko-KR")}명`} label="팬" />
                <Stat value={`${products.open.length}개`} label="예약 중" />
              </View>
            </View>
            <View style={[styles.pad, { gap: 8 }]}>
              {followError ? <T color={tokens.color.error}>{followError}</T> : null}
              <View style={{ flexDirection: "row", gap: 8 }}>
                <FollowButton following={farm.data.isFollowing} loading={welcome.busy} onPress={() => requireLogin("follow", here, () => void follow())} style={styles.rowButton} />
                <Button label="1:1 채팅" variant={farm.data.isFollowing ? "primary" : "secondary"} onPress={() => requireLogin("chat", here, chat)} style={{ flex: 1 }} />
                <Button label="소식방" variant="secondary" onPress={() => router.replace(`/farms/${farmId}`)} style={{ paddingHorizontal: 14 }} />
              </View>
            </View>
            <View style={[styles.pad, { gap: 12 }]}>
              <T variant="heading" weight="bold" accessibilityRole="header">농가 소개</T>
              <View testID="farm-intro" style={styles.intro}>
                <T>{farm.data.intro}</T>
                {hasStory ? (
                  <Pressable
                    testID="farm-story-link"
                    accessibilityRole="link"
                    accessibilityLabel="우리 밭 이야기 더 보기"
                    onPress={() => router.push(`/farms/${farmId}/story` as Href)}
                    style={({ pressed, ...state }) => [styles.storyRow, pressed && { opacity: 0.7 }, (state as { focused?: boolean }).focused && focusRing]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <T weight="semibold">우리 밭 이야기</T>
                      <T variant="caption" muted>농부님이 직접 쓴 글</T>
                    </View>
                    <T weight="semibold" color={tokens.color.accent}>더 보기 ›</T>
                  </Pressable>
                ) : null}
              </View>
            </View>
            <ReservableProducts products={products.open} onOpen={(p) => openProduct(p.productId)} />
            {/* DEV-364 AC-FAN-1: 로그인한 소비자에게만. 팔로우 변경·계정 전환 때 다시 읽는다 */}
            {user ? (
              <View style={styles.pad}>
                <FanCard key={`fan:${farmId}:${session.key}:${farm.data.isFollowing}`} farmId={farmId} farmName={farm.data.name} />
              </View>
            ) : null}
            <ClosedProducts products={products.closed} onOpen={(p) => openProduct(p.productId)} />
            <View style={[styles.pad, styles.links]}>
              <SmallLink label="소식방으로" onPress={() => router.replace(`/farms/${farmId}`)} />
              <SmallLink label="농가 링크 공유" onPress={() => void share()} />
              <SmallLink label="농가 신고" onPress={() => requireLogin("report", here, () => setReport(true))} />
            </View>
          </View>
        ) : null}
      </Scroll>
      <Sheet visible={confirm} onClose={() => setConfirm(false)}>
        <T variant="heading">팔로우하고 대화를 시작해요</T>
        <T>농가를 팔로우하면 소식과 함께 1:1로 이야기할 수 있어요.</T>
        <Button
          label="시작하기"
          onPress={() => {
            setConfirm(false);
            start();
          }}
        />
        <Button
          label="닫기"
          variant="secondary"
          onPress={() => setConfirm(false)}
        />
      </Sheet>
      <FarmReportForm key={`${farmId}:${session.key}`} farmId={farmId} visible={report} onClose={() => setReport(false)} />
      {welcome.node}
      {toast.node}
    </Screen>
  );
}

const HERO = 250;

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View accessible accessibilityLabel={`${label} ${value}`} style={styles.stat}>
      <T variant="heading" weight="bold">{value}</T>
      <T variant="caption" muted>{label}</T>
    </View>
  );
}

/** 맨 아래 작은 글씨 링크(공유·신고·소식방, 승인 시안 A). 누르는 영역은 48 */
function SmallLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed, ...state }) => [{ minHeight: 48, justifyContent: "center", paddingHorizontal: 8, opacity: pressed ? 0.6 : 1 }, (state as { focused?: boolean }).focused && focusRing]}
    >
      <T variant="sub" muted>{label}</T>
    </Pressable>
  );
}

function HeroButton({ icon, label, onPress, light }: { icon: "back" | "share"; label: string; onPress: () => void; light: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed, ...state }) => [styles.heroButton, light && styles.heroButtonLight, pressed && { opacity: 0.7 }, (state as { focused?: boolean }).focused && focusRing]}
    >
      <Icon name={icon} size={22} color={light ? "#FFFFFF" : tokens.color.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: tokens.space.gutter },
  hero: { height: HERO, justifyContent: "space-between", overflow: "hidden" },
  heroEmpty: { backgroundColor: tokens.color.accentSoft },
  shade: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0,0,0,0.34)" },
  heroBar: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 8 },
  heroButton: { width: 48, height: 48, borderRadius: tokens.radius.full, alignItems: "center", justifyContent: "center" },
  heroButtonLight: { backgroundColor: "rgba(0,0,0,0.25)" },
  heroId: { paddingHorizontal: 20, paddingBottom: 40, gap: 2 },
  stats: {
    flexDirection: "row",
    marginHorizontal: tokens.space.gutter,
    marginTop: -24,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.color.background,
    shadowColor: "#000000",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  stat: { flex: 1, minHeight: 64, alignItems: "center", justifyContent: "center", gap: 2, borderLeftWidth: 1, borderLeftColor: tokens.color.border },
  rowButton: { flex: 1, minHeight: 48, borderRadius: tokens.radius.md },
  intro: { padding: 16, gap: 12, borderRadius: tokens.radius.md, backgroundColor: tokens.color.surface },
  storyRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingTop: 12, borderTopWidth: 1, borderTopColor: tokens.color.border },
  links: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginLeft: -8 },
});
