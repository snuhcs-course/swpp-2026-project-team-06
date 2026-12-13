/** Reservation dates are inclusive Korean calendar dates (R-06). */
type Schedule = {
  currentStageId: string | null;
  stages: { stageId: string; startsAt?: string; endsAt?: string }[];
};
function midnight(date?: string): number | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const utc = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 10) !== date) return null;
  return utc - 9 * 3600000;
}

/** Refresh every period boundary, even when the next period has the same price. */
export function nextPricingBoundary(p: Schedule | null, now: number, frozenClock = false): number | null {
  if (frozenClock || !p) return null;
  const active = p.stages.find((s) => s.stageId === p.currentStageId);
  if (active) {
    const end = midnight(active.endsAt);
    return end === null ? null : end + 86400000;
  }
  const starts = p.stages.map((s) => midnight(s.startsAt))
    .filter((value): value is number => value !== null && value > now);
  return starts.length ? Math.min(...starts) : null;
}

/** Home countdowns are Korean calendar days, so even equal-price periods need a daily refresh. */
export function nextPricingMidnight(now: number, frozenClock = false): number | null {
  if (frozenClock) return null;
  const day = new Date(now + 9 * 3600000).toISOString().slice(0, 10);
  return midnight(day)! + 86400000;
}
