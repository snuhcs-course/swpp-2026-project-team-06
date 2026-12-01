// DEV-497 throwaway ANR test build only. Never merge.
import * as Sentry from "@sentry/react-native";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { blockMainThread } from "../../modules/anr-test";

export function AnrTestButtons() {
  if (Platform.OS !== "android") return null;
  return (
    <View style={styles.bar} pointerEvents="box-none">
      <Pressable style={styles.button} onPress={() => void blockMainThread(20000)}>
        <Text style={styles.label}>ANR test (freeze 20 s)</Text>
      </Pressable>
      <Pressable style={styles.button} onPress={() => Sentry.nativeCrash()}>
        <Text style={styles.label}>Native crash test</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", bottom: 96, left: 12, right: 12, flexDirection: "row", gap: 8 },
  button: { flex: 1, backgroundColor: "#B00020", paddingVertical: 10, borderRadius: 8 },
  label: { color: "#FFFFFF", textAlign: "center", fontWeight: "600" },
});
