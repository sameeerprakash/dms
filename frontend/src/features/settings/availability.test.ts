import { describe, expect, it } from "vitest";
import type { AvailabilityInput } from "@/types/domain";
import { DEFAULT_AVAILABILITY, availabilityErrors, dayCapacityHours, normaliseAvailability, weeklyCapacity } from "./availability";

const clone = (): AvailabilityInput => JSON.parse(JSON.stringify(DEFAULT_AVAILABILITY)) as AvailabilityInput;

describe("availability helpers", () => {
  it("accepts the defaults", () => {
    expect(availabilityErrors(DEFAULT_AVAILABILITY)).toEqual([]);
  });

  it("caps each day by the daily maximum", () => {
    const a = clone();
    const monday = a.days.find((d) => d.weekday === 0)!;
    monday.start_time = "08:00";
    monday.end_time = "20:00";
    expect(dayCapacityHours(monday.start_time, monday.end_time, a.session_minutes, a.break_minutes, a.max_daily_hours)).toBeLessThanOrEqual(a.max_daily_hours);
  });

  it("adds up a week of capacity", () => {
    const a = clone();
    const sum = a.days.reduce(
      (total, d) => total + (d.is_available ? dayCapacityHours(d.start_time, d.end_time, a.session_minutes, a.break_minutes, a.max_daily_hours) : 0),
      0,
    );
    expect(weeklyCapacity(a)).toBeCloseTo(sum);
  });

  it("rejects backwards windows and empty weeks", () => {
    const a = clone();
    a.days[0]!.start_time = "21:00";
    a.days[0]!.end_time = "18:00";
    expect(availabilityErrors(a).join(" ")).toMatch(/must end after it starts/);
    a.days.forEach((d) => (d.is_available = false));
    expect(availabilityErrors(a)).toContain("Pick at least one day you can study.");
  });

  it("trims seconds so saved and edited values compare equal", () => {
    const a = clone();
    a.days[0]!.start_time = "18:00:00";
    expect(normaliseAvailability(a).days[0]!.start_time).toBe("18:00");
  });
});
