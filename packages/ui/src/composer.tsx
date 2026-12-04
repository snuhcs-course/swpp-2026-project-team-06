// 1:1 채팅(ChatThread)과 소식방(NewsRoom)이 같이 쓰는 입력줄·떠 있는 알약·복사(DEV-295, Figma 1:38·7:78·7:90).
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { ActivityIndicator, Platform, Pressable, TextInput, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { T } from "./Text";
import { tokens } from "./tokens";

/** 입력줄 한 칸 높이: 도구 버튼·입력칸·보내기 모두 40, 세로 가운데(Figma '40 / 40 / 40') */
export const COMPOSER_ROW = 40;
/** 40 칸을 터치 48로 넓히는 여백(N-02) */
const HIT = (tokens.touchTarget.min - COMPOSER_ROW) / 2;
const INPUT_LINE = 22;
const INPUT_PAD = (COMPOSER_ROW - INPUT_LINE) / 2;
/** 입력칸이 늘어나는 최대 높이: 6줄. 그보다 길면 입력칸 안에서 스크롤(DEV-342) */
const COMPOSER_MAX_HEIGHT = INPUT_LINE * 6 + INPUT_PAD * 2;

/**
 * 웹 textarea는 글이 길어져도 스스로 커지지 않는다(앱의 multiline은 maxHeight까지 커짐).
 * 웹에서만 글이 바뀔 때·폭이 바뀔 때 scrollHeight로 높이를 다시 재서 COMPOSER_MAX_HEIGHT까지 늘린다.
 * 줄어들 때도 맞도록 잴 때 잠깐 높이를 0으로 둔다.
 */
function useWebAutoHeight(value: string) {
  const node = useRef<TextInput | null>(null);
  const [height, setHeight] = useState<number | undefined>(undefined);
  const measure = useCallback(() => {
    if (Platform.OS !== "web") return;
    const el = node.current as unknown as HTMLTextAreaElement | null;
    if (!el || typeof el.scrollHeight !== "number" || !el.style) return;
    const prev = el.style.height, top = el.scrollTop;
    el.style.height = "0px";
    const content = el.scrollHeight;
    el.style.height = prev;
    el.scrollTop = top; // 6줄을 넘겨 입력칸 안에서 스크롤 중이어도 위치를 지킨다
    const next = Math.min(COMPOSER_MAX_HEIGHT, Math.max(COMPOSER_ROW, Math.ceil(content)));
    setHeight((cur) => (cur === next ? cur : next));
  }, []);
  useLayoutEffect(measure, [value, measure]);
  return { node, height, measure };
}

/**
 * 웹 Enter 전송은 마우스·실물 키보드가 있는 기기(데스크톱)에서만 한다(DEV-549, PM 12/2).
 * 폰·태블릿 브라우저는 리턴 키가 줄바꿈, 보내기 버튼이 전송(Slack·Discord·카카오톡 웹과 같은 관례).
 * matchMedia가 없는 브라우저는 데스크톱으로 본다(기존 동작 유지).
 */
const DESKTOP_POINTER = "(hover: hover) and (pointer: fine)";
export function desktopPointer(): boolean {
  try {
    const mq = (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia;
    return typeof mq === "function" ? mq(DESKTOP_POINTER).matches : true;
  } catch {
    return true;
  }
}
/** 안내 문구·키보드 return 표시용. 키를 누를 때는 desktopPointer()로 그때마다 다시 본다 */
function useDesktopPointer(active: boolean): boolean {
  const [desktop, setDesktop] = useState(() => active && desktopPointer());
  useLayoutEffect(() => {
    if (!active) return;
    setDesktop(desktopPointer());
    const mq = (globalThis as { matchMedia?: (q: string) => MediaQueryList }).matchMedia?.(DESKTOP_POINTER);
    if (!mq?.addEventListener) return;
    const change = () => setDesktop(desktopPointer());
    mq.addEventListener("change", change);
    return () => mq.removeEventListener("change", change);
  }, [active]);
  return desktop;
}

export function Composer({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  editable,
  maxLength,
  onSend,
  canSend,
  busy,
  tool,
  inputRef,
  above,
  trailing,
  onFocus,
  sendOnEnter = false,
  enterHint = sendOnEnter,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  editable: boolean;
  maxLength: number;
  onSend: () => void;
  /** 보내기를 누를 수 있는지(빈 글·준비 전이면 false) */
  canSend: boolean;
  busy: boolean;
  /** 입력칸 왼쪽 동그란 아이콘 버튼(예: 사진 첨부) */
  tool?: {
    icon: IconName;
    label: string;
    onPress: () => void;
    disabled?: boolean;
    expanded?: boolean;
  };
  inputRef?: Ref<TextInput>;
  /** 입력줄 위(답장 대상, 첨부 사진, 도구 칩 등) */
  above?: ReactNode;
  /**
   * 데스크톱 웹에서 Enter로 보낸다(1:1 채팅 DEV-351, 소식방 DEV-549). Shift·Cmd·Ctrl+Enter는 줄바꿈, 한글 조합 중 Enter는 보내지 않는다.
   * 폰·태블릿 브라우저(마우스 없는 기기)는 리턴 키가 줄바꿈이고 보내기 버튼으로 보낸다(DEV-549). 앱(네이티브)에서 켜면 키보드 보내기 키가 보낸다.
   */
  sendOnEnter?: boolean;
  /** 빈 입력칸 안내 뒤에 '· Enter로 전송'을 붙인다(기본: sendOnEnter와 같음). 소식방은 승인된 안내 문구를 그대로 둔다(DEV-549) */
  enterHint?: boolean;
  /** 입력칸 안 오른쪽 버튼(예: 이모티콘 웃는 얼굴, DEV-478). 있으면 입력칸과 한 알약 안에 놓는다 */
  trailing?: ReactNode;
  /** 입력칸에 포커스가 가면(예: 이모티콘 패널 닫기, DEV-478) */
  onFocus?: () => void;
}) {
  const auto = useWebAutoHeight(value);
  const webEnter = sendOnEnter && Platform.OS === "web";
  const desktop = useDesktopPointer(webEnter);
  const enterSends = sendOnEnter && (Platform.OS !== "web" || desktop);
  const composing = useRef(false), allowNewline = useRef(false), imeEnter = useRef(false);
  const sendState = useRef({ editable, canSend, busy, onSend });
  sendState.current = { editable, canSend, busy, onSend };
  const submit = () => {
    const state = sendState.current;
    if (state.editable && state.canSend && !state.busy && !composing.current) state.onSend();
  };
  // Cmd/Ctrl+Enter: 브라우저는 textarea에 줄바꿈을 넣지 않으므로 커서 자리에 직접 넣는다(DEV-549).
  // execCommand는 input 이벤트·되돌리기 기록·maxLength를 브라우저가 처리한다. 안 되면 값을 이어 붙이고 커서를 옮긴다.
  const caret = useRef<number | null>(null);
  const insertNewline = () => {
    const el = auto.node.current as unknown as HTMLTextAreaElement | null;
    if (!el || typeof el.selectionStart !== "number") return;
    // Safari(WebKit)는 이 삽입을 insertParagraph beforeinput으로 알린다. 그동안만 아래 beforeinput 전송을 건너뛴다
    allowNewline.current = true;
    try {
      if (el.ownerDocument?.execCommand?.("insertText", false, "\n")) return;
    } catch { /* 아래 방식으로 넣는다 */ } finally {
      allowNewline.current = false;
    }
    const start = el.selectionStart, end = el.selectionEnd ?? start;
    const next = `${el.value.slice(0, start)}\n${el.value.slice(end)}`;
    if (next.length > maxLength) return;
    caret.current = start + 1;
    onChangeText(next);
  };
  useLayoutEffect(() => {
    if (caret.current == null) return;
    const el = auto.node.current as unknown as HTMLTextAreaElement | null;
    el?.setSelectionRange?.(caret.current, caret.current);
    caret.current = null;
  }, [value]);
  useLayoutEffect(() => {
    if (!sendOnEnter || Platform.OS !== "web") return;
    // RN Web filters composition props; subscribe on the actual textarea.
    const node = auto.node.current as unknown as HTMLTextAreaElement | null;
    const start = () => { composing.current = true; imeEnter.current = false; };
    const end = () => { composing.current = false; };
    const keyUp = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.keyCode === 229) imeEnter.current = false;
    };
    const beforeInput = (event: InputEvent) => {
      if (!["insertLineBreak", "insertParagraph"].includes(event.inputType) || event.isComposing || composing.current) return;
      if (!desktopPointer()) return; // 폰·태블릿 브라우저: 리턴 키는 줄바꿈(DEV-549)
      // Safari can end composition before the 229 Enter and its line-break event.
      if (imeEnter.current) { imeEnter.current = false; event.preventDefault(); return; }
      if (allowNewline.current) { allowNewline.current = false; return; }
      event.preventDefault();
      submit();
    };
    node?.addEventListener("keyup", keyUp);
    node?.addEventListener("beforeinput", beforeInput);
    node?.addEventListener("compositionstart", start);
    node?.addEventListener("compositionend", end);
    return () => {
      node?.removeEventListener("keyup", keyUp);
      node?.removeEventListener("beforeinput", beforeInput);
      node?.removeEventListener("compositionstart", start);
      node?.removeEventListener("compositionend", end);
    };
  }, [sendOnEnter]);

  // 바깥 inputRef(포커스 등)와 높이 재기용 ref를 함께 건다
  const setRef = useCallback(
    (el: TextInput | null) => {
      auto.node.current = el;
      if (typeof inputRef === "function") inputRef(el);
      else if (inputRef) (inputRef as { current: TextInput | null }).current = el;
    },
    [inputRef, auto.node],
  );
  const field = (
    <TextInput
      ref={setRef}
      accessibilityLabel={accessibilityLabel}
      placeholder={enterSends && enterHint && !value ? `${placeholder} · Enter로 전송` : placeholder}
      placeholderTextColor={tokens.color.textMuted}
      value={value}
      onChangeText={onChangeText}
      editable={editable}
      onFocus={onFocus}
      multiline
      returnKeyType={enterSends ? "send" : "default"}
      submitBehavior={sendOnEnter && Platform.OS !== "web" ? "submit" : "newline"}
      onSubmitEditing={sendOnEnter && Platform.OS !== "web" ? submit : undefined}
      {...(webEnter ? {
        enterKeyHint: desktop ? "send" : "enter",
        onKeyPress: (e: { key: string; shiftKey: boolean; metaKey?: boolean; ctrlKey?: boolean; keyCode?: number; nativeEvent?: { isComposing?: boolean; keyCode?: number }; isComposing?: boolean; preventDefault: () => void }) => {
          // 마우스 없는 기기는 브라우저 기본(줄바꿈)에 맡긴다. 키를 누를 때마다 다시 본다(DEV-549)
          if (e.key === "Enter" && !desktopPointer()) return;
          const ime = Boolean(composing.current || e.isComposing ||
            e.nativeEvent?.isComposing || e.keyCode === 229 || e.nativeEvent?.keyCode === 229);
          imeEnter.current = e.key === "Enter" && ime;
          allowNewline.current = e.key === "Enter" && e.shiftKey;
          if (e.key !== "Enter" || e.shiftKey || ime) return;
          e.preventDefault();
          if (e.metaKey || e.ctrlKey) insertNewline();
          else submit();
        },
      } as object : {})}
      // 웹 textarea는 기본 2줄 높이라 한 줄(40)로 시작하게 하고, 글이 길어지면 6줄까지 늘린다(DEV-342). 그 뒤는 스크롤
      {...(Platform.OS === "web" ? { numberOfLines: 1, onLayout: auto.measure } : null)}
      maxLength={maxLength}
      textAlignVertical="center"
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: COMPOSER_ROW,
        maxHeight: COMPOSER_MAX_HEIGHT,
        ...(Platform.OS === "web" && auto.height ? { height: auto.height } : null),
        paddingHorizontal: tokens.space.md,
        paddingVertical: INPUT_PAD,
        borderRadius: COMPOSER_ROW / 2,
        backgroundColor: trailing ? "transparent" : tokens.color.surface,
        ...(trailing ? { paddingRight: 0 } : null),
        fontSize: tokens.fontSize.input,
        lineHeight: INPUT_LINE,
        fontFamily: tokens.fontFamily,
        color: tokens.color.text,
        ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null),
      }}
    />
  );
  return (
    <View style={{ gap: tokens.space.sm }}>
      {above}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: tokens.space.sm }}>
        {tool ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tool.label}
            aria-expanded={tool.expanded}
            disabled={tool.disabled}
            onPress={tool.onPress}
            hitSlop={HIT}
            style={{
              width: COMPOSER_ROW,
              height: COMPOSER_ROW,
              borderRadius: COMPOSER_ROW / 2,
              backgroundColor: tokens.color.surface,
              alignItems: "center",
              justifyContent: "center",
              opacity: tool.disabled ? 0.35 : 1,
            }}
          >
            <Icon name={tool.icon} size={22} />
          </Pressable>
        ) : null}
        {trailing ? (
          <View style={{
            flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-end",
            borderRadius: COMPOSER_ROW / 2, backgroundColor: tokens.color.surface,
          }}>
            {field}
            {trailing}
          </View>
        ) : field}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="전송"
          aria-busy={busy}
          onPress={onSend}
          disabled={!canSend || busy}
          hitSlop={HIT}
          style={{
            width: COMPOSER_ROW,
            height: COMPOSER_ROW,
            borderRadius: COMPOSER_ROW / 2,
            backgroundColor: tokens.color.accent,
            opacity: !canSend || busy ? 0.35 : 1,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {busy ? (
            <ActivityIndicator color={tokens.color.onAccent} />
          ) : (
            <Icon name="send" size={22} color={tokens.color.onAccent} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

/** 대화 위에 떠 있는 작은 알약 버튼(예: '새 메시지 보기 ↓'). 입력줄 위 가운데, 전체 폭으로 끼어들지 않는다 */
/**
 * 입력칸 바로 위 한 줄: 보내기 전에 누가 보는지(DEV-518, 보드 Composers). 자물쇠 + 굵은 12 한 줄, 설명 문장은 없다.
 * 소비자 소식방에만 쓴다. 팔로워가 함께 보는 소식 아래라 답장이 공개되는지 헷갈려서다. 1:1·운영팀 방은 둘만의 대화라 두지 않는다
 */
export const AUDIENCE_FARM = "농가 운영자만 봐요";
export function AudienceLine({ text }: { text: string }) {
  return (
    <View testID="composer-audience" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Icon name="lock" size={14} color={tokens.color.text} />
      <T variant="caption" weight="bold">{text}</T>
    </View>
  );
}

export function FloatingPill({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", left: 0, right: 0, bottom: tokens.space.sm, alignItems: "center" }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        hitSlop={HIT}
        style={{
          height: 36,
          paddingHorizontal: tokens.space.md,
          borderRadius: tokens.radius.full,
          backgroundColor: tokens.color.background,
          borderWidth: 1,
          borderColor: tokens.color.border,
          alignItems: "center",
          justifyContent: "center",
          shadowColor: "#000",
          shadowOpacity: 0.12,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
          elevation: 3,
        }}
      >
        <T variant="caption" weight="semibold">
          {label}
        </T>
      </Pressable>
    </View>
  );
}

/** 작은 도구 칩(높이 32 + 터치 48). 예: 생산자 소식방 '사진·영상' */
export function ToolChip({
  icon,
  label,
  accessibilityLabel,
  onPress,
  disabled,
}: {
  icon: IconName;
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={(tokens.touchTarget.min - 32) / 2}
      style={{
        alignSelf: "flex-start",
        height: 32,
        paddingHorizontal: 12,
        borderRadius: tokens.radius.full,
        borderWidth: 1,
        borderColor: tokens.color.border,
        backgroundColor: tokens.color.background,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        opacity: disabled ? 0.35 : 1,
      }}
    >
      <Icon name={icon} size={16} />
      <T variant="caption" weight="semibold">
        {label}
      </T>
    </Pressable>
  );
}

/** 메시지 복사. 앱이 넘긴 복사 함수(expo-clipboard)를 먼저 쓰고, 없으면 웹 클립보드 */
export async function copyToClipboard(
  text: string,
  copy?: (text: string) => Promise<unknown>,
): Promise<boolean> {
  try {
    if (copy) return (await copy(text)) !== false;
    const clip = (globalThis as { navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } } })
      .navigator?.clipboard;
    if (!clip?.writeText) return false;
    await clip.writeText(text);
    return true;
  } catch {
    return false;
  }
}
