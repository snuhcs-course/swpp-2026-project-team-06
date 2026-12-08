// 화면 사용 기록(앱 세션 리플레이) 동의 시트와 설정 줄(DEV-588, DEV-590에서 두 앱 공용으로 옮김).
// 모양·문구만 둔다. 저장·묻는 때는 @farmclub/analytics의 useReplayConsent·useReplayConsentPrompt가 정하고, 앱이 이어 준다.
// - 탭 화면에 처음 들어올 때 한 번 묻는다(앱의 (tabs)/_layout.tsx).
// - 설정의 ‘화면 사용 기록 수집’ 줄(ReplayConsentRow)에서 같은 시트로 다시 고른다(철회).
import { useState } from "react";
import { View } from "react-native";

import { Button } from "./Button";
import { Sheet } from "./bars";
import { ListRow } from "./content";
import { T } from "./Text";

export type ReplayConsentAnswer = "granted" | "denied";

export function ReplayConsentSheet({
  visible,
  onAnswer,
  onClose,
}: {
  visible: boolean;
  onAnswer: (consent: ReplayConsentAnswer) => void;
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

/** 설정의 켜기/끄기 줄. 누르면 같은 시트에서 다시 고른다(철회). 그릴지(리플레이를 켤 수 있는 빌드·로그인)는 앱이 정한다 */
export function ReplayConsentRow({
  consent,
  onAnswer,
  last,
}: {
  consent: ReplayConsentAnswer | null;
  onAnswer: (consent: ReplayConsentAnswer) => void;
  last?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ListRow
        label="화면 사용 기록 수집"
        value={consent === "granted" ? "켜짐" : "꺼짐"}
        onPress={() => setOpen(true)}
        last={last}
      />
      <ReplayConsentSheet
        visible={open}
        onAnswer={(next) => {
          onAnswer(next);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
