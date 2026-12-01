// 환영 화면(/welcome, DEV-525). 로그인하지 않았으면 앱·웹을 새로 열 때 홈(/) 대신 보인다(PM 12/01: 처음뿐 아니라 매번).
// ‘먼저 둘러볼게요’는 이번 방문에만 기억한다: 웹은 그 탭의 sessionStorage(새로고침해도 유지, 새 탭·새 방문이면 다시 환영),
// 앱은 이 실행의 메모리(백그라운드에서 돌아오면 유지, 새로 켜면 다시 환영). 로그아웃하면 지운다.
// 모두 바로 읽으므로 로딩 화면이 필요 없다(DEV-481 결정 유지).
import { getToken, isMock, readStore } from "@farmclub/api";

import { WELCOME_BROWSED, WELCOME_TEST_SKIP, shouldShowWelcome } from "./welcomeRule";

let browsedThisRun = false;
/** sessionStorage 키(탭마다 따로라 앱 이름공간은 붙이지 않는다) */
const BROWSED_KEY = `farmclub-consumer:${WELCOME_BROWSED}`;

function tabStore(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

function browsed(): boolean {
  if (browsedThisRun) return true;
  try {
    return tabStore()?.getItem(BROWSED_KEY) === "1";
  } catch {
    return false;
  }
}

function testSkip(): boolean {
  return (__DEV__ || isMock) && readStore(WELCOME_TEST_SKIP) === "1";
}

export function needsWelcome(): boolean {
  return shouldShowWelcome(!!getToken(), browsed() || testSkip());
}

export function markBrowsed() {
  browsedThisRun = true;
  try {
    tabStore()?.setItem(BROWSED_KEY, "1");
  } catch {
    // 저장소를 못 쓰면 이번 실행 메모리만
  }
}

export function clearBrowsed() {
  browsedThisRun = false;
  try {
    tabStore()?.removeItem(BROWSED_KEY);
  } catch {
    // 없음
  }
}
