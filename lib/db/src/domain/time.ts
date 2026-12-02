/**
 * Calendar days for day-end and the checklist (TD-09): computed in Asia/Kolkata (IST, UTC+05:30, no DST).
 * Pending product confirmation under Q-09 / Q-10. Time is always passed in; nothing here reads the clock.
 */
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/** `YYYY-MM-DD` of the IST calendar day containing `instant`. */
export function istDay(instant: Date): string {
  return new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Adds whole days to a `YYYY-MM-DD` date. */
export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** FR-18: checklist changes apply from the next IST day. */
export function checklistEffectiveFrom(now: Date): string {
  return addDays(istDay(now), 1);
}
