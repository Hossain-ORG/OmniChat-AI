import { minutesToTime, timeToMinutes } from "@/lib/schedule";

/** Default window shown when quiet hours are first turned on: 11 PM to 8 AM. */
export const DEFAULT_QUIET_START = 23 * 60;
export const DEFAULT_QUIET_END = 8 * 60;

/** Form values from a membership row. */
export function quietHoursFormValues(m: { quietHoursStart: number | null; quietHoursEnd: number | null }) {
  const on = m.quietHoursStart != null && m.quietHoursEnd != null;
  return {
    quietHoursEnabled: on,
    quietHoursStart: minutesToTime(m.quietHoursStart ?? DEFAULT_QUIET_START),
    quietHoursEnd: minutesToTime(m.quietHoursEnd ?? DEFAULT_QUIET_END),
  };
}

/** Membership columns from form values: both null when quiet hours are off. */
export function quietHoursData(v: { quietHoursEnabled: boolean; quietHoursStart: string; quietHoursEnd: string }) {
  if (!v.quietHoursEnabled) return { quietHoursStart: null, quietHoursEnd: null };
  return {
    quietHoursStart: timeToMinutes(v.quietHoursStart) ?? DEFAULT_QUIET_START,
    quietHoursEnd: timeToMinutes(v.quietHoursEnd) ?? DEFAULT_QUIET_END,
  };
}
