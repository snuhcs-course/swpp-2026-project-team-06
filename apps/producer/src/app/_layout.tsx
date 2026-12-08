import { Stack } from "expo-router";
import { ReplayMask, startCrashReporting } from "@farmclub/analytics";
import { KeyboardRoot } from "@farmclub/ui";
import { StatusBar } from "expo-status-bar";

import { RootBoundary, StackScreenBoundary } from "../lib/ScreenBoundary";
import { SessionProvider } from "../lib/session";
import { TourProvider } from "../lib/Tour";

// DEV-497: 앱 오류·ANR 수집(Sentry)을 화면을 그리기 전에 켠다. 웹·DSN 없는 빌드에서는 아무것도 하지 않는다
startCrashReporting("producer");

// DEV-473 마지막 그물: 세션·탭 레이아웃처럼 화면 위의 층이 죽으면 앱 전체 대신 오류 안내를 그린다
export { RootBoundary as ErrorBoundary };

export default function Layout() {
  return (
    <SessionProvider>
      {/* 앱은 상태 표시줄 아이콘을 어둡게(흰 배경). Android 기본값은 밝은 아이콘이라 보이지 않았다(DEV-33). 웹에는 영향 없음 */}
      <StatusBar style="dark" />
      <TourProvider>
        {/* Android 앱: 키보드가 입력칸을 가리지 않게 화면을 키보드 위로 올린다(DEV-205). 웹은 그대로 */}
        <KeyboardRoot>
          {/* DEV-588: 앱 세션 리플레이에서 개인정보 화면(채팅·출하·계좌·가입 등)을 화면째 가린다. 웹은 감싸지 않는다 */}
          <ReplayMask app="producer">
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
      </TourProvider>
    </SessionProvider>
  );
}
