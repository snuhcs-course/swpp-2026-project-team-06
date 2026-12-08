// 기기 초안 저장소(iOS·Android, DEV-589). 문서 폴더 아래 `form-drafts/<키>.json`.
// SecureStore(2KB 넘으면 메모리만)는 큰 입력이 앱 종료 때 사라져 쓰지 않는다. expo-file-system은 DEV-33부터
// 앱 의존성이라 네이티브 모듈이 이미 빌드에 들어 있다(OTA로 나갈 수 있음).
import { Directory, File, Paths } from "expo-file-system";
import { fileDraftStore } from "./formDraft";

const FOLDER = "form-drafts";

export const draftStore = fileDraftStore({
  folder: () => new Directory(Paths.document, FOLDER),
  file: (name) => new File(Paths.document, FOLDER, `${name}.json`),
});
