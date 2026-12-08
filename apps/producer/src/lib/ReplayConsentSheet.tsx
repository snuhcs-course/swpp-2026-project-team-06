// 화면 사용 기록(앱 세션 리플레이) 동의 시트·상태(DEV-588). 규칙은 replayConsent.ts.
// - 탭 화면에 처음 들어올 때 한 번 묻는다(ReplayConsentPrompt, (tabs)/_layout.tsx).
// - 설정 ‘계정’의 ‘화면 사용 기록 수집’ 줄(ReplayConsentRow)에서 같은 시트로 바꾼다.
// - 리플레이를 켤 수 없는 빌드(웹, PostHog 키 없음)에서는 둘 다 그리지 않는다.
import { Button, ListRow, Sheet, T } from "@farmclub/ui";
import { useState } from "react";
import { View } from "react-native";

import { shouldAskReplayConsent, type ReplayConsent } from "./replayConsent";
import { REPLAY_AVAILABLE, useReplayConsent } from "./replayConsentStore";
import { useSession } from "./session";

/** 이번 실행에서 답 없이 닫았는가(다음 실행에 다시 묻는다) */
let dismissedThisLaunch = false;

function ConsentSheet({
  visible,
  onAnswer,
  onClose,
}: {
  visible: boolean;
  onAnswer: (consent: ReplayConsent) => void;
  onClose: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      <T variant="heading">화면 사용 기록을 수집해도 될까요?</T>
      <T>문제가 생겼을 때 원인을 찾는 데만 써요. 입력한 내용과 사진은 가려져요.</T>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button
          label="동의 안 함"
          variant="secondary"
          style={{ flex: 1 }}
          onPress={() => onAnswer("denied")}
        />
        <Button label="동의" style={{ flex: 1 }} onPress={() => onAnswer("granted")} />
      </View>
    </Sheet>
  );
}

/** 로그인 뒤 탭 화면에 처음 들어올 때 한 번 묻는다 */
export function ReplayConsentPrompt() {
  const { user } = useSession();
  const userId = user?.userId ?? null;
  const { consent, save } = useReplayConsent(userId);
  const [dismissed, setDismissed] = useState(dismissedThisLaunch);
  const visible = shouldAskReplayConsent({
    available: REPLAY_AVAILABLE,
    userId,
    consent,
    dismissed,
  });
  return (
    <ConsentSheet
      visible={visible}
      onAnswer={save}
      onClose={() => {
        dismissedThisLaunch = true;
        setDismissed(true);
      }}
    />
  );
}

/** 설정의 켜기/끄기 줄. 누르면 같은 시트에서 다시 고른다(철회) */
export function ReplayConsentRow() {
  const { user } = useSession();
  const { consent, save } = useReplayConsent(user?.userId);
  const [open, setOpen] = useState(false);
  if (!REPLAY_AVAILABLE || !user) return null;
  return (
    <>
      <ListRow
        label="화면 사용 기록 수집"
        value={consent === "granted" ? "켜짐" : "꺼짐"}
        onPress={() => setOpen(true)}
      />
      <ConsentSheet
        visible={open}
        onAnswer={(next) => {
          save(next);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
