// 생산자 앱 로그아웃(DEV-589). 기기에 둔 입력 초안을 모두 지우고 토큰을 지운다.
// 탈퇴도 끝에 이것을 부른다. 로그인 만료(401)는 client가 토큰만 지워 초안이 남는다(다시 로그인하면 되살림).
import { auth } from "@farmclub/api";
import { draftStore } from "./draftStore";

export function logOut(): void {
  draftStore.clear();
  auth.logout();
}
