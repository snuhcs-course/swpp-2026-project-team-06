import {
  useFocusEffect,
  useGlobalSearchParams,
  useNavigation,
  usePathname,
  useRouter,
  type Href,
} from "expo-router";
import { useCallback } from "react";
import { BackHandler, Platform } from "react-native";

import { CommonActions } from "expo-router/react-navigation";

import { handleHardwareBack, parentOf, withoutCurrentTab } from "./backTargets";

type Router = ReturnType<typeof useRouter>;

/** 헤더 뒤로(DEV-224): 앱 안 이전 화면이 있으면 그리로, 없으면 fallback을 바꿔 연다. 맨 `router.back()`은 쓰지 않는다. */
export const goBackOr = (router: Router, fallback: string) =>
  router.canGoBack() ? router.back() : router.replace(fallback as Href);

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
 * Android 하드웨어 뒤로(DEV-513): 이 화면이 보이는 동안 헤더 뒤로와 같은 규칙. 앞 화면 기록이 없으면
 * 앱을 닫는 대신 fallback을 연다. fallback을 안 주면 useGoBack과 같은 ia.md 4장 부모 표(parentOf).
 * 열린 시트·메뉴(Modal)는 onRequestClose가, 키보드는 Android가 먼저 받는다. 웹·iOS는 아무것도 하지 않는다.
 */
export function useHardwareBack(fallback?: string) {
  const router = useRouter();
  const navigation = useNavigation();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const target = fallback ?? parentOf(pathname, params);
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return;
      // 다른 탭으로 갈 때는 지금 탭을 탭 기록에서 먼저 뺀다(목적지의 뒤로가 이 화면으로 되돌아와 둘 사이를 돌지 않게)
      const leaveTab = () => {
        let nav: TabNav | undefined = navigation as unknown as TabNav;
        while (nav && nav.getState()?.type !== "tab") nav = nav.getParent();
        const state = nav?.getState();
        const next = state && withoutCurrentTab(state, target);
        if (nav && state && next) nav.dispatch({ ...CommonActions.reset(next), target: state.key });
      };
      const sub = BackHandler.addEventListener("hardwareBackPress", () =>
        handleHardwareBack(router, target as Href, leaveTab),
      );
      return () => sub.remove();
    }, [router, navigation, target]),
  );
}

type TabNav = {
  getState(): ({ type?: string; key: string } & Parameters<typeof withoutCurrentTab>[0]) | undefined;
  getParent(): TabNav | undefined;
  dispatch(action: object): void;
};
