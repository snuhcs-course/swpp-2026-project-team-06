// composer 나가기 감시(beforeRemove)가 이동을 붙잡을지(DEV-589). React 없이 테스트한다(scripts/test-producer-form-draft.mjs).
// 로그인이 끝나면(401·로그아웃으로 토큰이 없음) 관문이 로그인 화면으로 바꾸는 이동이 탭째 composer를 지운다.
// 그때 붙잡으면 토큰 없이 임시 저장을 시도하다 실패해 로그인 화면으로 못 가고 composer에 갇히므로 놓아준다.
export function holdLeave(s: { allowed: boolean; signedIn: boolean; dirty: boolean; busy: boolean; guard: boolean }): boolean {
  return !s.allowed && s.signedIn && (s.dirty || s.busy || s.guard);
}
