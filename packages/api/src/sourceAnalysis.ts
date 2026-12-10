export { hasMoney, hasHealthClaim, hasPlatformText, hasPeriodText } from "./sourceTextSafety";
import { ApiError, apiUrl, getToken, isMock, request } from "./client";
import { blobUrl } from "./objectUrl";
import { privatePhotoBlob } from "./privatePhoto";
import { postForm } from "./formPost";
import { appendFile, type UploadFile } from "./upload";
/** Page slots an owner can put a document photo in (DEV-452 round 5). */
export type PhotoSlot = "sizePhoto" | "crossSectionPhoto" | "packagePhoto" | "farmPhotos";
export type SourceBasicInfo = {
  variety: string;
  size: string;
  expectedBrix: number | null;
};
export type SourceTarget = {
  id: string;
  name: string;
  productId: string | null;
  basicInfo?: SourceBasicInfo;
  representativeAssetId?: string | null;
};
/** DEV-452: a product photo found inside an uploaded document. Needs the producer's confirmation before a sale request. */
export type ExtractedPhotoInfo = {
  sourceId: string;
  page: number;
  box: [number, number, number, number];
  method: string;
  confirmed: boolean;
};
export type SourceAsset = {
  id: string;
  filename: string;
  mime: string;
  targetIds: string[];
  common: boolean;
  originalPhoto: boolean;
  description?: string;
  descriptionVersion?: number;
  placement?: { revision?: number; fieldKey?: string | null; extracted?: ExtractedPhotoInfo };
  revision: number;
  sanitizationVersion: number;
  privacyApproved: boolean;
  status: string;
  pageCount: number;
  error: string | null;
  /** DEV-346: 상품 페이지에 이미 있던 사진(composer로 처음 열 때 옮김). 바이트 없이 이 주소를 그대로 쓴다. */
  productPhoto?: { uri: string; alt: string } | null;
};
export type SourceBatch = {
  id: string;
  version: number;
  reviewVersion: number;
  sourceCopyEnabled?: boolean;
  targets: SourceTarget[];
  sources: SourceAsset[];
};
export type SourceSpan = { id: string; text: string; box?: number[] };
export type SourcePage = {
  sourceRevision: number;
  sanitizationVersion: number;
  privacyApproved: boolean;
  spans: SourceSpan[];
  redactedSpans: SourceSpan[];
  redactions: number[][];
  hasImage: boolean;
};
export type SourceEvidence = {
  sourceId: string;
  sourceRevision: number;
  page: number;
  spanIds: string[];
  quote: string;
};
export type SourceField = {
  targetId: string;
  fieldKey: string;
  value: string;
  state: "CONFIRMED" | "EXCLUDED" | "UNREVIEWED";
  provenance: "EXTRACTED" | "REFINED" | "PRODUCER";
  candidateIds: string[];
  photoAssetIds: string[];
  illustrationId: string | null;
};
export type SourceCandidate = {
  id: string;
  targetId: string | null;
  fieldKey: string;
  value: string;
  candidateIds: string[];
  evidence: SourceEvidence[];
  outdated: boolean;
  historical: boolean;
};
export type SourceEditorField = {
  field: SourceField;
  status: "ready" | "missing" | "conflict" | "outdated" | "unassigned";
};
export type SourceExclusion = {
  candidateId: string;
  value: string;
  reason:
    | "price"
    | "platform"
    | "period"
    | "health"
    | "pii"
    | "other_product"
    | "unsupported"
    | "duplicate"
    | "unused";
};
export type SourceRefinementResult = {
  excluded: SourceExclusion[];
  refinementVersion: string | null;
};
export type SourceReview = {
  processingIssues?: { sourceId: string; itemId: string; runId: string; phase: string; status: string; error: string | null; pagesSkipped: number; failedPages?: { number: number; code: string }[]; targetIds: string[]; common: boolean }[];

  refinementResults?: Record<string, SourceRefinementResult>;
  editorFields: SourceEditorField[];
  reviewVersion: number;
  sourceCopyEnabled?: boolean;
  targets: SourceTarget[];
  fields: SourceField[];
  candidates: SourceCandidate[];
  sourcePhotoRequests: {
    sourceId: string;
    targetIds: string[];
    requests: string[];
  }[];
  conflicts: {
    targetId: string | null;
    fieldKey: string;
    candidateIds: string[];
  }[];
};
export type SourceCopyAction = "KEEP" | "EDIT" | "OMIT" | "TRANSFER_TO_SETTINGS" | "ACCEPT_REPAIR";
export type SourceCopyDecision = {
  bindingHash: string;
  action: SourceCopyAction;
  value?: string;
  note?: string;
  module?: string;
};
export type SourceCopyPrompt = {
  code: string;
  question: string;
  detail: string;
  severity: "check" | "warning" | "critical";
  confirmation: string;
};
export type SourceCopyPassage = {
  id: string;
  bindingHash: string;
  module: string | null;
  value: string;
  originalValue: string;
  candidateIds: string[];
  evidence: SourceEvidence[];
  queueKinds: string[];
  reasonCodes: Record<"COPY_EDIT" | "OWNER_CONFIRMATION" | "PLACEMENT" | "SAFETY", string[]>;
  repairValue: string | null;
  status: "READY" | "PENDING" | "EXCLUDED" | "BLOCKED";
  optionAssembly?: { type: string; passageIds: string[]; module: string };
  autoRepair?: { type: string; passageIds: string[]; module: string; contextReviewRequired?: boolean };
  includedInDraft: boolean;
  reviewPending: boolean;
  reviewExplanations: string[];
  reviewPrompts?: SourceCopyPrompt[];
  assemblyAcknowledged?: boolean;
  decision: SourceCopyDecision | null;
  /** DEV-452: left out because the producer's own sale settings cover it (input wins). */
  inputPreferred?: "PRICE" | "WEIGHT" | "SEASON";
  /** DEV-452: an exact repeat of this earlier passage, kept off the page. */
  duplicateOf?: string;
};
export type SourceCopyPresentation = {
  status: "PENDING" | "APPLIED" | "FALLBACK" | "STALE" | "DISABLED";
  reason?: string;
  baselineWordingRetained?: number;
};
export type SourceCopyModule = {
  module: string;
  texts: { value: string; candidateIds: string[]; passageIds?: string[] }[];
};
export type SourceCopyReview = {
  reviewVersion: number;
  enabled: boolean;
  plan: {
    version: string;
    planHash: string;
    targetId: string;
    passages: SourceCopyPassage[];
    modules: SourceCopyModule[];
    presentation?: SourceCopyPresentation;
    accounting: unknown;
  };
};
export type SourceRun = {
  inputs?: { id: string; revision: number; description: string }[];
  id: string;
  mode: string;
  model: string;
  status: string;
  completed: number;
  total: number;
  items: {
    id: string;
    assetId: string;
    revision: number;
    status: string;
    error: string | null;
    phase: string;
    pagesAnalysed?: number;
    pagesSkipped?: number;
    pagesEmpty?: number;
    pagesFailed?: number;
    chunksFailed?: number;
    ocrFailedPageNumbers?: number[];
    chunkFailedPageNumbers?: number[];
    emptyReason?: string | null;
    candidatesSkipped?: number;
    acceptedCount: number;
    /** DEV-452: live work counts while the item runs (pages read, then text chunks analysed). */
    progress?: { stage: "READ" | "ANALYSE"; done: number; total: number } | null;
    rejectedCount: number;
  }[];
};
export type ModuleDetail = {
  design?: unknown;
  hiddenSectionIds?: string[];
  schemaVersion: number;
  modules: {
    id: string;
    texts: { fieldKey: string; value: string }[];
    photos: { uri: string; alt: string }[];
    illustrationId?: string | null;
  }[];
};
export type SourceDraft = {
  id: string;
  targetId: string;
  version: number;
  snapshot: {
    representativeAssetId?: string | null;
    hiddenSectionIds?: string[];
    reviewVersion: number;
    /** 초안을 저장할 때의 batch 버전. 적용 시 서버가 현재 버전과 비교한다. */
    batchVersion?: number;
    mode: string;
    warnings: { moduleId: string; code: string }[];
    modules: { id: string; enabled: boolean }[];
    previewModules: {
      id: string;
      texts: { fieldKey: string; value: string }[];
      photoAssetIds: string[];
      illustrationId: string | null;
    }[];
  };
};
const base = "/api/source-analysis/batches";
const at = (bid: string) => `${base}/${encodeURIComponent(bid)}`;
export const sourceAnalysis = {
  // 자료 분석 사용 여부. 운영처럼 꺼진 서버면 앱이 기존 문구/직접 입력·상세 편집을 쓴다(DEV-84)
  config: () =>
    request<{ enabled: boolean }>("GET", "/api/source-analysis/config"),
  text: (bid: string, sid: string) =>
    request<{ text: string; sourceVersion: number }>(
      "GET",
      `${at(bid)}/sources/${sid}/text`,
    ),
  editSource: (
    bid: string,
    source: SourceAsset,
    values: { text?: string; description?: string },
  ) =>
    request<SourceAsset>("PUT", `${at(bid)}/sources/${source.id}/details`, {
      body: {
        sourceVersion: source.revision,
        descriptionVersion: source.descriptionVersion,
        ...values,
      },
    }),
  list: (cursor?: string) =>
    request<{ items: SourceBatch[]; nextCursor: string | null }>("GET", base, {
      query: { cursor, limit: 50 },
    }),
  create: (targets: { name: string; productId?: string }[], key: string) =>
    request<SourceBatch>("POST", base, {
      body: { targets, sourceCopyEnabled: true },
      idempotencyKey: key,
    }),
  setRepresentative: (
    bid: string,
    version: number,
    targetIds: string[],
    assetId: string,
  ) =>
    request<SourceBatch>("PUT", `${at(bid)}/representative`, {
      body: { version, targetIds, assetId },
    }),
  saveBasicInfo: (
    bid: string,
    version: number,
    targets: { targetId: string; basicInfo: SourceBasicInfo }[],
  ) =>
    request<SourceBatch>("PUT", `${at(bid)}/basic-info`, {
      body: { version, targets },
    }),
  get: (bid: string) => request<SourceBatch>("GET", at(bid)),
  page: (bid: string, sid: string, number: number) =>
    request<SourcePage>("GET", `${at(bid)}/sources/${sid}/pages/${number}`),
  runs: (bid: string) =>
    request<{ items: SourceRun[] }>("GET", `${at(bid)}/runs`),
  start: (
    bid: string,
    batchVersion: number,
    key: string,
    visualPages: Record<string, number[]> = {},
  ) =>
    request<SourceRun>("POST", `${at(bid)}/runs`, {
      body: { batchVersion, visualPages },
      idempotencyKey: key,
    }),
  cancel: (bid: string, rid: string) =>
    request<SourceRun>("POST", `${at(bid)}/runs/${rid}/cancel`),
  retry: (
    bid: string,
    rid: string,
    itemIds: string[],
    acknowledgeUncertain: boolean,
    key: string,
  ) =>
    request<SourceRun>("POST", `${at(bid)}/runs/${rid}/retry`, {
      body: { itemIds, acknowledgeUncertain },
      idempotencyKey: key,
    }),
  review: (bid: string) => request<SourceReview>("GET", `${at(bid)}/review`),
  sourceCopy: (bid: string, targetId: string) =>
    request<SourceCopyReview>("GET", `${at(bid)}/source-copy`, { query: { targetId } }),
  saveSourceCopy: (
    bid: string,
    targetId: string,
    body: { reviewVersion: number; planHash: string; decisions: SourceCopyDecision[] },
  ) => request<SourceCopyReview>("PUT", `${at(bid)}/source-copy/${encodeURIComponent(targetId)}`, { body }),
  enableSourceCopy: (bid: string, reviewVersion: number) =>
    request<SourceReview>("POST", `${at(bid)}/source-copy/enable`, { body: { reviewVersion } }),
  saveReview: (bid: string, reviewVersion: number, fields: SourceField[]) =>
    request<SourceReview>("PATCH", `${at(bid)}/review`, {
      body: { reviewVersion, fields },
    }),
  privacy: (
    bid: string,
    sid: string,
    body: {
      sourceRevision: number;
      sanitizationVersion: number;
      approved: boolean;
      spanIds: string[];
      regions: { page: number; box: number[] }[];
    },
  ) =>
    request<SourceAsset>("PATCH", `${at(bid)}/sources/${sid}/privacy`, {
      body,
    }),
  assign: (
    bid: string,
    source: SourceAsset,
    targetIds: string[],
    common: boolean,
  ) =>
    request<SourceAsset>("PATCH", `${at(bid)}/sources/${source.id}`, {
      body: {
        sourceVersion: source.revision,
        targetIds,
        common,
        originalPhoto: source.originalPhoto,
      },
    }),
  /** DEV-452: keep a photo found in a document (removing uses removeSource). */
  confirmExtracted: (bid: string, source: SourceAsset, fieldKey?: PhotoSlot) =>
    request<SourceAsset>("POST", `${at(bid)}/sources/${source.id}/confirm-extracted`, {
      query: fieldKey ? { version: source.revision, fieldKey } : { version: source.revision },
    }),
  removeSource: (bid: string, source: SourceAsset) =>
    request("DELETE", `${at(bid)}/sources/${source.id}`, {
      query: { version: source.revision },
    }),
  drafts: (bid: string) =>
    request<{ items: SourceDraft[] }>("GET", `${at(bid)}/drafts`),
  saveEditor: (
    bid: string,
    reviewVersion: number,
    fields: SourceField[],
    targets: {
      targetId: string;
      enabledModuleIds: string[];
      hiddenSectionIds?: string[];
    }[],
    key: string,
  ) =>
    request<{ drafts: SourceDraft[] }>("PUT", `${at(bid)}/editor`, {
      body: { reviewVersion, fields, targets },
      idempotencyKey: key,
    }),
  saveDraft: (
    bid: string,
    reviewVersion: number,
    targets: {
      targetId: string;
      enabledModuleIds: string[];
      hiddenSectionIds?: string[];
    }[],
    key: string,
  ) =>
    request<{ drafts: SourceDraft[] }>("POST", `${at(bid)}/drafts`, {
      body: { reviewVersion, targets },
      idempotencyKey: key,
    }),
  deleteDraft: (bid: string, draft: SourceDraft) =>
    request("DELETE", `${at(bid)}/drafts/${draft.id}`, {
      query: { version: draft.version },
    }),
  apply: (
    bid: string,
    draft: SourceDraft,
    productId: string,
    productVersion: number,
    key: string,
  ) =>
    request<{ productId: string; version: number; moduleDetail: ModuleDetail }>(
      "POST",
      `${at(bid)}/drafts/${draft.id}/apply`,
      {
        body: { productId, productVersion, draftVersion: draft.version },
        idempotencyKey: key,
      },
    ),
};
export async function uploadSource(
  bid: string,
  version: number,
  targets: string[],
  common: boolean,
  original: boolean,
  input: UploadFile | string,
) {
  if (isMock)
    throw new Error("자료 업로드는 로컬 API 검증 환경에서 사용할 수 있어요.");
  const form = new FormData();
  form.append("batchVersion", String(version));
  targets.forEach((id) => form.append("targetIds", id));
  form.append("common", String(common));
  form.append("originalPhoto", String(original));
  if (typeof input === "string") form.append("text", input);
  else appendFile(form, "file", input);
  // 앱은 XMLHttpRequest, 웹은 fetch(formPost, DEV-493)
  const res = await postForm(`${apiUrl}${at(bid)}/sources`, form, {
    Authorization: `Bearer ${getToken() ?? ""}`,
  });
  if (!res.ok) throw new ApiError(res.status, res.body);
  return res.body as SourceAsset;
}
/**
 * 자료 페이지 이미지 주소(웹 blob URL / 네이티브 data URL). 다 쓰면 받은 쪽이 해제한다.
 * DEV-341: 화면 표시는 `display`(긴 변 1600px JPEG)·첨부 칸은 `thumb`만 받는다. 원본 PNG(16~30MB)를
 * 화면에서 받는 길은 두지 않으므로 `preview`는 필수다(빠뜨리면 타입 검사에서 막힘).
 * 자료 revision을 주소에 넣어 같은 revision은 브라우저 캐시·메모리 공유로 다시 받지 않는다.
 */
export async function sourcePageImage(
  bid: string,
  sid: string,
  page: number,
  preview: {
    variant: "display" | "thumb";
    source: Pick<SourceAsset, "revision" | "sanitizationVersion">;
  },
) {
  const query = `?variant=${preview.variant}&v=${preview.source.revision}.${preview.source.sanitizationVersion}`;
  return blobUrl(
    await privatePhotoBlob(
      `${apiUrl}${at(bid)}/sources/${sid}/pages/${page}/image${query}`,
    ),
  );
}

/**
 * DEV-594: the uploaded file itself as an image address, for material that failed before the light copies
 * (DEV-341) were made. The server sends it as octet-stream, so the blob is re-typed with the source's mime.
 * Only for small previews of a few failed files: the file can be up to 20MB.
 */
export async function sourceOriginalImage(bid: string, source: Pick<SourceAsset, "id" | "mime" | "revision">) {
  const blob = await privatePhotoBlob(`${apiUrl}${at(bid)}/sources/${source.id}/content?v=${source.revision}`);
  return blobUrl(new Blob([blob], { type: source.mime }));
}
