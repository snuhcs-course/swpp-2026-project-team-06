// 저장하지 않은 입력을 기기에 잠시 둔다(DEV-589). 상품 등록 화면(자료·판매 설정, 판매·가격, 글로 새 상품)은 나갈 때
// 묻지 않아서 '임시 저장' 없이 뒤로 가기·Android 뒤로 가기·로그인 만료·앱이 꺼짐으로 화면이 사라지면 입력이 없어졌다.
// 화면은 입력이 바뀔 때마다 여기 적고, 다시 열 때 서버 값이 그대로이면(base가 같으면) 적어 둔 입력으로 되살린다.
// 저장 규칙은 React·저장소 없이 테스트할 수 있게 저장소(read/write)를 받는다(scripts/test-producer-form-draft.mjs).
//
// 규칙
// - 저장소는 토큰과 같은 앱 저장소(웹 localStorage, 앱 SecureStore, 2KB가 넘으면 이번 실행 동안 메모리)다.
// - 고친 게 없으면(unchanged) 지운다. 서버에 저장·생성하면 화면이 지운다.
// - base(서버 버전)가 다르면 그 사이 서버에서 바뀐 것이라 되살리지 않고 지운다(낡은 입력으로 새 값을 덮지 않게).
import { useEffect, useRef } from "react";

export type DraftStore = {
  read: (name: string) => string | null;
  write: (name: string, value: string | null) => void;
};

export type DraftScreen = "setup" | "sell" | "manual";

/** 저장소 이름(앱 이름공간 아래, 예: `farmclub-producer:form-draft.setup.p-1`). SecureStore 키 글자만 쓴다 */
export const draftKey = (screen: DraftScreen, id: string) =>
  `form-draft.${screen}.${id.replace(/[^A-Za-z0-9_-]/g, "_")}`;

/** 지금 입력을 적어 둔다. 고친 게 없으면 지운다 */
export function keepDraft<T>(store: DraftStore, key: string, base: string, value: T, unchanged: boolean): void {
  try {
    store.write(key, unchanged ? null : JSON.stringify({ base, value }));
  } catch {
    // 저장소를 못 쓰면 예전처럼 화면 안에서만 남는다
  }
}

/** 같은 서버 버전에서 적어 둔 입력. 없거나 버전이 다르거나 깨졌으면 null(버전이 다르거나 깨진 값은 지운다) */
export function recallDraft<T>(store: DraftStore, key: string, base: string): T | null {
  let raw: string | null = null;
  try {
    raw = store.read(key);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as { base?: unknown; value?: T };
    if (d && d.base === base && d.value !== undefined && d.value !== null) return d.value;
  } catch {
    // 깨진 값은 아래에서 지운다
  }
  dropDraft(store, key);
  return null;
}

export function dropDraft(store: DraftStore, key: string): void {
  try {
    store.write(key, null);
  } catch {
    // 지우지 못해도 다음에 base가 달라 되살리지 않는다
  }
}

/** 되살렸을 때 알리는 말(토스트) */
export const RESTORED_MESSAGE = "저장하지 않은 입력을 되살렸어요.";

/**
 * 화면 입력을 기기에 적어 둔다. 입력이 멈추고 0.4초 뒤에 적고(앱 SecureStore는 글자마다 쓰기엔 느리다),
 * 화면이 사라질 때(뒤로 가기·로그인 만료로 바뀜)는 바로 적는다. key·base가 null이면(불러오기 전) 적지 않는다.
 * unchanged는 적을 때 부른다(저장 직후 화면이 사라져도 최신 판단을 쓰게).
 */
export function useKeepDraft<T>(
  store: DraftStore,
  key: string | null,
  base: string | null,
  value: T,
  unchanged: () => boolean,
): void {
  const write = useRef<(() => void) | null>(null);
  write.current = key !== null && base !== null ? () => keepDraft(store, key, base, value, unchanged()) : null;
  const json = JSON.stringify(value ?? null);
  useEffect(() => {
    const timer = setTimeout(() => write.current?.(), 400);
    return () => clearTimeout(timer);
  }, [json, key, base]);
  useEffect(() => () => write.current?.(), []);
}
