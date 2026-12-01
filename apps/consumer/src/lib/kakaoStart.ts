// 카카오로 시작하기(FEAT-01 I2, ADR 0003). 로그인 화면(SCR-05)과 환영 화면(/welcome, DEV-525)이 같이 쓴다.
// 돌아갈 화면·행동을 저장하고 카카오 인가 화면으로 나간다. 복귀는 /auth/kakao
import { auth, isMock, type KakaoConfig } from "@farmclub/api";
import type { useRouter } from "expo-router";

import { beginKakaoLogin, kakaoRedirectUri } from "./kakao";
import { openKakaoAuth } from "./kakaoAuth";
import type { Resume } from "./session";

/**
 * 'unsupported'면 이 브라우저에서는 카카오 로그인을 쓸 수 없다(아이디 로그인 안내).
 * Mock 로그인이 실패하면 throw한다.
 * stay: 관문 시트에서 바로 로그인할 때(DEV-531). Mock에서 로그인이 끝나도 화면을 옮기지 않는다 —
 * 보던 화면이 이어서 할 행동(resume)을 스스로 잇는다. 실서버 카카오는 복귀 화면(/auth/kakao)이 next로 보낸다.
 */
export async function startKakaoLogin({
  config,
  target,
  resume,
  refresh,
  router,
  stay = false,
}: {
  config: KakaoConfig;
  target: string;
  resume: Resume | null;
  refresh: () => Promise<void>;
  router: ReturnType<typeof useRouter>;
  stay?: boolean;
}): Promise<"started" | "unsupported"> {
  if (isMock) {
    // Mock: 리다이렉트 없이 바로 로그인(카카오 계정 u-kakao). 처음이면 가입 동의(DEV-132) → 온보딩
    const res = await auth.kakaoLogin("mock", kakaoRedirectUri(config));
    await refresh();
    if (!res.user || res.user.needsOnboarding)
      router.replace({ pathname: "/onboarding", params: { next: target } });
    else if (stay && resume) return "started";
    else if (resume && router.canGoBack()) router.back();
    else router.replace(target as never);
    return "started";
  }
  const url = beginKakaoLogin(config, target, resume);
  if (!url) return "unsupported";
  // 웹: 페이지째 카카오로 이동(돌아오지 않음). 앱: 인증 세션이 닫히면 받은 코드로 복귀 화면을 연다(DEV-33)
  const result = await openKakaoAuth(url);
  if (result) router.replace({ pathname: "/auth/kakao", params: result });
  return "started";
}
