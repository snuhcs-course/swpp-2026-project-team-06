// DEV-496 / DEV-497 throwaway test build only. Never merge.
import * as Sentry from "@sentry/react-native";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { blockMainThread } from "../../modules/anr-test";

/** Busy-waits on the JavaScript thread (PostHog `app_not_responding` needs a 5 s+ freeze). */
function freezeJsThread(ms: number) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // spin
  }
}

function TestButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.button} onPress={onPress}>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

export function AnrTestButtons() {
  if (Platform.OS !== "android") return null;
  return (
    <View style={styles.box} pointerEvents="box-none">
      <View style={styles.row}>
        {/* DEV-497: real Android ANR (UI thread) → Sentry */}
        <TestButton label="ANR test (freeze 20 s)" onPress={() => void blockMainThread(20000)} />
        {/* DEV-497: native crash → Sentry on next launch */}
        <TestButton label="Native crash test" onPress={() => Sentry.nativeCrash()} />
      </View>
      <View style={styles.row}>
        {/* DEV-496: unhandled rejection, app keeps running → PostHog $exception (and Sentry) */}
        <TestButton
          label="JS error test"
          onPress={() => void Promise.reject(new Error("DEV-496 test JS error"))}
        />
        {/* DEV-496: JS thread freeze → PostHog app_not_responding */}
        <TestButton label="JS freeze test (8 s)" onPress={() => freezeJsThread(8000)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: "absolute", bottom: 96, left: 12, right: 12, gap: 8 },
  row: { flexDirection: "row", gap: 8 },
  button: { flex: 1, backgroundColor: "#B00020", paddingVertical: 10, borderRadius: 8 },
  label: { color: "#FFFFFF", textAlign: "center", fontWeight: "600" },
});
