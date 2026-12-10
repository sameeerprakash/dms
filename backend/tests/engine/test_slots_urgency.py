from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from app.engine.slots import Availability, CapacityIndex, daily_capacity_hours, day_slots, generate_slots
from app.engine.urgency import TaskFacts, pressure_of, score

IST = ZoneInfo("Asia/Kolkata")


def weekdays_av(start=time(18), end=time(21), session=50, pause=10, cap=4.0, tz=IST):
    return Availability({d: (start, end) for d in range(5)}, session, pause, cap, tz)


def local(y, m, d, h=0, mi=0, tz=IST):
    return datetime(y, m, d, h, mi, tzinfo=tz)


def test_day_is_cut_into_sessions_with_breaks():
    slots = day_slots(weekdays_av(), date(2026, 12, 9))  # Wednesday
    starts = [s.start.astimezone(IST).strftime("%H:%M") for s in slots]
    assert starts == ["18:00", "19:00", "20:00"]
    assert all(s.hours == 50 / 60 for s in slots)


def test_daily_cap_shortens_the_last_session():
    av = weekdays_av(start=time(9), end=time(17), session=60, pause=0, cap=2.5)
    slots = day_slots(av, date(2026, 12, 9))
    assert [round(s.hours, 2) for s in slots] == [1.0, 1.0, 0.5]
    assert daily_capacity_hours(av, 2) == 2.5


def test_unavailable_days_have_no_slots():
    assert day_slots(weekdays_av(), date(2026, 12, 12)) == []  # Saturday
    assert daily_capacity_hours(weekdays_av(), 6) == 0


def test_tiny_remainders_are_not_sessions():
    av = weekdays_av(start=time(18), end=time(19, 10), session=60, pause=0)
    assert [round(s.hours * 60) for s in day_slots(av, date(2026, 12, 9))] == [60]


def test_generate_slots_drops_started_slots():
    now = local(2026, 12, 9, 18, 30)
    slots = generate_slots(weekdays_av(), now, now + timedelta(days=2))
    first = slots[0].start.astimezone(IST)
    assert (first.day, first.hour) == (9, 19)
    # rest of Wednesday (19:00, 20:00) + all of Thursday; Friday 18:00 ends after the 18:30 cut-off
    assert len(slots) == 2 + 3


def test_capacity_index_counts_hours_before_a_moment():
    now = local(2026, 12, 9, 12)
    index = CapacityIndex(generate_slots(weekdays_av(), now, now + timedelta(days=7)))
    assert round(index.hours_before(local(2026, 12, 9, 23)), 2) == 2.5  # three 50-min sessions
    assert round(index.hours_before(local(2026, 12, 10, 19, 30)), 2) == round(2.5 + 50 / 60, 2)
    assert index.hours_before(now) == 0


def test_slots_survive_dst_transitions():
    ny = ZoneInfo("America/New_York")
    av = Availability({6: (time(1), time(4))}, 60, 0, 3, ny)  # Sunday 01:00–04:00
    slots = day_slots(av, date(2026, 3, 8))  # clocks jump 02:00 → 03:00
    assert all(s.end > s.start for s in slots)
    assert all(s.start.tzinfo == timezone.utc for s in slots)
    # 01:00–04:00 local that night is only 2 real hours long.
    assert sum(s.hours for s in slots) == 2


def facts(**overrides):
    base = dict(
        id=1,
        deadline=local(2026, 12, 12, 23, 59),
        remaining_hours=2,
        priority=2,
        difficulty=3,
        category="assignment",
        unlocks=0,
        available_hours_before_deadline=10,
    )
    base.update(overrides)
    return TaskFacts(**base)


NOW = local(2026, 12, 9, 14)


def test_pressure():
    assert pressure_of(2, 4) == 0.5
    assert pressure_of(0, 0) == 0
    assert pressure_of(1, 0) == float("inf")


def test_overdue_outranks_everything():
    overdue = score(facts(deadline=local(2026, 12, 8, 17)), NOW, IST)
    critical = score(facts(priority=4, remaining_hours=9.5, unlocks=5, difficulty=5), NOW, IST)
    assert overdue.overdue and overdue.reasons[0] == "Overdue"
    assert overdue.score > critical.score


def test_tight_deadlines_rank_higher_and_explain_why():
    relaxed = score(facts(), NOW, IST)
    tight = score(facts(remaining_hours=8), NOW, IST)
    impossible = score(facts(remaining_hours=12), NOW, IST)
    assert impossible.score > tight.score > relaxed.score
    assert "Only 2 h of slack" in tight.reasons
    assert "Won't fit: needs 12 h, 10 h free" in impossible.reasons


def test_reasons_cover_priority_unlocks_difficulty_and_due_day():
    result = score(facts(priority=4, unlocks=2, difficulty=4, deadline=local(2026, 12, 10, 9)), NOW, IST)
    assert result.reasons[0] == "Due tomorrow"
    assert {"Critical priority", "Unlocks 2 tasks", "Hard topic"} <= set(result.reasons)
