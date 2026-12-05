import type { ProducerChatsSummary } from "@farmclub/api";

/**
 * 채팅 탭 배지 수(DEV-579): 안 읽은 메시지 + 열린 AI 답변 확인 요청(DEV-296).
 * 합계 API(`GET /api/messaging/producer/chats/summary`)의 두 값은 목록 모든 페이지의
 * `unreadCount`·`aiCheckRequests` 합과 같아서, 예전에 목록을 다 받아 더하던 수와 같다.
 */
export const chatBadgeCount = (
  s: Pick<ProducerChatsSummary, "unreadCount" | "aiCheckRequests">,
): number => s.unreadCount + s.aiCheckRequests;
