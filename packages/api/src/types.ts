import type { EmoticonId } from "./emoticons";
// API 타입. 원본: docs/spec/screens.md 7장, 데이터 모델·주문 상태: docs/spec/tech-design/README.md.
// 디자인에서 더한 필드(reservedCount, brixRecordCount)는 docs/design/README.md "스펙과 다른 점" 2.

import type { OrderConsents } from "./orderConsents";

/** 날짜·시각은 ISO 8601 문자열(UTC 저장, 화면은 Asia/Seoul) */
export type ISODate = string;

export type Paged<T> = { items: T[]; nextCursor: string | null };
export type PageQuery = { cursor?: string | null; limit?: number };

/** 오류 응답 본문 {code, message, details} */
export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "PAYLOAD_TOO_LARGE"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

export type ConflictReason =
  | "WITHDRAW_BLOCKED"
  | "STAGE_CHANGED"
  | "SOLD_OUT"
  /** 한 주문 상한(10박스, DEV-542)을 넘음(details.maxQuantity) */
  | "QUANTITY_LIMIT"
  /** 요청보다 남은 박스가 적음. 1박스 이상 남았을 때만(details.remainingQuantity, DEV-542). 0이면 SOLD_OUT·TOTAL_LIMIT_REACHED */
  | "NOT_ENOUGH_LEFT"
  | "INVALID_TRANSITION"
  | "REVIEW_NOT_AVAILABLE"
  /** DEV-364: 쪽지는 ★ 우리 팬 주문에만 */
  | "NOT_TOP_FAN"
  | "UNDO_CONFLICT"
  | "IDEMPOTENCY_MISMATCH"
  | "SALES_PAUSED"
  | "TOTAL_LIMIT_REACHED"
  | "CAP_BELOW_COMMITTED"
  | "APPROVED_CAP_EXCEEDED"
  | "CAPACITY_REQUEST_PENDING"
  | "VERSION_MISMATCH"
  | "STALE_VERSION"
  | "PERIOD_LOCKED"
  /** 농가가 입금 계좌를 등록하지 않음(DEV-68) */
  | "NO_FARM_ACCOUNT"
  | "NOT_RESUMABLE"
  /** 저장 배송지가 계정당 50개를 넘음(details.limit) */
  | "ADDRESS_LIMIT"
  /** 이미 바로잡은 AI 답변에 '답이 맞아요'(DEV-296) */
  | "ALREADY_CORRECTED"
  /** 상품 초안의 칸이 다른 곳에서 바뀜(details.fields, DEV-361) */
  | "PRODUCT_CHANGED"
  /** 받는 시기 변경에 예약자 동의 확인이 필요(details.reservedCount, R-21, DEV-361) */
  | "DELIVERY_CONSENT_REQUIRED"
  /** 판매페이지 반영의 대표사진·원본 사진 연결이 바뀜. apply-all에서는 판매페이지 대표사진과 상품 초안 사진 첫 장이 달라도(DEV-361) */
  | "PHOTO_CHANGED";
/**
 * 403 FORBIDDEN의 details.reason. 다른 앱 계정의 토큰이면 WRONG_APP(ADR 0010).
 * 첫 가입 온보딩 전에 주문·팔로우·채팅을 부르면 ONBOARDING_REQUIRED(FEAT-01 I2)
 */
export type ForbiddenReason =
  | "WRONG_APP"
  | "ONBOARDING_REQUIRED"
  | "CONSENT_REQUIRED"
  | "TEST_ACCOUNT"
  // 아이디·비밀번호 계정(DEV-363): 임시 비밀번호로 들어와 바꾸기 전
  | "PASSWORD_CHANGE_REQUIRED"
  | "NOT_PASSWORD_ACCOUNT";
/** 401 사유(DEV-363): 아이디·비밀번호 로그인 실패(틀린 아이디·비밀번호를 구분하지 않음) */
export type UnauthenticatedReason = "INVALID_CREDENTIALS";

/** 409 STAGE_CHANGED의 이전(주문서가 본 값·주문 스냅샷)·지금 값(AC-08-8, contracts-1.2 1장) */
export type StageSnapshot = {
  stageId: string | null;
  unitPrice: number | null;
  unitWeightGrams: number | null;
};
export type CurrentStageSnapshot = StageSnapshot & {
  startsAt: string;
  endsAt: string;
};

/** 404에 붙는 이유(DEV-467): 소식방 답장의 고른 소식이 사라짐 · 쓸 수 없는 첨부 사진 */
export type NotFoundReason = "REPLY_TARGET_GONE" | "ATTACHMENT_UNUSABLE";
export type ErrorBody = {
  code: ErrorCode;
  message: string;
  details: {
    fields?: Record<string, string>;
    reason?: ConflictReason | ForbiddenReason | UnauthenticatedReason | NotFoundReason;
    /** STAGE_CHANGED·SOLD_OUT: 고른 옵션 */
    optionId?: string | null;
    previous?: StageSnapshot;
    /** 지금 예약 기간이 없으면 null */
    current?: CurrentStageSnapshot | null;
    nextStageStartsAt?: string | null;
    /** NOT_ENOUGH_LEFT·SOLD_OUT·TOTAL_LIMIT_REACHED: 지금 그 옵션으로 살 수 있는 박스 수(DEV-542) */
    remainingQuantity?: number;
    /** QUANTITY_LIMIT: 한 주문 상한 */
    maxQuantity?: number;
    [k: string]: unknown;
  };
};

/* ---------------- accounts ---------------- */

export type Role = "CONSUMER" | "PRODUCER" | "ADMIN";
export type FarmStatus =
  "NONE" | "PENDING" | "REJECTED" | "APPROVED" | "SUSPENDED";

export type TestAccount = {
  userId: string;
  name: string;
  role: Role;
  farmStatus: FarmStatus;
  farmName: string | null;
};

export type User = {
  userId: string;
  name: string;
  role: Role;
  isTestAccount: boolean;
  /** 관리자 「테스트로 표시」(DEV-107). 화면에는 쓰지 않고 PostHog isTester로만 보낸다(DEV-504) */
  opsTester?: boolean;
  farmId: string | null;
  farmStatus: FarmStatus;
  /** 정지 사유(farmStatus=SUSPENDED) */
  suspendReason?: string | null;
  /** 농가에 보이는 표시 이름(온보딩에서 입력). 없으면 이름을 가려 보여 준다 */
  nickname?: string | null;
  /** 카카오계정 이메일(연락용, 식별은 카카오 회원번호) */
  email?: string | null;
  /** 휴대폰 번호(온보딩에서 입력) */
  phone?: string;
  /** 첫 가입 온보딩(SCR-06)이 남았는가. 소비자 카카오 계정만 true가 될 수 있다 */
  needsOnboarding?: boolean;
  /** 지금 버전의 필수 동의(약관·개인정보, 소비자는 만 14세 포함)가 빠졌는가(DEV-113). 테스트 계정은 false */
  consentRequired?: boolean;
  /** 원산지 표시제도 안내 지금 버전을 읽은 시각(DEV-121). 생산자만, 안 읽었으면 null */
  originNoticeReadAt?: ISODate | null;
  /** 운영자가 만든 아이디·비밀번호 계정의 아이디(DEV-363). 카카오·테스트 계정은 null */
  username?: string | null;
  /** 운영자가 준 임시 비밀번호로 들어왔다. 비밀번호를 바꾸기 전에는 다른 화면을 열지 않는다 */
  mustChangePassword?: boolean;
};

/** 농가에게 알리는 법정 안내(DEV-121). ORIGIN = 원산지 표시제도(원산지표시법 제6조 ⑥) */
export type NoticeKind = "ORIGIN";
export type NoticeRead = { kind: NoticeKind; version: string; readAt: ISODate };

/** 내 정보 고치기(온보딩 1장·SCR-17). 보낸 필드만 바꾼다 */
export type MeUpdateInput = {
  nickname?: string;
  name?: string;
  phone?: string;
};

/** 가입 동의 항목. TERMS·PRIVACY·AGE14는 필수, MARKETING은 선택 */
export type ConsentKind = "TERMS" | "PRIVACY" | "AGE14" | "MARKETING";
export type ConsentInput = { kind: ConsentKind; version: string; agreed?: boolean };
export type Consent = {
  kind: ConsentKind;
  version: string;
  agreed: boolean;
  agreedAt: ISODate;
};

export type LoginResult = { accessToken: string; user: User };

/** 카카오 로그인 결과(DEV-132). 기존 회원은 accessToken·user, 새 사용자는 signup만(계정은 약관 동의 뒤 생김) */
export type KakaoLoginResult =
  | { accessToken: string; user: User; signup?: null }
  | { accessToken: null; user: null; signup: { signupToken: string; email: string | null } };

/** 가입 대기(DEV-132). 카카오 새 사용자가 약관에 동의하기 전까지 브라우저에 잠깐 둔다 */
export type PendingSignup = { signupToken: string; email: string | null; expiresAt: number };

/** 카카오 로그인 설정(ADR 0003). enabled=false면 버튼을 숨긴다. redirectPath는 각 앱의 복귀 경로 */
export type KakaoConfig = {
  enabled: boolean;
  clientId: string | null;
  redirectPath: string;
};

/** 앱 구분(ADR 0010). 테스트 로그인·계정 목록에 쓴다 */
export type App = "consumer" | "producer";
/** 택배사 코드(screens.md 7.1) */
export type Carrier = "CJ" | "EPOST" | "HANJIN" | "LOTTE" | "LOGEN" | "ETC";

export type ProducerApplicationInput = {
  ownerName: string;
  farmName: string;
  region: string;
  mainItems: string;
  phone: string;
};
export type ProducerApplication = ProducerApplicationInput & {
  farmId: string;
  status: Exclude<FarmStatus, "NONE">;
  rejectReason: string | null;
  submittedAt: ISODate;
  decidedAt: ISODate | null;
};

export type AddressInput = {
  recipientName: string;
  recipientPhone: string;
  postalCode: string;
  address: string;
  addressDetail?: string;
  label?: string;
  isDefault?: boolean;
};
export type Address = AddressInput & { addressId: string; isDefault: boolean };

/* ---------------- farms ---------------- */

export type FarmSummary = {
  farmId: string;
  name: string;
  region: string;
  photo: string | null;
  followerCount: number;
};

export type FarmCard = FarmSummary & {
  /** 대표 상품(지금 단계) */
  featured: {
    productId: string;
    name: string;
    currentPrice: number;
    dDay: number;
    /** 예약 가능 상품이 없으면 품절 상품이 대표가 된다(AC-07-3, DEV-327) */
    availability: "AVAILABLE" | "TOTAL_SOLD_OUT" | "PERIOD_SOLD_OUT";
  } | null;
};

export type SalesState = {
  approvedSupplyGrams: number;
  salesLimitGrams: number;
  reservedGrams: number;
  shippedGrams: number;
  soldQuantity: number;
  remainingGrams: number;
  salesPaused: boolean;
  availability:
    | "PAUSED"
    | "ENDED"
    | "NOT_OPEN"
    | "TOTAL_SOLD_OUT"
    | "PERIOD_SOLD_OUT"
    | "AVAILABLE";
  version: number;
};
export type SalesInput = {
  salesLimitGrams: number;
  maxQuantityPerOrder?: number;
  salesPaused: boolean;
  version: number;
};
export type ProductCard = SalesState & {
  productId: string;
  name: string;
  farmId: string;
  farmName: string;
  photo: string | null;
  currentPrice: number | null;
  nextPrice: number | null;
  stageEndsAt: ISODate | null;
  dDay: number | null;
  deliveryWindow: { start: ISODate; end: ISODate };
  soldOut: boolean;
  nextStageStartsAt: ISODate | null;
  /** 판매 완료(ENDED)면 마지막 예약 마감일, 아니면 null(DEV-541) */
  salesEndedAt?: ISODate | null;
  /** n명 예약 (디자인 추가 필드) */
  reservedCount: number;
  expectedBrix: number | null;
};

export type NewsItem = {
  emoticonId?: EmoticonId | null;
  replyTo?: {senderType: string; body: string} | null;
  editedAt?: string | null;
  editVersion?: number;
  broadcastId: string;
  farmId: string;
  farmName: string;
  farmPhoto: string | null;
  createdAt: ISODate;
  body: string;
  photos: string[];
  visibility: "PUBLIC" | "FOLLOWERS";
  reactionCount: number;
  myReaction: boolean;
};

export type NewsRoomMessage = {
  emoticonId?: EmoticonId | null;
  replyTo?: {senderType: string; body: string} | null;
  editedAt?: string | null;
  editVersion?: number;
  messageId: string;
  farmId: string;
  senderId: string;
  senderName: string;
  senderRole: "CONSUMER" | "PRODUCER";
  body: string;
  photos: string[];
  videos: string[];
  createdAt: ISODate;
  broadcastId: string | null;
  reactionCount: number;
  myReaction: boolean;
  /** 방송의 공개 범위(M-14). 소비자 답장은 null (DEV-210) */
  visibility: "PUBLIC" | "FOLLOWERS" | null;
  /** 소유 생산자의 방송에만 숫자: 읽음 위치가 이 소식 이상인 팔로워 수, 이 소식에 연결된 답장 수(DEV-297). 그 밖에는 null */
  readCount?: number | null;
  replyCount?: number | null;
  /** 소비자 답장의 비공개 사진 id(DEV-467). 답장 쓴 소비자와 그 농가 생산자만 받는다. privateImage로 연다 */
  attachmentIds?: string[];
};
export type NewsRoomSummary = {
  canReply: boolean;
  farmId: string;
  farmName: string;
  farmPhoto: string | null;
  lastMessage: string | null;
  lastAt: ISODate | null;
};
export type NewsRoomPage = Paged<NewsRoomMessage> & { room: NewsRoomSummary };
/** 팬 답장 시트 한 줄(DEV-297). 이름은 생산자 방과 같은 가린 이름 */
export type FanReply = {
  emoticonId?: EmoticonId | null;
  messageId: string;
  consumerId: string;
  senderName: string;
  body: string;
  createdAt: ISODate;
  editVersion: number;
  /** 생산자가 시트에서 아직 확인하지 않음 */
  unread: boolean;
  /** 그 농가에 결제된 주문이 있는 소비자(예약 고객) */
  reservedCustomer: boolean;
  /** 이 답장을 인용한 소식(모두에게 답장)이 있음 */
  quoted: boolean;
  /** 비공개 사진 id(DEV-467) */
  attachmentIds?: string[];
};
export type FanReplyPage = Paged<FanReply> & {
  broadcast: { broadcastId: string; body: string; mediaCount: number; createdAt: ISODate };
  total: number;
  unreadCount: number;
  /** 이 소식의 가장 최근 답장(필터·페이지와 무관) */
  lastReplyId: string | null;
};

export type Home = {
  hero: {
    label: string;
    title: string;
    caption: string;
    photo: string;
    productId: string | null;
  };
  recommended: ProductCard[];
  /** 홈 공개 소식 조회와 농가 검색에 사용하는 농가 집합 */
  farms: FarmCard[];
};

export type FarmDetail = FarmSummary & {
  intro: string;
  detailContent?: DetailContent;
  isFollowing: boolean;
  products: ProductCard[];
  shareUrl: string;
};

export type MyFarm = FarmSummary & {
  intro: string;
  /** 입금 계좌(DEV-68). 셋 다 있거나 셋 다 null */
  bankName: string | null;
  accountNumber: string | null;
  accountHolder: string | null;
  detailContent?: DetailContent;
  status: FarmStatus;
  shareUrl: string | null;
};

export type FollowState = {
  following: boolean;
  followerCount: number;
  firstFollow: boolean;
  fanNumber: number | null;
};

/** DEV-465: server-derived engagement; no client completion or temperature setters. */
export type FarmTemperature = {
  temperatureTenths: number;
  contributions: { F: number; P: number; L: number; H: number; R: number; M: number };
  calculatedAt: ISODate;
  policyVersion: 1;
};
export type AchievementId = "first_follow" | "first_reaction" | "first_message" | "first_purchase" | "first_review";
export type Achievement = {
  id: AchievementId;
  title: string;
  description: string;
  completed: boolean;
  progress: 0 | 1;
  target: 1;
  action: string;
};
export type Achievements = { tasks: Achievement[]; completedCount: number; total: 5 };
export type VerifiedReview = { orderId: string; stars: number };
export type ReviewState = { orderId: string; stars: number | null };
export type FarmReportStatus = "PENDING" | "CONFIRMED" | "REJECTED" | "OVERTURNED";
export type FarmReport = { reportId: string; status: FarmReportStatus };
export type FarmReportRecord = FarmReport & {
  farmId: string;
  reason: string;
  incidentKey: string | null;
  createdAt: ISODate;
  reviewedAt: ISODate | null;
};

/* ---------------- catalog ---------------- */

export type ProductStatus =
  "DRAFT" | "PENDING_APPROVAL" | "REJECTED" | "PUBLISHED" | "CLOSED";

export type ProductOption = {
  optionId: string;
  label: string;
  weightKg: number;
  note?: string;
};

export type StageOptionValue = {
  price: number;
  quantity: number;
  reservedCount: number;
};

export type Stage = {
  stageId: string;
  seq: number;
  name: string;
  startsAt: ISODate;
  endsAt: ISODate;
  /** optionId → 가격·물량 */
  options: Record<string, StageOptionValue>;
};

/** 생산자 예약 기간 화면용(DEV-231). 주문 수는 박스가 아니라 주문 건수 */
export type MyStage = Stage & {
  /** 취소·환불을 포함해 주문 이력이 있으면 날짜 변경·삭제 불가. */
  hasOrders: boolean;
  reservedOrderCount: number;
  awaitingOrderCount: number;
  preparingOrderCount: number;
  /** 그 기간에 출하 준비 이후 주문이 하나라도 있으면 수확 시작함 */
  harvestStarted: boolean;
};

/** 예약 완료 주문이 남은 예약 기간(DEV-231). closed = 예약 기간이 끝남(KST) */
export type HarvestTarget = {
  productId: string;
  productName: string;
  stageId: string;
  stageName: string;
  endsAt: ISODate;
  count: number;
  closed: boolean;
};

/** 고른 주문 수확 시작 결과(DEV-361). orderIds는 옮긴 주문, skipped는 그새 예약 완료가 아니어서 건너뛴 수 */
export type HarvestedOrders = {
  changed: number;
  orderIds: string[];
  skipped: number;
};

export type PublicationInformationInput = {
  categoryCode?: "CITRUS" | "SWEET_POTATO" | "OTHER" | null;
  categoryOtherLabel?: string | null;
  qualitySummary?: string | null;
  packagingSummary?: string | null;
  measuredBrixOn?: string | null;
  confirm?: boolean;
};
export type PublicationInformation = Omit<PublicationInformationInput, "confirm"> & {
  requiresV1: boolean;
  contractVersion: number;
  confirmed: boolean;
};

export type ProductDetail = ProductCard & {
  publicationInformation?: PublicationInformation;
  variety: string;
  description: string;
  detailContent?: DetailContent;
  moduleDetail?: import("./sourceAnalysis").ModuleDetail;
  grade: string | null;
  measuredBrix: number | null;
  measuredBrixAt: ISODate | null;
  /** 당도 기록 n회 (디자인 추가 필드) */
  brixRecordCount: number;
  farmerNote: string;
  farmRegion: string;
  farmPhoto: string | null;
  options: ProductOption[];
  stages: Stage[];
  currentStageId: string | null;
  shippingFeeType: "FREE" | "SEPARATE";
  shippingFee: number;
  remoteAreaFee: number;
  maxQuantityPerOrder: number;
  maxDelayUntil: ISODate;
  info: {
    origin: string;
    producer: string;
    size: string;
    packedAt: string;
    storage: string;
    contact: string;
  };
  status: ProductStatus;
};

/** 상품 목록 카드의 중량 옵션 한 줄(DEV-300). 박스는 모든 기간 합, 가격은 지금 판매 기간의 박스당 가격(없으면 null) */
export type MyProductCardOption = {
  optionId: string;
  label: string;
  weightKg: number;
  /** 모든 기간의 예약+출하 박스(기간별 reservedCount 합) */
  reserved: number;
  /** 모든 기간의 판매 박스(기간 물량 합) */
  quantity: number;
  price: number | null;
};

export type MyProductCard = SalesState & {
  productId: string;
  name: string;
  photo: string | null;
  status: ProductStatus;
  rejectReason: string | null;
  pendingCapacityRequest: CapacityRequest | null;
  reservedCount: number;
  currentStageLabel: string | null;
  updatedAt: ISODate;
  /** 상품 옵션 순서(DEV-300) */
  options: MyProductCardOption[];
  /**
   * DEV-361 PR C: 구매자에게 보이는 상품(판매 중·승인 대기)에 '상품에 반영'하지 않은 비공개 수정이 있다
   * (상품 초안·반영한 것과 다른 판매페이지 초안). 예전 서버는 이 칸이 없을 수 있다
   */
  hasUnappliedChanges?: boolean;
  /**
   * DEV-604: 운영자가 숨긴 상품(AC-23-13~15, 상품 상태와 별개). 소비자에게 보이지 않는다.
   * 사유는 운영자 감사 기록의 가장 최근 숨기기 사유이고, 못 찾으면 null(AC-23-25). 예전 서버는 이 칸이 없을 수 있다
   */
  operatorHidden?: boolean;
  operatorHiddenReason?: string | null;
};

export type MyProduct = Omit<
  ProductDetail,
  | "farmName"
  | "farmRegion"
  | "farmPhoto"
  | "soldOut"
  | "dDay"
  | "currentPrice"
  | "nextPrice"
  | "stageEndsAt"
  | "nextStageStartsAt"
  | "salesEndedAt"
  | "brixRecordCount"
  | "farmerNote"
  | "reservedCount"
  | "deliveryWindow"
  | "maxDelayUntil"
  | "stages"
> & {
  stages: MyStage[];
  deliveryWindow: { start: ISODate; end: ISODate } | null;
  maxDelayUntil: ISODate | null;
  rejectReason: string | null;
  pendingCapacityRequest: CapacityRequest | null;
  photos: string[];
  missingFields: string[];
  reservedCount: number;
};

export type ProductPatch = { version: number } & Partial<{
  publicationInformation: PublicationInformationInput;
  stages: StageInput[];
  name: string;
  variety: string;
  description: string;
  detailContent?: DetailContent;
  grade: string | null;
  expectedBrix: number | null;
  measuredBrix: number | null;
  options: ProductOption[];
  maxQuantityPerOrder: number;
  deliveryWindow: { start: ISODate; end: ISODate } | null;
  maxDelayUntil: ISODate | null;
  shippingFeeType: "FREE" | "SEPARATE";
  shippingFee: number;
  remoteAreaFee: number;
  photos: string[];
  info: Partial<ProductDetail["info"]>;
}>;

export type DraftFields = {
  name: string | null;
  variety: string | null;
  options: string[] | null;
  expectedBrix: number | null;
  grade: string | null;
  deliveryWindow: string | null;
  description: string | null;
};

export type Draft = {
  draftId: string;
  inputText: string;
  extracted: DraftFields;
  missingFields: (keyof DraftFields)[];
  /** AI 실패·시간 초과면 true, extracted는 비어 있다 */
  failed: boolean;
  /** 문구에 가격이 있었는지(AC-03-2: 채우지 않고 안내만) */
  priceMentioned: string | null;
};

export type StagePreset = {
  presetId: string;
  label: string;
  stageCount: number;
  stepPrice: number;
};

export type StageInput = {
  stageId?: string;
  name?: string;
  startsAt: ISODate;
  endsAt: ISODate;
  options: Record<string, { price: number; quantity: number }>;
};

/* ---------------- orders ---------------- */

export type OrderStatus =
  | "PENDING_PAYMENT"
  | "AWAITING_DEPOSIT"
  | "RESERVED"
  | "PREPARING"
  | "SHIPPED"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELED"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED";

export type Recipient = {
  recipientName: string;
  recipientPhone: string;
  postalCode: string;
  address: string;
  addressDetail?: string;
};

export type OrderInput = Recipient & {
  productId: string;
  optionId: string;
  quantity: number;
  deliveryNote?: string;
  /** 예약 전 동의. 항목은 orderConsents.ts의 ORDER_CONSENT_KEYS(DEV-138) */
  consents: OrderConsents;
  consentVersion: string;
  saveAddress?: boolean;
  /** 주문서가 본 지금 기간·단가·옵션 중량(AC-08-8, DEV-216). 다르면 409 STAGE_CHANGED.
   * 지금은 선택(오래된 앱 보호), 다음 이터레이션에 필수 */
  expectedStageId?: string;
  expectedUnitPrice?: number;
  expectedUnitWeightGrams?: number;
};

export type OrderAction =
  | "cancel"
  | "confirm"
  | "respondDeliveryWindow"
  | "reportDeposit";
/** 농가 입금 계좌(DEV-68). 소비자에게는 본인 주문(입금 안내 이후)에서만 온다 */
export type DepositAccount = {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
};
/** 통신판매중개자 고지용 판매자 정보(policy 6장) */
export type SellerInfo = {
  farmName: string;
  ownerName: string;
  region: string;
  phone: string;
};

export type Order = Recipient & {
  unitWeightGrams: number;
  releasedQuantity: number;
  orderId: string;
  orderNo: string;
  /** 입금자명(짧은 입금 코드, DEV-342 · R-28): 닉네임 앞 3글자 + 숫자 2자리, 6자 이내. 입금 안내 전·옛 주문은 null → 주문 번호를 보인다 */
  depositCode: string | null;
  productId: string;
  productName: string;
  farmId: string;
  farmName: string;
  photo: string | null;
  optionId: string;
  optionLabel: string;
  quantity: number;
  unitPrice: number;
  shippingFee: number;
  remoteAreaFee: number;
  totalAmount: number;
  status: OrderStatus;
  deliveryWindow: { start: ISODate; end: ISODate };
  /** 받는 시기 변경 요청(응답 대기) */
  proposedDeliveryWindow: { start: ISODate; end: ISODate } | null;
  deliveryNote: string | null;
  carrier: Carrier | null;
  trackingNumber: string | null;
  createdAt: ISODate;
  paidAt: ISODate | null;
  shippedAt: ISODate | null;
  deliveredAt: ISODate | null;
  refundedAt: ISODate | null;
  refundReason: string | null;
  /** 무통장 입금(DEV-68) */
  depositAccount: DepositAccount | null;
  sellerInfo: SellerInfo | null;
  depositDueAt: ISODate | null;
  depositReportedAt: ISODate | null;
  cancelReason: string | null;
  /** 환불된 주문: 농가가 입금했던 계좌로 송금을 마친 시각 */
  refundSettledAt: ISODate | null;
  /** 농가 미승인 사유(DEV-68): 입금 대기로 남은 주문, 송금 보류 중인 환불 */
  depositIssue: string | null;
  refundIssue: string | null;
  actions: OrderAction[];
  /** 농부님의 쪽지(DEV-364 AC-FAN-3): 출하 뒤 SEALED(내용 없음), 배송 완료·구매 확정 뒤 OPEN. 옛 서버는 없음 */
  farmerNote?: FarmerNoteView | null;
};

export type FarmerNoteView = { state: "SEALED"; body?: null } | { state: "OPEN"; body: string };

/** 팬 카드(DEV-364 AC-FAN-1): 이 농가에서의 내 손님 번호·★·배지·받은 쪽지 */
export type FanBadgeId = "first_reservation" | "early_bird" | "first_review" | "regular";
export type FanBadge = { id: FanBadgeId; title: string; description: string; earned: boolean };
export type FanNote = { orderId: string; productName: string; body: string; deliveredAt: ISODate | null };
export type FanCard = {
  farmId: string;
  /** 이 농가를 팔로우한 적이 없으면 null → 앱은 카드를 그리지 않는다 */
  fanNumber: number | null;
  following: boolean;
  topFan: boolean;
  badges: FanBadge[];
  notes: FanNote[];
};


export type Dashboard = {
  todo: {
    /** '답하지 않은 문의': AI 답변 확인 요청만 열린 대화는 빼고 센다(DEV-296) */
    openQuestions: number;
    /** 'AI 답변 확인 요청': 농가 전체의 열린 확인 요청 수(DEV-296). 옛 서버는 없음 */
    aiCheckRequests?: number;
    toShip: number;
    pendingProducts: number;
    /** 입금 확인할 주문 수(DEV-68) */
    awaitingDeposit: number;
    /** 농가가 아직 송금하지 않은 환불 수 */
    refundsToSettle: number;
    /** 입금 계좌 등록 여부 */
    hasAccount: boolean;
    /** 예약 기간이 끝난 기간의 예약 완료 주문 수(DEV-231) */
    toHarvest: number;
    /** 예약 완료 주문이 남은 기간, 끝나는 날 순(DEV-231) */
    harvestTargets: HarvestTarget[];
  };
  /** 판매 중 대표 상품 요약(예약한 사람 수·주문 수) */
  product:
    | (SalesState & {
        productId: string;
        productName: string;
        reservedCount: number;
        orderCount: number;
      })
    | null;
  /** 단계마다 옵션별 예약 박스 / 물량(D-03) */
  stages: {
    stageName: string;
    current: boolean;
    endsAt: ISODate;
    options: {
      optionId: string;
      label: string;
      price: number;
      reserved: number;
      quantity: number;
    }[];
  }[];
  recentOrders: {
    orderId: string;
    buyerName: string;
    optionLabel: string;
    quantity: number;
    createdAt: ISODate;
    region: string;
    status: OrderStatus;
  }[];
};

export type ProducerOrderUndo = {
  actionId: string;
  label: string;
  previousStatus: OrderStatus;
  createdAt: ISODate;
};

export type ProducerOrder = Recipient & {
  /** 서버가 확인한 마지막 처리. 이전 서버 응답에는 없을 수 있다. */
  undoAction?: ProducerOrderUndo | null;
  deliveryWindow: { start: ISODate; end: ISODate };
  trackingVersion: number;
  orderId: string;
  orderNo: string;
  /** 입금자명(DEV-342). 통장 ‘받는 분 통장 표시’와 대조한다. 옛 주문은 null → 주문 번호 */
  depositCode: string | null;
  productId: string;
  /** 예약 기간(DEV-231) */
  stageId: string;
  productName: string;
  optionLabel: string;
  quantity: number;
  status: OrderStatus;
  deliveryNote: string | null;
  carrier: Carrier | null;
  trackingNumber: string | null;
  createdAt: ISODate;
  /** 출하 시각(DEV-551 AC-17-14, 출하 탭 정렬). 출하 전·출하 실행 취소 뒤 null. 옛 서버는 없음 */
  shippedAt?: ISODate | null;
  totalAmount: number;
  depositDueAt: ISODate | null;
  depositReportedAt: ISODate | null;
  refundSettledAt: ISODate | null;
  depositIssue: string | null;
  refundIssue: string | null;
  /** ★ 우리 팬(DEV-364 AC-FAN-2): 지금 팔로우 중 + 손님 번호 ≤ 10. 아니면 false·null. 옛 서버는 없음 */
  topFan?: boolean;
  fanNumber?: number | null;
  /** 이 주문에 쓴 농부님의 쪽지(AC-FAN-3) */
  farmerNote?: string | null;
};

export type HarvestProduct = {
  productId: string;
  name: string;
  photo: string | null;
  reservedOrders: number;
};

/* ---------------- messaging ---------------- */

export type NewsInput = {
  emoticonId?: EmoticonId;
  body: string;
  photos: string[];
  videos?: string[];
  visibility: "PUBLIC" | "FOLLOWERS";
};
export type ReactionState = { reactionCount: number; myReaction: boolean };

export type ChatSummary = {
  farmId: string;
  farmName: string;
  farmPhoto: string | null;
  lastMessage: string;
  lastSenderType: SenderType;
  lastAt: ISODate;
  unreadCount: number;
  /** 그 방의 응답 주체(DEV-538). 대화 조회 farmReply.mode와 같은 규칙: 방 AUTO + 농가 AI ON일 때만 AI(AC-13-9). farmclub 문의 행은 FARM */
  farmReplyMode: "AI" | "FARM";
  /** farmclub 문의 대화방(DEV-150). farmId는 SUPPORT_ID, 대화는 messaging.supportMessages로 연다 */
  isSupport?: boolean;
};

/** OPERATOR는 farmclub 문의 대화방의 운영팀 메시지(DEV-111) */
export type SenderType = "CONSUMER" | "PRODUCER" | "AI" | "OPERATOR";

/** farmclub 문의 대화방의 상대 계정. 생산자 채팅 API에서 consumerId 자리에 쓴다(DEV-111) */
export const SUPPORT_ID = "u-farmclub";

export type ChatMessage = {
  emoticonId?: EmoticonId | null;
  editedAt?: string | null;
  editVersion?: number;
  replyToMessageId?: string | null;
  replyTo?: {messageId: string; senderType: string; body: string; attachmentCount: number} | null;
  /** Server insertion order. Optional while an older API is deployed. */
  sequence?: number;
  messageId: string;
  senderType: SenderType;
  body: string;
  photos: string[];
  createdAt: ISODate;
  attachmentIds?: string[];
  orderId?: string;
  inquiryId?: string;
  sourceRefs?: string[];
  settingsVersion?: number | null;
  needsHuman?: boolean;
  /** 자동 전달된 소비자 질문에 열린 답장 요청이 있는지 */
  replyRequested?: boolean;
  /** AI 근거 요약 */
  sourceSummary: string | null;
  handoffStatus: "FORWARDED" | null;
  /** 연락처 가림이 적용됐는지 */
  masked: boolean;
  reported?: boolean;
  /** 소비자 확인 요청 깃발(DEV-296). 요청 없음은 null */
  checkState?: AiCheckState | null;
};
/** REQUESTED = 농가 확인 전 · CONFIRMED = 농가가 '답이 맞아요' · CORRECTED = 농가가 인용 답장으로 바로잡음 */
export type AiCheckState = "REQUESTED" | "CONFIRMED" | "CORRECTED";

export type StartChatResult = { farmId: string; autoFollowed: boolean };
export type SendMessageResult = {
  message: ChatMessage;
  reply: ChatMessage | null;
};

export type Escalation = {
  escalationId: string;
  consumerId: string;
  /** 소비자 이름 앞 글자 + ○○ */
  consumerName: string;
  context: string | null;
  question: string;
  reason: string;
  createdAt: ISODate;
  status: "OPEN" | "ANSWERED";
  answer: string | null;
  reportedMessageId?: string | null;
  /** 확인 요청을 닫은 방법(DEV-296). 열려 있거나 전달 질문이면 null */
  resolution?: "CONFIRMED" | "CORRECTED" | null;
  /** 그 소비자와의 채팅 전체(AI 안내 포함). screens.md SCR-28 "전달된 질문과 그 채팅" */
  thread: ChatMessage[];
};

export type Thread = {
  humanReplyUntil?: string | null;
  serverNow?: string | null;
  threadId: string;
  farmId: string;
  consumerId: string;
  aiMode: "AUTO" | "HUMAN";
  version: number;
  consumerLastReadMessageId: string | null;
  producerLastReadMessageId: string | null;
};
export type ProducerChatSummary = {
  threadId: string;
  consumerId: string;
  consumerName: string;
  lastMessage: string;
  lastAt: string;
  unreadCount: number;
  needsReply: boolean;
  /** 이 대화의 열린 AI 답변 확인 요청 수(DEV-296). 옛 서버는 없음 */
  aiCheckRequests?: number;
  aiMode: Thread["aiMode"];
  /** farmclub 문의 대화방. 다른 대화와 같이 최근 순이고 로고로 구분한다 */
  isSupport?: boolean;
};
/** 생산자 탭 배지용 합계(DEV-577). 배지 수 = unreadCount + aiCheckRequests */
export type ProducerChatsSummary = {
  unreadCount: number;
  aiCheckRequests: number;
  /** needsReply가 true인 대화 수 */
  needsReplyCount: number;
};
export type AiSettings = {
  enabled: boolean;
  version: number;
  smallOrderPolicy: string;
  reservationShippingPolicy: string;
  faqs: { id?: string; question: string; answer: string }[];
  handoffTopics: string[];
};
export type AiPreview = {
  action: "ANSWER" | "HANDOFF" | "DISABLED";
  answer: string | null;
  reason: string;
  sourceRefs: string[];
  settingsVersion: number | null;
};
export type Attachment = {
  attachmentId: string;
  mimeType: string;
  size: number;
};
export type Inquiry = {
  inquiryId: string;
  orderId: string;
  threadId: string;
  type: "DAMAGE" | "CONDITION" | "TASTE" | "OTHER";
  text: string;
  attachments: Attachment[];
  status: "OPEN" | "RESOLVED";
  version: number;
  createdAt: string;
  resolvedAt: string | null;
};
export type LinkedOrder = {
  orderId: string;
  productName: string;
  optionLabel: string;
  quantity: number;
  status: OrderStatus;
};
/** 소비자에게 보이는 응답 주체와 예상 답 시간(DEV-208, AC-13-9·13-10). 생산자 조회는 null */
export type FarmReply = {
  /** AI = 방 AUTO + 농가 AI ON, FARM = 직접 응대 또는 농가 AI OFF */
  mode: "AI" | "FARM";
  /** 최근 30일 답 대기 중앙값을 1·2·3·6·12·24·48·72시간으로 올림. 5건 미만·72시간 초과면 null */
  typicalReplyHours: number | null;
};
export type ChatPage = Paged<ChatMessage> & {
  thread: Thread;
  inquiries: Inquiry[];
  orders: LinkedOrder[];
  escalations?: Escalation[];
  farmReply?: FarmReply | null;
  /** 생산자 조회에만 채움: 목록과 같은 가림 이름(김○○), 문의 방은 'farmclub'. 소비자 조회는 null(DEV-232) */
  consumerName?: string | null;
};

export type CapacityRequest = {
  requestId: string;
  productId: string;
  kind: "INITIAL" | "INCREASE";
  requestedTotalGrams: number;
  status: "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN";
  reason: string | null;
  createdAt: string;
  decidedAt: string | null;
  version: number;
};

/** 스펙 1.5: 사람이 확인·저장하는 상세 콘텐츠 */
export type DetailBlock =
  | { id: string; type: "text"; title: string; body: string }
  | { id: string; type: "image"; uri: string; alt: string };
export type DetailContent = { blocks: DetailBlock[] };
export type DetailDraftInput = { inputText: string; photos: string[] };
export type DetailDraft = { content: DetailContent; mode: "mock" | "ai" };

export type { EmoticonId } from "./emoticons";
