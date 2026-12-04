// SCR-14 입금 대기(알리기 전) 버튼 위계(DEV-521, FEAT-09 AC-09-15).
// 할 일인 ‘입금을 마쳤어요’는 하단 바의 주 버튼 하나, ‘예약 취소하기’는 본문 끝의 글자 버튼(보조)으로 둔다.
// 알린 뒤(‘농가에 물어보기’)·예약 완료 뒤(‘예약 취소하기’ 하단 바)·기간 변경 응답은 그대로다.
import type { Order } from "@farmclub/api";

type Fields = Pick<Order, "status" | "depositReportedAt" | "actions">;

/** 입금 신고 자격. 송금 정보 복사와 신고 버튼에서 함께 사용한다. */
export const canReportDeposit = (o: Fields) =>
  o.status === "AWAITING_DEPOSIT" && !o.depositReportedAt && o.actions.includes("reportDeposit");

/** 하단 바 주 버튼이 ‘입금을 마쳤어요’인가: 입금 대기이고 아직 알리지 않았고 서버가 알림을 받는다.
 *  받는 시기 변경에 답해야 하면 그 선택 바가 먼저다 */
export const reportInBar = (o: Fields) =>
  canReportDeposit(o) && !o.actions.includes("respondDeliveryWindow");

/** 본문 끝에 보조 글자 버튼 ‘예약 취소하기’를 두는가. 하단 바가 입금 알림일 때만이고,
 *  알리기 전이라 orderText.canCancel과 같은 판단(서버 cancel 행동)이다 */
export const cancelInBody = (o: Fields) => reportInBar(o) && o.actions.includes("cancel");
