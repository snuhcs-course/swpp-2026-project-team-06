import {
  useFocusEffect,
  useGlobalSearchParams,
  useNavigationContainerRef,
  usePathname,
  useRouter,
  type Href,
} from "expo-router";
import { useCallback, useEffect } from "react";
import { BackHandler, Platform } from "react-native";

import { CommonActions } from "expo-router/react-navigation";

import {
  dropStalePushedScreens,
  handleHardwareBack,
  leaveTabSafely,
  parentOf,
  type NavRefLike,
} from "./backTargets";

type Router = ReturnType<typeof useRouter>;

// 내비게이션 컨테이너 ref. 루트 _layout이 useBackNavigationRef()로 한 번 넣는다(DEV-513). 없으면 탭 기록 정리 없이 replace만.
let navRef: NavRefLike | null = null;

/** 루트 _layout에서 한 번 부른다. 헤더·Android 뒤로가 다른 탭으로 fallback할 때 탭 기록을 정리하는 데 쓴다(DEV-513). */
export function useBackNavigationRef() {
  const ref = useNavigationContainerRef();
  navRef = ref as unknown as NavRefLike;
  // 농가·상품·소식 화면에 다시 들어오면 그 스택에 남은 앞 화면을 버린다. 안 버리면 홈 → 농가 A → 뒤로 → 농가 B → 뒤로가
  // 홈이 아니라 농가 A를 열었다(freshPushedStack)
  useEffect(() => {
    let prev: ReturnType<typeof dropStalePushedScreens> = null;
    const reset = (state: object) => CommonActions.reset(state as Parameters<typeof CommonActions.reset>[0]);
    return ref.addListener("state", () => {
      prev = dropStalePushedScreens(ref as unknown as NavRefLike, prev, reset);
    });
  }, [ref]);
}

// 다른 탭으로 fallback하기 전에 지금 탭을 탭 기록에서 뺀다. 안 빼면 replace(탭 사이는 JUMP_TO)가 떠난 탭을 기록에 남겨
// 목적지의 뒤로가 다시 이 화면으로 와 둘 사이를 돈다(상품 ↔ 농가, DEV-513). expo-router 내부 상태 모양이 다르면 아무것도 안 한다.
const leaveTab = (fallback: string) =>
  leaveTabSafely(navRef, fallback, (state) => CommonActions.reset(state as Parameters<typeof CommonActions.reset>[0]));

/** 헤더 뒤로(DEV-224): 앱 안 이전 화면이 있으면 그리로, 없으면 fallback을 바꿔 연다. 맨 `router.back()`은 쓰지 않는다. */
export function goBackOr(router: Router, fallback: string) {
  if (router.canGoBack()) return router.back();
  leaveTab(fallback);
  router.replace(fallback as Href);
}

/** 이 화면의 뒤로. fallback을 안 주면 ia.md 4장 부모 표(parentOf). */
export function useGoBack(fallback?: string) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  return useCallback(
    () => goBackOr(router, fallback ?? parentOf(pathname, params)),
    [router, fallback, pathname, params],
  );
}

/**
 * Android 하드웨어 뒤로(DEV-513): 이 화면이 보이는 동안 헤더 뒤로(goBackOr)와 같은 규칙. 앞 화면 기록이 없으면
 * 앱을 닫는 대신 fallback을 연다. fallback을 안 주면 useGoBack과 같은 ia.md 4장 부모 표(parentOf).
 * 열린 시트·메뉴(Modal)는 onRequestClose가, 키보드는 Android가 먼저 받는다. 웹·iOS는 아무것도 하지 않는다.
 */
export function useHardwareBack(fallback?: string) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const target = fallback ?? parentOf(pathname, params);
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () =>
        handleHardwareBack(router, target as Href, () => leaveTab(target)),
      );
      return () => sub.remove();
    }, [router, target]),
  );
}
