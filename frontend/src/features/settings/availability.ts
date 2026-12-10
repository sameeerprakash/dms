import type { AvailabilityInput } from "@/types/domain";

/** Monday-first, matching the backend's weekday numbering (0 = Monday). */
export const MONDAY_FIRST = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const DEFAULT_AVAILABILITY: AvailabilityInput = {
  days: MONDAY_FIRST.map((_, weekday) => ({
    weekday,
    is_available: weekday < 5,
    start_time: weekday < 5 ? "18:00" : "10:00",
    end_time: weekday < 5 ? "21:00" : "13:00",
  })),
  session_minutes: 50,
  break_minutes: 10,
  max_daily_hours: 3,
};

export const toMinutes = (time: string) => {
  const [h = "0", m = "0"] = time.split(":");
  return Number(h) * 60 + Number(m);
};

/** "18:00:00" → "18:00" (the backend returns seconds; <input type=time> wants HH:MM). */
export const shortTime = (time: string) => time.slice(0, 5);

/**
 * Study hours one day yields: sessions of `session` minutes separated by `pause`, inside the
 * window, until the daily maximum. A shortened last session counts if it is ≥ 15 minutes.
 * Mirrors backend/app/engine/slots.py so the number shown while editing matches the planner.
 */
export function dayCapacityHours(start: string, end: string, session: number, pause: number, maxHours: number): number {
  let cursor = toMinutes(start);
  const stop = toMinutes(end);
  let total = 0;
  const cap = maxHours * 60;
  while (cursor < stop && total < cap) {
    let length = Math.min(session, stop - cursor, cap - total);
    if (length < 15) break;
    length = Math.floor(length);
    total += length;
    cursor += length + pause;
  }
  return total / 60;
}

export function weeklyCapacity(a: AvailabilityInput): number {
  return a.days
    .filter((d) => d.is_available)
    .reduce((sum, d) => sum + dayCapacityHours(d.start_time, d.end_time, a.session_minutes, a.break_minutes, a.max_daily_hours), 0);
}

/** Client-side copy of the backend rules, so mistakes show next to the field before submitting. */
export function availabilityErrors(a: AvailabilityInput): string[] {
  const errors: string[] = [];
  const open = a.days.filter((d) => d.is_available);
  if (open.length === 0) errors.push("Pick at least one day you can study.");
  if (!(a.session_minutes >= 15 && a.session_minutes <= 180)) errors.push("Sessions must be 15–180 minutes.");
  if (!(a.break_minutes >= 0 && a.break_minutes <= 60)) errors.push("Breaks must be 0–60 minutes.");
  if (!(a.max_daily_hours > 0 && a.max_daily_hours <= 16)) errors.push("Daily maximum must be between 0.25 and 16 hours.");
  for (const d of open) {
    const length = toMinutes(d.end_time) - toMinutes(d.start_time);
    if (length <= 0) errors.push(`${MONDAY_FIRST[d.weekday]}: the window must end after it starts.`);
    else if (length < a.session_minutes) errors.push(`${MONDAY_FIRST[d.weekday]}: the window is shorter than one session.`);
  }
  return errors;
}

/** Trim seconds from times ("18:00:00" → "18:00") so payloads compare and send consistently. */
export const normaliseAvailability = (a: AvailabilityInput): AvailabilityInput => ({
  ...a,
  days: a.days.map((d) => ({ ...d, start_time: shortTime(d.start_time), end_time: shortTime(d.end_time) })),
});
