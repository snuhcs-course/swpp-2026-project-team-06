import { isMock, serverNow, type ProductDetail } from "@farmclub/api";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { AppState } from "react-native";
import { nextPricingBoundary, nextPricingMidnight } from "./pricingBoundary";

/** Reload authoritative pricing on a period boundary or foreground return.
 * Expired snapshots stay unavailable until a fresh, unexpired response arrives.
 */
export function usePricingBoundary(p: ProductDetail | null, reload: () => Promise<void>) {
  const boundary = useMemo(() => nextPricingBoundary(p, serverNow(), isMock), [p]);
  return useBoundaryRefresh(boundary, reload);
}

export function useHomePricingBoundary(snapshot: unknown, reload: () => Promise<void>) {
  const boundary = useMemo(() => nextPricingMidnight(serverNow(), isMock), [snapshot]);
  return useBoundaryRefresh(boundary, reload);
}

function useBoundaryRefresh(boundary: number | null, reload: () => Promise<void>) {
  const [expired, setExpired] = useState(false);
  useFocusEffect(useCallback(() => {
    let alive = true, busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async (foreground = false) => {
      if (!alive) return;
      if (timer) clearTimeout(timer);
      const due = boundary !== null && serverNow() >= boundary;
      setExpired(due);
      if (due || foreground) {
        if (busy) return;
        busy = true;
        await reload(); // useAsync owns errors and the request-generation guard.
        busy = false;
      }
      if (!alive) return;
      if (boundary !== null) {
        timer = setTimeout(() => void check(), due ? 10000 : Math.max(1, Math.min(60000, boundary - serverNow())));
      }
    };
    void check();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void check(true);
    });
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      sub.remove();
    };
  }, [boundary, reload]));
  return !(expired || (boundary !== null && serverNow() >= boundary));
}
