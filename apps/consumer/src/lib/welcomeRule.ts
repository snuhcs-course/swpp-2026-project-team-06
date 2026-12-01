// 환영 화면 규칙(DEV-525). 의존성 없는 순수 함수라 scripts/test-welcome.mjs가 바로 불러 시험한다.

/** 저장소 이름. 앱 이름공간이 붙는다(예: farmclub-consumer:welcome-seen) */
export const WELCOME_SEEN = "welcome-seen";

/** 로그인하지 않았고 이 기기에서 둘러보기·로그인을 한 적이 없으면 환영 화면을 보인다 */
export function shouldShowWelcome(hasToken: boolean, seen: string | null): boolean {
  return !hasToken && !seen;
}
