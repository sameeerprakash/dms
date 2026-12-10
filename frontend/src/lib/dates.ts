/** Local-date helpers for form fields (no time-zone surprises: everything is in the browser's zone). */

const pad = (n: number) => String(n).padStart(2, "0");

/** Date → "YYYY-MM-DD" in local time (for <input type="date">). */
export const toDateInput = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Date → "YYYY-MM-DDTHH:MM" in local time (for <input type="datetime-local">). */
export const toDateTimeInput = (date: Date) => `${toDateInput(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** "YYYY-MM-DDTHH:MM" (local) → ISO string with the browser's offset, e.g. 2026-12-10T18:00:00+05:30. */
export function localInputToIso(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("Invalid date");
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  const abs = Math.abs(offset);
  return `${toDateTimeInput(date)}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** Parse "YYYY-MM-DD" as a local date (new Date("YYYY-MM-DD") would be UTC midnight). */
export function parseDateInput(value: string): Date {
  const [y = "0", m = "1", d = "1"] = value.split("-");
  return new Date(Number(y), Number(m) - 1, Number(d));
}

export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
