// DEV-257: 생산자 토스트 닫기는 자기 알림(id)만 닫는다. 가짜 타이머로 session.tsx + Toast 연결을 흉내 낸다.
// - session: toast()는 withToastId로 새 id, Toast에 주는 onHide는 그 id로 만든 닫기(id가 같으면 같은 함수)
// - Toast(packages/ui content.tsx): message·onHide·long이 바뀌면 이전 타이머를 지우고 2초(오류·동작 4초) 타이머를 다시 건다
// "이미 줄 선 콜백"은 clearTimeout이 막지 못한 경우(React 정리 전에 타이머가 먼저 돈 경우)라, 잡아 둔 콜백을 직접 불러 확인한다.
import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { dismissToast, withToastId } from "../apps/producer/src/lib/toastIdentity.ts";

function producerToast() {
  let state = null;
  const set = (u) => {
    state = typeof u === "function" ? u(state) : u;
    render();
  };
  // session.tsx hideThisToast: useMemo([toastId]) → id가 같으면 같은 함수
  const hides = new Map();
  const hideFor = (id) => {
    if (!hides.has(id)) hides.set(id, () => set((c) => dismissToast(c, id)));
    return hides.get(id);
  };
  // Toast effect: deps [message, onHide, long]
  let deps = [];
  let timer = null;
  function render() {
    const onHide = hideFor(state?.id);
    const long = !!state && (state.tone === "error" || !!state.action);
    const next = [state?.message ?? null, onHide, long];
    if (next.every((v, i) => v === deps[i])) return;
    deps = next;
    if (timer) clearTimeout(timer);
    timer = null;
    if (state) timer = setTimeout(onHide, long ? 4000 : 2000);
  }
  return {
    show(message, opts = {}) {
      set(withToastId({ message, tone: opts.tone ?? "success", onRetry: opts.onRetry, action: opts.action }));
      return hideFor(state.id); // 이 알림의 Toast 타이머가 부를 콜백(줄 선 콜백 흉내용)
    },
    rerender: render,
    clear: () => set(null), // session.hideToast(명시적 닫기)
    get current() {
      return state;
    },
  };
}

test("AC-12-14: replacing an about-to-expire toast; A's queued hide does not clear B", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = producerToast();
  const hideA = s.show("소식을 삭제했어요 · 고쳐서 다시 보내 주세요");
  t.mock.timers.tick(1990);
  s.show("소식을 삭제했어요");
  hideA(); // A의 타이머가 이미 줄 서 있다가 교체 뒤에 돈 경우
  assert.equal(s.current?.message, "소식을 삭제했어요");
  t.mock.timers.tick(1999);
  assert.equal(s.current?.message, "소식을 삭제했어요", "B keeps its full 2 s");
  t.mock.timers.tick(1);
  assert.equal(s.current, null, "B closes on its own timer");
});

test("AC-12-14: identical text twice gets a fresh id and a full lifetime", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = producerToast();
  const hideFirst = s.show("소식을 삭제했어요");
  const firstId = s.current.id;
  t.mock.timers.tick(1500);
  s.show("소식을 삭제했어요");
  assert.notEqual(s.current.id, firstId);
  hideFirst();
  assert.equal(s.current?.message, "소식을 삭제했어요");
  t.mock.timers.tick(1999);
  assert.notEqual(s.current, null, "timer restarted for the second notice");
  t.mock.timers.tick(1);
  assert.equal(s.current, null);
});

test("AC-12-14: rapid A→B→C; only C's own timer closes C", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = producerToast();
  const hideA = s.show("A");
  t.mock.timers.tick(500);
  const hideB = s.show("B");
  t.mock.timers.tick(500);
  s.show("C");
  hideA();
  hideB();
  assert.equal(s.current?.message, "C");
  t.mock.timers.tick(1999);
  assert.equal(s.current?.message, "C");
  t.mock.timers.tick(1);
  assert.equal(s.current, null);
});

test("AC-12-14: clear/unmount then a queued callback fires; nothing reappears or breaks", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = producerToast();
  const hideA = s.show("A");
  s.clear();
  hideA();
  assert.equal(s.current, null);
  // 닫힌 뒤 새 알림이 오면 예전 콜백은 그것도 건드리지 않는다
  s.show("B");
  hideA();
  assert.equal(s.current?.message, "B");
  t.mock.timers.tick(2000);
  assert.equal(s.current, null);
  t.mock.timers.tick(10_000);
  assert.equal(s.current, null);
});

test("D-19: unrelated rerenders neither dismiss nor extend; error/action keep 4 s", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = producerToast();
  s.show("연결이 불안정해요", { tone: "error", onRetry: () => {} });
  t.mock.timers.tick(3000);
  s.rerender();
  s.rerender();
  assert.equal(s.current?.message, "연결이 불안정해요");
  t.mock.timers.tick(999);
  assert.notEqual(s.current, null);
  t.mock.timers.tick(1);
  assert.equal(s.current, null, "not extended by rerenders");

  s.show("저장했어요", { action: { label: "지금 반영", onPress: () => {} } });
  t.mock.timers.tick(3999);
  assert.notEqual(s.current, null);
  t.mock.timers.tick(1);
  assert.equal(s.current, null);
});

test("D-19: retry button closes its own toast, and a new error toast from the retry survives", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = producerToast();
  // 다시 시도가 또 실패해 같은 오류 토스트를 다시 띄우는 경우
  const retry = mock.fn(() => s.show("연결이 불안정해요", { tone: "error", onRetry: retry }));
  const hide = s.show("연결이 불안정해요", { tone: "error", onRetry: retry });
  const firstId = s.current.id;
  // Toast 버튼: onHide(); button.onPress();
  const { onRetry } = s.current;
  hide();
  assert.equal(s.current, null, "explicit press closes its own toast");
  onRetry();
  assert.equal(retry.mock.callCount(), 1);
  assert.notEqual(s.current?.id, firstId);
  hide(); // 첫 알림의 줄 선 타이머 콜백
  assert.equal(s.current?.message, "연결이 불안정해요");
  t.mock.timers.tick(4000);
  assert.equal(s.current, null);
});

test("dismissToast only clears the matching id", () => {
  const a = withToastId({ message: "A" });
  const b = withToastId({ message: "A" });
  assert.notEqual(a.id, b.id);
  assert.equal(dismissToast(a, a.id), null);
  assert.equal(dismissToast(b, a.id), b);
  assert.equal(dismissToast(null, a.id), null);
  assert.equal(dismissToast(a, undefined), a);
});
