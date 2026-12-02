// SCR-30 농가 프로필·링크 (FEAT-02, 19) — design: p-scr-30
import { privateArea } from "@farmclub/analytics";
import { farms } from "@farmclub/api";
import {
  Button,
  HeaderBar,
  Icon,
  Photo,
  Screen,
  Scroll,
  Skeleton,
  T,
  tokens,
  useAsync,
} from "@farmclub/ui";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";

import { pickMedia, type Picked } from "../../../lib/pick";
import { useSession } from "../../../lib/session";
import { consumerFarmTarget } from "../../../lib/consumerFarmLink";
import { LoadError, PhotoShade, copyText, errMsg, openConsumerFarm } from "../../../lib/views";

function Row({
  label,
  value,
  onPress,
  last,
  error,
}: {
  label: string;
  value: string;
  onPress: () => void;
  last?: boolean;
  /** 비어 있어 등록이 필요한 값(오류색 글자만) */
  error?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} 고치기: ${value}`}
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: tokens.height.listRowProducer,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderBottomWidth: last ? 1 : 0,
        borderColor: tokens.color.border,
      }}
    >
      <T variant="sub" muted style={{ width: 72 }}>
        {label}
      </T>
      <T
        variant="body"
        numberOfLines={1}
        color={error ? tokens.color.error : undefined}
        style={{ flex: 1, minWidth: 0 }}
      >
        {value}
      </T>
      <Icon name="chevron" size={20} color={tokens.color.textMuted} />
    </Pressable>
  );
}

export default function Farm() {
  const router = useRouter();
  const { toast, failToast } = useSession();
  const { data, error, reload, setData } = useAsync(() => farms.mine(), []);
  const [photoError, setPhotoError] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  // 농가 공유 링크(MyFarm.shareUrl). 승인 농가만 서버가 준다. 소비자 앱 열기도 같은 조건(설정 화면과 같은 consumerFarmTarget)
  const link = data?.shareUrl ?? null;
  const consumerFarm = consumerFarmTarget(data);

  async function copy() {
    if (!link) return;
    const ok = await copyText(link);
    toast(ok ? "링크를 복사했어요" : "복사하지 못했어요", {
      tone: ok ? "success" : "error",
    });
  }
  async function share() {
    if (!link) return;
    const nav =
      typeof navigator !== "undefined"
        ? (navigator as Navigator & { share?: (d: ShareData) => Promise<void> })
        : null;
    if (nav?.share) {
      try {
        await nav.share({ title: data?.name, url: link });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        await copy();
      }
    } else await copy();
  }
  async function changePhoto() {
    setPhotoError(null);
    let x: Picked | undefined;
    try {
      [x] = await pickMedia({
        multiple: false,
        onPermissionDenied: () => setPhotoError("사진 접근 권한이 필요해요. 기기 설정에서 팜클럽 농가의 사진 접근을 허용해 주세요."),
      });
    } catch {
      setPhotoError("사진 선택기를 열지 못했어요. 다시 시도해 주세요.");
      return;
    }
    if (!x) return;
    if (!x.ok) return setPhotoError(x.reason);
    try {
      const r = await farms.updateMine({ photo: x.uri });
      setData(() => r);
      toast("사진을 바꿨어요");
    } catch (e) {
      if (
        !failToast(
          e,
          () =>
            void farms
              .updateMine({ photo: x.uri })
              .then((r) => setData(() => r))
              .catch(() => undefined),
        )
      )
        setPhotoError(errMsg(e));
    }
  }

  return (
    <Screen>
      <HeaderBar
        title="농가 프로필·공유 링크"
        onBack={() => router.navigate("/settings")}
      />
      <Scroll bottom={tokens.height.tabBarClearance}>
        {error && !data ? <LoadError error={error} onRetry={reload} /> : null}
        {!data && !error ? (
          <Skeleton
            width="90%"
            height={240}
            radius={16}
            style={{ margin: tokens.space.gutter }}
          />
        ) : null}
        {data ? (
          <>
            {link ? (
              <View
                style={{
                  paddingHorizontal: tokens.space.gutter,
                  paddingTop: tokens.space.md,
                  gap: 8,
                }}
              >
                <T variant="heading">농가 링크</T>
                <T variant="body">{link.replace(/^https?:\/\//, "")}</T>
                <View style={{ flexDirection: "row", gap: 20 }}>
                  <Button label="복사" variant="text" onPress={copy} />
                  <Button label="보내기" variant="text" onPress={share} />
                </View>
              </View>
            ) : null}
            <View
              style={{
                paddingHorizontal: tokens.space.gutter,
                paddingTop: tokens.space.md,
                gap: 12,
              }}
            >
              <T variant="heading">프로필</T>
              <View
                style={{
                  height: 180,
                  borderRadius: tokens.radius.md,
                  overflow: "hidden",
                  backgroundColor: tokens.color.surface,
                }}
              >
                <Photo
                  uri={data.photo}
                  productFallback={false}
                  width="100%"
                  height={180}
                  radius={0}
                  alt="대표 사진"
                />
                <PhotoShade height={140} />
                <View
                  style={{ position: "absolute", left: 16, bottom: 16, gap: 4 }}
                >
                  <T variant="heading" color="#FFFFFF">
                    {data.name}
                  </T>
                  <T variant="sub" color="#FFFFFF" style={{ opacity: 0.88 }}>
                    {data.region} · 팔로워 {data.followerCount}명
                  </T>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={changePhoto}
                  style={{
                    position: "absolute",
                    right: 12,
                    top: 12,
                    height: 40,
                    paddingHorizontal: 16,
                    borderRadius: 999,
                    backgroundColor: tokens.color.photoButton,
                    justifyContent: "center",
                  }}
                >
                  <T variant="sub" weight="semibold" color="#FFFFFF">
                    사진 바꾸기
                  </T>
                </Pressable>
              </View>
              {photoError ? (
                <T variant="sub" color={tokens.color.error}>
                  {photoError}
                </T>
              ) : null}
              <View>
                <Row
                  label="농가 이름"
                  value={data.name}
                  onPress={() => router.push("/farm/edit/name")}
                />
                <Row
                  label="지역"
                  value={data.region}
                  onPress={() => router.push("/farm/edit/region")}
                />
                <Row
                  label="소개"
                  value={data.intro || "소개를 적어 주세요"}
                  onPress={() => router.push("/farm/edit/intro")}
                />
                {/* 입금 계좌(DEV-68): 소비자가 예약할 때 이 계좌로 직접 입금한다. 세션 녹화에서 가린다(DEV-71).
                    계좌번호·예금주는 이 화면에 두지 않고 하위 화면 /farm/account에서만 보인다(DEV-316) */}
                <View {...privateArea}>
                  <Row
                    label="입금 계좌"
                    value={
                      data.accountNumber
                        ? `${data.bankName} 계좌를 등록했어요`
                        : "계좌를 등록해 주세요"
                    }
                    error={!data.accountNumber}
                    onPress={() => router.push("/farm/account")}
                    last
                  />
                </View>
              </View>
              {!data.accountNumber ? (
                <T variant="sub" color={tokens.color.error}>
                  입금 계좌가 있어야 판매 승인을 요청할 수 있어요
                </T>
              ) : null}
              <Button
                label="농가 상세 페이지 편집"
                variant="outline"
                onPress={() => router.push("/farm/detail")}
              />
              {/* 공유 링크가 없는 농가(승인 전, 테스트·심사용으로 숨긴 농가 DEV-472)는 소비자 앱에서 열리지 않아 버튼을 두지 않는다(DEV-477) */}
              {consumerFarm ? (
                <Button
                  label="소비자 앱에서 내 농가 보기"
                  variant="outline"
                  onPress={() => void openConsumerFarm(consumerFarm)}
                />
              ) : null}
            </View>
          </>
        ) : null}
      </Scroll>
    </Screen>
  );
}
