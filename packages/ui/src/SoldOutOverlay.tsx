// AC-07-3: 홈 '제철 상품' 카드와 농가 목록 줄의 사진 위 상태 표시.
// DEV-541(대표 12/02, 보드 soldout-on-home-b 표시 (가)): 품절·판매 완료는 진한 회색 막 + 가운데 흰 굵은 글자,
// 예약 시작 전은 막 없이 왼쪽 위 흰 알약. DEV-327의 흰 막 62%는 이것으로 바꿨다.
// 상품 상세·농가 판매 품목·소식 선반에는 쓰지 않는다. Photo(content.tsx)는 바꾸지 않고 바깥에서 감싼다.
import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { T } from "./Text";
import { tokens } from "./tokens";

/** #111111 60%. 보드 (가)는 55%였고 사진이 순백이면 흰 글자 대비 4.17:1이라, 60%로 올려 순백에서도 4.94:1(본문 기준 4.5:1 이상) */
const SCRIM = "rgba(17,17,17,0.6)";
/** 예약 시작 전 알약: 흰색 92% 위 #111111 */
const PILL_BG = "rgba(255,255,255,0.92)";

/** 사진 위에 얹는 상태. null이면 아무것도 얹지 않는다(판매 중) */
export type PhotoStatus = "soldOut" | "ended" | "notOpen" | null;

const SCRIM_LABEL = { soldOut: "품절", ended: "판매 완료" } as const;

/** 카드의 판매 상태에서 사진 위 표시를 고른다. 예약 가능이면 null */
export function photoStatus(availability: string | null | undefined, soldOut: boolean): PhotoStatus {
  if (availability === "ENDED") return "ended";
  if (availability === "NOT_OPEN") return "notOpen";
  return soldOut ? "soldOut" : null;
}

/** 막 위 글자 크기: 홈 카드(사진 173) 20, 농가 목록(104) 16 */
export const soldOutFontSize = (height: number) =>
  Math.max(16, Math.min(20, Math.round(height * 0.116)));

/** 사진(children)을 감싸고 status에 맞는 표시를 얹는다. 막은 같은 모서리 반경으로 사진을 덮는다.
 *  style(바깥 여백 등)은 감싼 View가 받는다. status가 null이어도 같은 View라 배치가 같다. */
export function SoldOutOverlay({
  status,
  height,
  radius = tokens.radius.md,
  style,
  children,
}: {
  status: PhotoStatus;
  /** 감싼 사진의 높이(글자 크기 계산) */
  height: number;
  /** 감싼 사진의 모서리 반경(Photo 기본값과 같음) */
  radius?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const size = soldOutFontSize(height);
  return (
    // 가로 줄(농가 목록)에서 줄 높이로 늘어나지 않게 사진 크기에 맞춘다
    <View style={[{ alignSelf: "flex-start" }, style]}>
      {children}
      {status === "soldOut" || status === "ended" ? (
        <View
          testID={status === "ended" ? "ended-overlay" : "sold-out-overlay"}
          accessibilityLabel={SCRIM_LABEL[status]}
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            borderRadius: radius,
            backgroundColor: SCRIM,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <T
            weight="bold"
            color="#FFFFFF"
            accessibilityRole="text"
            style={{ fontSize: size, lineHeight: Math.round(size * 1.3) }}
          >
            {SCRIM_LABEL[status]}
          </T>
        </View>
      ) : null}
      {status === "notOpen" ? (
        <View
          testID="not-open-badge"
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 8,
            left: 8,
            paddingHorizontal: 10,
            paddingVertical: 3,
            borderRadius: tokens.radius.full,
            backgroundColor: PILL_BG,
          }}
        >
          <T
            weight="bold"
            color={tokens.color.text}
            style={{ fontSize: 13, lineHeight: 18 }}
          >
            예약 시작 전
          </T>
        </View>
      ) : null}
    </View>
  );
}
