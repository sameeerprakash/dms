import { describe, expect, it } from "vitest";
import { addDays, dateKey, daysBetween, monthGrid, startOfWeek, weekdayOrder } from "./calendar";

describe("monthGrid", () => {
  it("always returns 6 weeks of 7 days", () => {
    const grid = monthGrid(2026, 1, 1); // February 2026
    expect(grid).toHaveLength(6);
    expect(grid.every((week) => week.length === 7)).toBe(true);
  });

  it("starts on the Monday on or before the 1st (December 2026 starts on a Tuesday)", () => {
    const grid = monthGrid(2026, 11, 1);
    expect(dateKey(grid[0]![0]!)).toBe("2026-11-30");
    expect(dateKey(grid[0]![1]!)).toBe("2026-12-01");
    expect(dateKey(grid[5]![6]!)).toBe("2027-01-10");
  });

  it("supports Sunday-first weeks", () => {
    expect(dateKey(monthGrid(2026, 11, 0)[0]![0]!)).toBe("2026-11-29");
    expect(weekdayOrder(0)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(weekdayOrder(1)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  });

  it("starts on the 1st when the month begins on the week-start day", () => {
    // 1 June 2026 is a Monday.
    expect(dateKey(monthGrid(2026, 5, 1)[0]![0]!)).toBe("2026-06-01");
  });
});

describe("day arithmetic", () => {
  it("adds days across month and year boundaries", () => {
    expect(dateKey(addDays(new Date(2026, 11, 30), 3))).toBe("2027-01-02");
    expect(dateKey(addDays(new Date(2026, 2, 1), -1))).toBe("2026-02-28");
  });

  it("finds the start of the week", () => {
    expect(dateKey(startOfWeek(new Date(2026, 11, 13, 22), 1))).toBe("2026-12-07");
    expect(dateKey(startOfWeek(new Date(2026, 11, 13, 22), 0))).toBe("2026-12-13");
  });

  it("counts calendar days ignoring time of day", () => {
    expect(daysBetween(new Date(2026, 11, 9, 23, 59), new Date(2026, 11, 10, 0, 1))).toBe(1);
    expect(daysBetween(new Date(2026, 11, 10), new Date(2026, 11, 9))).toBe(-1);
  });
});
