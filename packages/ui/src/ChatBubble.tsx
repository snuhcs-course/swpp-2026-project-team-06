import type { ReactNode } from "react";
import { View } from "react-native";

import { Icon } from "./Icon";
import { T } from "./Text";
import { tokens } from "./tokens";

/** 상대 아바타 지름(Figma 1:38·7:78). 묶음 뒤 말풍선은 같은 폭을 비워 둬 왼쪽 선을 맞춘다 */
export const BUBBLE_AVATAR = 36;
/** 내 말풍선 배경(옅은 주황) */
const MINE_BG = "#FFF2E9";

type Props = {
  /** farm = 상대(흰색, 왼쪽) · me = 나(옅은 주황, 오른쪽) · ai = AI 안내(얇은 회색 테두리 + 'AI 안내' 라벨, 농가 쪽) */
  kind: "farm" | "me" | "ai";
  alignRight?: boolean;
  quote?: { senderType: string; body: string };
  /** 인용 블록 머리글. 없으면 보낸 사람 종류로 '농가에게 답장' 등 */
  quoteLabel?: string;
  edited?: boolean;
  text: string;
  /** 보낸 시각. 묶음 마지막 말풍선 옆에만 보인다 */
  time?: string;
  /** 상대 이름. 묶음 첫 말풍선 위에만 보인다 */
  sender?: string;
  /** 상대 아바타. 주면 상대 말풍선 왼쪽에 아바타 칸을 두고 묶음 첫 말풍선에만 그린다 */
  avatar?: ReactNode;
  /** 묶음의 첫 말풍선(아바타·이름·AI 라벨·꼬리 모서리) */
  first?: boolean;
  /** 묶음의 마지막 말풍선(시각) */
  last?: boolean;
  /** AI 근거 요약 */
  basis?: string;
  /** 말풍선 아래 보조 줄(넘긴 이유, 연락처 가림 안내 등) */
  note?: string;
  /** 내 질문의 전달 상태 줄(DEV-208). 넘김 아이콘 16 + 메타 글자 */
  status?: string;
  /** 말풍선 옆, 시각 위에 붙는 작은 표시(읽음, 하트, '농가만 봐요') */
  side?: ReactNode;
  /** 말풍선 줄 아래(예: '답변 확인 요청' 글자 버튼) */
  footer?: ReactNode;
  /** 눌러서 고른 말풍선(DEV-568): 주황 테두리 2 */
  selected?: boolean;
  /** 고른 말풍선 바로 아래 '답장 | 복사' 줄(DEV-568). footer 위에 둔다 */
  actions?: ReactNode;
  /** AI 답변 확인 요청 깃발(DEV-296): flagged = 빨간 테두리(확인 전), struck = 흐리게 + 취소선(농가가 바로잡음) */
  check?: "flagged" | "struck";
  /** 'AI 안내' 라벨 옆 작은 칩(예: '확인 요청', '농가가 바로잡았어요') */
  labelSide?: ReactNode;
  /** 말풍선 아래 사진·영상. 시각은 이 묶음의 맨 아래 옆에 붙는다 */
  children?: ReactNode;
};

/** 채팅 말풍선: 채팅 글자 토큰 · 안쪽 12/16 · 최대 폭 272 · 묶음 첫 말풍선만 꼬리 쪽 모서리 4 */
export function ChatBubble({
  kind,
  alignRight = kind === "me",
  quote,
  quoteLabel,
  edited,
  text,
  time,
  sender,
  avatar,
  first = true,
  last = true,
  basis,
  note,
  status,
  side,
  footer,
  selected,
  actions,
  check,
  labelSide,
  children,
}: Props) {
  const mine = kind === "me";
  const withAvatar = !mine && kind !== "ai" && avatar !== undefined;
  // 고른 말풍선은 테두리가 두꺼워진 만큼 안쪽 여백을 줄여 크기가 그대로다(DEV-568)
  const baseBorder = kind === "ai" ? (check === "flagged" ? 1.5 : 1) : 0;
  const border = selected ? 2 : baseBorder;
  const meta =
    side || (last && time) ? (
      <View
        style={{
          flexShrink: 0,
          alignItems: alignRight ? "flex-end" : "flex-start",
          gap: 2,
        }}
      >
        {side}
        {last && time ? (
          <T variant="caption" muted>
            {time}
          </T>
        ) : null}
      </View>
    ) : null;
  return (
    <View
      testID={kind === "ai" ? "ai-answer-bubble" : undefined}
      style={{
        flexDirection: "row",
        justifyContent: alignRight ? "flex-end" : "flex-start",
        gap: tokens.space.sm,
      }}
    >
      {withAvatar ? (
        <View style={{ width: BUBBLE_AVATAR, flexShrink: 0 }}>
          {first ? avatar : null}
        </View>
      ) : null}
      <View
        style={{
          flexShrink: 1,
          minWidth: 0,
          alignItems: alignRight ? "flex-end" : "flex-start",
          gap: tokens.space.xs,
        }}
      >
        {first && kind === "ai" ? (
          labelSide ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <AiBadge />
              {labelSide}
            </View>
          ) : (
            <AiBadge />
          )
        ) : first && sender && !mine ? (
          <T variant="caption" weight="semibold" numberOfLines={1}>
            {sender}
          </T>
        ) : null}
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            gap: 6,
            maxWidth: "100%",
          }}
        >
          {alignRight ? meta : null}
          <View
            style={{
              flexShrink: 1,
              minWidth: 0,
              gap: tokens.space.xs,
              alignItems: alignRight ? "flex-end" : "flex-start",
            }}
          >
            {text || basis || quote ? (
              <View
                testID={kind === "ai" ? "ai-answer-content" : undefined}
                style={{
                  maxWidth: 272,
                  paddingVertical: 12 - (border - baseBorder),
                  paddingHorizontal: tokens.space.md - (border - baseBorder),
                  borderRadius: tokens.radius.md,
                  ...(first
                    ? alignRight
                      ? { borderTopRightRadius: tokens.radius.bubbleTail }
                      : { borderTopLeftRadius: tokens.radius.bubbleTail }
                    : null),
                  backgroundColor: alignRight ? MINE_BG : tokens.color.background,
                  borderWidth: border,
                  borderColor: selected ? tokens.color.accent
                    : check === "flagged" ? tokens.color.error : tokens.color.border,
                }}
              >
                {quote ? (
                  <View
                    testID="bubble-quote"
                    style={{
                      borderLeftWidth: 2,
                      borderLeftColor: tokens.color.accent,
                      paddingLeft: tokens.space.sm,
                      marginBottom: tokens.space.sm,
                      gap: 2,
                    }}
                  >
                    <T variant="caption" muted weight="semibold">
                      {quoteLabel ?? `${senderLabel(quote.senderType)}에게 답장`}
                    </T>
                    <T variant="caption" muted numberOfLines={2}>
                      {quote.body || "사진"}
                    </T>
                  </View>
                ) : null}
                {text ? (
                  <T
                    variant="chat"
                    color={check === "struck" ? tokens.color.textMuted : undefined}
                    style={check === "struck" ? { textDecorationLine: "line-through" } : undefined}
                  >
                    {text}
                  </T>
                ) : null}
                {basis && check !== "struck" ? (
                  <T variant="caption" muted style={{ marginTop: 4 }}>
                    근거: {basis}
                  </T>
                ) : null}
              </View>
            ) : null}
            {children}
          </View>
          {!alignRight ? meta : null}
        </View>
        {edited ? (
          <T variant="caption" muted style={{ fontStyle: "italic" }}>
            수정됨
          </T>
        ) : null}
        {actions}
        {footer}
        {status ? (
          <View
            testID="chat-forward-status"
            accessibilityRole="text"
            style={{ flexDirection: "row", alignItems: "center", gap: 4, maxWidth: 300 }}
          >
            <Icon name="forward" size={16} strokeWidth={2} color={tokens.color.text} />
            <T variant="caption">{status}</T>
          </View>
        ) : null}
        {note ? (
          <T variant="caption" muted style={{ maxWidth: 300 }}>
            {note}
          </T>
        ) : null}
      </View>
    </View>
  );
}

function senderLabel(type: string) {
  return type === "PRODUCER" ? "농가" : type === "AI" ? "AI 안내" : type === "OPERATOR" ? "farmclub" : "소비자";
}

/** AI 안내 라벨: 회색 면 작은 칩(Figma 1:38) */
export function AiBadge() {
  return (
    <View
      style={{
        height: 20,
        paddingHorizontal: 6,
        borderRadius: 4,
        backgroundColor: tokens.color.border,
        justifyContent: "center",
      }}
    >
      <T variant="caption" weight="semibold">
        AI 안내
      </T>
    </View>
  );
}

/** 날짜 알약 "10월 7일 화요일"(Figma 1:38). 대화 가운데 회색 면 */
export function DayPill({ label }: { label: string }) {
  return (
    <View
      style={{
        alignSelf: "center",
        paddingHorizontal: 12,
        paddingVertical: 2,
        marginVertical: tokens.space.sm,
        borderRadius: tokens.radius.full,
        backgroundColor: tokens.color.border,
      }}
    >
      <T variant="caption" muted>
        {label}
      </T>
    </View>
  );
}

/** 대화 맨 위 가운데 회색 시스템 문구 한 줄(예: 'AI 안내가 꺼져 있어요 · 농가가 직접 답해요') */
export function SystemLine({ text, testID }: { text: string; testID?: string }) {
  return (
    <View testID={testID} style={{ paddingHorizontal: tokens.space.md }}>
      <T variant="caption" muted center>
        {text}
      </T>
    </View>
  );
}
