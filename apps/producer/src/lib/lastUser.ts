// 마지막으로 확인한 내 정보(DEV-578). 다시 열 때 이 값으로 탭을 바로 그리고, `GET /api/auth/me`는 뒤에서 다시 확인한다.
// React·저장소 없이 테스트할 수 있게 저장소(read/write)와 '탭을 여는 사용자인가' 판단을 받는다(scripts/test-producer-last-user.mjs).
//
// 규칙
// - 토큰 옆에 같은 저장소(웹 localStorage, 앱 SecureStore)로 둔다. 토큰 지문(tokenTag)을 함께 두어 다른 토큰(계정 전환·
//   다른 브라우저 탭의 재로그인)에는 쓰지 않는다.
// - 승인된 농가이고 관문(비밀번호 변경·약관 동의)이 없는, 곧 탭(현황)을 여는 사용자만 둔다. 승인 전·반려·정지·관문 중인
//   사용자는 지우고 예전처럼 확인을 기다린다(낡은 값으로 다른 화면을 잠깐 보이지 않게).
// - 화면에 바로 필요 없는 연락처(email·phone)와 정지 사유는 두지 않는다. 확인 답이 오면 전체 값으로 바뀐다.
import type { User } from "@farmclub/api";

export type UserStore = {
  read: (name: string) => string | null;
  write: (name: string, value: string | null) => void;
};

/** 저장소 이름(앱 이름공간 아래, 예: `farmclub-producer:last-user`) */
export const LAST_USER_KEY = "last-user";

/** 다시 열 때 그리는 데 쓰는 칸만 남긴다 */
const KEPT = [
  "userId",
  "name",
  "role",
  "isTestAccount",
  "opsTester",
  "farmId",
  "farmStatus",
  "nickname",
  "needsOnboarding",
  "consentRequired",
  "originNoticeReadAt",
  "username",
  "mustChangePassword",
] as const satisfies readonly (keyof User)[];

/** 토큰 지문(FNV-1a 32비트 두 번). 토큰 자체를 두 번 저장하지 않고 같은 토큰인지만 본다 */
export function tokenTag(token: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ token.length;
  for (let i = 0; i < token.length; i++) {
    const c = token.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c ^ (i & 0xff), 0x01000193) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

function pick(user: User): User {
  const out: Record<string, unknown> = {};
  for (const k of KEPT) if (user[k] !== undefined) out[k] = user[k];
  return out as User;
}

/** 이 토큰으로 마지막에 확인한 사용자. 없거나, 다른 토큰이거나, 탭을 열지 않는 사용자면 null */
export function lastUserFor(
  store: UserStore,
  token: string | null,
  opensTabs: (u: User) => boolean,
): User | null {
  if (!token) return null;
  const raw = store.read(LAST_USER_KEY);
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as { t?: unknown; u?: User };
    if (saved.t !== tokenTag(token) || !saved.u || typeof saved.u.userId !== "string") return null;
    return opensTabs(saved.u) ? saved.u : null;
  } catch {
    return null;
  }
}

/** 확인한 사용자를 둔다. 탭을 열지 않는 사용자(승인 전·정지·관문)면 지운다 */
export function rememberUser(
  store: UserStore,
  token: string,
  user: User,
  opensTabs: (u: User) => boolean,
): void {
  if (!opensTabs(user)) return forgetUser(store);
  store.write(LAST_USER_KEY, JSON.stringify({ t: tokenTag(token), u: pick(user) }));
}

/** 로그아웃·401·확인 실패 때 지운다 */
export function forgetUser(store: UserStore): void {
  if (store.read(LAST_USER_KEY) !== null) store.write(LAST_USER_KEY, null);
}
