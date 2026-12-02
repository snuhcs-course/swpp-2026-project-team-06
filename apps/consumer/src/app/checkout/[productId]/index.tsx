// SCR-10 주문서 (FEAT-08, R-03 동의 4개 + 제3자 제공은 policy.md 2장 문구, 항목은 ORDER_CONSENT_KEYS) — design: scr-10, s-10-noconsent, s-10-remote, s-10-stagechanged, s-10-noaddr
// 409 안내·버튼은 lib/checkoutConflict.ts(AC-08-8·AC-08-9, DEV-216·DEV-218, 보드 docs/design/proposals/dev-216-checkout-stage-changed.html)
import { track } from "@farmclub/analytics";
import {
  ApiError,
  ORDER_CONSENT_KEYS,
  ORDER_MAX_BOXES,
  agreedCount,
  auth,
  type Order,
  catalog,
  newIdempotencyKey,
  orderConsents,
  orders,
  type Address,
  type OrderConsentKey,
  type Recipient,
} from "@farmclub/api";
import {
  BottomBar,
  Button,
  Checkbox,
  deadline,
  defaultOptionId,
  HeaderBar,
  Icon,
  Input,
  Notice,
  Photo,
  Screen,
  Scroll,
  Section,
  Sheet,
  useSheetLeave,
  T,
  md,
  period,
  tokens,
  useAsync,
  won,
} from "@farmclub/ui";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, View } from "react-native";

import {
  availabilityConflict,
  clearsOnSelection,
  conflictView,
  mismatchStep,
  recheckedConflict,
  reserveDisabledHint,
  seenValues,
  selectionConflict as quantityConflict,
  type CheckoutConflict,
} from "../../../lib/checkoutConflict";
import { useFarmChat } from "../../../lib/farmChat";
import { chatViewState } from "../../../lib/chatViewState";
import { isRemoteArea } from "../../../lib/postcode";
import { useSession } from "../../../lib/session";
import { isNetworkError, useToast } from "../../../lib/toast";
import { placedLine } from "../../../lib/orderText";
import { placedView } from "../../../lib/placedNotice";
import { productLine } from "../../../lib/reserveSummary";
import { LoadError, OptionSheet } from "../../../lib/views";
import { goBackOr } from "../../../lib/nav";
import { CheckoutChangeModal } from "../../../lib/CheckoutChangeModal";

// 예약 전 확인 문구 버전(R-03). DEV-120에서 개인정보 제3자 제공 동의를 더해 올렸다
const CONSENT_VERSION = "policy-2026-10-23";
/** 저장 배송지 한도(서버 ADDRESS_LIMIT) */
const ADDRESS_LIMIT = 50;
/** policy.md 2장 날짜 표기: "11월 10일~11월 20일" */
const fullPeriod = (a: string, b: string) => `${md(a)}~${md(b)}`;
/** 배송 메모 고르기(쿠팡식 선택 목록 + 직접 입력, DEV-293) */
const MEMO_PRESETS = [
  "문 앞에 놓아 주세요",
  "경비실에 맡겨 주세요",
  "택배함에 넣어 주세요",
  "배송 전에 연락 주세요",
] as const;

export default function Checkout() {
  const params = useLocalSearchParams<{
    productId: string;
    optionId?: string;
    quantity?: string;
    changed?: string;
    seenUnitPrice?: string;
  }>();
  const router = useRouter();
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const { user, ready, chatViewScope, pendingRecipient, setPendingRecipient } = useSession();
  const product = useAsync(
    () => catalog.product(params.productId),
    [params.productId],
  );
  const addresses = useAsync(
    () => (user ? auth.addresses() : Promise.resolve([] as Address[])),
    [user?.userId],
  );

  const [optionId, setOptionId] = useState(params.optionId ?? "");
  const [qty, setQty] = useState(Number(params.quantity ?? 1) || 1);
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [memo, setMemo] = useState("");
  const [consents, setConsents] = useState(() => orderConsents(false));
  const [sheet, setSheet] = useState<null | "option" | "address" | "memo">(
    null,
  );
  // 배송 메모를 직접 쓰는 중인지(목록에 없는 글이면 직접 입력칸을 보인다)
  const [memoTyping, setMemoTyping] = useState(false);
  // 동의 항목 본문은 ‘보기’를 눌렀을 때만 펼친다(DEV-293)
  const [openConsent, setOpenConsent] = useState<OrderConsentKey | null>(null);
  // 받는 곳 시트의 ‘새 주소 입력’은 시트를 바로 닫고 배송지 입력으로 간다(DEV-225)
  const sheetLeave = useSheetLeave();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // 409 또는 입금 기한 만료 복귀(SCR-11 → changed=1). 입력값은 어떤 경우에도 지우지 않는다
  const [conflict, setConflict] = useState<CheckoutConflict | null>(() =>
    params.changed ? { reason: "EXPIRED", details: {} } : null,
  );
  const [dismissedChange, setDismissedChange] = useState<CheckoutConflict | null>(null);
  // 마지막으로 보낸 '본 값'(다시 확인하기 뒤 가격도 바뀌었는지 비교)
  const sentRef = useRef<ReturnType<typeof seenValues>>(null);
  const [idemKey, setIdemKey] = useState(newIdempotencyKey);
  // 입금 안내(물량 선점)도 멱등 키로 한 번만(AC-09-3)
  const [depositKey, setDepositKey] = useState(newIdempotencyKey);
  // 이 주문서로 만든 입금 대기 주문(DEV-291). 입금 안내에서 뒤로 와 내용을 바꿔 내면 새 주문을 만들지 않고 이 주문을 알린다
  type Placed = { productId: string; orderId: string; optionId: string; quantity: number };
  type Recovery = Placed & { depositKey: string; shownTotal: number };
  const scope = ready && user && chatViewScope
    ? `${chatViewScope.generation}:${user.userId}:${params.productId}` : "";
  const control = useMemo(() => ({
    active: true,
    submitting: false,
    recovery: null as Recovery | null,
    placed: null as Placed | null,
  }), [scope]);
  const currentControl = useRef(control);
  currentControl.current = control;
  const authorized = () => !!scope && currentControl.current === control &&
    control.active && !!chatViewScope && chatViewState.isCurrent(chatViewScope);
  useEffect(() => {
    control.active = true;
    setBusy(false);
    return () => { control.active = false; };
  }, [control]);
  const [placedResult, setPlacedResult] = useState<{ scope: string; value: Placed | null } | null>(null);
  const placed = placedResult?.scope === scope ? placedResult.value : null;
  const setPlaced = (value: Placed | null) => setPlacedResult({ scope, value });
  // 안내 첫 줄 ‘주문 번호 · 상태 · 기한’은 그 주문을 읽어 채운다. 못 읽으면 첫 줄만 뺀다
  const placedOrder = useAsync(
    () => (placed ? orders.get(placed.orderId) : Promise.resolve(null as Order | null)),
    [placed?.orderId],
  );
  const reloadPlacedOrder = placedOrder.reload;
  // 입금 안내에서 뒤로 와 이 주문서가 다시 보이면 이미 만든 예약을 알린다(DEV-268 UX ⑥, DEV-356, AC-08-10).
  // 이 주문서로 입금 대기 주문을 만든 적(control.placed)이 있을 때만이고, 버튼은 기존 ‘입금 안내 보기’.
  // 다시 보일 때마다 그 주문을 다시 읽어 상태·기한(취소·입금 알림)을 맞춘다
  useFocusEffect(
    useCallback(() => {
      if (!control.placed) return;
      setPlacedResult({ scope, value: control.placed });
      void reloadPlacedOrder();
    }, [control, scope, reloadPlacedOrder]),
  );
  const [recoveryScope, setRecoveryScope] = useState<string | null>(null);
  const recovering = recoveryScope === scope && !!control.recovery;
  const [saveAddress, setSaveAddress] = useState(false);
  const toast = useToast();
  // 10박스 넘게 필요하면 농가 1:1 채팅(상품 문맥 유지, DEV-542). 팔로우 전이면 확인을 먼저 띄운다
  const farmChat = useFarmChat(params.productId, sheetLeave, (e, retry) => toast.fail(e, retry));
  const addressHref = {
    pathname: "/checkout/[productId]/address" as const,
    params: { productId: params.productId },
  };

  // 로그인 안 했으면 로그인으로, 가입 온보딩이 남았으면 온보딩으로 (주문은 둘 다 필요, AC-01-12).
  // 화면이 보일 때(처음 열 때·돌아올 때)만 본다. 보는 중이나 스택 아래에서 로그아웃·토큰 만료로 user가 바뀌면
  // 세션이 이동을 맡는다(로그아웃 → 홈, 401 → 로그인). 여기서도 바꾸면 끝난 주문서가 로그인 next로 남는다(DEV-222)
  const userRef = useRef(user);
  userRef.current = user;
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      const u = userRef.current;
      const here = `/checkout/${params.productId}?optionId=${encodeURIComponent(optionId)}&quantity=${qty}`;
      if (!u) router.replace({ pathname: "/login", params: { next: here } });
      else if (u.needsOnboarding)
        router.replace({ pathname: "/onboarding", params: { next: here } });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, params.productId, router]),
  );

  // 새 주소 입력에서 돌아오면 그 값을 쓴다. 아니면 기본 배송지
  useFocusEffect(
    useCallback(() => {
      if (pendingRecipient) {
        const { saveAddress: save, ...r } = pendingRecipient;
        setRecipient(r);
        setSaveAddress(!!save);
        setPendingRecipient(null);
      }
    }, [pendingRecipient, setPendingRecipient]),
  );
  useEffect(() => {
    if (!recipient && addresses.data?.length) {
      const a = addresses.data.find((x) => x.isDefault) ?? addresses.data[0];
      setRecipient(a);
    }
  }, [addresses.data, recipient]);

  const p = product.data;
  // 구매 퍼널 2단계: 로그인한 사용자에게 주문서가 열림(트래킹 플랜 checkout_started, DEV-71)
  const startedId = user && p ? p.productId : null;
  useEffect(() => {
    if (startedId) track("checkout_started", { productId: startedId });
  }, [startedId]);
  useEffect(() => {
    if (p && !optionId) setOptionId(defaultOptionId(p));
  }, [p, optionId]);

  const stage = p?.stages.find((s) => s.stageId === p.currentStageId);
  const opt = p?.options.find((o) => o.optionId === optionId) ?? p?.options[0];
  const unit = (opt && stage?.options[opt.optionId]?.price) || 0;
  const remoteFee =
    recipient && p && isRemoteArea(recipient.postalCode, recipient.address)
      ? p.remoteAreaFee
      : 0;
  const shipping = p?.shippingFeeType === "SEPARATE" ? p.shippingFee : 0;
  const total = unit * qty + shipping + remoteFee;
  // 항목 수는 ORDER_CONSENT_KEYS에서 센다(DEV-138). 숫자를 직접 쓰지 않는다
  const consentTotal = ORDER_CONSENT_KEYS.length;
  const agreed = agreedCount(consents);
  const allAgreed = agreed === consentTotal;
  // 예약할 수 있나는 서버 soldOut 대신 availability로 본다(soldOut은 판매 중지를 보지 않음, DEV-215 전).
  // 409 안내가 없거나 기한 만료 복귀 안내만 있을 때는 상품 availability가 앞선다
  // 수량이 한 주문 상한(10박스)을 넘거나 남은 박스보다 많으면 409 전에 안내한다(DEV-542)
  const selectionConflict: CheckoutConflict | null = p && opt &&
    p.availability === "AVAILABLE"
    ? quantityConflict(p, opt.optionId, qty, ORDER_MAX_BOXES) : null;
  const shown =
    p && (!conflict || conflict.reason === "EXPIRED")
      ? (availabilityConflict(p) ?? selectionConflict ?? conflict)
      : conflict;
  const view = p
    ? conflictView(
        shown,
        { product: p, optionId: opt?.optionId ?? "", quantity: qty, maxBoxes: ORDER_MAX_BOXES },
        { md, won },
      )
    : null;
  const stockBlocked = focused && !!user && !placed && !recovering && !control.placed && !control.recovery &&
    !!shown && ["SOLD_OUT", "TOTAL_LIMIT_REACHED"].includes(shown.reason);
  const changedConditions = focused && !!user && !placed && !recovering && !control.placed && !control.recovery &&
    shown?.reason === "STAGE_CHANGED" && !!view?.primary.enabled && !view.hideAmount;
  const changePromptOpen = changedConditions && dismissedChange !== shown;
  const latestConditionsReady = !product.loading && !product.error;

  const leaving = view?.primary.action === "backToProduct";
  // 'N박스로 바꾸기'(DEV-542): 받는 곳·동의와 상관없이 수량만 바꾼다
  const useQuantity = view?.primary.action === "useQuantity" ? view.primary.quantity : undefined;
  const canPay =
    recovering || leaving || useQuantity != null ||
    (!!recipient && allAgreed && !!p && (view ? view.primary.enabled : true));

  // 이미 만든 예약의 상자·‘잡아 뒀어요’·버튼 위 한 줄(placedView: 입금 대기일 때만 상자, 옵션·수량이 같을 때만 캡션)
  const pv = placedView(placed, placedOrder.data, opt?.optionId, qty);

  // 예약 버튼이 꺼진 이유: 화면 읽기에만 알린다(눈에 보이는 문구·토스트 없음, DEV-293 PM 결정)
  const disabledHint = reserveDisabledHint(!!recipient, agreed, consentTotal);

  const consentText = useMemo(() => {
    if (!p) return null;
    // 항목마다 문구를 하나씩. 키가 빠지면 타입 오류가 난다(DEV-138). 순서는 ORDER_CONSENT_KEYS
    const text: Record<OrderConsentKey, { title: string; body: string }> = {
      deliveryWindow: {
        title: "받는 시기",
        body: `이 상품은 수확 전 예약 상품이에요. ${fullPeriod(p.deliveryWindow.start, p.deliveryWindow.end)} 사이에 받아요. 농가 사정으로 바뀌면 새 기간으로 받을 수 있어요. 예약을 취소하면 농가가 입금액을 모두 돌려드려요.`,
      },
      delayRefund: {
        title: "지연 시 환불",
        body: `${md(p.maxDelayUntil)}까지 출하되지 않으면 예약이 자동 취소되고, 농가가 입금액을 모두 돌려드려요.`,
      },
      shortage: {
        title: "흉작·수량 부족",
        body: "날씨 등으로 수확량이 모자라면 받을 수 있는 만큼 나눠 보내고, 나머지는 바로 환불해 드려요.",
      },
      cancelPolicy: {
        title: "취소·반품 조건",
        body: "출하 전에는 언제든 예약을 취소할 수 있고, 농가가 입금액을 모두 돌려드려요. 신선식품이라 출하 후에는 단순 변심 취소·반품이 안 되고, 받은 상품에 문제가 있을 때만 환불·교환해 드려요.",
      },
      // 개인정보 제3자 제공 동의(DEV-120, 개인정보보호법 제17조 ②의 고지 5가지)
      thirdParty: {
        title: "개인정보 제3자 제공 (판매자)",
        body: `받는 분: 판매자 ${p.farmName}. 목적: 상품 배송, 주문 이행, 주문 문의 응대. 항목: 받는 사람 이름·연락처·주소·배송 메모, 주문 내용, 닉네임. 기간: 주문 이행이 끝날 때까지(판매자는 법령이 정한 기간 동안 보관할 수 있어요). 동의하지 않을 수 있지만, 그러면 판매자가 보낼 곳을 몰라 예약할 수 없어요.`,
      },
    };
    return ORDER_CONSENT_KEYS.map((key) => ({ key, ...text[key] }));
  }, [p]);

  // 'N박스로 바꾸기'(DEV-542): 수량만 바꾸고 안내를 지운다. 받는 곳·메모·동의는 그대로
  function changeQuantity(quantity: number) {
    setQty(quantity);
    if (clearsOnSelection(conflict)) setConflict(null);
  }

  function backToProduct() {
    router.dismissTo(`/products/${params.productId}`);
  }

  // '다시 확인하기': 상품을 다시 읽어 예약할 수 있으면 안내를 지운다. 가격도 바뀌었으면 가격 안내로
  async function recheck() {
    if (!opt) return;
    setBusy(true);
    try {
      const fresh = await catalog.product(params.productId);
      product.setData(() => fresh);
      if (
        conflict?.reason === "SALES_PAUSED" &&
        fresh.availability === "PAUSED"
      )
        toast.show("아직 예약을 쉬고 있어요");
      else if (fresh.availability === "AVAILABLE")
        setConflict(
          recheckedConflict(sentRef.current, fresh, opt.optionId, total),
        );
      else setConflict(null);
    } catch (e) {
      toast.fail(e, () => void recheck());
    } finally {
      setBusy(false);
    }
  }

  async function submit(retried = false) {
    // Recovery precedes current-form validation: the original write may already
    // hold stock even when the edited selection is unavailable or unchecked.
    if (!authorized() || control.submitting) return;
    const recovery = control.recovery;
    if (!recovery && control.placed) {
      setPlaced(control.placed);
      return;
    }
    if (!recovery && leaving) return backToProduct();
    if (!recovery && changedConditions && !latestConditionsReady) return;
    if (!recovery && (!p || !opt || !recipient)) return;
    control.submitting = true;
    setBusy(true);
    setErrors({});
    setPlaced(null);
    let shownTotal = recovery?.shownTotal ?? total;
    try {
      let pending = recovery;
      if (!pending && p && opt && recipient) {
        const seen = seenValues(p, opt.optionId);
        sentRef.current = seen;
        const o = await orders.create(
          {
            productId: p.productId,
            optionId: opt.optionId,
            quantity: qty,
            recipientName: recipient.recipientName,
            recipientPhone: recipient.recipientPhone,
            postalCode: recipient.postalCode,
            address: recipient.address,
            addressDetail: recipient.addressDetail,
            deliveryNote: memo.trim() || undefined,
            consents,
            consentVersion: CONSENT_VERSION,
            saveAddress,
            ...(seen ? {
              expectedStageId: seen.stageId ?? undefined,
              expectedUnitPrice: seen.unitPrice ?? undefined,
              expectedUnitWeightGrams: seen.unitWeightGrams ?? undefined,
            } : {}),
          },
          idemKey,
        );
        if (!authorized()) return;
        pending = {
          productId: p.productId, orderId: o.orderId,
          optionId: opt.optionId, quantity: qty, depositKey, shownTotal,
        };
        // Save BEFORE deposit. A lost response is not evidence of rollback.
        control.recovery = pending;
        setRecoveryScope(scope);
      }
      if (!pending) return;
      shownTotal = pending.shownTotal;
      await orders.deposit(pending.orderId, pending.depositKey);
      if (!authorized()) return;
      control.placed = pending;
      control.recovery = null;
      setRecoveryScope(null);
      track("checkout_submitted", {
        productId: pending.productId,
        orderId: pending.orderId,
        quantity: pending.quantity,
      });
      if (recovery) {
        // The replay confirms the ORIGINAL operation; edited fields were not saved.
        setPlaced(pending);
      } else {
        router.push({
          pathname: "/checkout/[productId]/pay",
          params: {
            productId: pending.productId, orderId: pending.orderId,
            optionId: pending.optionId, quantity: String(pending.quantity),
          },
        });
      }
    } catch (e) {
      if (!authorized()) return;
      const reason = e instanceof ApiError ? String(e.details.reason ?? "") : "";
      if (control.recovery) {
        // Only a definitive domain rejection can release this checkout's
        // unresolved deposit. Auth/access failures and key mismatch cannot.
        if (e instanceof ApiError && [400, 409].includes(e.status) &&
            reason !== "IDEMPOTENCY_MISMATCH") {
          control.recovery = null;
          setRecoveryScope(null);
          setIdemKey(newIdempotencyKey());
          setDepositKey(newIdempotencyKey());
        } else {
          if (isNetworkError(e)) toast.fail(e, () => void submit());
          else setErrors({ _: e instanceof ApiError ? e.message : "예약 결과를 확인해 주세요." });
          return;
        }
      }
      if (e instanceof ApiError && e.status === 409) {
        const step = reason === "IDEMPOTENCY_MISMATCH"
          ? mismatchStep(control.placed?.orderId ?? null, retried) : null;
        if (step === "showPlaced") {
          setPlaced(control.placed);
          return;
        }
        const nextOrderKey = newIdempotencyKey();
        setIdemKey(nextOrderKey);
        setDepositKey(newIdempotencyKey());
        if (step) {
          if (step === "fail") setErrors({ _: "잠시 뒤 다시 시도해 주세요." });
          else setRetryKey(nextOrderKey);
        } else {
          setConflict({
            reason, details: e.details,
            firstTotal: reason === "STAGE_CHANGED" ? shownTotal : undefined,
          });
          await product.reload();
        }
      } else if (e instanceof ApiError && e.details.fields) {
        setErrors(e.details.fields);
      } else if (isNetworkError(e)) {
        toast.fail(e, () => void submit());
      } else {
        setErrors({ _: e instanceof ApiError ? e.message : "잠시 뒤 다시 시도해 주세요." });
      }
    } finally {
      control.submitting = false;
      if (authorized()) setBusy(false);
    }
  }

  // IDEMPOTENCY_MISMATCH 뒤 새 키가 state에 들어간 다음 한 번 다시 보낸다
  const [retryKey, setRetryKey] = useState<string | null>(null);
  useEffect(() => {
    if (retryKey && retryKey === idemKey) {
      setRetryKey(null);
      void submit(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryKey, idemKey]);

  if (product.error && !p)
    return (
      <Screen>
        <HeaderBar
          title="주문서"
          onBack={() => goBackOr(router, `/products/${params.productId}`)}
        />
        <LoadError error={product.error} onRetry={product.reload} />
      </Screen>
    );

  return (
    <Screen>
      <HeaderBar
        title="주문서"
        onBack={() =>
          goBackOr(router, `/products/${params.productId}`)
        }
      />
      <Scroll bottom={170}>
        {!view && p && unit > 0 && params.seenUnitPrice &&
          Number.isSafeInteger(Number(params.seenUnitPrice)) &&
          Number(params.seenUnitPrice) > 0 &&
          Number(params.seenUnitPrice) !== unit && optionId === params.optionId ? (
          <Notice
            style={{ margin: tokens.space.gutter, marginBottom: 0 }}
            title="가격이 바뀌었어요"
            body={`${won(Number(params.seenUnitPrice))} → ${won(unit)} · 아래 총 입금액을 확인해 주세요.`}
          />
        ) : null}
        {view && !stockBlocked && !changePromptOpen ? (
          <Notice
            style={{ margin: tokens.space.gutter, marginBottom: 0 }}
            title={view.title}
            body={view.body}
            action={
              view.inline ? (
                <View style={{ alignItems: "flex-start" }}>
                  <Button
                    label={view.inline.label}
                    variant="text"
                    compact
                    onPress={() =>
                      view.inline?.action === "recheck"
                        ? void recheck()
                        : view.inline?.action === "askFarm"
                          ? p && void farmChat.open(p.farmId)
                          : setSheet("option")
                    }
                  />
                </View>
              ) : undefined
            }
          />
        ) : null}

        {recovering && !busy ? (
          <Notice
            style={{ margin: tokens.space.gutter, marginBottom: 0 }}
            title="예약 결과를 확인해 주세요"
            body="기존 요청의 결과를 확인한 뒤 다음 예약을 진행할 수 있어요. 바꾼 내용은 아직 저장되지 않았어요."
          />
        ) : null}

        {/* 이 주문서로 만든 입금 대기 예약이 있을 때(DEV-291). 제목 + 한 문장, 이동은 하단 버튼(DEV-293, Figma 11:133 ②) */}
        {placed && pv.box ? (
          <Notice
            style={{ margin: tokens.space.gutter, marginBottom: 0 }}
            title="이미 만든 예약이 있어요"
            body={[
              placedOrder.data?.orderId === placed.orderId
                ? placedLine(placedOrder.data, { deadline })
                : null,
              "예약 후 바꾼 내용은 저장되지 않았어요. 내용을 바꾸려면 기존 예약을 취소하고 다시 예약해 주세요.",
            ]
              .filter(Boolean)
              .join("\n")}
          />
        ) : null}

        {p && opt ? (
          <View
            style={{
              paddingHorizontal: tokens.space.gutter,
              paddingTop: tokens.space.lg,
              flexDirection: "row",
              gap: 12,
              alignItems: "center",
            }}
          >
            <Photo
              uri={p.photo}
              width={tokens.thumb.summary}
              height={tokens.thumb.summary}
              radius={8}
              alt={p.name}
              kind="product"
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T variant="body" weight="semibold" numberOfLines={1}>
                {productLine(p.name, opt.label, qty)}
              </T>
              <T variant="sub" muted numberOfLines={1}>
                {p.farmName} ·{" "}
                {!stage
                  ? "지금은 예약 기간이 아니에요"
                  : shown?.reason === "SOLD_OUT"
                    ? "품절"
                    : `${period(p.deliveryWindow.start, p.deliveryWindow.end)} 도착`}
              </T>
              {/* 이미 만든 예약이면 그 가격으로 물량을 잡아 둔 상태(UX ②·⑥, DEV-311 통합안). 앞 계단 표식은 DEV-348 뒤 */}
              {pv.held ? (
                <T variant="caption" weight="semibold" numberOfLines={1}>
                  지금 예약가로 잡아 뒀어요
                </T>
              ) : null}
            </View>
            <LinkButton
              label="변경"
              accessibilityLabel="옵션·수량 변경"
              onPress={() => setSheet("option")}
            />
          </View>
        ) : null}

        <Section
          divided
          title="받는 곳"
          right={
            recipient ? (
              <LinkButton
                label="변경"
                accessibilityLabel="받는 곳 변경"
                onPress={() => setSheet("address")}
              />
            ) : undefined
          }
        >
          {recipient ? (
            <View style={{ gap: 2 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <T variant="body" weight="semibold" masked>
                  {recipient.recipientName}
                </T>
                {"isDefault" in recipient && (recipient as Address).isDefault ? (
                  <Tag label="기본" />
                ) : saveAddress ? (
                  <Tag label="기본으로 저장" />
                ) : null}
              </View>
              <T variant="body" masked>
                {recipient.recipientPhone}
              </T>
              <T variant="body" masked>
                {recipient.address}
                {recipient.addressDetail ? `, ${recipient.addressDetail}` : ""}{" "}
                ({recipient.postalCode})
              </T>
              {remoteFee ? (
                <T variant="sub" weight="semibold" style={{ marginTop: 4 }}>
                  이 주소는 추가 운임 {won(remoteFee)}이 붙어요.
                </T>
              ) : null}
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(addressHref)}
              style={{
                height: 64,
                flexDirection: "row",
                gap: 8,
                borderRadius: 16,
                borderWidth: 1.5,
                borderStyle: "dashed",
                borderColor: tokens.color.text,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="plus" size={20} />
              <T variant="body" weight="semibold">
                받는 사람과 주소 입력
              </T>
            </Pressable>
          )}
          {errors.address || errors.recipientPhone || errors.recipientName ? (
            <T variant="sub" color={tokens.color.error}>
              {errors.address ?? errors.recipientPhone ?? errors.recipientName}
            </T>
          ) : null}
          {/* 배송 메모: 선택 목록 + 직접 입력(DEV-293) */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              memoTyping
                ? "배송 메모 직접 입력, 바꾸기"
                : memo
                  ? `배송 메모 ${memo}, 바꾸기`
                  : "배송 메모 (선택) 고르기"
            }
            onPress={() => setSheet("memo")}
            style={{
              minHeight: tokens.height.input,
              paddingHorizontal: tokens.space.md,
              borderRadius: tokens.radius.sm,
              borderWidth: 1,
              borderColor: tokens.color.border,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
            }}
          >
            <T
              variant="body"
              muted={!memo || memoTyping}
              numberOfLines={1}
              style={{ flex: 1 }}
              masked={!!memo}
            >
              {memoTyping ? "직접 입력" : memo || "배송 메모 (선택)"}
            </T>
            <Icon name="chevron" size={20} color={tokens.color.textMuted} />
          </Pressable>
          {memoTyping ? (
            <Input
              label="배송 메모"
              optional
              value={memo}
              onChangeText={setMemo}
              placeholder="예: 공동현관 비밀번호는 농가 채팅으로 알려 드릴게요"
              maxLength={100}
              error={errors.deliveryNote}
            />
          ) : errors.deliveryNote ? (
            <T variant="sub" color={tokens.color.error}>
              {errors.deliveryNote}
            </T>
          ) : null}
        </Section>

        {view?.hideAmount ? null : (
          <Section divided title="입금 금액">
            <View style={{ gap: 8 }}>
              <Line k="상품 금액" v={won(unit * qty)} />
              <Line
                k="배송비"
                v={
                  p?.shippingFeeType === "SEPARATE" && !shipping
                    ? "배송비 확정 전"
                    : won(shipping)
                }
              />
              {remoteFee ? (
                <Line k="도서산간 추가 운임" v={won(remoteFee)} />
              ) : null}
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  paddingTop: 12,
                  marginTop: 4,
                  borderTopWidth: 1,
                  borderTopColor: tokens.color.border,
                }}
              >
                <T variant="body" weight="bold">
                  총 입금액
                </T>
                {/* 강조색은 하단 버튼 하나(UX ⑥, DEV-356). 총 입금액은 숫자 강조 크기로 위계를 둔다 */}
                <T variant="title">{won(total)}</T>
              </View>
              {view?.firstTotal != null && view.firstTotal !== total ? (
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                  }}
                >
                  <T variant="sub" muted>
                    처음 본 합계
                  </T>
                  <T
                    variant="sub"
                    muted
                    style={{ textDecorationLine: "line-through" }}
                  >
                    {won(view.firstTotal)}
                  </T>
                </View>
              ) : null}
            </View>
          </Section>
        )}

        <Section divided title="예약 전 확인">
          <Checkbox
            checked={allAgreed}
            label="모두 동의해요"
            onPress={() => setConsents(orderConsents(!allAgreed))}
          >
            <T variant="body" weight="bold">
              모두 동의해요
            </T>
          </Checkbox>
          <View>
            {consentText?.map((c) => (
              <View key={c.key}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                >
                  <View style={{ flex: 1 }}>
                    <Checkbox
                      checked={consents[c.key]}
                      label={`${c.title} (필수)`}
                      onPress={() =>
                        setConsents((s) => ({ ...s, [c.key]: !s[c.key] }))
                      }
                    >
                      <T variant="sub">{c.title} (필수)</T>
                    </Checkbox>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${c.title} 보기`}
                    aria-expanded={openConsent === c.key}
                    onPress={() =>
                      setOpenConsent((k) => (k === c.key ? null : c.key))
                    }
                    style={{
                      minHeight: tokens.touchTarget.min,
                      minWidth: tokens.touchTarget.min,
                      alignItems: "flex-end",
                      justifyContent: "center",
                    }}
                  >
                    <T variant="sub" muted>
                      {openConsent === c.key ? "접기" : "보기"}
                    </T>
                  </Pressable>
                </View>
                {openConsent === c.key ? (
                  <T
                    variant="sub"
                    muted
                    style={{ paddingLeft: 36, paddingBottom: 12 }}
                  >
                    {c.body}
                  </T>
                ) : null}
              </View>
            ))}
          </View>
          {errors.consents ? (
            <T variant="sub" color={tokens.color.error}>
              {errors.consents}
            </T>
          ) : null}
          {/* 입금 안내(policy 2장, DEV-68)는 금액을 숨기는 충돌 화면에서도 보이게 여기 둔다 */}
          <T variant="caption" muted>
            농가 계좌로 직접 입금해요. 24시간 안에 입금하지 않으면 자동 취소돼요.
          </T>
          {/* 통신판매중개자 고지(전자상거래법 20조) 한 줄 */}
          <T variant="caption" muted>
            farmclub은 통신판매중개자이고, 상품·배송·환불 책임은 판매자{" "}
            {p?.farmName ?? "농가"}에 있어요.
          </T>
          <View style={{ flexDirection: "row", gap: 16 }}>
            {(
              [
                ["이용약관", "/terms"],
                ["개인정보 처리방침", "/privacy"],
              ] as const
            ).map(([label, path]) => (
              <Pressable
                key={path}
                accessibilityRole="link"
                onPress={() => router.push(path)}
                style={{ minHeight: 48, justifyContent: "center" }}
              >
                <T variant="sub" weight={path === "/privacy" ? "semibold" : "regular"}>
                  {label}
                </T>
              </Pressable>
            ))}
          </View>
        </Section>
        {errors._ ? (
          <T variant="sub" color={tokens.color.error} style={{ margin: tokens.space.gutter }}>
            {errors._}
          </T>
        ) : null}
      </Scroll>

      {/* 금액이 들어간 버튼 하나(DEV-293). 그 위 한 줄은 충돌 안내가 있으면 그 안내, 없으면 예약 전에만 누르면 생길 일(UX ⑥, DEV-356) */}
      <BottomBar
        summary={
          view?.summary ? (
            <T variant="sub" style={{ flex: 1 }}>
              {view.summary}
            </T>
          ) : recovering || !pv.hint ? undefined : (
            <T variant="sub" muted style={{ flex: 1, textAlign: "center" }}>
              누르면 농가 계좌를 알려 드려요 · 24시간 안에 입금
            </T>
          )
        }
      >
        {placed ? (
          <Button
            label="입금 안내 보기"
            onPress={() =>
              router.push({
                pathname: "/checkout/[productId]/pay",
                params: {
                  productId: placed.productId,
                  orderId: placed.orderId,
                  optionId: placed.optionId,
                  quantity: String(placed.quantity),
                },
              })
            }
          />
        ) : (
          <Button
            label={
              recovering ? "예약 결과 확인하기"
                : changedConditions ? "바뀐 금액 확인하기"
                : view && view.primary.label !== "예약하기"
                ? view.primary.label
                : view?.hideAmount || !p
                  ? "예약하기"
                  : `${won(total)} 예약하기`
            }
            disabled={!canPay}
            accessibilityHint={canPay ? undefined : disabledHint}
            loading={busy}
            onPress={() =>
              changedConditions ? setDismissedChange(null)
                : useQuantity != null && !recovering ? changeQuantity(useQuantity)
                : void submit()}
          />
        )}
      </BottomBar>

      <OptionSheet
        visible={sheet === "option"}
        product={p}
        optionId={opt?.optionId ?? ""}
        quantity={qty}
        onChange={(o, q) => {
          setOptionId(o);
          setQty(q);
          // 품절·물량·수량 안내는 옵션·수량을 바꾸면 사라지고 버튼이 다시 켜진다
          if (clearsOnSelection(conflict) || (conflict?.reason === "STAGE_CHANGED" && o !== optionId)) setConflict(null);
        }}
        onClose={() => setSheet(null)}
        onSubmit={() => setSheet(null)}
        submitLabel="바꾸기"
        onAskFarm={() =>
          p && sheetLeave.leave(() => setSheet(null), () => void farmChat.open(p.farmId))
        }
      />
      <Modal visible={stockBlocked} transparent animationType="fade" onRequestClose={backToProduct}>
        <View style={{ flex: 1, backgroundColor: tokens.color.overlay, justifyContent: "center", alignItems: "center", padding: tokens.space.gutter }}>
          <View accessibilityViewIsModal accessibilityRole="alert" style={{ width: "100%", maxWidth: 360, borderRadius: tokens.radius.md, padding: tokens.space.lg, gap: tokens.space.md, backgroundColor: tokens.color.background }}>
            <T variant="heading" accessibilityRole="header">{view?.title}</T>
            <T>{view?.body}</T>
            <Button label="확인" onPress={backToProduct} />
          </View>
        </View>
      </Modal>
      {farmChat.confirm}
      {view && changedConditions ? <CheckoutChangeModal
        visible={changePromptOpen && !busy}
        title={view?.title ?? "예약 조건이 바뀌었어요"}
        body={view?.body ?? ""}
        previousTotal={view?.firstTotal ?? null}
        total={latestConditionsReady ? total : null}
        busy={busy}
        canReserve={canPay && latestConditionsReady}
        refreshing={product.loading}
        onReload={() => void product.reload()}
        onClose={() => setDismissedChange(shown)}
        onReserve={() => { setDismissedChange(shown); void submit(); }}
      /> : null}
      {toast.node}
      <Sheet
        visible={sheet === "address"}
        onClose={() => setSheet(null)}
        title="받는 곳"
        instant={sheetLeave.instant}
      >
        {addresses.data?.map((a) => (
          <Pressable
            key={a.addressId}
            accessibilityRole="radio"
            // DEV-147: 지금 받는 곳으로 고른 주소를 스크린리더에 알린다(웹은 aria-checked만 DOM에 옮김, DEV-141)
            aria-checked={
              !!recipient && "addressId" in recipient && recipient.addressId === a.addressId
            }
            onPress={() => {
              setRecipient(a);
              setSaveAddress(false);
              setSheet(null);
            }}
            style={{
              minHeight: 64,
              justifyContent: "center",
              paddingVertical: 12,
              borderTopWidth: 1,
              borderTopColor: tokens.color.border,
              gap: 4,
            }}
          >
            <T variant="body" weight="semibold" masked>
              {a.recipientName} · {a.recipientPhone}
              {a.isDefault ? "  기본" : a.label ? `  ${a.label}` : ""}
            </T>
            <T variant="sub" muted masked>
              {a.address} {a.addressDetail}
            </T>
          </Pressable>
        ))}
        {(addresses.data?.length ?? 0) >= ADDRESS_LIMIT ? (
          <T variant="sub" muted style={{ paddingTop: 8 }}>
            배송지가 {ADDRESS_LIMIT}개라 새 주소는 이번 주문에만 쓰고 저장하지 않아요.
          </T>
        ) : null}
        <Button
          label="새 주소 입력"
          variant="outline"
          onPress={() =>
            sheetLeave.leave(
              () => setSheet(null),
              () => router.push(addressHref),
            )
          }
        />
      </Sheet>
      <Sheet
        visible={sheet === "memo"}
        onClose={() => setSheet(null)}
        title="배송 메모"
      >
        <View>
          {[...MEMO_PRESETS, "직접 입력", "선택 안 함"].map((m) => {
            const on =
              m === "직접 입력"
                ? memoTyping
                : m === "선택 안 함"
                  ? !memo && !memoTyping
                  : !memoTyping && memo === m;
            return (
              <Pressable
                key={m}
                accessibilityRole="radio"
                aria-checked={on}
                onPress={() => {
                  if (m === "직접 입력") {
                    setMemoTyping(true);
                    if ((MEMO_PRESETS as readonly string[]).includes(memo))
                      setMemo("");
                  } else {
                    setMemoTyping(false);
                    setMemo(m === "선택 안 함" ? "" : m);
                  }
                  setSheet(null);
                }}
                style={{
                  minHeight: tokens.height.row,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  borderTopWidth: 1,
                  borderTopColor: tokens.color.border,
                }}
              >
                <View style={{ width: 24, alignItems: "center" }}>
                  {on ? <Icon name="check" /> : null}
                </View>
                <T variant="body" weight={on ? "semibold" : "regular"}>
                  {m}
                </T>
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </Screen>
  );
}

/** 금액 줄: 이름 왼쪽, 금액 오른쪽 정렬(tabular-nums) */
function Line({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <T variant="body" muted>
        {k}
      </T>
      <T variant="body" style={{ textAlign: "right" }}>
        {v}
      </T>
    </View>
  );
}

/** 글자 링크(‘변경’). 강조색은 하단 버튼 하나라 글자색(UX ⑥, DEV-356). 터치 48 */
function LinkButton({
  label,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={{
        minHeight: tokens.touchTarget.min,
        minWidth: tokens.touchTarget.min,
        alignItems: "flex-end",
        justifyContent: "center",
      }}
    >
      <T variant="sub" weight="semibold">
        {label}
      </T>
    </Pressable>
  );
}

/** 작은 면색 태그(‘기본’) */
function Tag({ label }: { label: string }) {
  return (
    <View
      style={{
        paddingHorizontal: 6,
        height: 20,
        borderRadius: 4,
        backgroundColor: tokens.color.surface,
        justifyContent: "center",
      }}
    >
      <T variant="caption" muted>
        {label}
      </T>
    </View>
  );
}
