// DEV-364 AC-FAN-1 배지 그림(12/01 Zahra 승인 A안 '귤 캐릭터 스탬프', docs/design/proposals/dev-364-badge-art.html).
// 받은 배지는 크림 스탬프 + 점선 테두리, 아직이면 흑백 그림 + 점선 원. 장식이라 화면 읽기에서는 숨기고 이름은 버튼이 읽는다.
import type { FanBadgeId } from "@farmclub/api";
import { tokens } from "@farmclub/ui";
import { View } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";

const ORANGE = "#F28C28";
const ORANGE_LIGHT = "#F7A33A";
const LEAF = "#4C8C3A";
const WOOD = "#C98A4B";
const WOOD_DARK = "#8A5A2B";
const INK = "#3A2410";
const GREY = "#B4B2AC";

const STAMP: Record<FanBadgeId, { bg: string; ring: string }> = {
  first_reservation: { bg: "#FFF1DE", ring: "#F0A040" },
  early_bird: { bg: "#FFF7D6", ring: "#F0C040" },
  first_review: { bg: "#FFF1DE", ring: "#F0A040" },
  regular: { bg: "#FFEDE6", ring: "#F08A6A" },
};

function Art({ id, c }: { id: FanBadgeId; c: (color: string) => string }) {
  switch (id) {
    case "first_reservation": // 귤 바구니
      return (
        <G>
          <Path d="M17 31 h26 l-3 14 a3 3 0 0 1 -3 2 h-14 a3 3 0 0 1 -3 -2 z" fill={c(WOOD)} />
          <Path d="M19 36 h22 M20 41 h20" stroke={c(WOOD_DARK)} strokeWidth={1.6} strokeLinecap="round" />
          <Path d="M24 31 v15 M30 31 v16 M36 31 v15" stroke={c(WOOD_DARK)} strokeWidth={1.2} opacity={0.6} />
          <Circle cx={23} cy={27} r={6} fill={c(ORANGE)} />
          <Circle cx={37} cy={27} r={6} fill={c(ORANGE)} />
          <Circle cx={30} cy={24} r={6.5} fill={c(ORANGE_LIGHT)} />
          <Path d="M30 17.5 q3 -4 7 -3 q-2 4 -7 3z" fill={c(LEAF)} />
          <Path d="M15 31 h30" stroke={c(WOOD_DARK)} strokeWidth={2.5} strokeLinecap="round" />
        </G>
      );
    case "early_bird": // 아침 해와 웃는 귤
      return (
        <G>
          <Circle cx={44} cy={17} r={5} fill={c("#FFD23F")} />
          <Path d="M44 8v2M51 17h2M49 11l1.5-1.5M37 11l-1.5-1.5" stroke={c("#FFD23F")} strokeWidth={1.6} strokeLinecap="round" />
          <Circle cx={29} cy={34} r={12} fill={c(ORANGE)} />
          <Circle cx={25} cy={32} r={1.6} fill={INK} />
          <Circle cx={32} cy={32} r={1.6} fill={INK} />
          <Path d="M27 36 q1.5 1.5 3 0" stroke={INK} strokeWidth={1.3} fill="none" strokeLinecap="round" />
          <Path d="M29 22 q4 -6 9 -4 q-3 5 -9 4z" fill={c(LEAF)} />
        </G>
      );
    case "first_review": // 쪽지와 연필
      return (
        <G>
          <Rect x={16} y={14} width={26} height={32} rx={4} fill="#FFFDF7" stroke={c(WOOD)} strokeWidth={2} />
          <Path d="M21 23h16M21 29h16M21 35h10" stroke={c(WOOD)} strokeWidth={2} strokeLinecap="round" />
          <Path d="M36 46 l10 -10" stroke={c(ORANGE)} strokeWidth={4.5} strokeLinecap="round" />
          <Path d="M36 46 l-2 2" stroke={c(INK)} strokeWidth={2} strokeLinecap="round" />
        </G>
      );
    case "regular": // 귤 하트
      return (
        <G>
          <Path d="M30 46 C14 36 12 24 20 19 c5 -3 10 0 10 5 c0 -5 5 -8 10 -5 c8 5 6 17 -10 27z" fill={c(ORANGE)} />
          <Path d="M30 21 q3 -6 8 -5" stroke={c(LEAF)} strokeWidth={3} fill="none" strokeLinecap="round" />
          <Circle cx={23} cy={26} r={2.2} fill="#FFFFFF" opacity={0.5} />
        </G>
      );
  }
}

export function FanBadgeArt({ id, earned, size = 60 }: { id: FanBadgeId; earned: boolean; size?: number }) {
  const stamp = STAMP[id];
  // 아직이면 모든 색을 회색으로(웹·네이티브 공통으로 filter 없이)
  const c = (color: string) => (earned ? color : GREY);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: tokens.radius.full,
        overflow: "hidden",
        opacity: earned ? 1 : 0.55,
      }}
    >
      <Svg width={size} height={size} viewBox="0 0 60 60">
        <Circle cx={30} cy={30} r={29} fill={earned ? stamp.bg : tokens.color.background} />
        <Circle
          cx={30}
          cy={30}
          r={earned ? 26 : 28}
          fill="none"
          stroke={earned ? stamp.ring : "#C9C7C1"}
          strokeWidth={2}
          strokeDasharray={earned ? "3 3" : "4 4"}
        />
        <Art id={id} c={c} />
      </Svg>
    </View>
  );
}
