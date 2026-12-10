"""
Independent timetable checker. It does not trust the scheduler: it re-derives every hard
constraint from the raw inputs and returns human-readable violations (empty list = valid).
"""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, time
from typing import TYPE_CHECKING, Dict, List, Sequence

from app.engine.slots import Availability

if TYPE_CHECKING:  # pragma: no cover
    from app.engine.scheduler import FixedSession, PlacedSession, SchedTask

EPS_HOURS = 1e-6


def validate(
    sessions: Sequence["PlacedSession"],
    tasks: Sequence["SchedTask"],
    av: Availability,
    now: datetime,
    fixed: Sequence["FixedSession"] = (),
) -> List[str]:
    problems: List[str] = []
    by_id = {t.id: t for t in tasks}

    # H2: no overlaps (placed vs placed, placed vs fixed)
    timeline = sorted([(s.start, s.end, f"session for task {s.task_id}") for s in sessions]
                      + [(f.start, f.end, f"locked session {f.id}") for f in fixed])
    for (a_start, a_end, a_name), (b_start, b_end, b_name) in zip(timeline, timeline[1:]):
        if b_start < a_end:
            problems.append(f"Overlap: {a_name} and {b_name}")

    daily: Dict[str, float] = defaultdict(float)
    for f in fixed:
        daily[f.start.astimezone(av.tz).date().isoformat()] += f.hours

    for s in sessions:
        task = by_id.get(s.task_id)
        if s.end <= s.start:
            problems.append(f"Session for task {s.task_id} has no duration")
        if s.start < now:
            problems.append(f"Session for task {s.task_id} is in the past")  # H5
        if task and s.end > task.deadline:
            problems.append(f"Session for “{task.title}” ends after its deadline")  # H3
        # H1: inside the weekday's window
        local_start, local_end = s.start.astimezone(av.tz), s.end.astimezone(av.tz)
        window = av.windows.get(local_start.weekday())
        if window is None:
            problems.append(f"Session for task {s.task_id} is on an unavailable day")
        else:
            w_start, w_end = window
            if local_start.date() != local_end.date() and local_end.time() != time(0):
                problems.append(f"Session for task {s.task_id} crosses midnight")
            elif local_start.time() < w_start or (local_end.time() > w_end):
                problems.append(f"Session for task {s.task_id} is outside the study window")
        daily[local_start.date().isoformat()] += s.hours

    placed_days = {s.start.astimezone(av.tz).date().isoformat() for s in sessions}
    for day, hours in daily.items():
        # Days carrying only the student's own locked sessions are their call, not a violation.
        if day in placed_days and hours > av.max_daily_hours + EPS_HOURS:
            problems.append(f"{day}: {hours:.2f} h exceeds the daily maximum of {av.max_daily_hours} h")

    # H4: dependency order
    first_start: Dict[int, datetime] = {}
    last_end: Dict[int, datetime] = {}
    for s in list(sessions) + [f for f in fixed]:  # type: ignore[operator]
        first_start[s.task_id] = min(first_start.get(s.task_id, s.start), s.start)
        last_end[s.task_id] = max(last_end.get(s.task_id, s.end), s.end)
    for task in tasks:
        for p in task.prerequisites:
            pre = by_id.get(p)
            if pre is None or pre.completed:
                continue
            if task.id in first_start and p in last_end and first_start[task.id] < last_end[p]:
                problems.append(f"“{task.title}” starts before its prerequisite “{pre.title}” is finished")
    return problems
