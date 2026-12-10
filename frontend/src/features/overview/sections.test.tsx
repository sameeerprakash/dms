import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { PlannedSession } from "@/types/domain";
import { NextUp, TodayRibbon } from "./sections";

const at = (h: number, m = 0) => new Date(2026, 11, 9, h, m).toISOString();
const session = (id: number, from: number, to: number, status: PlannedSession["status"] = "planned"): PlannedSession => ({
  id,
  task_id: id,
  task_title: `Task ${id}`,
  subject: { id: 1, name: "DMS", color: 1 },
  starts_at: at(from),
  ends_at: at(to),
  status,
});

describe("today ribbon", () => {
  const now = new Date(2026, 11, 9, 18, 30);
  const sessions = [session(1, 16, 17, "completed"), session(2, 18, 19), session(3, 20, 21)];

  it("labels each session with its time and state", () => {
    render(<TodayRibbon sessions={sessions} now={now} studyWindow={{ start_time: "16:00", end_time: "21:00" }} />);
    expect(screen.getByLabelText("16:00 to 17:00: Task 1, done")).toBeInTheDocument();
    expect(screen.getByLabelText("18:00 to 19:00: Task 2, happening now")).toBeInTheDocument();
    expect(screen.getByLabelText("20:00 to 21:00: Task 3")).toBeInTheDocument();
  });

  it("says what is happening now and how much is done", () => {
    render(
      <MemoryRouter>
        <NextUp sessions={sessions} now={now} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/30 min left/)).toBeInTheDocument();
    expect(screen.getByText("1 h of 3 h done today")).toBeInTheDocument();
  });
});
