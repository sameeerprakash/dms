"""
Urgency scoring for "Your focus today" (and, in phase 4, scheduling order).

Eligibility is a logical predicate:
    eligible(t)  ⇔  ¬completed(t) ∧ ∀p ∈ prereq(t): completed(p)

Among eligible tasks, the score combines:
  * pressure  = remaining hours ÷ study hours available before the deadline
                (≥ 1 means it cannot be finished in time without more study time)
  * overdue   = deadline already passed
  * priority, difficulty, and how many pending tasks it unlocks (its descendants in the DAG)
  * proximity = due within 48 hours

Weights are a documented heuristic, not an optimum; every score comes with the plain-language
reasons that produced it so the student can see why a task is ranked where it is.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import List
from zoneinfo import ZoneInfo

WEIGHTS = {
    "overdue": 100.0,
    "pressure": 40.0,
    "priority": 15.0,
    "unlocks": 10.0,
    "proximity": 10.0,
    "difficulty": 5.0,
}


@dataclass(frozen=True)
class TaskFacts:
    id: int
    deadline: datetime  # aware
    remaining_hours: float
    priority: int  # 1–4
    difficulty: int  # 1–5
    category: str
    unlocks: int  # pending tasks that (transitively) depend on this one
    available_hours_before_deadline: float


@dataclass
class Urgency:
    task_id: int
    score: float
    pressure: float
    overdue: bool
    reasons: List[str] = field(default_factory=list)


def pressure_of(remaining_hours: float, available_hours: float) -> float:
    if remaining_hours <= 0:
        return 0.0
    if available_hours <= 0:
        return float("inf")
    return remaining_hours / available_hours


def due_phrase(deadline: datetime, now: datetime, tz: ZoneInfo) -> str:
    if deadline < now:
        return "Overdue"
    days = (deadline.astimezone(tz).date() - now.astimezone(tz).date()).days
    if days == 0:
        return "Due today"
    if days == 1:
        return "Due tomorrow"
    return f"Due in {days} days"


def _hours(h: float) -> str:
    return f"{h:.1f}".rstrip("0").rstrip(".") + " h"


def score(facts: TaskFacts, now: datetime, tz: ZoneInfo) -> Urgency:
    overdue = facts.deadline < now
    pressure = pressure_of(facts.remaining_hours, facts.available_hours_before_deadline)
    hours_left = (facts.deadline - now).total_seconds() / 3600

    value = 0.0
    reasons: List[str] = [due_phrase(facts.deadline, now, tz)]

    if overdue:
        value += WEIGHTS["overdue"]
    else:
        value += WEIGHTS["pressure"] * min(pressure, 1.5) / 1.5
        if hours_left <= 48:
            value += WEIGHTS["proximity"]
        if pressure >= 1:
            reasons.append(
                f"Won't fit: needs {_hours(facts.remaining_hours)}, {_hours(facts.available_hours_before_deadline)} free"
            )
        elif pressure >= 0.6:
            slack = facts.available_hours_before_deadline - facts.remaining_hours
            reasons.append(f"Only {_hours(slack)} of slack")

    value += WEIGHTS["priority"] * (facts.priority - 1) / 3
    if facts.priority == 4:
        reasons.append("Critical priority")
    elif facts.priority == 3:
        reasons.append("High priority")

    value += WEIGHTS["unlocks"] * min(facts.unlocks, 3) / 3
    if facts.unlocks:
        reasons.append(f"Unlocks {facts.unlocks} task{'s' if facts.unlocks != 1 else ''}")

    value += WEIGHTS["difficulty"] * (facts.difficulty - 1) / 4
    if facts.difficulty >= 4:
        reasons.append("Hard topic")

    return Urgency(facts.id, round(value, 3), pressure, overdue, reasons)
