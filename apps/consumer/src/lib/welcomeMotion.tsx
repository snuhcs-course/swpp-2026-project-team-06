// 환영 화면 움직임(DEV-529). 화면 파일은 모양만 두고 움직임은 여기 모은다.
// - 사진: 수확 사진 3장이 7초마다 천천히 바뀌고, 사진이 아주 조금(4%) 천천히 확대·축소된다
// - 차례로 나타나기: 로고 → 제목 → 부제 → 카드 → 버튼이 아래에서 살짝 떠오르며 나타난다
// PM 12/01: 움직임이 많으면 산만하다. 카드는 움직이지 않는다
// 기기의 ‘동작 줄이기’가 켜져 있으면 움직이지 않고 처음부터 다 보인다(접근성).
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  type ImageSourcePropType,
  type StyleProp,
  View,
  type ViewStyle,
} from "react-native";

// 웹은 네이티브 드라이버가 없다
const NATIVE = Platform.OS !== "web";

/** 기기·브라우저의 ‘동작 줄이기’ 설정 */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => alive && setReduce(!!v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v: boolean) => setReduce(!!v));
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return reduce;
}

/** 아래에서 살짝 떠오르며 나타난다. delay(ms)로 차례를 정한다 */
export function Rise({
  delay,
  reduce,
  style,
  children,
}: {
  delay: number;
  reduce: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) {
      v.setValue(1);
      return;
    }
    const a = Animated.timing(v, {
      toValue: 1,
      duration: 620,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE,
    });
    a.start();
    return () => a.stop();
  }, [v, delay, reduce]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** 배경 사진: 여러 장이 천천히 바뀌고(교차), 전체가 아주 천천히 확대·축소된다 */
export function PhotoBackdrop({
  photos,
  height,
  reduce,
  intervalMs = 7000,
}: {
  photos: ImageSourcePropType[];
  height: number;
  reduce: boolean;
  intervalMs?: number;
}) {
  const [index, setIndex] = useState(0);
  const fades = useRef(photos.map((_, i) => new Animated.Value(i === 0 ? 1 : 0))).current;
  const zoom = useRef(new Animated.Value(0)).current;

  // 사진 바꾸기
  useEffect(() => {
    if (reduce || photos.length < 2) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % photos.length), intervalMs);
    return () => clearInterval(t);
  }, [reduce, photos.length, intervalMs]);
  useEffect(() => {
    const a = Animated.parallel(
      fades.map((v, i) =>
        Animated.timing(v, {
          toValue: i === index ? 1 : 0,
          duration: 1800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: NATIVE,
        }),
      ),
    );
    a.start();
    return () => a.stop();
  }, [index, fades]);

  // 아주 조금 천천히 확대·축소(1.0 ↔ 1.04)
  useEffect(() => {
    if (reduce) {
      zoom.setValue(0);
      return;
    }
    const ease = Easing.inOut(Easing.quad);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(zoom, { toValue: 1, duration: 12000, easing: ease, useNativeDriver: NATIVE }),
        Animated.timing(zoom, { toValue: 0, duration: 12000, easing: ease, useNativeDriver: NATIVE }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, zoom]);

  // 바깥 틀은 크기가 고정이고 안쪽 사진만 확대한다. 틀째 확대하면 사진 아래 끝이 그라데이션 밖으로 나와 줄이 보인다
  return (
    <View
      pointerEvents="none"
      aria-hidden
      style={{ position: "absolute", top: 0, left: 0, width: "100%", height, overflow: "hidden" }}
    >
      <Animated.View
        style={{
          width: "100%",
          height,
          transform: [{ scale: zoom.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }],
        }}
      >
        {photos.map((source, i) => (
          <Animated.Image
            key={i}
            source={source}
            resizeMode="cover"
            accessible={false}
            aria-hidden
            // 웹 Image는 width가 없으면 원본 폭으로 그려 넓은 화면 오른쪽이 빈다(DEV-525)
            style={{ position: "absolute", top: 0, left: 0, width: "100%", height, opacity: fades[i] }}
          />
        ))}
      </Animated.View>
    </View>
  );
}
