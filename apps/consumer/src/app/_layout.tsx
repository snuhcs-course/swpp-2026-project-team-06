import { Stack } from "expo-router";
import { ReplayMask, startCrashReporting } from "@farmclub/analytics";
import { KeyboardRoot } from "@farmclub/ui";
import { StatusBar } from "expo-status-bar";

import { RootBoundary, StackScreenBoundary } from "../lib/ScreenBoundary";
import { useBackNavigationRef } from "../lib/nav";
import { SessionProvider } from "../lib/session";

// DEV-497: 앱 오류·ANR 수집(Sentry)을 화면을 그리기 전에 켠다. 웹·DSN 없는 빌드에서는 아무것도 하지 않는다
startCrashReporting("consumer");

// DEV-473 마지막 그물: 세션·탭 레이아웃처럼 화면 위의 층이 죽으면 앱 전체 대신 오류 안내를 그린다
export { RootBoundary as ErrorBoundary };

export default function Layout() {
  // 헤더·Android 뒤로가 다른 탭으로 갈 때 탭 기록을 정리하도록 내비게이션 ref를 넘긴다(DEV-513)
  useBackNavigationRef();
  return (
    <SessionProvider>
      {/* 앱은 상태 표시줄 아이콘을 어둡게(흰 배경). Android 기본값은 밝은 아이콘이라 보이지 않았다(DEV-33). 웹에는 영향 없음 */}
      <StatusBar style="dark" />
      {/* Android 앱: 키보드가 입력칸을 가리지 않게 화면을 키보드 위로 올린다(DEV-205). 웹은 그대로 */}
      <KeyboardRoot>
        {/* DEV-590: 앱 세션 리플레이에서 개인정보 화면 전체를 가린다(@farmclub/analytics isReplayMaskedPath). 웹은 그대로 */}
        <ReplayMask app="consumer">
          <Stack
            // DEV-473: 탭 밖 화면(주문서·출하 등)이 죽으면 그 화면만 오류 안내로 바꾼다
            unstable_screenErrorBoundary={StackScreenBoundary}
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: "#FFFFFF" },
            }}
          />
        </ReplayMask>
      </KeyboardRoot>
    </SessionProvider>
  );
}
