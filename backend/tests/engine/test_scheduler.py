"""Unit tests for every scheduling requirement (pure engine, no database)."""
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest

from app.engine.scheduler import FixedSession, SchedTask, SchedulingError, per_task_daily_cap, schedule
from app.engine.slots import Availability
from app.engine.validate import validate

TZ = ZoneInfo("Asia/Kolkata")
NOW = datetime(2026, 12, 9, 14, 0, tzinfo=TZ)  # Wednesday


def at(day, hour, minute=0):
    return datetime(2026, 12, day, hour, minute, tzinfo=TZ)


def av(days=range(7), start=time(18), end=time(21), session=50, pause=10, cap=3.0):
    return Availability({d: (start, end) for d in days}, session, pause, cap, TZ)


def task(id, hours, deadline, **kw):
    return SchedTask(id=id, title=f"T{id}", deadline=deadline, remaining_hours=hours, **kw)


def hours_for(result, tid):
    return round(sum(s.hours for s in result.sessions if s.task_id == tid), 2)


def test_simple_task_is_fully_scheduled_and_valid():
    result = schedule([task(1, 2, at(12, 23))], av(), NOW)
    assert hours_for(result, 1) == 2
    assert result.outcomes[1].status == "scheduled"
    assert result.violations == []
    assert "before the" in result.outcomes[1].explanation


def test_respects_deadlines_and_reports_what_cannot_fit():
    # Only Wed+Thu evenings before the deadline: 2 days × 2.5 h = 5 h available.
    result = schedule([task(1, 8, at(10, 23))], av(), NOW)
    assert hours_for(result, 1) == 5
    outcome = result.outcomes[1]
    assert outcome.status == "partial" and outcome.missing_hours == 3
    assert all(s.end <= at(10, 23) for s in result.sessions)
    assert "Needs 8 h" in outcome.explanation


def test_respects_availability_days_and_windows():
    result = schedule([task(1, 4, at(20, 23))], av(days=[5, 6], start=time(10), end=time(13)), NOW)
    for s in result.sessions:
        local = s.start.astimezone(TZ)
        assert local.weekday() in (5, 6) and time(10) <= local.time() < time(13)
    assert result.violations == []


def test_never_overlaps_and_honours_breaks():
    tasks = [task(i, 3, at(16, 23)) for i in range(1, 5)]
    result = schedule(tasks, av(), NOW)
    ordered = sorted(result.sessions, key=lambda s: s.start)
    for a, b in zip(ordered, ordered[1:]):
        assert b.start >= a.end + timedelta(minutes=10) or b.start.date() != a.start.date()
    assert result.violations == []


def test_respects_dependencies():
    a = task(1, 2, at(15, 23))
    b = task(2, 2, at(15, 23), prerequisites=(1,))
    result = schedule([b, a], av(), NOW)
    last_a = max(s.end for s in result.sessions if s.task_id == 1)
    first_b = min(s.start for s in result.sessions if s.task_id == 2)
    assert first_b >= last_a
    assert "prerequisite" in next(s for s in result.sessions if s.task_id == 2).explanation


def test_completed_prerequisites_do_not_block():
    a = task(1, 0, at(8, 23), completed=True)
    b = task(2, 1, at(10, 23), prerequisites=(1,))
    result = schedule([a, b], av(), NOW)
    # 1 h = one 50-min slot + a 10-min remainder, rounded up to the 15-minute minimum session
    assert hours_for(result, 2) == round((50 + 15) / 60, 2)
    assert result.outcomes[2].status == "scheduled"


def test_unschedulable_prerequisite_blocks_dependents():
    a = task(1, 20, at(10, 23))  # can't fit
    b = task(2, 1, at(20, 23), prerequisites=(1,))
    result = schedule([a, b], av(), NOW)
    assert result.outcomes[1].status == "partial"
    assert result.outcomes[2].status == "blocked"
    assert hours_for(result, 2) == 0


def test_prioritises_urgent_tasks():
    relaxed = task(1, 2, at(20, 23))
    urgent = task(2, 2, at(10, 23))
    result = schedule([relaxed, urgent], av(), NOW)
    first = min(result.sessions, key=lambda s: s.start)
    assert first.task_id == 2
    assert result.outcomes[2].status == "scheduled"


def test_priority_breaks_ties():
    low = task(1, 1, at(12, 23), priority=1)
    high = task(2, 1, at(12, 23), priority=4)
    result = schedule([low, high], av(), NOW)
    assert min(result.sessions, key=lambda s: s.start).task_id == 2


def test_distributes_work_across_days():
    result = schedule([task(1, 5, at(20, 23))], av(cap=3), NOW)
    per_day = {}
    for s in result.sessions:
        d = s.start.astimezone(TZ).date()
        per_day[d] = per_day.get(d, 0) + s.hours
    cap = per_task_daily_cap(av(cap=3), task(1, 5, at(20, 23)))
    assert len(per_day) >= 3 and max(per_day.values()) <= cap + 1e-9


def test_hard_tasks_get_a_tighter_daily_spread():
    easy, hard = task(1, 1, at(20, 23), difficulty=2), task(2, 1, at(20, 23), difficulty=5)
    assert per_task_daily_cap(av(cap=4), hard) < per_task_daily_cap(av(cap=4), easy)


def test_spread_is_relaxed_when_needed_to_meet_deadline():
    result = schedule([task(1, 2.5, at(9, 23))], av(cap=3), NOW)  # only tonight available
    assert hours_for(result, 1) == 2.5
    assert "relaxed" in result.outcomes[1].explanation


def test_daily_maximum_is_never_exceeded():
    tasks = [task(i, 6, at(25, 23)) for i in range(1, 4)]
    a = av(start=time(8), end=time(22), cap=2)
    result = schedule(tasks, a, NOW)
    per_day = {}
    for s in result.sessions:
        d = s.start.astimezone(TZ).date()
        per_day[d] = per_day.get(d, 0) + s.hours
    assert max(per_day.values()) <= 2 + 1e-9
    assert result.violations == []


def test_locked_sessions_are_kept_and_count_toward_the_task():
    locked = FixedSession(id=99, task_id=1, start=at(9, 18), end=at(9, 18, 50))
    result = schedule([task(1, 50 / 60 + 1, at(12, 23))], av(), NOW, fixed=[locked])
    assert all(not (s.start < locked.end and locked.start < s.end) for s in result.sessions)
    # 1 h left after the locked 50 min: a 50-min session + the 15-minute minimum for the rest
    assert hours_for(result, 1) == round((50 + 15) / 60, 2)
    assert result.violations == []


def test_nothing_scheduled_in_the_past_or_for_overdue_tasks():
    result = schedule([task(1, 2, at(8, 23)), task(2, 1, at(12, 23))], av(), at(9, 18, 30))
    assert result.outcomes[1].status == "overdue"
    assert all(s.start >= at(9, 18, 30) for s in result.sessions)


def test_short_remainders_produce_short_sessions():
    result = schedule([task(1, 0.25, at(12, 23))], av(), NOW)
    assert [round(s.hours * 60) for s in result.sessions] == [15]


def test_cycles_are_rejected():
    with pytest.raises(SchedulingError):
        schedule([task(1, 1, at(12, 23), prerequisites=(2,)), task(2, 1, at(12, 23), prerequisites=(1,))], av(), NOW)


def test_deadline_order_conflicts_are_reported():
    result = schedule([task(1, 1, at(20, 23)), task(2, 1, at(12, 23), prerequisites=(1,))], av(), NOW)
    assert any("due later" in c for c in result.conflicts)


def test_validator_catches_planted_violations():
    from app.engine.scheduler import PlacedSession

    tasks = [task(1, 1, at(10, 9)), task(2, 1, at(20, 9), prerequisites=(1,))]
    bad = [
        PlacedSession(1, at(9, 10), at(9, 11), ""),  # outside window, before deadline ok
        PlacedSession(2, at(9, 10, 30), at(9, 11, 30), ""),  # overlaps, before prerequisite ends
        PlacedSession(1, at(10, 18), at(10, 19), ""),  # after deadline
    ]
    problems = validate(bad, tasks, av(), at(9, 9))
    text = " | ".join(problems)
    assert "Overlap" in text and "outside the study window" in text
    assert "after its deadline" in text and "before its prerequisite" in text


def test_every_result_is_validated_on_a_busy_semester():
    """Property-style check: many random-ish tasks, the validator must stay silent."""
    import random

    rng = random.Random(7)
    tasks = []
    for i in range(1, 26):
        prereqs = tuple(sorted(rng.sample(range(1, i), k=min(i - 1, rng.choice([0, 0, 1, 2]))))) if i > 1 else ()
        tasks.append(task(i, rng.choice([0.5, 1, 1.5, 2, 3, 4]), at(10 + rng.randrange(0, 20), 23),
                          priority=rng.randint(1, 4), difficulty=rng.randint(1, 5), prerequisites=prereqs))
    a = av(days=[0, 1, 2, 3, 4, 5], start=time(17), end=time(22), cap=3.5)
    result = schedule(tasks, a, NOW)
    assert result.violations == []
    assert sum(o.scheduled_hours for o in result.outcomes.values()) > 0
