// Mock 상태 저장소. 앱별 localStorage(키: farmclub-<앱>:mock-db)에 저장한다.
// 시드 값은 docs/spec/tech-design/README.md "시드 데이터 (I1 데모)" 표를 따른다.
import { readStore, writeStore } from "../client";
import type {
  AiSettings,
  Consent,
  NoticeRead,
  CapacityRequest,
  Thread,
  Inquiry,
  Attachment,
  Address,
  Carrier,
  ChatMessage,
  Draft,
  FarmStatus,
  OrderStatus,
  ProductOption,
  ProductStatus,
  Recipient,
  Role,
  Stage,
  NewsRoomMessage,
} from "../types";
import { SUPPORT_ID } from "../types";

/** 데모 기준일. D-day·단계 계산에 쓴다(배포 뒤에도 예시 값이 그대로 보이게). */
export let TODAY = "2026-10-07";
/** Only the Mock uses the fixture clock; contract tests may inject another Seoul calendar date. */
export function configureMockClock(today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error("Invalid Mock date");
  TODAY = today;
}

export type UserRec = {
  userId: string;
  name: string;
  role: Role;
  farmId: string | null;
  /** 카카오로 만든 계정(Mock 카카오 로그인). 테스트 계정은 없음 → 온보딩 대상 아님 */
  kakao?: boolean;
  nickname?: string | null;
  email?: string | null;
  phone?: string;
  /** 가입 동의(FEAT-01 I2) */
  consents?: Consent[];
  /** 탈퇴한 회원(DEV-94). 개인정보는 지웠고 로그인할 수 없다 */
  deleted?: boolean;
  /** 법정 안내를 읽은 기록(DEV-121). 버전마다 처음 시각 */
  noticeReads?: NoticeRead[];
  /** 아이디·비밀번호 계정(DEV-363). 비밀번호는 Mock에서도 원문 대신 mockPasswordHash 값만 둔다 */
  username?: string | null;
  passwordHash?: string | null;
  mustChangePassword?: boolean;
};

/** 테스트 계정이 아닌 실제 가입 계정(카카오·아이디). 온보딩·동의·탈퇴 대상 */
export function isMember(u: UserRec): boolean {
  return !!u.kakao || !!u.username;
}
/** 원산지 표시제도 안내 버전(서버 accounts.schemas.ORIGIN_NOTICE_VERSION, ui legalContent와 같은 값, DEV-121) */
export const ORIGIN_NOTICE_VERSION = "2026-10-22";
const REQUIRED_CONSENTS = ["TERMS", "PRIVACY", "AGE14"] as const;
const REQUIRED_PRODUCER_CONSENTS = ["TERMS", "PRIVACY"] as const;
/** 지금 시행 중인 약관·처리방침 버전(서버 accounts.schemas.CONSENT_VERSION과 같은 값, DEV-113) */
export const CONSENT_VERSION = "2026-11-20";

/** 지금 버전의 필수 동의가 빠졌는가(서버 consent_required와 같은 규칙). 테스트 계정은 항상 false */
export function consentRequired(u: UserRec): boolean {
  if (!isMember(u) || (u.role !== "CONSUMER" && u.role !== "PRODUCER")) return false;
  const required =
    u.role === "CONSUMER" ? REQUIRED_CONSENTS : REQUIRED_PRODUCER_CONSENTS;
  const agreed = new Set(
    (u.consents ?? [])
      .filter((c) => c.agreed && c.version === CONSENT_VERSION)
      .map((c) => c.kind),
  );
  return required.some((k) => !agreed.has(k));
}

/** 첫 가입 온보딩이 남았는가(서버 needs_onboarding과 같은 규칙). 이름은 조건이 아니다(DEV-142). 테스트 계정은 항상 false */
export function needsOnboarding(u: UserRec): boolean {
  if (u.role !== "CONSUMER" || !isMember(u)) return false;
  if (!u.nickname?.trim() || !u.phone?.trim()) return true;
  return consentRequired(u);
}

export type FarmRec = {
  farmId: string;
  ownerId: string;
  name: string;
  region: string;
  intro: string;
  detailContent?: import("../types").DetailContent;
  photo: string | null;
  followerCount: number;
  status: Exclude<FarmStatus, "NONE">;
  mainItems: string;
  phone: string;
  bankName: string | null;
  accountNumber: string | null;
  accountHolder: string | null;
  rejectReason: string | null;
  suspendReason: string | null;
  submittedAt: string;
  decidedAt: string | null;
};
export type ProductRec = {
  publicationInformation?: import("../types").PublicationInformation & { confirmationKey?: string };
  productId: string;
  farmId: string;
  name: string;
  variety: string;
  description: string;
  detailContent?: import("../types").DetailContent;
  photos: string[];
  grade: string | null;
  expectedBrix: number | null;
  measuredBrix: number | null;
  measuredBrixAt: string | null;
  brixRecordCount: number;
  farmerNote: string;
  options: ProductOption[];
  stages: Stage[];
  approvedSupplyGrams: number;
  salesLimitGrams: number;
  salesPaused: boolean;
  version: number;
  shippingFeeType: "FREE" | "SEPARATE";
  shippingFee: number;
  remoteAreaFee: number;
  maxQuantityPerOrder: number;
  deliveryWindow: { start: string; end: string } | null;
  maxDelayUntil: string | null;
  info: {
    origin: string;
    producer: string;
    size: string;
    packedAt: string;
    storage: string;
    contact: string;
  };
  status: ProductStatus;
  rejectReason: string | null;
  reservedCount: number;
  updatedAt: string;
  /** DEV-604: 운영자 숨김(서버 `is_hidden`)과 그 사유(서버는 운영자 감사 기록). Mock에는 숨기는 API가 없어 상태로만 둔다 */
  isHidden?: boolean;
  hiddenReason?: string | null;
};
export type NewsRec = {
  emoticonId?: import("../emoticons").EmoticonId | null;
  replyTo?: {senderType: string; body: string} | null;
  editedAt?: string | null; editVersion?: number;
  broadcastId: string;
  farmId: string;
  createdAt: string;
  body: string;
  photos: string[];
  visibility: "PUBLIC" | "FOLLOWERS";
  baseReactions: number;
  /** 인용한 소비자 답장 id(DEV-297, 서버 전용 — 응답에 내보내지 않음) */
  quotedReplyId?: string | null;
};
/** 소식방 소비자 답장. 응답 모양 + 서버 전용 칸(DEV-297). 응답으로 낼 때 내부 칸은 뺀다 */
export type RoomReplyRec = NewsRoomMessage & {
  /** 답한 소식 = 보낸 순간 그 농가의 가장 최근 지우지 않은 소식. 응답의 broadcastId(답장은 null)와 다른 칸 */
  answersBroadcastId?: string | null;
  /** 생산자가 팬 답장 시트에서 확인한 시각. 없으면 안 읽음 */
  producerReadAt?: string | null;
};
/** 소비자의 소식방 읽음 위치(DEV-297). (농가, 소비자)당 하나, 앞으로만 옮긴다 */
export type RoomReadRec = {
  farmId: string;
  consumerId: string;
  broadcastId: string;
  /** 그 소식의 작성 시각(비교용) */
  at: string;
};
export type OrderRec = Recipient & {
  /** 농부님의 쪽지(DEV-364 AC-FAN-3). 주문당 하나 */
  farmerNote?: string | null;
  producerActionHistory?: ProducerOrderActionRec[];
  trackingVersion?: number;
  unitWeightGrams: number;
  releasedQuantity: number;
  orderId: string;
  orderNo: string;
  /** 입금자명(DEV-342). 입금 안내 때 정한다 */
  depositCode?: string | null;
  consumerId: string;
  buyerName: string;
  productId: string;
  optionId: string;
  stageId: string;
  quantity: number;
  unitPrice: number;
  shippingFee: number;
  remoteAreaFee: number;
  status: OrderStatus;
  deliveryWindow: { start: string; end: string };
  proposedDeliveryWindow: { start: string; end: string } | null;
  deliveryNote: string | null;
  carrier: Carrier | null;
  trackingNumber: string | null;
  createdAt: string;
  paidAt: string | null;
  completedAt?: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  refundedAt: string | null;
  refundReason: string | null;
  depositDueAt: string | null;
  depositReportedAt: string | null;
  cancelReason: string | null;
  refundSettledAt: string | null;
  depositIssue?: string | null;
  refundIssue?: string | null;
};
export type ProducerOrderState = Pick<OrderRec,
  "status" | "paidAt" | "shippedAt" | "deliveredAt" | "refundedAt" | "refundReason" |
  "releasedQuantity" | "quantity" | "depositCode" | "depositDueAt" | "depositReportedAt" |
  "cancelReason" | "refundSettledAt" | "depositIssue" | "refundIssue" | "carrier" |
  "trackingNumber" | "trackingVersion" | "deliveryWindow" | "proposedDeliveryWindow"
>;
export type ProducerOrderActionRec = {
  actionId: string;
  kind: "confirm_deposit" | "reject_deposit" | "cancel_deposit" | "ship" | "refund_issue" | "refund_settled";
  status: "SUCCEEDED" | "SUPERSEDED" | "UNDONE";
  createdAt: string;
  before: ProducerOrderState;
  after: ProducerOrderState;
};
export type EscalationRec = {
  escalationId: string;
  farmId: string;
  consumerId: string;
  consumerName: string;
  context: string | null;
  question: string;
  reason: string;
  createdAt: string;
  status: "OPEN" | "ANSWERED";
  answer: string | null;
  questionMessageId?: string;
  reportedMessageId?: string | null;
  /** 확인 요청을 닫은 방법·사람·시각(DEV-296, 서버 escalations.resolution·resolved_by·answered_at) */
  resolution?: "CONFIRMED" | "CORRECTED" | null;
  resolvedBy?: string | null;
  answeredAt?: string | null;
};

export type DB = {
  capacityRequests: CapacityRequest[];
  version: number;
  seq: number;
  users: Record<string, UserRec>;
  tokens: Record<string, string>;
  /** 아이디 로그인 실패 수와 잠금(DEV-363, 서버 auth_throttles를 단순하게) */
  loginFailures?: Record<string, { count: number; lockedUntil: number | null }>;
  farms: Record<string, FarmRec>;
  follows: { userId: string; farmId: string; createdAt?: string }[];
  /** DEV-465 additive persistence: receipts survive unfollow; no synthetic followers. */
  followReceipts?: { userId: string; farmId: string; fanNumber: number; createdAt: string }[];
  verifiedReviews?: Record<string, { orderId: string; consumerId: string; stars: number }>;
  farmReports?: {
    reportId: string; consumerId: string; farmId: string; reason: string;
    status: import("../types").FarmReportStatus; incidentKey: string | null;
    createdAt: string; reviewedAt: string | null;
  }[];
  products: Record<string, ProductRec>;
  news: NewsRec[];
  /** 생산자가 지운 소식(M-23, DEV-210). 서버의 소프트 삭제처럼 모든 조회에서 빠지고 다시 지워도 204 */
  deletedNews?: NewsRec[];
  roomReplies: RoomReplyRec[];
  roomReads?: RoomReadRec[];
  reactions: { broadcastId: string; userId: string; createdAt?: string }[];
  /** key = `${farmId}:${consumerId}` */
  threads: Record<string, ChatMessage[]>;
  unread: Record<string, number>;
  escalations: EscalationRec[];
  orders: Record<string, OrderRec>;
  addresses: Record<string, Address[]>;
  drafts: Record<string, Draft>;
  threadMeta: Record<string, Thread>;
  /** 소비자 farmclub 문의 대화방(DEV-150). key = userId */
  supportRooms: Record<string, { messages: ChatMessage[]; userLastRead: string | null }>;
  aiSettings: Record<string, AiSettings>;
  aiHistory: { farmId: string; settings: AiSettings; createdAt: string }[];
  inquiries: Inquiry[];
  /** Additive schema-9 field. Old saved DBs mean no explicit order entries. */
  /** source: CONSUMER(소비자 결제 주문 진입, 연결 주문) · PRODUCER(생산자 ‘채팅하기’, 보기만, DEV-342). 없으면 CONSUMER */
  threadOrderContexts?: { threadId: string; orderId: string; createdAt: string; source?: "CONSUMER" | "PRODUCER" }[];
  attachments: Record<
    string,
    Attachment & {
      ownerId: string;
      orderId?: string;
      threadId?: string;
      /** 소식방 비공개 답장 사진(DEV-467): 올린 농가 소식방, 묶이면 그 답장 */
      roomFarmId?: string;
      roomReplyId?: string;
      bound: boolean;
      createdAt: string;
      dataUrl: string;
    }
  >;
  idempotency: Record<
    string,
    { fingerprint: string; status: number; body: unknown }
  >;
};

// 8: 농가 입금 계좌·입금 대기 주문 필드(DEV-68). 이전 state.json은 설정 › 데모 데이터 초기화 또는 파일 삭제 후 다시 시작
// 9: 소비자 farmclub 문의 대화방 supportRooms(DEV-150)
const DB_VERSION = 10;
let cache: DB | null = null;
let persistence = {
  read: () => readStore("mock-db"),
  write: (value: string) => writeStore("mock-db", value),
};
/** Inject disk persistence for the local shared Mock server. */
export function configureMockStorage(storage: typeof persistence) {
  persistence = storage;
  cache = null;
}

export function db(): DB {
  if (cache) return cache;
  const raw = persistence.read();
  if (raw) {
    const parsed = JSON.parse(raw) as DB;
    if (parsed.version === 9) {
      for (const order of Object.values(parsed.orders)) {
        if (order.status === "RESERVED" && order.paidAt) order.status = "PREPARING";
      }
      parsed.version = DB_VERSION;
      persistence.write(JSON.stringify(parsed));
    }
    if (parsed.version !== DB_VERSION)
      throw new Error(
        "Mock schema changed: back up and explicitly migrate/reset local data before starting.",
      );
    initializeEngagement(parsed);
    cache = parsed;
    return cache;
  }
  cache = seed();
  initializeEngagement(cache);
  save();
  return cache;
}
export function save() {
  if (cache) persistence.write(JSON.stringify(cache));
}
export function reset() {
  cache = seed();
  initializeEngagement(cache);
  save();
}
/** Backfill only observable saved follows; fixture followerCount is never an ordinal. */
function initializeEngagement(d: DB) {
  if (d.followReceipts === undefined) {
    const next: Record<string, number> = {};
    d.followReceipts = [...d.follows]
      .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? "") || a.userId.localeCompare(b.userId))
      .map(f => ({ ...f, createdAt: f.createdAt ?? "1970-01-01T00:00:00.000Z", fanNumber: next[f.farmId] = (next[f.farmId] ?? 0) + 1 }));
  }
  d.verifiedReviews ??= {};
  d.farmReports ??= [];
}
export function nextId(prefix: string) {
  const d = db();
  d.seq += 1;
  return `${prefix}-${d.seq}`;
}
export const nowIso = () => new Date().toISOString();

/* ---------------- seed ---------------- */

const P = (f: string) => `/photos/${f}`;
const at = (date: string, time = "10:00") =>
  new Date(`${date}T${time}:00+09:00`).toISOString();
/** farmclub 문의 대화방 환영 메시지. server/app/messaging/support.py WELCOME과 같다(DEV-111) */
export const SUPPORT_WELCOME =
  "안녕하세요, farmclub 운영팀이에요. 농가 가입을 환영해요!\n" +
  "앱을 쓰다가 모르는 게 생기면 언제든 이 대화방에 편하게 남겨 주세요. " +
  "운영팀이 확인하고 답해 드릴게요.\n" +
  "화면 오른쪽 위 ? 버튼을 누르면 사용 안내도 처음부터 다시 볼 수 있어요.";
/** 정지·반려 농가가 방 없이 처음 문의 화면을 열 때의 첫 메시지. server support.py SUSPENDED_FIRST·REJECTED_FIRST와 같다(DEV-209) */
export const SUSPENDED_FIRST =
  "안녕하세요, farmclub 운영팀이에요.\n" +
  "계정 정지에 궁금한 점이나 이의가 있으면 이 대화방에 남겨 주세요. " +
  "운영팀이 확인하고 답해 드릴게요.";
export const REJECTED_FIRST =
  "안녕하세요, farmclub 운영팀이에요.\n" +
  "신청 결과에 궁금한 점이 있으면 이 대화방에 남겨 주세요. 확인하고 답해 드릴게요.";
/** 소비자 farmclub 문의 대화방 환영 메시지. server/app/messaging/support.py CONSUMER_WELCOME과 같다(DEV-150) */
export const CONSUMER_WELCOME =
  "안녕하세요, farmclub 운영팀이에요. 가입을 환영해요!\n" +
  "주문·입금·배송이나 앱을 쓰다가 궁금한 점이 생기면 언제든 이 대화방에 편하게 남겨 주세요. " +
  "운영팀이 확인하고 답해 드릴게요.\n" +
  "상품이나 농가에 대한 질문은 그 농가와의 1:1 채팅에서 물어보면 더 빨리 답을 받을 수 있어요.";
/** 소비자 가입 때 farmclub 문의 대화방을 연다. 처음 만들 때만 환영 메시지를 넣는다(DEV-150) */
export function ensureConsumerSupport(d: DB, userId: string, createdAt = nowIso()) {
  return (d.supportRooms[userId] ??= {
    // 시드 중에도 부르므로 nextId(전역 db) 대신 받은 d의 순번을 쓴다
    messages: [msg(`m-${++d.seq}`, "OPERATOR", CONSUMER_WELCOME, createdAt)],
    userLastRead: null,
  });
}
const msg = (
  id: string,
  senderType: ChatMessage["senderType"],
  body: string,
  createdAt: string,
  extra: Partial<ChatMessage> = {},
): ChatMessage => ({
  messageId: id,
  senderType,
  body,
  photos: [],
  createdAt,
  sourceSummary: null,
  handoffStatus: null,
  masked: false,
  ...extra,
});

const OPT5: ProductOption = {
  optionId: "opt-5",
  label: "5kg",
  weightKg: 5,
  note: "약 35~45과",
};
const OPT10: ProductOption = {
  optionId: "opt-10",
  label: "10kg",
  weightKg: 10,
  note: "약 70~90과",
};

function stage(
  seq: number,
  name: string,
  startsAt: string,
  endsAt: string,
  options: Stage["options"],
): Stage {
  return {
    stageId: `st-${seq}-${startsAt}`,
    seq,
    name,
    startsAt,
    endsAt,
    options,
  };
}

const KANG_INFO = {
  origin: "제주 서귀포",
  producer: "강씨네 귤밭 강○○",
  size: "5kg(약 35~45과) / 10kg",
  packedAt: "출하 당일",
  storage: "서늘하고 통풍되는 곳",
  contact: "farmclub 고객센터",
};

function product(
  p: Partial<ProductRec> & Pick<ProductRec, "productId" | "farmId" | "name">,
): ProductRec {
  return {
    variety: "",
    description: "",
    photos: [],
    grade: null,
    expectedBrix: null,
    measuredBrix: null,
    measuredBrixAt: null,
    brixRecordCount: 0,
    farmerNote: "",
    options: [OPT5],
    stages: [],
    approvedSupplyGrams: 0,
    salesLimitGrams: 0,
    salesPaused: false,
    version: 1,
    shippingFeeType: "FREE",
    shippingFee: 0,
    remoteAreaFee: 3000,
    maxQuantityPerOrder: 3,
    deliveryWindow: null,
    maxDelayUntil: null,
    info: KANG_INFO,
    status: "DRAFT",
    rejectReason: null,
    reservedCount: 0,
    updatedAt: at("2026-10-06"),
    ...p,
  };
}

const BUYERS = [
  "최지우",
  "정하늘",
  "윤서연",
  "장민호",
  "임수아",
  "한도윤",
  "오지민",
  "서예린",
  "신우진",
  "권나연",
  "황보람",
  "안태민",
  "송하은",
  "류지환",
  "전소율",
];
const CITIES = [
  "서울 송파구 올림픽로 300",
  "경기 성남시 분당구 판교역로 166",
  "인천 연수구 송도과학로 32",
  "대구 수성구 동대구로 100",
  "광주 서구 상무중앙로 61",
  "울산 남구 삼산로 200",
];

export function seed(): DB {
  const d: DB = {
    version: DB_VERSION,
    capacityRequests: [],
    threadMeta: {},
    supportRooms: {},
    aiSettings: {},
    aiHistory: [],
    inquiries: [],
    threadOrderContexts: [],
    attachments: {},
    roomReplies: [],
    seq: 1000,
    users: {
      // farmclub 문의 대화방의 운영팀 계정(DEV-111)
      [SUPPORT_ID]: {
        userId: SUPPORT_ID,
        name: "farmclub",
        role: "ADMIN",
        farmId: null,
      },
      "u-minji": {
        userId: "u-minji",
        name: "김민지",
        role: "CONSUMER",
        farmId: null,
      },
      "u-seojun": {
        userId: "u-seojun",
        name: "이서준",
        role: "CONSUMER",
        farmId: null,
      },
      "u-kang": {
        userId: "u-kang",
        name: "강영수",
        role: "PRODUCER",
        farmId: "f-kang",
      },
      "u-misook": {
        userId: "u-misook",
        name: "오미숙",
        role: "PRODUCER",
        farmId: "f-wimi",
      },
      "u-soonja": {
        userId: "u-soonja",
        name: "박순자",
        role: "PRODUCER",
        farmId: "f-reject",
      },
      "u-taeho": {
        userId: "u-taeho",
        name: "최태호",
        role: "PRODUCER",
        farmId: "f-stop",
      },
      "u-new": {
        userId: "u-new",
        name: "신규 생산자",
        role: "PRODUCER",
        farmId: null,
      },
    },
    tokens: {},
    farms: {
      "f-kang": {
        farmId: "f-kang",
        ownerId: "u-kang",
        name: "강씨네 귤밭",
        region: "제주 서귀포",
        photo: P("farmer.jpg"),
        followerCount: 128,
        status: "APPROVED",
        intro:
          "3대째 효돈 하우스 감귤. 밭 소식은 일주일에 두 번, 당도는 잴 때마다 올려요.",
        // DEV-534: 농가 정보 '우리 밭 이야기'(농가 상세 페이지) 미리보기용
        detailContent: {
          blocks: [
            { id: "kang-story-1", type: "image", uri: P("greenhouse.jpg"), alt: "강씨네 귤밭 하우스" },
            { id: "kang-story-2", type: "text", title: "3대째 지켜 온 효돈 하우스", body: "할아버지가 심은 나무에서 아직도 귤을 땁니다. 하우스 안은 낮 25도, 밤 10도를 넘지 않게 맞춰 천천히 익혀요." },
            { id: "kang-story-3", type: "image", uri: P("basket.jpg"), alt: "수확한 하우스 감귤" },
            { id: "kang-story-4", type: "text", title: "당도는 잴 때마다 올려요", body: "수확 전 매주 같은 나무 열 그루의 당도를 재서 소식방에 올립니다." },
          ],
        },
        mainItems: "하우스 감귤, 레드향",
        phone: "010-2222-3333",
        bankName: "제주은행",
        accountNumber: "101-23-456789",
        accountHolder: "강영수",
        rejectReason: null,
        suspendReason: null,
        submittedAt: at("2026-09-01"),
        decidedAt: at("2026-09-03"),
      },
      "f-halla": {
        farmId: "f-halla",
        ownerId: "u-halla",
        name: "한라네 과수원",
        region: "제주 제주시",
        photo: P("harvest-hand.jpg"),
        followerCount: 86,
        status: "APPROVED",
        intro: "노지에서 햇볕 듬뿍 받고 자란 귤을 보내요.",
        mainItems: "노지 감귤",
        phone: "010-4444-5555",
        bankName: "농협",
        accountNumber: "302-0123-4567-89",
        accountHolder: "한○○",
        rejectReason: null,
        suspendReason: null,
        submittedAt: at("2026-09-02"),
        decidedAt: at("2026-09-04"),
      },
      "f-hyodon": {
        farmId: "f-hyodon",
        ownerId: "u-hyodon",
        name: "효돈 하우스농원",
        region: "제주 서귀포",
        photo: P("greenhouse-aisle.jpg"),
        followerCount: 41,
        status: "APPROVED",
        intro: "작은 하우스에서 한 그루씩 돌봐요.",
        mainItems: "하우스 감귤",
        phone: "010-6666-7777",
        bankName: "국민은행",
        accountNumber: "123456-01-234567",
        accountHolder: "고○○",
        rejectReason: null,
        suspendReason: null,
        submittedAt: at("2026-09-05"),
        decidedAt: at("2026-09-07"),
      },
      "f-namwon": {
        farmId: "f-namwon",
        ownerId: "u-namwon",
        name: "남원 귤빛농원",
        region: "제주 남원",
        photo: P("branch.jpg"),
        followerCount: 19,
        status: "APPROVED",
        intro: "11월에 첫 상품을 올릴 예정이에요.",
        mainItems: "노지 감귤",
        phone: "010-8888-9999",
        bankName: "농협",
        accountNumber: "351-0987-6543-21",
        accountHolder: "남○○",
        rejectReason: null,
        suspendReason: null,
        submittedAt: at("2026-09-10"),
        decidedAt: at("2026-09-12"),
      },
      "f-wimi": {
        farmId: "f-wimi",
        ownerId: "u-misook",
        name: "위미 감귤농장",
        region: "제주 서귀포시 남원읍",
        photo: null,
        followerCount: 0,
        status: "PENDING",
        intro: "",
        mainItems: "노지 감귤, 레드향",
        phone: "010-4321-8765",
        bankName: null,
        accountNumber: null,
        accountHolder: null,
        rejectReason: null,
        suspendReason: null,
        submittedAt: at("2026-10-07"),
        decidedAt: null,
      },
      "f-reject": {
        farmId: "f-reject",
        ownerId: "u-soonja",
        name: "하례 귤밭",
        region: "제주 서귀포",
        photo: null,
        followerCount: 0,
        status: "REJECTED",
        intro: "",
        mainItems: "노지 감귤",
        phone: "010-1111-0000",
        bankName: null,
        accountNumber: null,
        accountHolder: null,
        rejectReason:
          "적어 주신 번호로 세 번 연락했지만 닿지 않았어요. 받을 수 있는 번호로 다시 신청해 주세요.",
        suspendReason: null,
        submittedAt: at("2026-10-05"),
        decidedAt: at("2026-10-09"),
      },
      "f-stop": {
        farmId: "f-stop",
        ownerId: "u-taeho",
        name: "신례 감귤원",
        region: "제주 서귀포",
        photo: null,
        followerCount: 12,
        status: "SUSPENDED",
        intro: "",
        mainItems: "하우스 감귤",
        phone: "010-2020-3030",
        bankName: null,
        accountNumber: null,
        accountHolder: null,
        rejectReason: null,
        suspendReason: "메시지에 연락처를 적어 직거래를 유도했어요 (10월 9일)",
        submittedAt: at("2026-09-01"),
        decidedAt: at("2026-09-02"),
      },
    },
    follows: [
      { userId: "u-minji", farmId: "f-kang" },
      { userId: "u-minji", farmId: "f-halla" },
      { userId: "u-minji", farmId: "f-hyodon" },
    ],
    products: {
      "p-house": product({
        productId: "p-house",
        farmId: "f-kang",
        detailContent: {
          blocks: [
            {
              id: "farm-story",
              type: "image",
              uri: P("farm-story.png"),
              alt: "강씨네 귤밭 농가 이야기 · AI 샘플 이미지",
            },
          ],
        },
        name: "하우스 감귤 5kg / 10kg",
        variety: "궁천조생",
        photos: [P("basket.jpg"), P("greenhouse.jpg")],
        grade: "특",
        expectedBrix: 12,
        measuredBrix: 11.8,
        measuredBrixAt: at("2026-10-05", "09:40"),
        brixRecordCount: 5,
        status: "PUBLISHED",
        reservedCount: 37,
        description:
          "효돈 하우스에서 물을 아껴 키운 감귤이에요. 10월 말부터 당도 측정값을 소식으로 올리고, 수확이 시작되면 실측 당도를 표시해요. 원물 그대로 선별해 보내드려요.",
        farmerNote:
          "물을 아껴 키워서 단맛이 꽉 찹니다. 수확하는 날 원물 그대로 선별해 보내드려요.",
        options: [OPT5, OPT10],
        stages: [
          stage(1, "1단계", "2026-10-01", "2026-10-12", {
            "opt-5": { price: 29000, quantity: 80, reservedCount: 38 },
            "opt-10": { price: 55000, quantity: 20, reservedCount: 6 },
          }),
          stage(2, "2단계", "2026-10-13", "2026-11-05", {
            "opt-5": { price: 33000, quantity: 60, reservedCount: 0 },
            "opt-10": { price: 62000, quantity: 25, reservedCount: 0 },
          }),
          stage(3, "3단계", "2026-11-06", "2026-11-09", {
            "opt-5": { price: 36000, quantity: 40, reservedCount: 0 },
            "opt-10": { price: 68000, quantity: 15, reservedCount: 0 },
          }),
        ],
        deliveryWindow: { start: "2026-11-10", end: "2026-11-20" },
        maxDelayUntil: "2026-11-30",
      }),
      "p-redhyang": product({
        productId: "p-redhyang",
        farmId: "f-kang",
        name: "레드향 3kg",
        variety: "레드향",
        photos: [P("tangerine-box.jpg")],
        grade: "상",
        expectedBrix: 13,
        brixRecordCount: 2,
        status: "PUBLISHED",
        reservedCount: 60,
        description: "두툼한 껍질 속 진한 레드향이에요.",
        farmerNote: "올해 레드향은 알이 굵어요.",
        options: [{ optionId: "opt-3", label: "3kg", weightKg: 3 }],
        stages: [
          stage(1, "1단계", "2026-10-01", "2026-10-31", {
            "opt-3": { price: 32000, quantity: 60, reservedCount: 60 },
          }),
          stage(2, "2단계", "2026-11-01", "2026-11-30", {
            "opt-3": { price: 36000, quantity: 40, reservedCount: 0 },
          }),
        ],
        deliveryWindow: { start: "2026-12-20", end: "2026-12-30" },
        maxDelayUntil: "2027-01-10",
      }),
      "p-cheonhye": product({
        productId: "p-cheonhye",
        farmId: "f-kang",
        name: "천혜향 3kg",
        variety: "천혜향",
        photos: [P("tangerine-sky.jpg")],
        status: "REJECTED",
        rejectReason: "받는 시기가 비어 있어요",
        options: [{ optionId: "opt-3", label: "3kg", weightKg: 3 }],
      }),
      "p-cheonggyeon": product({
        productId: "p-cheonggyeon",
        farmId: "f-kang",
        name: "청견 5kg",
        variety: "청견",
        photos: [P("branch.jpg")],
        status: "PENDING_APPROVAL",
        deliveryWindow: { start: "2027-01-10", end: "2027-01-20" },
        maxDelayUntil: "2027-01-31",
        updatedAt: at("2026-10-06"),
        stages: [
          stage(1, "1단계", "2026-10-15", "2026-11-15", {
            "opt-5": { price: 27000, quantity: 50, reservedCount: 0 },
          }),
        ],
      }),
      "p-hallabong": product({
        productId: "p-hallabong",
        farmId: "f-kang",
        name: "한라봉 5kg",
        variety: "한라봉",
        photos: [P("basket-floor.jpg")],
        status: "DRAFT",
        description: "꼭지가 볼록한 한라봉이에요.",
      }),
      "p-josaeng": product({
        productId: "p-josaeng",
        farmId: "f-kang",
        name: "조생 감귤 5kg",
        variety: "조생",
        photos: [P("orchard-crate.jpg")],
        status: "CLOSED",
        reservedCount: 52,
        stages: [
          stage(1, "1단계", "2026-08-20", "2026-09-30", {
            "opt-5": { price: 21000, quantity: 60, reservedCount: 52 },
          }),
        ],
        deliveryWindow: { start: "2026-09-25", end: "2026-10-05" },
        maxDelayUntil: "2026-10-15",
      }),
      "p-noji": product({
        productId: "p-noji",
        farmId: "f-halla",
        name: "노지 감귤 10kg",
        variety: "온주밀감",
        photos: [P("tangerine-sky.jpg")],
        grade: "상",
        expectedBrix: 11,
        brixRecordCount: 1,
        status: "PUBLISHED",
        reservedCount: 12,
        description: "노지에서 자란 새콤달콤한 귤이에요.",
        farmerNote: "아침 이슬 마르면 바로 땁니다.",
        options: [OPT10],
        stages: [
          stage(1, "1단계", "2026-10-01", "2026-10-25", {
            "opt-10": { price: 24000, quantity: 40, reservedCount: 12 },
          }),
          stage(2, "2단계", "2026-10-26", "2026-11-20", {
            "opt-10": { price: 27000, quantity: 40, reservedCount: 0 },
          }),
        ],
        deliveryWindow: { start: "2026-12-01", end: "2026-12-15" },
        maxDelayUntil: "2026-12-31",
        info: {
          ...KANG_INFO,
          origin: "제주 제주시",
          producer: "한라네 과수원 한○○",
          size: "10kg(약 70~90과)",
        },
      }),
      "p-hyodon": product({
        productId: "p-hyodon",
        farmId: "f-hyodon",
        name: "하우스 감귤 3kg",
        variety: "궁천조생",
        photos: [P("greenhouse-aisle.jpg")],
        grade: "특",
        expectedBrix: 12,
        brixRecordCount: 3,
        status: "PUBLISHED",
        reservedCount: 7,
        description: "작은 하우스에서 한 그루씩 돌본 감귤이에요.",
        farmerNote: "작지만 달아요.",
        options: [{ optionId: "opt-3", label: "3kg", weightKg: 3 }],
        stages: [
          stage(1, "1단계", "2026-10-01", "2026-10-16", {
            "opt-3": { price: 19000, quantity: 30, reservedCount: 7 },
          }),
          stage(2, "2단계", "2026-10-17", "2026-11-10", {
            "opt-3": { price: 22000, quantity: 30, reservedCount: 0 },
          }),
        ],
        deliveryWindow: { start: "2026-11-15", end: "2026-11-25" },
        maxDelayUntil: "2026-12-05",
        info: {
          ...KANG_INFO,
          producer: "효돈 하우스농원 고○○",
          size: "3kg(약 20~25과)",
        },
      }),
    },
    news: [
      {
        broadcastId: "n-1",
        farmId: "f-kang",
        createdAt: at("2026-10-07", "08:30"),
        body: "첫 바구니 따봤어요. 아직 신맛이 조금 남아서 일주일 더 기다립니다.",
        photos: [P("basket.jpg")],
        visibility: "FOLLOWERS",
        baseReactions: 42,
      },
      {
        broadcastId: "n-2",
        farmId: "f-kang",
        createdAt: at("2026-10-05", "09:40"),
        body: "하우스 안 온도가 잘 유지돼서 실측 11.8Brix 나왔어요. 10일 전후로 첫 수확 시작합니다.",
        photos: [P("greenhouse.jpg")],
        visibility: "PUBLIC",
        baseReactions: 127,
      },
      {
        broadcastId: "n-3",
        farmId: "f-halla",
        createdAt: at("2026-10-04", "18:10"),
        body: "태풍 지나가고 밭 둘러봤는데 낙과가 거의 없어요. 걱정해 주셔서 감사합니다.",
        photos: [],
        visibility: "PUBLIC",
        baseReactions: 54,
      },
      {
        broadcastId: "n-4",
        farmId: "f-hyodon",
        createdAt: at("2026-10-02", "11:00"),
        body: "하우스 통로 정리 끝. 이제 한 그루씩 열매 솎기 들어가요.",
        photos: [P("greenhouse-aisle.jpg")],
        visibility: "PUBLIC",
        baseReactions: 23,
      },
    ],
    reactions: [{ broadcastId: "n-2", userId: "u-minji" }],
    threads: {
      "f-kang:u-minji": [
        msg(
          "m-1",
          "CONSUMER",
          "지금 당도 얼마예요? 10kg도 같은 귤인가요?",
          at("2026-10-06", "15:12"),
        ),
        msg(
          "m-2",
          "AI",
          "10월 5일 실측 당도는 11.8Brix예요. 5kg과 10kg은 같은 하우스 감귤이고, 10kg은 55,000원이에요.",
          at("2026-10-06", "15:12"),
          { sourceSummary: "10월 5일 소식 · 상품 정보" },
        ),
        msg(
          "m-3",
          "CONSUMER",
          "12일 이후에 받을 수 있게 맞춰주실 수 있나요?",
          at("2026-10-06", "15:15"),
        ),
        msg(
          "m-4",
          "AI",
          "AI가 답하기 어려운 질문이라 농가에 답변을 요청했어요. 농가가 답하면 여기서 볼 수 있어요.",
          at("2026-10-06", "15:15"),
          { handoffStatus: "FORWARDED" },
        ),
        msg(
          "m-5",
          "PRODUCER",
          "네, 12일 이후 출하로 맞춰드릴게요. 급하면 ●●●-●●●●-●●●●로 연락 주세요.",
          at("2026-10-07", "08:05"),
          { masked: true },
        ),
      ],
      "f-halla:u-minji": [
        msg(
          "m-6",
          "CONSUMER",
          "10kg은 몇 개쯤 들어있어요?",
          at("2026-10-06", "20:01"),
        ),
        msg("m-7", "AI", "10kg은 약 70~90과예요.", at("2026-10-06", "20:01"), {
          sourceSummary: "상품 정보",
        }),
      ],
      "f-hyodon:u-minji": [
        msg(
          "m-8",
          "CONSUMER",
          "택배사는 어디로 보내세요?",
          at("2026-10-02", "13:20"),
        ),
      ],
      "f-kang:u-seojun": [
        msg(
          "m-9",
          "CONSUMER",
          "농약은 언제 마지막으로 치셨어요?",
          at("2026-10-06", "10:02"),
        ),
        msg(
          "m-10",
          "AI",
          "AI가 답하기 어려운 질문이라 농가에 답변을 요청했어요. 농가가 답하면 여기서 볼 수 있어요.",
          at("2026-10-06", "10:02"),
          { handoffStatus: "FORWARDED" },
        ),
      ],
      "f-kang:u-buyer-park": [
        msg(
          "m-11",
          "CONSUMER",
          "10박스 사면 좀 깎아주실 수 있나요?",
          at("2026-10-05", "16:40"),
        ),
        msg(
          "m-12",
          "AI",
          "AI가 답하기 어려운 질문이라 농가에 답변을 요청했어요. 농가가 답하면 여기서 볼 수 있어요.",
          at("2026-10-05", "16:40"),
          { handoffStatus: "FORWARDED" },
        ),
      ],
    },
    unread: { "f-kang:u-minji": 1, "f-halla:u-minji": 1 },
    escalations: [
      {
        escalationId: "e-1",
        farmId: "f-kang",
        consumerId: "u-minji",
        consumerName: "김○○",
        context: "하우스 감귤 5kg 예약",
        question: "12일 이후에 받을 수 있게 맞춰주실 수 있나요?",
        reason: "배송 날짜 약속은 농가만 할 수 있어요",
        createdAt: at("2026-10-06", "15:15"),
        status: "OPEN",
        answer: null,
      },
      {
        escalationId: "e-2",
        farmId: "f-kang",
        consumerId: "u-seojun",
        consumerName: "이○○",
        context: null,
        question: "농약은 언제 마지막으로 치셨어요?",
        reason: "재배 방식은 농가가 직접 답해야 해요",
        createdAt: at("2026-10-06", "10:02"),
        status: "OPEN",
        answer: null,
      },
      {
        escalationId: "e-3",
        farmId: "f-kang",
        consumerId: "u-buyer-park",
        consumerName: "박○○",
        context: null,
        question: "10박스 사면 좀 깎아주실 수 있나요?",
        reason: "가격 흥정은 AI가 답하지 않아요",
        createdAt: at("2026-10-05", "16:40"),
        status: "OPEN",
        answer: null,
      },
    ],
    orders: {},
    addresses: {
      "u-minji": [
        {
          addressId: "a-1",
          recipientName: "김민지",
          recipientPhone: "010-2345-6789",
          postalCode: "04001",
          address: "서울 마포구 월드컵북로 12",
          addressDetail: "302호",
          isDefault: true,
        },
        {
          addressId: "a-2",
          recipientName: "김민지",
          recipientPhone: "010-2345-6789",
          postalCode: "04524",
          address: "서울 중구 세종대로 110",
          addressDetail: "7층",
          label: "회사",
          isDefault: false,
        },
      ],
    },
    drafts: {},
    idempotency: {},
  };

  // 소비자 김민지 주문 4건
  const house = d.products["p-house"];
  const mk = (
    o: Partial<OrderRec> &
      Pick<
        OrderRec,
        | "orderId"
        | "orderNo"
        | "consumerId"
        | "buyerName"
        | "productId"
        | "optionId"
        | "quantity"
        | "unitPrice"
        | "status"
        | "createdAt"
      >,
  ): OrderRec => ({
    unitWeightGrams: 0,
    releasedQuantity: 0,
    stageId: d.products[o.productId].stages[0]?.stageId ?? "",
    shippingFee: 0,
    remoteAreaFee: 0,
    recipientName: o.buyerName,
    recipientPhone: "010-2345-6789",
    postalCode: "04001",
    address: "서울 마포구 월드컵북로 12",
    addressDetail: "302호",
    deliveryWindow: d.products[o.productId].deliveryWindow ?? {
      start: TODAY,
      end: TODAY,
    },
    proposedDeliveryWindow: null,
    deliveryNote: null,
    carrier: null,
    trackingNumber: null,
    paidAt: o.createdAt,
    shippedAt: null,
    deliveredAt: null,
    refundedAt: null,
    refundReason: null,
    depositDueAt: null,
    depositReportedAt: null,
    cancelReason: null,
    refundSettledAt: null,
    ...o,
  });
  const list: OrderRec[] = [
    mk({
      orderId: "o-42",
      orderNo: "FC-1007-0042",
      consumerId: "u-minji",
      buyerName: "김민지",
      productId: "p-house",
      optionId: "opt-5",
      quantity: 2,
      unitPrice: 29000,
      status: "PREPARING",
      createdAt: at("2026-10-07", "09:12"),
      deliveryNote: "문 앞에 두고 벨 눌러 주세요",
    }),
    mk({
      orderId: "o-11",
      orderNo: "FC-0921-0011",
      consumerId: "u-minji",
      buyerName: "김민지",
      productId: "p-noji",
      optionId: "opt-10",
      quantity: 1,
      unitPrice: 24000,
      status: "PREPARING",
      createdAt: at("2026-09-21"),
      proposedDeliveryWindow: { start: "2026-12-08", end: "2026-12-22" },
    }),
    mk({
      orderId: "o-07",
      orderNo: "FC-0918-0007",
      consumerId: "u-minji",
      buyerName: "김민지",
      productId: "p-josaeng",
      optionId: "opt-5",
      quantity: 1,
      unitPrice: 21000,
      status: "DELIVERED",
      createdAt: at("2026-09-18"),
      shippedAt: at("2026-10-02"),
      deliveredAt: at("2026-10-04"),
      carrier: "CJ",
      trackingNumber: "6012-3456-7001",
    }),
    mk({
      orderId: "o-03",
      orderNo: "FC-0915-0003",
      consumerId: "u-minji",
      buyerName: "김민지",
      productId: "p-redhyang",
      optionId: "opt-3",
      quantity: 1,
      unitPrice: 32000,
      status: "REFUNDED",
      createdAt: at("2026-09-15"),
      refundedAt: at("2026-09-28"),
      refundReason: "직접 취소(출하 전)",
    }),
    mk({
      orderId: "o-40",
      orderNo: "FC-1006-0040",
      consumerId: "u-buyer-choi",
      buyerName: "최유진",
      productId: "p-house",
      optionId: "opt-5",
      quantity: 2,
      unitPrice: 29000,
      status: "PREPARING",
      createdAt: at("2026-10-06", "18:20"),
      postalCode: "06236",
      address: "서울 강남구 테헤란로 152",
      addressDetail: "15층",
      recipientPhone: "010-6789-2345",
    }),
    mk({
      orderId: "o-38",
      orderNo: "FC-1006-0038",
      consumerId: "u-seojun",
      buyerName: "이서준",
      productId: "p-house",
      optionId: "opt-10",
      quantity: 1,
      unitPrice: 55000,
      status: "PREPARING",
      createdAt: at("2026-10-06", "14:05"),
      postalCode: "48094",
      address: "부산 해운대구 해운대로 570",
      addressDetail: "1203호",
      recipientPhone: "010-3456-7890",
    }),
    mk({
      orderId: "o-35",
      orderNo: "FC-1006-0035",
      consumerId: "u-buyer-park",
      buyerName: "박지윤",
      productId: "p-house",
      optionId: "opt-5",
      quantity: 1,
      unitPrice: 29000,
      status: "PREPARING",
      createdAt: at("2026-10-06", "10:30"),
      postalCode: "34141",
      address: "대전 유성구 대학로 99",
      addressDetail: "",
      recipientPhone: "010-5678-1234",
    }),
  ];
  // 하우스 감귤 주문 40건 = 시드 표: 예약 완료 30 · 출하 준비 7 · 출하 3, 5kg 34건 38박스 · 10kg 6건 6박스, 소비자 37명.
  // 출하 준비 목록은 10월 6일까지 들어온 주문만이다.
  type G = {
    id: string;
    consumerId: string;
    name: string;
    opt: "opt-5" | "opt-10";
    qty: number;
    status: OrderStatus;
    date: string;
    carrier?: Carrier;
  };
  const g: G[] = [
    {
      id: "o-g0",
      consumerId: "u-g0",
      name: "최지우",
      opt: "opt-5",
      qty: 2,
      status: "PREPARING",
      date: "2026-10-05",
    },
    {
      id: "o-g1",
      consumerId: "u-g1",
      name: "정하늘",
      opt: "opt-10",
      qty: 1,
      status: "PREPARING",
      date: "2026-10-05",
    },
    {
      id: "o-g2",
      consumerId: "u-g2",
      name: "윤서연",
      opt: "opt-5",
      qty: 1,
      status: "PREPARING",
      date: "2026-10-04",
    },
    {
      id: "o-g3",
      consumerId: "u-g3",
      name: "장민호",
      opt: "opt-5",
      qty: 1,
      status: "PREPARING",
      date: "2026-10-03",
    },
    {
      id: "o-g4",
      consumerId: "u-g4",
      name: "임수아",
      opt: "opt-5",
      qty: 1,
      status: "SHIPPED",
      date: "2026-10-01",
      carrier: "CJ",
    },
    {
      id: "o-g5",
      consumerId: "u-g5",
      name: "한도윤",
      opt: "opt-10",
      qty: 1,
      status: "SHIPPED",
      date: "2026-10-01",
      carrier: "EPOST",
    },
    {
      id: "o-g6",
      consumerId: "u-g6",
      name: "오지민",
      opt: "opt-5",
      qty: 1,
      status: "SHIPPED",
      date: "2026-10-02",
      carrier: "HANJIN",
    },
  ];
  BUYERS.slice(7).forEach((name, k) => {
    const i = k + 7;
    g.push({
      id: `o-g${i}`,
      consumerId: `u-g${i}`,
      name,
      opt: i % 2 === 1 && i < 12 ? "opt-10" : "opt-5",
      qty: i === 8 ? 2 : 1,
      status: "PREPARING",
      date: `2026-10-0${2 + (k % 5)}`,
    });
  });
  for (let i = 0; i < 21; i += 1) {
    // 마지막 3건은 이미 주문한 소비자의 두 번째 주문(40건, 37명)
    const repeat = i >= 18 ? g[7 + (i - 18) * 2] : null;
    g.push({
      id: `o-r${i}`,
      consumerId: repeat ? repeat.consumerId : `u-r${i}`,
      name: repeat ? repeat.name : `예약자${i + 1}`,
      opt: "opt-5",
      qty: 1,
      status: "PREPARING",
      date: `2026-10-0${1 + (i % 7)}`,
    });
  }
  // 주문 번호는 날짜순으로 1번부터. 35·38·40·42는 예시 주문이 쓴다.
  g.sort((x, y) =>
    x.date === y.date ? x.id.localeCompare(y.id) : x.date.localeCompare(y.date),
  );
  let n = 0;
  g.forEach((o, k) => {
    do n += 1;
    while ([35, 38, 40, 42].includes(n));
    const mmdd = o.date.slice(5).replace("-", "");
    const shipped = o.status === "SHIPPED";
    list.push(
      mk({
        orderId: o.id,
        orderNo: `FC-${mmdd}-${String(n).padStart(4, "0")}`,
        consumerId: o.consumerId,
        buyerName: o.name,
        productId: "p-house",
        optionId: o.opt,
        quantity: o.qty,
        unitPrice: o.opt === "opt-10" ? 55000 : 29000,
        status: o.status,
        createdAt: at(
          o.date,
          `${String(9 + (k % 10)).padStart(2, "0")}:${String((k * 7) % 60).padStart(2, "0")}`,
        ),
        postalCode: "06000",
        address: CITIES[k % CITIES.length],
        addressDetail: `${100 + k}호`,
        recipientName: o.name,
        recipientPhone: `010-${1000 + k * 37}-${2000 + k * 53}`,
        carrier: shipped ? (o.carrier ?? "CJ") : null,
        trackingNumber: shipped ? `6012-3456-${7100 + k}` : null,
        shippedAt: shipped ? at("2026-10-06", "17:00") : null,
      }),
    );
  });
  list.forEach((o) => {
    o.deliveryWindow =
      o.productId === "p-house"
        ? (house.deliveryWindow as { start: string; end: string })
        : o.deliveryWindow;
    d.orders[o.orderId] = o;
  });
  // Explicit demo capacity allocation; not a conversion rule for real farm approvals.
  const capacity: Record<string, number> = {
    "p-house": 2400000,
    "p-redhyang": 300000,
    "p-josaeng": 300000,
    "p-noji": 800000,
    "p-hyodon": 180000,
  };
  for (const p of Object.values(d.products)) {
    if (p.status === "PUBLISHED" || p.status === "CLOSED") {
      p.approvedSupplyGrams = capacity[p.productId];
      p.salesLimitGrams = p.approvedSupplyGrams;
    }
    if (p.status === "PENDING_APPROVAL")
      d.capacityRequests.push({
        requestId: `capacity-${p.productId}`,
        productId: p.productId,
        kind: "INITIAL",
        requestedTotalGrams: 250000,
        status: "PENDING",
        reason: null,
        createdAt: at(TODAY),
        decidedAt: null,
        version: 1,
      });
  }
  for (const o of Object.values(d.orders)) {
    const option = d.products[o.productId]?.options.find(
      (x) => x.optionId === o.optionId,
    );
    if (!option) throw new Error("Seed order has no weight option");
    o.unitWeightGrams = Math.round(option.weightKg * 1000);
    o.releasedQuantity =
      o.status === "REFUNDED" && !o.shippedAt ? o.quantity : 0;
  }
  for (const p of Object.values(d.products)) {
    const orders = Object.values(d.orders).filter(
      (o) =>
        o.productId === p.productId &&
        o.paidAt &&
        o.quantity > o.releasedQuantity,
    );
    p.reservedCount = new Set(orders.map((o) => o.consumerId)).size;
    for (const stage of p.stages)
      for (const [id, allocation] of Object.entries(stage.options))
        allocation.reservedCount = orders
          .filter((o) => o.stageId === stage.stageId && o.optionId === id)
          .reduce((n, o) => n + o.quantity - o.releasedQuantity, 0);
  }
  // Deliberately unallocated current period shows the period-sold-out demo state.
  d.products["p-redhyang"].stages[0].options["opt-3"].quantity = 0;
  for (const farmId of Object.keys(d.farms))
    d.aiSettings[farmId] = {
      enabled: true,
      version: 1,
      smallOrderPolicy: "",
      reservationShippingPolicy: "",
      faqs: [],
      handoffTopics: [],
    };
  // 승인 농가마다 farmclub 문의 대화방과 환영 메시지(DEV-111, 서버 시드와 같다)
  for (const f of Object.values(d.farms))
    if (f.status === "APPROVED")
      d.threads[`${f.farmId}:${SUPPORT_ID}`] = [
        msg(
          `m-welcome-${f.farmId}`,
          "OPERATOR",
          SUPPORT_WELCOME,
          at("2026-10-07", "09:00"),
        ),
      ];
  // 소비자마다 farmclub 문의 대화방(DEV-150, 서버 시드와 같다)
  for (const u of Object.values(d.users))
    if (u.role === "CONSUMER")
      ensureConsumerSupport(d, u.userId, at("2026-10-07", "09:00"));
  for (const [k, messages] of Object.entries(d.threads)) {
    const [farmId, consumerId] = k.split(":");
    d.threadMeta[k] = {
      threadId: `thread-${k}`,
      farmId,
      consumerId,
      aiMode:
        consumerId === SUPPORT_ID ||
        messages.some((m) => m.senderType === "PRODUCER")
          ? "HUMAN"
          : "AUTO",
      version: 1,
      consumerLastReadMessageId: null,
      producerLastReadMessageId: null,
    };
  }
  return d;
}
