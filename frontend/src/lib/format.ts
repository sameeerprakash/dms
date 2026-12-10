/**
 * Display formatting. Deterministic (24-hour clock, English names) so output is the same in
 * every browser and testable; a 12-hour preference can be added via user settings later.
 */
import { addDays, DAY, HOUR, isSameDay } from "./calendar";

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
export const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));

const pad = (n: number) => String(n).padStart(2, "0");

export function formatTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatTimeRange(start: Date, end: Date): string {
  return `${formatTime(start)}–${formatTime(end)}`;
}

/** "Wednesday, 9 December" (year added when it isn't the current one). */
export function formatLongDate(date: Date, now: Date = new Date()): string {
  const base = `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? base : `${base} ${date.getFullYear()}`;
}

/** "9 Dec" (or "9 Dec 2027" outside the current year). */
export function formatShortDate(date: Date, now: Date = new Date()): string {
  const base = `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? base : `${base} ${date.getFullYear()}`;
}

/** Study time: "45 min", "1 h", "2.5 h". */
export function formatHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return "0 h";
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  return `${Number(hours.toFixed(1))} h`;
}

export function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio)) return "0%";
  return `${Math.round(Math.min(Math.max(ratio, 0), 1) * 100)}%`;
}

export type DeadlineTone = "overdue" | "soon" | "normal";

export interface DeadlineLabel {
  label: string;
  tone: DeadlineTone;
}

/**
 * Human deadline relative to `now`:
 * "Overdue 2d" · "Today, 18:00" · "Tomorrow, 09:00" · "Fri, 18:00" · "24 Dec".
 * "soon" means under 24 hours left.
 */
export function describeDeadline(deadline: Date, now: Date = new Date()): DeadlineLabel {
  const diff = deadline.getTime() - now.getTime();
  if (diff < 0) {
    const days = Math.floor(-diff / DAY);
    const hours = Math.floor(-diff / HOUR);
    const label = days >= 1 ? `Overdue ${days}d` : hours >= 1 ? `Overdue ${hours}h` : "Overdue";
    return { label, tone: "overdue" };
  }
  const tone: DeadlineTone = diff < DAY ? "soon" : "normal";
  if (isSameDay(deadline, now)) return { label: `Today, ${formatTime(deadline)}`, tone };
  if (isSameDay(deadline, addDays(now, 1))) return { label: `Tomorrow, ${formatTime(deadline)}`, tone };
  if (diff < 6 * DAY) {
    return { label: `${WEEKDAYS_SHORT[deadline.getDay()]}, ${formatTime(deadline)}`, tone };
  }
  return { label: formatShortDate(deadline, now), tone };
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 5) return "Up late";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function initials(name: string): string {
  // Only words that start with a letter count, so "Alex (demo)" → "A", not "A(".
  const parts = name.trim().split(/\s+/).filter((part) => /^\p{L}/u.test(part));
  if (parts.length === 0) return "?";
  const first = parts[0]!.charAt(0);
  const last = parts.length > 1 ? parts[parts.length - 1]!.charAt(0) : "";
  return (first + last).toUpperCase();
}
