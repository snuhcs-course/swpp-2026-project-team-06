// 화면 사용 기록 동의의 저장값을 화면들이 함께 읽는다(DEV-588). 세션(녹화 켜고 끄기)·설정 줄·동의 시트가 쓴다.
import { replayAvailable } from "@farmclub/analytics";
import { readStore, writeStore } from "@farmclub/api";
import { useCallback, useMemo, useSyncExternalStore } from "react";

import type { UserStore } from "./lastUser";
import { readReplayConsent, writeReplayConsent, type ReplayConsent } from "./replayConsent";

const store: UserStore = { read: readStore, write: writeStore };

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

export const REPLAY_AVAILABLE = replayAvailable("producer");
