"""
Turns a student's weekly availability into concrete study slots.

Each available day's window is cut into back-to-back sessions of `session_minutes`, separated by
`break_minutes`, until the window ends or the day's `max_daily_hours` is reached (the last session
is shortened to land exactly on the cap if at least 15 minutes remain). The grid is anchored to
the window start, so the same day always produces the same slots; slots that already started
are dropped rather than shifted.

The scheduler (phase 4) allocates tasks into these slots, and the Overview / Workload pages use
the same slots to count "available study hours", so capacity numbers always match what the
planner could actually schedule.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta, timezone
from typing import Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

MIN_SESSION_MINUTES = 15


@dataclass(frozen=True)
class Availability:
    """weekday (0 = Monday … 6 = Sunday) → (start, end) local wall-clock window."""

    windows: Dict[int, Tuple[time, time]]
    session_minutes: int
    break_minutes: int
    max_daily_hours: float
    tz: ZoneInfo
    # weekday → fixed commitments (classes) inside which no study slot may fall
    busy: Dict[int, List[Tuple[time, time]]] = field(default_factory=dict)


def _free_segments(window: Tuple[time, time], busy: List[Tuple[time, time]]) -> List[Tuple[time, time]]:
    """The study window with every busy interval cut out of it."""
    segments = [window]
    for b_start, b_end in sorted(busy):
        nxt: List[Tuple[time, time]] = []
        for s, e in segments:
            if b_end <= s or b_start >= e:
                nxt.append((s, e))
                continue
            if b_start > s:
                nxt.append((s, b_start))
            if b_end < e:
                nxt.append((b_end, e))
        segments = nxt
    return segments


@dataclass(frozen=True)
class Slot:
    start: datetime  # aware UTC
    end: datetime  # aware UTC

    @property
    def hours(self) -> float:
        return (self.end - self.start).total_seconds() / 3600


def day_slots(av: Availability, day: date) -> List[Slot]:
    """All slots for one local calendar day, ignoring the current time."""
    window = av.windows.get(day.weekday())
    if window is None:
        return []
    budget = timedelta(hours=av.max_daily_hours)
    session = timedelta(minutes=av.session_minutes)
    pause = timedelta(minutes=av.break_minutes)
    slots: List[Slot] = []
    used = timedelta(0)
    for seg_start, seg_end in _free_segments(window, av.busy.get(day.weekday(), [])):
        # Step in UTC: adding minutes to an aware *local* datetime is wall-clock arithmetic in
        # Python, which breaks across daylight-saving jumps.
        cursor = datetime.combine(day, seg_start, tzinfo=av.tz).astimezone(timezone.utc)
        end_utc = datetime.combine(day, seg_end, tzinfo=av.tz).astimezone(timezone.utc)
        while cursor < end_utc and used < budget:
            length = min(session, end_utc - cursor, budget - used)
            if length < timedelta(minutes=MIN_SESSION_MINUTES):
                break
            slots.append(Slot(cursor, cursor + length))
            used += length
            cursor += length + pause
    return slots


def generate_slots(av: Availability, start: datetime, end: datetime) -> List[Slot]:
    """Slots that start at or after `start` and end at or before `end` (both aware)."""
    if end <= start:
        return []
    first = start.astimezone(av.tz).date()
    last = end.astimezone(av.tz).date()
    slots: List[Slot] = []
    day = first
    while day <= last:
        slots.extend(s for s in day_slots(av, day) if s.start >= start and s.end <= end)
        day += timedelta(days=1)
    return slots


def daily_capacity_hours(av: Availability, weekday: int) -> float:
    """Study hours a full (future) day with this weekday offers."""
    # Any date with the right weekday works; 2024-01-01 was a Monday.
    sample = date(2024, 1, 1) + timedelta(days=weekday)
    return sum(s.hours for s in day_slots(av, sample))


class CapacityIndex:
    """Prefix sums over slots: 'how many study hours exist between now and t?' in O(log n)."""

    def __init__(self, slots: List[Slot]):
        self.slots = sorted(slots, key=lambda s: s.start)
        self._ends = [s.end for s in self.slots]
        self._prefix = [0.0]
        for s in self.slots:
            self._prefix.append(self._prefix[-1] + s.hours)

    def hours_before(self, moment: datetime) -> float:
        import bisect

        return self._prefix[bisect.bisect_right(self._ends, moment)]

    @property
    def total_hours(self) -> float:
        return self._prefix[-1]


def availability_from_rows(
    days: List[Tuple[int, bool, time, time]],
    session_minutes: int,
    break_minutes: int,
    max_daily_hours: float,
    tz_name: str,
    busy: Optional[Dict[int, List[Tuple[time, time]]]] = None,
) -> Availability:
    windows = {weekday: (start, end) for weekday, available, start, end in days if available}
    return Availability(windows, session_minutes, break_minutes, max_daily_hours, ZoneInfo(tz_name), busy or {})


def empty_availability(tz_name: Optional[str] = "UTC") -> Availability:
    return Availability({}, 50, 10, 0.5, ZoneInfo(tz_name or "UTC"))
