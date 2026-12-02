// DEV-257: 알림마다 새 식별자를 주고, 닫기는 그 식별자일 때만 한다.
// Toast의 2초·4초 타이머가 이미 줄 선 뒤 새 알림으로 바뀌면, 예전 콜백이 새 알림을 지우지 않게 한다.

export type Identified<T> = T & { id: number };

let last = 0;

/** 같은 문구라도 매번 새 식별자. 메모리 안 숫자라 저장하지 않는다 */
export function withToastId<T extends object>(payload: T): Identified<T> {
  last += 1;
  return { ...payload, id: last };
}

/** 지금 알림이 id일 때만 닫는다. 다른 알림(더 새로운 것)이나 이미 닫힌 상태는 그대로 둔다 */
export function dismissToast<T extends { id: number }>(
  current: T | null,
  id: number | undefined,
): T | null {
  return current !== null && current.id === id ? null : current;
}
