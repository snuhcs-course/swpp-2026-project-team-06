// 화면 사용 기록 동의의 저장값을 화면들이 함께 읽는다(DEV-588, DEV-590에서 두 앱 공용으로 옮김).
// 세션(녹화 켜고 끄기)·설정 줄·동의 시트가 쓴다. 규칙은 replayConsent.ts, 시트 모양은 @farmclub/ui ReplayConsentSheet.
import { readStore, writeStore } from "@farmclub/api";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";

import { replayAvailable } from "./client";
import type { AppName } from "./privacy";
import {
  readReplayConsent,
  shouldAskReplayConsent,
  writeReplayConsent,
  type ConsentStore,
  type ReplayConsent,
} from "./replayConsent";

const store: ConsentStore = { read: readStore, write: writeStore };

// 저장값이 바뀌면 세션(녹화 켜고 끄기)·설정 줄·시트가 함께 다시 읽는다
const listeners = new Set<() => void>();
let version = 0;
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const getVersion = () => version;

/** 이 회원의 답(없으면 null)과 저장 함수 */
export function useReplayConsent(userId: string | null | undefined) {
  const v = useSyncExternalStore(subscribe, getVersion, getVersion);
  // v가 바뀌면(저장) 다시 읽는다
  const consent = useMemo(() => readReplayConsent(store, userId), [userId, v]);
  const save = useCallback(
    (next: ReplayConsent) => {
      if (!userId) return;
      writeReplayConsent(store, userId, next);
      version++;
      listeners.forEach((l) => l());
    },
    [userId],
  );
  return { consent, save };
}

/** 이번 실행에서 답 없이 닫았는가(다음 실행에 다시 묻는다). 한 앱에 한 번만 묻는다 */
let dismissedThisLaunch = false;

/**
 * 로그인 뒤 탭 화면에 처음 들어올 때 한 번 묻는 시트의 상태. `userId`가 없으면(로그아웃·관문 중·다른 화면 위) 묻지 않는다.
 * 리플레이를 켤 수 없는 빌드(웹, PostHog 키 없음)에서는 언제나 닫혀 있다.
 */
export function useReplayConsentPrompt(app: AppName, userId: string | null | undefined) {
  const { consent, save } = useReplayConsent(userId);
  const [dismissed, setDismissed] = useState(dismissedThisLaunch);
  const visible = shouldAskReplayConsent({
    available: replayAvailable(app),
    userId,
    consent,
    dismissed,
  });
  const dismiss = useCallback(() => {
    dismissedThisLaunch = true;
    setDismissed(true);
  }, []);
  return { visible, answer: save, dismiss };
}
