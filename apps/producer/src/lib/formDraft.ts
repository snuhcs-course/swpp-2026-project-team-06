// 저장하지 않은 입력을 기기에 잠시 둔다(DEV-589). 상품 등록 화면(자료·판매 설정, 판매·가격, 글로 새 상품)은 나갈 때
// 묻지 않아서 '임시 저장' 없이 뒤로 가기·Android 뒤로 가기·로그인 만료·앱이 꺼짐으로 화면이 사라지면 입력이 없어졌다.
// 화면은 입력이 바뀔 때마다 여기 적고, 다시 열 때 서버 값이 그대로이면(base가 같으면) 적어 둔 입력으로 되살린다.
// 저장 규칙은 React·저장소 없이 테스트할 수 있게 저장소(read/write)를 받는다(scripts/test-producer-form-draft.mjs).
//
// 규칙
// - 저장소는 `draftStore`(웹 `draftStore.ts`: localStorage `farmclub-producer.form-draft.*`, 앱 `draftStore.native.ts`:
//   문서 폴더 아래 `form-drafts/` 파일 하나씩). 앱 SecureStore는 2KB 넘는 값을 메모리에만 둬서 앱이 꺼지면 사라지므로 쓰지 않는다.
// - 로그아웃·탈퇴 때 모두 지운다(`logout.ts`). 로그인 만료(401)로는 지우지 않는다(다시 로그인하면 되살린다).
// - 고친 게 없으면(unchanged) 지운다. 서버에 저장·생성하면 화면이 지운다.
// - base(서버 버전)가 다르면 그 사이 서버에서 바뀐 것이라 되살리지 않고 지운다(낡은 입력으로 새 값을 덮지 않게).
import { useEffect, useRef } from "react";

export type DraftStore = {
  read: (name: string) => string | null;
  write: (name: string, value: string | null) => void;
};

/** 기기 초안 저장소: 한 키씩 읽고 쓰고, 로그아웃 때 모두 지운다 */
export type DeviceDraftStore = DraftStore & { clear: () => void };

const DRAFT_PREFIX = "form-draft.";

/** 웹: localStorage에 `<prefix>form-draft.*`로 둔다. clear는 그 접두 키만 지운다(로그인 토큰 등 다른 값은 그대로) */
export function webDraftStore(storage: () => Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length"> | null, prefix: string): DeviceDraftStore {
  return {
    read: (name) => storage()?.getItem(prefix + name) ?? null,
    write: (name, value) => {
      const s = storage();
      if (!s) return;
      if (value === null) s.removeItem(prefix + name);
      else s.setItem(prefix + name, value);
    },
    clear: () => {
      try {
        const s = storage();
        if (!s) return;
        const keys: string[] = [];
        for (let i = 0; i < s.length; i++) {
          const k = s.key(i);
          if (k?.startsWith(prefix + DRAFT_PREFIX)) keys.push(k);
        }
        keys.forEach((k) => s.removeItem(k));
      } catch {
        // 저장소를 못 쓰면 지울 것도 없다
      }
    },
  };
}

/** expo-file-system(SDK 57) File·Directory 중 쓰는 부분. 읽기·쓰기·지우기 모두 동기라 화면 첫 렌더에서 읽을 수 있다 */
type DraftFile = { exists: boolean; textSync(): string; create(): void; write(content: string): void; delete(): void };
type DraftFolder = { exists: boolean; create(options: { intermediates: boolean; idempotent: boolean }): void; delete(): void };
/** 앱: 초안 폴더 아래 키마다 파일 하나. 크기 한도가 없고 앱이 꺼져도 남는다. clear는 폴더째 지운다 */
export function fileDraftStore(fs: { folder: () => DraftFolder; file: (name: string) => DraftFile }): DeviceDraftStore {
  return {
    read: (name) => {
      const f = fs.file(name);
      return f.exists ? f.textSync() : null;
    },
    write: (name, value) => {
      const f = fs.file(name);
      if (value === null) {
        if (f.exists) f.delete();
        return;
      }
      const folder = fs.folder();
      if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
      if (!f.exists) f.create();
      f.write(value);
    },
    clear: () => {
      try {
        const folder = fs.folder();
        if (folder.exists) folder.delete();
      } catch {
        // 지우지 못하면 다음 로그인에서 base가 다르거나 그 상품을 못 열어 되살리지 않는다
      }
    },
  };
}

export type DraftScreen = "setup" | "sell" | "manual";

/** 저장소 이름(예: `form-draft.setup.p-1`). 파일 이름으로도 쓰므로 영문·숫자·`.`·`-`·`_`만 */
export const draftKey = (screen: DraftScreen, id: string) =>
  `${DRAFT_PREFIX}${screen}.${id.replace(/[^A-Za-z0-9_-]/g, "_")}`;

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
 * 화면 입력을 기기에 적어 둔다. 입력이 멈추고 0.4초 뒤에 적고(앱은 파일 쓰기라 글자마다 쓰지 않는다),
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
