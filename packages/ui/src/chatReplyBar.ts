// DEV-568 (FEAT-12 AC-12-26): 소비자가 농가·AI 말풍선을 한 번 누르면 ‘답장 | 복사’ 줄, 데스크톱은 마우스를 올리면 답장 아이콘.
// 말풍선에 상시 노출하지 않는다(DEV-289 사용자 확정). 길게 누르기·우클릭 메뉴와 생산자 ‘답장 요청’은 그대로.

export type QuickReplyTarget = {
  senderType: string;
  body?: string | null;
  emoticonId?: string | null;
};

/** 바로 답장 대상: 소비자 화면, 답장이 있는 방, 농가·AI가 보낸 글 말풍선(사진·이모티콘만 있는 말풍선은 메뉴로) */
export function canQuickReply(
  m: QuickReplyTarget,
  { producer, replies }: { producer: boolean; replies: boolean },
): boolean {
  return !producer && replies && (m.senderType === "PRODUCER" || m.senderType === "AI") &&
    !!m.body && !m.emoticonId;
}

/** 말풍선을 눌렀을 때 다음에 열려 있을 줄. 같은 말풍선은 닫고, 대상이 아닌 말풍선을 누르면 닫는다 */
export function nextQuickReply(open: string | null, tapped: { id: string; eligible: boolean }): string | null {
  if (!tapped.eligible) return null;
  return open === tapped.id ? null : tapped.id;
}
