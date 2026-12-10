"""
lockin. scheduling engine — a constraint-aware, session-by-session list-scheduling heuristic.

Hard constraints (always enforced, then re-checked by `validate.py`):
  H1  sessions lie inside the student's availability slots (so: inside study windows, within the
      daily maximum, separated by breaks)
  H2  no two sessions overlap, including sessions the student locked
  H3  every session of a task ends before the task's deadline
  H4  a task's sessions start after its prerequisites' last session ends (dependency order)
  H5  nothing is scheduled in the past

Soft goals (heuristic preferences):
  S1  urgent work first — "least slack first": slack = free study hours between the task's
      earliest possible start and its deadline, minus the hours it still needs
  S2  priority and difficulty break near-ties (higher first)
  S3  spread work: per task per day, at most max(one session, 60 % of the daily maximum, or 45 %
      for hard tasks with difficulty ≥ 4). Relaxed only when a task cannot otherwise fit.

Algorithm: repeatedly take the *ready* tasks (every prerequisite completed or fully placed), give the
one with the least slack its next session in the earliest feasible free slot, and recompute. When a
task has no feasible slot left it is reported as unscheduled with the missing hours, and anything
depending on it is reported as blocked.

This is NOT a globally optimal timetable. Deadline-constrained scheduling with precedence is
NP-hard in general, so the engine guarantees the hard constraints and does well on the soft ones;
it never claims optimality. (The DMS Lab shows an exactly optimal method — the Hungarian
algorithm — on a deliberately small assignment problem.)
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Set, Tuple

from app.dms import graphs
from app.engine.slots import MIN_SESSION_MINUTES, Availability, Slot, generate_slots

ROUND_MINUTES = 5


@dataclass(frozen=True)
class SchedTask:
    id: int
    title: str
    deadline: datetime
    remaining_hours: float  # still to do (estimate − time already logged)
    priority: int = 2
    difficulty: int = 3
    prerequisites: Tuple[int, ...] = ()
    completed: bool = False


@dataclass(frozen=True)
class FixedSession:
    """A session the engine must keep exactly as is (locked, manual or completed)."""

    id: int
    task_id: int
    start: datetime
    end: datetime
    counts_toward_task: bool = True  # future planned work reduces what still needs placing

    @property
    def hours(self) -> float:
        return (self.end - self.start).total_seconds() / 3600


@dataclass
class PlacedSession:
    task_id: int
    start: datetime
    end: datetime
    explanation: str

    @property
    def hours(self) -> float:
        return (self.end - self.start).total_seconds() / 3600


@dataclass
class TaskOutcome:
    task_id: int
    title: str
    needed_hours: float
    scheduled_hours: float
    sessions: int
    explanation: str
    status: str  # "scheduled" | "partial" | "unscheduled" | "blocked" | "overdue" | "nothing_to_do"

    @property
    def missing_hours(self) -> float:
        return round(max(self.needed_hours - self.scheduled_hours, 0), 2)


@dataclass
class ScheduleResult:
    sessions: List[PlacedSession]
    outcomes: Dict[int, TaskOutcome]
    conflicts: List[str]
    violations: List[str] = field(default_factory=list)

    @property
    def unscheduled(self) -> List[TaskOutcome]:
        return [o for o in self.outcomes.values() if o.status in ("partial", "unscheduled", "blocked", "overdue")]


class SchedulingError(ValueError):
    pass


def _fmt(moment: datetime, av: Availability) -> str:
    local = moment.astimezone(av.tz)
    return f"{local.strftime('%a')} {local.day} {local.strftime('%b')} {local.strftime('%H:%M')}"


def _h(hours: float) -> str:
    return f"{hours:.1f}".rstrip("0").rstrip(".") + " h"


def _overlaps(a_start: datetime, a_end: datetime, b_start: datetime, b_end: datetime) -> bool:
    return a_start < b_end and b_start < a_end


def per_task_daily_cap(av: Availability, task: SchedTask) -> float:
    share = 0.45 if task.difficulty >= 4 else 0.6
    return max(av.session_minutes / 60, av.max_daily_hours * share)


def schedule(
    tasks: List[SchedTask],
    av: Availability,
    now: datetime,
    fixed: Optional[List[FixedSession]] = None,
    horizon_end: Optional[datetime] = None,
) -> ScheduleResult:
    fixed = sorted(fixed or [], key=lambda s: s.start)
    by_id = {t.id: t for t in tasks}
    conflicts: List[str] = []

    # ---- 1. dependency DAG over the given tasks (unknown prerequisites are ignored)
    adj = graphs.build_adjacency(by_id, [(p, t.id) for t in tasks for p in t.prerequisites if p in by_id])
    cycle = graphs.find_cycle(adj)
    if cycle:
        raise SchedulingError("Circular dependency: " + " → ".join(by_id[v].title for v in cycle))

    # ---- 2. what still needs placing
    open_tasks = [t for t in tasks if not t.completed]
    fixed_hours: Dict[int, float] = {}
    fixed_end: Dict[int, datetime] = {}
    for s in fixed:
        if s.counts_toward_task and s.end > now:
            fixed_hours[s.task_id] = fixed_hours.get(s.task_id, 0) + s.hours
        fixed_end[s.task_id] = max(fixed_end.get(s.task_id, s.end), s.end)

    outcomes: Dict[int, TaskOutcome] = {}
    need: Dict[int, float] = {}
    for t in open_tasks:
        remaining = max(t.remaining_hours - fixed_hours.get(t.id, 0), 0)
        if t.deadline <= now:
            outcomes[t.id] = TaskOutcome(t.id, t.title, round(remaining, 2), 0, 0,
                                         f"Its deadline ({_fmt(t.deadline, av)}) has passed, so nothing was scheduled. Update the deadline to plan it.", "overdue")
            conflicts.append(f"“{t.title}” is overdue and was not scheduled.")
            continue
        if remaining <= 0:
            outcomes[t.id] = TaskOutcome(t.id, t.title, 0, 0, 0,
                                         "Nothing left to schedule: logged or locked time already covers the estimate.", "nothing_to_do")
            continue
        need[t.id] = remaining

    # Prerequisite whose deadline is after its dependent's: report, still schedule in order.
    for t in open_tasks:
        for p in t.prerequisites:
            pre = by_id.get(p)
            if pre and not pre.completed and pre.deadline > t.deadline:
                conflicts.append(f"“{t.title}” needs “{pre.title}” first, but “{pre.title}” is due later.")

    # ---- 3. free slots: availability minus fixed sessions
    end = horizon_end or max([t.deadline for t in open_tasks] + [now])
    free: List[Slot] = [
        slot for slot in generate_slots(av, now, end)
        if not any(_overlaps(slot.start, slot.end, f.start, f.end) for f in fixed)
    ]

    placed: List[PlacedSession] = []
    placed_hours: Dict[int, float] = {tid: 0.0 for tid in need}
    last_end: Dict[int, datetime] = dict(fixed_end)
    day_hours: Dict[Tuple[int, str], float] = {}
    for s in fixed:
        key = (s.task_id, s.start.astimezone(av.tz).date().isoformat())
        day_hours[key] = day_hours.get(key, 0) + s.hours
    # Total study load per local day (locked sessions included) for the daily maximum.
    day_load: Dict[str, float] = {}
    for s in fixed:
        d = s.start.astimezone(av.tz).date().isoformat()
        day_load[d] = day_load.get(d, 0) + s.hours
    relaxed: Set[int] = set()
    failed: Set[int] = set()

    def done(tid: int) -> bool:
        t = by_id[tid]
        return t.completed or (tid in need and need[tid] - placed_hours[tid] <= 1e-9) or tid not in need and tid in outcomes and outcomes[tid].status == "nothing_to_do"

    def earliest_start(t: SchedTask) -> datetime:
        start = now
        for p in t.prerequisites:
            if p in by_id and not by_id[p].completed and p in last_end:
                start = max(start, last_end[p])
        return start

    def feasible_slot(t: SchedTask, start: datetime, use_cap: bool) -> Optional[int]:
        cap = per_task_daily_cap(av, t)
        for i, slot in enumerate(free):
            if slot.start < start or slot.end > t.deadline:
                continue
            day = slot.start.astimezone(av.tz).date().isoformat()
            if day_load.get(day, 0) + min(slot.hours, need[t.id] - placed_hours[t.id]) > av.max_daily_hours + 1e-9:
                continue
            if use_cap:
                key = (t.id, slot.start.astimezone(av.tz).date().isoformat())
                if day_hours.get(key, 0) + min(slot.hours, need[t.id] - placed_hours[t.id]) > cap + 1e-9:
                    continue
            return i
        return None

    def slack(t: SchedTask, start: datetime) -> float:
        hours = sum(s.hours for s in free if s.start >= start and s.end <= t.deadline)
        return hours - (need[t.id] - placed_hours[t.id])

    # ---- 4. session-by-session allocation
    while True:
        ready = [
            by_id[tid] for tid in need
            if tid not in failed and need[tid] - placed_hours[tid] > 1e-9
            and all(p not in by_id or done(p) for p in by_id[tid].prerequisites)
        ]
        if not ready:
            break
        candidates = []
        for t in ready:
            start = earliest_start(t)
            idx = feasible_slot(t, start, use_cap=True)
            if idx is None:
                idx = feasible_slot(t, start, use_cap=False)
                if idx is not None:
                    relaxed.add(t.id)
            if idx is None:
                failed.add(t.id)
                continue
            candidates.append((slack(t, start), -t.priority, -t.difficulty, t.deadline, t.id, idx))
        if not candidates:
            continue
        candidates.sort()
        s_slack, _, _, _, tid, idx = candidates[0]
        t = by_id[tid]
        slot = free.pop(idx)

        remaining = need[tid] - placed_hours[tid]
        minutes = remaining * 60
        if minutes < slot.hours * 60 - 1e-6:
            minutes = max(MIN_SESSION_MINUTES, ROUND_MINUTES * -(-minutes // ROUND_MINUTES))
            minutes = min(minutes, slot.hours * 60)
        session_end = slot.start + timedelta(minutes=minutes) if minutes < slot.hours * 60 else slot.end
        # Return the unused tail of the slot (after a break) to the pool.
        tail_start = session_end + timedelta(minutes=av.break_minutes)
        if slot.end - tail_start >= timedelta(minutes=MIN_SESSION_MINUTES):
            free.append(Slot(tail_start, slot.end))
            free.sort(key=lambda s: s.start)

        hours = (session_end - slot.start).total_seconds() / 3600
        others = len([c for c in candidates if c[4] != tid])
        why = [f"Least slack among {others + 1} ready task{'s' if others else ''} ({_h(max(s_slack, 0))} spare before {_fmt(t.deadline, av)})"]
        waits = [by_id[p].title for p in t.prerequisites if p in by_id and not by_id[p].completed]
        if waits:
            why.append("after its prerequisite" + ("s " if len(waits) > 1 else " ") + ", ".join(f"“{w}”" for w in waits))
        if tid in relaxed:
            why.append("daily spread limit relaxed so it fits before the deadline")
        placed.append(PlacedSession(tid, slot.start, session_end, "; ".join(why) + "."))
        placed_hours[tid] += hours
        last_end[tid] = max(last_end.get(tid, session_end), session_end)
        key = (tid, slot.start.astimezone(av.tz).date().isoformat())
        day_hours[key] = day_hours.get(key, 0) + hours
        day_load[key[1]] = day_load.get(key[1], 0) + hours

    # ---- 5. per-task outcomes and explanations
    for tid, needed in need.items():
        t = by_id[tid]
        got = round(placed_hours[tid], 2)
        mine = sorted((s for s in placed if s.task_id == tid), key=lambda s: s.start)
        blockers = [by_id[p].title for p in t.prerequisites if p in by_id and not done(p)]
        if blockers and not mine:
            late = [by_id[p].title for p in t.prerequisites if p in outcomes and outcomes[p].status == "overdue"]
            reason = (" — it's overdue, so finish it or give it a new deadline to unlock this one." if late
                      else ", which couldn't be fully scheduled in time.")
            status, text = "blocked", "Waiting on " + ", ".join(f"“{b}”" for b in blockers) + reason
        elif got + 1e-6 >= needed:
            days = sorted({s.start.astimezone(av.tz).date() for s in mine})
            span = days[0].strftime("%a") + (f"–{days[-1].strftime('%a')}" if len(days) > 1 else "")
            status = "scheduled"
            text = (f"{_h(got)} in {len(mine)} session{'s' if len(mine) != 1 else ''} ({span}), finishing "
                    f"{_fmt(mine[-1].end, av)} — before the {_fmt(t.deadline, av)} deadline.")
            if t.prerequisites:
                text += " Starts only after its prerequisites."
            text += f" Spread limit {_h(per_task_daily_cap(av, t))}/day" + (" (relaxed to fit)." if tid in relaxed else ".")
        else:
            status = "partial" if mine else "unscheduled"
            text = (f"Needs {_h(needed)} but only {_h(got)} of free study time exists before "
                    f"{_fmt(t.deadline, av)}. Add study hours, start earlier, or adjust the deadline or estimate.")
        outcomes[tid] = TaskOutcome(tid, t.title, round(needed, 2), got, len(mine), text, status)

    result = ScheduleResult(sorted(placed, key=lambda s: s.start), outcomes, conflicts)
    from app.engine.validate import validate

    result.violations = validate(result.sessions, tasks, av, now, fixed)
    return result
