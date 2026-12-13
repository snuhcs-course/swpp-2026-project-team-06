/** Only the consumer page's effective server mode is authoritative. Never infer it from thread.aiMode. */
export function effectiveReplyMode(value: unknown): "AI" | "FARM" | null {
  return value === "AI" || value === "FARM" ? value : null;
}
export function chatResponseNotice(mode: unknown): string {
  switch (effectiveReplyMode(mode)) {
    case "AI": return "AI가 등록된 정보로 먼저 안내해요. 확인이 필요한 질문은 농가에 전달해요.";
    case "FARM": return "농가가 직접 답변해요. 답변이 오면 이 대화에서 확인할 수 있어요.";
    default: return "응대 방식을 확인하지 못했어요. 다시 확인해 주세요.";
  }
}
