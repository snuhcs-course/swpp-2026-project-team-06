// 환영 화면(/welcome, DEV-525). 로그인하지 않은 첫 방문자가 홈(/)을 열면 한 번 보인다.
// ‘먼저 둘러볼게요’를 고르거나 한 번 로그인하면 이 기기에 기억해 다시 띄우지 않는다. 로그아웃하면 기억과 관계없이 한 번 보인다(session.tsx).
// 토큰과 기억 모두 기기 저장소에서 바로 읽으므로 로딩 화면이 필요 없다(DEV-481 결정 유지).
import { getToken, readStore, writeStore } from "@farmclub/api";

import { WELCOME_SEEN, shouldShowWelcome } from "./welcomeRule";

export function needsWelcome(): boolean {
  return shouldShowWelcome(!!getToken(), readStore(WELCOME_SEEN));
}

export function markWelcomeSeen() {
  if (!readStore(WELCOME_SEEN)) writeStore(WELCOME_SEEN, "1");
}
