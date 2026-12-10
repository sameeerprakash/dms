import { describe, expect, it } from "vitest";
import { describeDeadline, formatHours, formatLongDate, formatPercent, formatTimeRange, greeting, initials } from "./format";

// Wednesday 9 December 2026, 14:00 local time.
const NOW = new Date(2026, 11, 9, 14, 0);
const at = (day: number, h: number, m = 0, month = 11, year = 2026) => new Date(year, month, day, h, m);

describe("describeDeadline", () => {
  it("labels overdue by days, hours, or just now", () => {
    expect(describeDeadline(at(7, 10), NOW)).toEqual({ label: "Overdue 2d", tone: "overdue" });
    expect(describeDeadline(at(9, 11), NOW)).toEqual({ label: "Overdue 3h", tone: "overdue" });
    expect(describeDeadline(at(9, 13, 30), NOW)).toEqual({ label: "Overdue", tone: "overdue" });
  });

  it("uses Today / Tomorrow with time, and marks under 24h as soon", () => {
    expect(describeDeadline(at(9, 18), NOW)).toEqual({ label: "Today, 18:00", tone: "soon" });
    expect(describeDeadline(at(10, 9), NOW)).toEqual({ label: "Tomorrow, 09:00", tone: "soon" });
    expect(describeDeadline(at(10, 23, 59), NOW)).toEqual({ label: "Tomorrow, 23:59", tone: "normal" });
  });

  it("uses the weekday within the week, then a short date", () => {
    expect(describeDeadline(at(12, 10), NOW)).toEqual({ label: "Sat, 10:00", tone: "normal" });
    expect(describeDeadline(at(24, 9), NOW)).toEqual({ label: "24 Dec", tone: "normal" });
    expect(describeDeadline(at(5, 9, 0, 0, 2027), NOW).label).toBe("5 Jan 2027");
  });
});

describe("formatters", () => {
  it("formats study hours", () => {
    expect(formatHours(0)).toBe("0 h");
    expect(formatHours(0.75)).toBe("45 min");
    expect(formatHours(1)).toBe("1 h");
    expect(formatHours(2.5)).toBe("2.5 h");
    expect(formatHours(2.04)).toBe("2 h");
    expect(formatHours(Number.NaN)).toBe("0 h");
  });

  it("clamps percentages", () => {
    expect(formatPercent(0.636)).toBe("64%");
    expect(formatPercent(1.4)).toBe("100%");
    expect(formatPercent(-1)).toBe("0%");
  });

  it("formats dates and ranges", () => {
    expect(formatLongDate(NOW, NOW)).toBe("Wednesday, 9 December");
    expect(formatLongDate(at(1, 9, 0, 0, 2027), NOW)).toBe("Friday, 1 January 2027");
    expect(formatTimeRange(at(9, 9, 5), at(9, 9, 55))).toBe("09:05–09:55");
  });

  it("greets by time of day", () => {
    expect(greeting(at(9, 3))).toBe("Up late");
    expect(greeting(at(9, 8))).toBe("Good morning");
    expect(greeting(at(9, 14))).toBe("Good afternoon");
    expect(greeting(at(9, 20))).toBe("Good evening");
  });

  it("builds initials", () => {
    expect(initials("Aarav Kumar Sharma")).toBe("AS");
    expect(initials("  priya ")).toBe("P");
    expect(initials("")).toBe("?");
    expect(initials("Alex (demo)")).toBe("A");
  });
});
