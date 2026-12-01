// 환영 화면(DEV-525, 시안 B 승인 12/01) — 로그인하지 않은 첫 방문자와 로그아웃 직후. 탭 밖 화면이라 하단 탭이 없다.
// 디자인: docs/design/proposals/dev-525-welcome-screen.html. 농가·상품 링크는 이 화면을 거치지 않는다(홈 /에서만 보냄)
// DEV-527: 로그인·가입 입구이기도 하다. `/login`이 `next`·`from`을 들고 여기로 보낸다(진입 모드: 닫기, 이어 갈 일 한 줄, 로그인하면 next로)
import { auth, getToken } from "@farmclub/api";
import { BrandLogo, IconButton, Screen, T, safe, tokens, useAsync, withTimeout } from "@farmclub/ui";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Image, Pressable, ScrollView, View, useWindowDimensions } from "react-native";

import { startKakaoLogin } from "../lib/kakaoStart";
import { useSession } from "../lib/session";
import { markBrowsed } from "../lib/welcome";
import { Float, PhotoBackdrop, Rise, useReduceMotion } from "../lib/welcomeMotion";

const ORANGE = tokens.color.accent;
const CREAM = "#FFF4E8"; // 앱 아이콘 바탕(브랜드 README DEV-358). 주황 위 로고·카드 바탕
const CARD_TEXT = "#5A2A0A";
const WHITE_SOFT = "rgba(255,255,255,0.92)";

// DEV-529: 사람(농부) → 귤 → 과수원 순서로 천천히 바뀐다
const PHOTOS = [
  require("../../assets/welcome/farmer.webp"),
  require("../../assets/welcome/harvest-hand.webp"),
  require("../../assets/welcome/orchard-crate.webp"),
];
const CARDS = [
  { icon: require("../../assets/welcome/farm.webp"), label: "농부님의\n팬이 되고" },
  { icon: require("../../assets/welcome/updates.webp"), label: "수확 소식을\n함께 기다리고" },
  { icon: require("../../assets/welcome/packing.webp"), label: "제철 귤을\n미리 예약해요" },
];

export default function Welcome() {
  const router = useRouter();
  const { next, from } = useLocalSearchParams<{ next?: string; from?: string }>();
  // 진입 모드: 로그인이 필요한 곳에서 왔다(`/login` → 여기). 첫 화면 모드는 next가 없다
  const entry = !!next;
  // 앱 안 경로만(`//다른-사이트`는 막는다)
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const { refresh, resume: pending, clearResume } = useSession();
  // 이어서 할 행동은 관문 시트에서 온 진입(from)만 쓴다(로그인 화면과 같은 규칙, DEV-222 결정 25)
  const resume = from ? pending : null;
  useEffect(() => {
    if (!from) clearResume();
  }, [from, clearResume]);
  const { height } = useWindowDimensions();
  const kakao = useAsync(() => withTimeout(auth.kakaoConfig()), []);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // 움직임(DEV-529). ‘동작 줄이기’가 켜져 있으면 멈춘 채 다 보인다
  const reduce = useReduceMotion();

  // 로그인한 채 열면 홈으로. 연 순간에 한 번만 본다: 이 화면에서 카카오로 로그인하면 토큰이 먼저 생기는데,
  // 그때 다시 그리며 홈으로 보내면 로그인 흐름의 이동(처음 가입이면 온보딩)과 겹친다
  const [loggedInAtOpen] = useState(() => !!getToken());
  // 둘러보기 뒤 뒤로로 다시 왔는데 그 사이 로그인했으면 가던 곳으로(처음 열 때는 위 판단, 이 화면에서 시작한 로그인은 포커스가 바뀌지 않아 겹치지 않는다)
  useFocusEffect(
    useCallback(() => {
      if (!loggedInAtOpen && getToken()) router.replace(target as never);
    }, [loggedInAtOpen, router, target]),
  );
  if (loggedInAtOpen) return <Redirect href={target as never} />;

  // 사진은 화면 위 약 70%, 아래로 갈수록 강조색으로 녹는다(보드 시안 B)
  const photoHeight = Math.round(Math.max(height, 640) * 0.72);

  async function kakaoStart() {
    if (busy) return;
    const config = kakao.data;
    // 카카오가 꺼졌거나 설정을 못 읽었으면 아이디·비밀번호 화면(개발은 테스트 계정)으로
    if (!config?.enabled) {
      openIdLogin();
      return;
    }
    setFailed(null);
    setBusy(true);
    try {
      const started = await startKakaoLogin({ config, target, resume, refresh, router });
      if (started === "unsupported")
        setFailed("이 브라우저에서는 카카오 로그인을 쓸 수 없어요. 아이디로 로그인해 주세요.");
    } catch {
      setFailed("카카오 로그인에 실패했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  // 아이디·비밀번호 화면. 이 화면을 바꿔 끼워(replace) 로그인 뒤 뒤로가 환영으로 돌아오지 않게 한다.
  // 그 화면을 닫으면 진입 모드는 원래 화면, 첫 화면 모드는 홈(→ 다시 환영)으로 간다
  function openIdLogin() {
    router.replace({
      pathname: "/login",
      params: { next: target, id: "1", ...(from ? { from } : {}) },
    });
  }

  // 진입 모드 닫기: 원래 화면으로, 행동은 실행하지 않는다
  function close() {
    clearResume();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  // 첫 화면 모드: 홈을 위에 쌓아(push) 뒤로가 환영으로 온다(DEV-527). 진입 모드에서는 닫기와 같다
  function browse() {
    markBrowsed();
    if (entry) close();
    else router.push("/");
  }

  return (
    <Screen fullBleed style={{ backgroundColor: ORANGE }}>
      <StatusBar style="light" />
      <ScrollView
        testID="welcome-screen"
        bounces={false}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: safe("bottom", 24) }}
      >
        <PhotoBackdrop photos={PHOTOS} height={photoHeight} reduce={reduce} />
        <LinearGradient
          pointerEvents="none"
          colors={["rgba(201,79,12,0)", "rgba(201,79,12,0.55)", ORANGE]}
          locations={[0.3, 0.62, 0.92]}
          style={{ position: "absolute", top: 0, left: 0, right: 0, height: photoHeight }}
        />

        <View
          style={{
            paddingTop: safe("top", 12),
            paddingHorizontal: 20,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          <Rise
            delay={0}
            reduce={reduce}
            style={{
              alignSelf: "flex-start",
              backgroundColor: CREAM,
              borderRadius: 16,
              paddingHorizontal: 10,
              paddingTop: 6,
              paddingBottom: 4,
            }}
          >
            <BrandLogo variant="full" width={92} />
          </Rise>
          {entry ? <IconButton icon="close" label="닫기" onPhoto onPress={close} /> : null}
        </View>

        {/* 사진이 보이는 빈 자리. 작은 화면에서는 줄어든다 */}
        <View style={{ flexGrow: 1, minHeight: 96 }} />

        <View style={{ paddingHorizontal: 24, gap: 10, paddingBottom: 20 }}>
          <Rise delay={140} reduce={reduce}>
            <T
              variant="title"
              accessibilityRole="header"
              color="#FFFFFF"
              style={{
                fontSize: 32,
                lineHeight: 40,
                letterSpacing: -0.8,
                fontWeight: tokens.fontWeight.bold,
                textShadowColor: "rgba(80,25,0,0.35)",
                textShadowOffset: { width: 0, height: 2 },
                textShadowRadius: 12,
              }}
            >
              {"누가 키웠는지 아는\n제주 감귤"}
            </T>
          </Rise>
          <Rise delay={280} reduce={reduce}>
            <T variant="body" color={WHITE_SOFT}>
              {"좋아하는 농부의 팬이 되어,\n수확 전에 미리 예약하고 제철에 받아요"}
            </T>
          </Rise>
        </View>

        <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 20, paddingBottom: 18 }}>
          {CARDS.map((c, i) => (
            <Rise
              key={c.label}
              delay={420 + i * 110}
              reduce={reduce}
              style={{
                flex: 1,
                minWidth: 0,
                backgroundColor: CREAM,
                borderRadius: 18,
                paddingVertical: 10,
                paddingHorizontal: 4,
                alignItems: "center",
                gap: 4,
                shadowColor: "#5A1E00",
                shadowOpacity: 0.22,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 6 },
                elevation: 3,
              }}
            >
              <Float offset={i * 450} reduce={reduce}>
                <Image source={c.icon} accessible={false} aria-hidden style={{ width: 48, height: 48 }} />
              </Float>
              <T variant="sub" weight="bold" color={CARD_TEXT} center>
                {c.label}
              </T>
            </Rise>
          ))}
        </View>

        <Rise delay={780} reduce={reduce} style={{ paddingHorizontal: 20, gap: 10 }}>
          {entry ? (
            <T variant="body" weight="semibold" color="#FFFFFF" center>
              {from === "reserve" ? "로그인하고 예약을 이어 가요" : "로그인하면 보던 화면으로 돌아와요"}
            </T>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="카카오로 시작하기"
            disabled={busy}
            onPress={() => void kakaoStart()}
            style={({ pressed }) => ({
              minHeight: tokens.height.button,
              borderRadius: 12,
              backgroundColor: pressed ? "#F2D900" : "#FEE500",
              alignItems: "center",
              justifyContent: "center",
              opacity: busy ? 0.6 : 1,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            })}
          >
            <T variant="body" weight="semibold" color="#191919">
              카카오로 시작하기
            </T>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="먼저 둘러볼게요"
            onPress={browse}
            style={({ pressed }) => ({
              minHeight: tokens.height.button,
              borderRadius: 12,
              borderWidth: 1.5,
              borderColor: "rgba(255,255,255,0.85)",
              backgroundColor: pressed ? "rgba(255,255,255,0.12)" : "transparent",
              alignItems: "center",
              justifyContent: "center",
              transform: [{ scale: pressed ? 0.97 : 1 }],
            })}
          >
            <T variant="body" weight="semibold" color="#FFFFFF">
              먼저 둘러볼게요
            </T>
          </Pressable>
          {failed ? (
            <T variant="sub" color="#FFFFFF" center>
              {failed}
            </T>
          ) : null}
          <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", flexWrap: "wrap" }}>
            <Pressable
              accessibilityRole="link"
              onPress={openIdLogin}
              style={{ minHeight: 48, justifyContent: "center" }}
            >
              <T variant="caption" weight="semibold" color={WHITE_SOFT} style={{ textDecorationLine: "underline" }}>
                아이디로 로그인
              </T>
            </Pressable>
            <T variant="caption" color={WHITE_SOFT}>
              {" · 약관 동의는 처음 가입할 때 한 번만 받아요"}
            </T>
          </View>
        </Rise>
      </ScrollView>
    </Screen>
  );
}
