// DEV-497 throwaway ANR test build only. Never merge.
import { requireOptionalNativeModule } from "expo";

type AnrTestModule = { blockMainThread(ms: number): Promise<void> };

const native = requireOptionalNativeModule<AnrTestModule>("AnrTest");

/** Freezes the Android UI thread for `ms` milliseconds. No-op on web and iOS. */
export function blockMainThread(ms: number): Promise<void> | undefined {
  return native?.blockMainThread(ms);
}
