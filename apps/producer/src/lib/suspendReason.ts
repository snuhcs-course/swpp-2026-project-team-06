// 정지 안내에 보일 정지 사유(DEV-604, FEAT-23 AC-23-24). React 없이 테스트할 수 있게 따로 둔다.

/**
 * 서버가 테스트 농가 숨기기에 쓰는 고정 사유(server/app/admin/retire_test_farm.py RETIRE_REASON).
 * 서버는 이 문구로 숨김과 운영자 정지를 가르므로(RESERVED_REASONS) 서버 문구는 바꾸지 않고,
 * 농가에게는 내부 작업 번호 없는 문장으로 바꿔 보인다. 서버 문구와 같은지는 Mock 테스트가 검사한다
 */
export const TEST_HIDDEN_REASON = "운영 테스트 농가라 숨겼어요 (DEV-93)";
export const TEST_HIDDEN_NOTICE = "운영팀이 확인 중이라 잠시 숨겼어요";

/** 농가에게 보일 정지 사유. 운영자가 적은 사유는 그대로, 테스트 숨김 고정 문구만 바꾼다 */
export function farmerSuspendReason(reason: string | null | undefined): string | null {
  const text = reason?.trim();
  if (!text) return null;
  return text === TEST_HIDDEN_REASON ? TEST_HIDDEN_NOTICE : text;
}
