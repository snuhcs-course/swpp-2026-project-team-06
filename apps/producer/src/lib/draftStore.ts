// 기기 초안 저장소(웹, DEV-589). localStorage `farmclub-producer.form-draft.*`. 앱은 draftStore.native.ts(파일).
import { webDraftStore } from "./formDraft";

export const draftStore = webDraftStore(() => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}, "farmclub-producer.");
