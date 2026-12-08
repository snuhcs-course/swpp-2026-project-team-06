// 화면 사용 기록(앱 세션 리플레이) 동의(DEV-588 생산자 앱, DEV-590 소비자 앱). 동의한 경우에만 녹화하고, 설정에서 언제든 철회한다.
// React·저장소 없이 테스트할 수 있게 저장소(read/write)를 받는다(scripts/test-replay-consent.mjs).
//
// 규칙
// - 답은 토큰과 같은 기기 저장소(웹 localStorage, 앱 SecureStore)에 회원 ID별로 둔다. 앱마다 이름공간이 달라(configureApi)
//   두 앱의 답은 서로 이어받지 않고, 같은 기기를 다른 계정이 써도 이어받지 않는다.
// - 미응답(저장값 없음·깨진 값)과 거절은 녹화하지 않는다. 로그아웃(둘러보기)도 녹화하지 않는다.
// - 시트를 답 없이 닫으면 미응답으로 두고 이번 실행에서는 다시 묻지 않는다(다음 실행에 다시 묻는다).

export type ReplayConsent = "granted" | "denied";

export type ConsentStore = {
  read: (name: string) => string | null;
  write: (name: string, value: string | null) => void;
};

/** 저장소 이름(앱 이름공간 아래, 예: `farmclub-producer:replay-consent.<userId>`). SecureStore 키에 맞게 `.`으로 잇는다 */
export const REPLAY_CONSENT_KEY = "replay-consent";

export function replayConsentKey(userId: string): string {
  return `${REPLAY_CONSENT_KEY}.${userId}`;
}

export function readReplayConsent(store: ConsentStore, userId: string | null | undefined): ReplayConsent | null {
  if (!userId) return null;
  const value = store.read(replayConsentKey(userId));
  return value === "granted" || value === "denied" ? value : null;
}

export function writeReplayConsent(store: ConsentStore, userId: string, consent: ReplayConsent): void {
  store.write(replayConsentKey(userId), consent);
}

/** 녹화를 켤지: 확인한 로그인 사용자가 동의했을 때만 */
export function replayOn(userId: string | null | undefined, consent: ReplayConsent | null): boolean {
  return !!userId && consent === "granted";
}

/** 동의를 물을지: 리플레이를 켤 수 있는 빌드에서, 로그인 사용자가 아직 답하지 않았고 이번 실행에 닫지 않았을 때 */
export function shouldAskReplayConsent(input: {
  available: boolean;
  userId: string | null | undefined;
  consent: ReplayConsent | null;
  dismissed: boolean;
}): boolean {
  return input.available && !!input.userId && input.consent === null && !input.dismissed;
}
