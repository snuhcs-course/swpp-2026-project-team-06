// 환영 화면 규칙(DEV-525). 의존성 없는 순수 함수라 scripts/test-welcome.mjs가 바로 불러 시험한다.

/** 이번 방문에 ‘먼저 둘러볼게요’를 골랐다는 표시(웹 sessionStorage = 그 탭, 앱 = 그 실행). 앱 이름공간이 붙는다 */
export const WELCOME_BROWSED = "welcome-browsed";
/** e2e 전용: 개발 빌드·Mock에서만 읽는다. playwright.config가 기존 스펙이 홈에서 시작하도록 넣는다. release 앱은 읽지 않는다 */
export const WELCOME_TEST_SKIP = "test-skip-welcome";

/**
 * 로그인하지 않았으면 앱·웹을 새로 열 때마다 환영 화면을 보인다(PM 12/01).
 * 이번 방문에 이미 둘러보기를 골랐으면 보이지 않는다(새로고침으로 다시 튕기지 않게).
 */
export function shouldShowWelcome(hasToken: boolean, browsedThisVisit: boolean): boolean {
  return !hasToken && !browsedThisVisit;
}
