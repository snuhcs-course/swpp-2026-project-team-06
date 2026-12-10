// SCR-17 내 정보 (FEAT-06, 08, 10) — design: scr-17
import { replayAvailable, useReplayConsent } from "@farmclub/analytics";
import { auth, farms, isMock, resetDemoData } from "@farmclub/api";
import {
  Button,
  EmptyState,
  LargeTitle,
  LegalFooter,
  ListRow,
  Notice,
  ReplayConsentRow,
  Screen,
  Scroll,
  Section,
  Sheet,
  T,
  WithdrawSheet,
  tokens,
  useAsync,
} from "@farmclub/ui";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";

import { takeFlash } from "../../../lib/flash";
import { accountLabel, addressSummary, meHeading } from "../../../lib/meSummary";
import { useSession } from "../../../lib/session";
import { useToast } from "../../../lib/toast";
import { Avatar, openExternal } from "../../../lib/views";

declare const process: { env: { EXPO_PUBLIC_PRODUCER_URL?: string } };
const PRODUCER_URL =
  process.env.EXPO_PUBLIC_PRODUCER_URL ||
  "https://farm.farmclub.kr";

export default function Me() {
  const router = useRouter();
  const { user, logout } = useSession();
  const replay = useReplayConsent(user?.userId);
  const following = useAsync(
    () =>
      user
        ? farms.following()
        : Promise.resolve({ items: [], nextCursor: null }),
    [user?.userId],
  );
  const addresses = useAsync(
    () => (user ? auth.addresses() : Promise.resolve([])),
    [user?.userId],
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [producerSheet, setProducerSheet] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  // 다른 화면에서 팔로우·배송지·주문이 바뀌었을 수 있어 돌아올 때마다 다시 읽는다
  const toast = useToast(tokens.height.tabBarClearance);
  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      // 내 정보 고치기에서 저장하고 돌아오면 '저장했어요'
      const m = takeFlash();
      if (m) toast.show(m);
      void following.reload();
      void addresses.reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.userId]),
  );

  if (!user)
    return (
      <Screen>
        <LargeTitle title="내 정보" />
        <EmptyState
          icon="user"
          title="로그인이 필요해요"
          action={
            <Button
              label="로그인"
              onPress={() =>
                router.push({ pathname: "/login", params: { next: "/me" } })
              }
              style={{ marginTop: 12, alignSelf: "center" }}
            />
          }
        />
      </Screen>
    );

  // DEV-316: 첫 화면에는 닉네임만. 실명·휴대폰·이메일·주소는 하위 화면에서만 보인다
  const heading = meHeading(user);
  return (
    <Screen>
      <Scroll bottom={tokens.height.tabBarClearance} footer={<LegalFooter onOpen={(path) => router.push(path)} />}>
        <LargeTitle title="내 정보" />
        <View
          style={{
            paddingHorizontal: tokens.space.gutter,
            paddingTop: 8,
            flexDirection: "row",
            alignItems: "baseline",
            gap: 8,
          }}
        >
          <T variant="heading" masked>
            {heading}
          </T>
          <T variant="sub" muted>
            {accountLabel(user)} ·{" "}
            {user.role === "CONSUMER" ? "소비자" : "생산자"}
          </T>
        </View>
        {user.needsOnboarding ? (
          <View style={{ paddingHorizontal: tokens.space.gutter, paddingTop: 16 }}>
            <Notice title="가입을 마쳐 주세요" />
            <Button
              label="가입 마치기"
              variant="outline"
              onPress={() =>
                router.push({ pathname: "/onboarding", params: { next: "/me" } })
              }
              style={{ marginTop: 12 }}
            />
          </View>
        ) : null}

        <Section title="농가와 함께하기">
          <ListRow label="나의 도전과제" sub="첫 팔로우부터 첫 구매 후기까지" onPress={() => router.push("/me/achievements")} last />
        </Section>

        <Section title="팔로우한 농가">
          {following.data && following.data.items.length === 0 ? (
            <EmptyState
              title="팔로우한 농가가 없어요"
              action={
                <Button
                  label="농가 둘러보기"
                  variant="text"
                  onPress={() => router.push("/farms")}
                  style={{ alignSelf: "center" }}
                />
              }
            />
          ) : (
            <View>
              {following.data?.items.map((f, i, arr) => (
                <Pressable
                  key={f.farmId}
                  accessibilityRole="link"
                  onPress={() => router.push(`/farms/${f.farmId}`)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    minHeight: tokens.height.rowTwoLine,
                    borderTopWidth: 1,
                    borderTopColor: tokens.color.border,
                    borderBottomWidth: i === arr.length - 1 ? 1 : 0,
                    borderBottomColor: tokens.color.border,
                  }}
                >
                  <Avatar uri={f.photo} name={f.name} />
                  <View>
                    <T variant="body" weight="semibold">
                      {f.name}
                    </T>
                    <T variant="sub" muted>
                      {f.region}
                    </T>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </Section>

        <Section title="설정">
          <View>
            {!user.isTestAccount && !user.needsOnboarding ? (
              <ListRow
                label="내 정보 고치기"
                sub="닉네임·이름·휴대폰 번호"
                onPress={() => router.push("/me/profile")}
              />
            ) : null}
            {/* 아이디·비밀번호 계정만(DEV-363). 카카오·테스트 계정은 비밀번호가 없다 */}
            {user.username ? (
              <ListRow
                label="비밀번호 변경"
                sub={`아이디 ${user.username}`}
                onPress={() => router.push("/password")}
              />
            ) : null}
            <ListRow
              label="배송지 관리"
              sub={addressSummary(addresses.data?.length ?? 0)}
              onPress={() => router.push("/me/addresses")}
            />
            <ListRow
              label="농가로 시작하기"
              sub="생산자 앱에서 따로 가입해요"
              onPress={() => setProducerSheet(true)}
            />
            {/* 화면 사용 기록(앱 세션 리플레이) 켜기·끄기(DEV-590). 앱·PostHog 키가 있는 빌드만 */}
            {replayAvailable("consumer") ? (
              <ReplayConsentRow consent={replay.consent} onAnswer={replay.save} />
            ) : null}
            <ListRow
              label="로그아웃"
              chevron={false}
              onPress={() => logout()}
            />
            {/* 회원 탈퇴(DEV-94). 테스트 계정은 서버가 막으므로 보이지 않는다 */}
            {user.isTestAccount ? null : (
              <ListRow
                label="회원 탈퇴"
                chevron={false}
                onPress={() => setWithdrawing(true)}
                last={!isMock}
              />
            )}
            {/* 데모 초기화는 Mock에서만, 다른 설정과 같은 왼쪽 목록 행(DEV-293) */}
            {isMock ? (
              <ListRow
                label="데모 데이터 초기화"
                chevron={false}
                onPress={() => setConfirmReset(true)}
                last
              />
            ) : null}
          </View>
        </Section>
      </Scroll>
      <Sheet visible={confirmReset} onClose={() => setConfirmReset(false)}>
        <T variant="heading">데모 데이터를 처음으로 돌릴까요?</T>
        <T variant="body">
          양쪽 앱의 주문·팔로우·소식·채팅이 모두 지워지고 로그아웃돼요.
        </T>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
          <Button
            label="닫기"
            variant="secondary"
            onPress={() => setConfirmReset(false)}
            style={{ flex: 1 }}
          />
          <Button
            label="초기화"
            onPress={() => {
              setConfirmReset(false);
              void resetDemoData()
                .then(() => logout())
                .catch(() => setConfirmReset(true));
            }}
            style={{ flex: 2 }}
          />
        </View>
      </Sheet>
      <WithdrawSheet
        visible={withdrawing}
        role="CONSUMER"
        onClose={() => setWithdrawing(false)}
        onWithdraw={async () => {
          await auth.withdraw();
          setWithdrawing(false);
          logout();
        }}
      />
      {/* 농가로 시작하기 → 생산자 앱 안내(AC-01-7, ADR 0010) — design: s-17-producer */}
      <Sheet visible={producerSheet} onClose={() => setProducerSheet(false)}>
        <T variant="heading">생산자 앱은 따로 가입해요</T>
        <T variant="body">
          생산자 앱에서 가입하면 생산자 계정이 따로 만들어져요.
        </T>
        <Button
          label="생산자 앱에서 가입하기"
          onPress={() => {
            setProducerSheet(false);
            openExternal(`${PRODUCER_URL.replace(/\/+$/, "")}/login`);
          }}
          style={{ marginTop: 8 }}
        />
        <Button
          label="닫기"
          variant="text"
          onPress={() => setProducerSheet(false)}
          style={{ alignSelf: "center" }}
        />
      </Sheet>
      {toast.node}
    </Screen>
  );
}
