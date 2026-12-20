import type { FootballState } from "./football-store.mjs";

// A failed refresh retains the old snapshot. Include its new status and the
// freshness boundary so that an unchanged score never masks a failed check.
export function footballTag({ snapshot, update, freshness }: FootballState) {
  return `W/"${encodeURIComponent(JSON.stringify([snapshot.dataVersion, update.status, update.lastAttemptAt,
    update.lastSuccessAt, update.reasonCode, freshness.status, freshness.ageDays]))}"`;
}
