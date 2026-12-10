"""
Workload analysis: how much study the open tasks still need versus how much study time the
student's availability actually provides — overall, per subject, per week, and cumulatively
deadline by deadline. All figures come from stored tasks, logs, sessions and availability.

The cumulative check is the key idea. For every upcoming deadline d:
    required(d)  = Σ remaining hours of open tasks due on or before d
    available(d) = study hours in the student's slots between now and d
If required(d) > available(d) for some d, then — by a pigeonhole argument — no timetable can
finish everything due by d on time, however cleverly it is arranged.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta
from typing import Dict, List, Optional
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.engine.slots import Availability, CapacityIndex, daily_capacity_hours, generate_slots
from app.models import StudyLog, StudySession, Task, User
from app.models.enums import SessionStatus, TaskStatus
from app.schemas.academic import SubjectRef
from app.schemas.workload import (
    EstimateAccuracy,
    HistoryWeek,
    OverdueItem,
    PressurePoint,
    SubjectLoad,
    Suggestion,
    WeekLoad,
    WorkloadOut,
    WorkloadTotals,
    WorkloadWarning,
)
from app.services.overview import fmt_hours, local_week_bounds, workload_level
from app.services.profile import load_availability, preferences
from app.services.tasks import load_index

HORIZON_DAYS = 28
WEEKS_AHEAD = 6
WEEKS_BACK = 6
WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def _d(moment: datetime, tz: ZoneInfo) -> str:
    local = moment.astimezone(tz)
    return f"{local.strftime('%a')} {local.day} {local.strftime('%b')}"


def build_workload(db: Session, user: User, now: datetime) -> WorkloadOut:
    prefs = preferences(db, user)
    tz = ZoneInfo(prefs.timezone)
    index = load_index(db, user)
    av = load_availability(db, user)
    tasks = list(index.tasks.values())
    open_tasks = [t for t in tasks if t.status != TaskStatus.completed.value]
    future_open = sorted((t for t in open_tasks if t.deadline >= now), key=lambda t: (t.deadline, t.id))
    overdue = sorted((t for t in open_tasks if t.deadline < now), key=lambda t: t.deadline)

    week_start, _ = local_week_bounds(now, tz, prefs.week_starts_on)
    horizon_end = now + timedelta(days=HORIZON_DAYS)
    weeks_end = week_start + timedelta(weeks=WEEKS_AHEAD)
    last_deadline = max([t.deadline for t in future_open] + [horizon_end, weeks_end])
    capacity = CapacityIndex(generate_slots(av, now, last_deadline))
    remaining = {t.id: index.remaining_hours(t.id) for t in open_tasks}

    # ----- totals
    horizon_required = sum(remaining[t.id] for t in open_tasks if t.deadline <= horizon_end)
    horizon_available = capacity.hours_before(horizon_end)
    totals = WorkloadTotals(
        pending_hours=round(sum(remaining.values()), 2),
        available_hours=round(capacity.hours_before(max([t.deadline for t in future_open] + [now])), 2),
        horizon_days=HORIZON_DAYS,
        horizon_required_hours=round(horizon_required, 2),
        horizon_available_hours=round(horizon_available, 2),
        overdue_hours=round(sum(remaining[t.id] for t in overdue), 2),
        overdue_count=len(overdue),
        pressure=round(horizon_required / horizon_available, 3) if horizon_available > 0 else (0.0 if horizon_required == 0 else None),
        level=workload_level(horizon_required, horizon_available),
        weekly_capacity_hours=round(sum(daily_capacity_hours(av, w) for w in range(7)), 2),
    )

    # ----- per subject
    groups: Dict[Optional[int], List[Task]] = defaultdict(list)
    for t in tasks:
        groups[t.subject_id].append(t)
    by_subject = []
    for subject_id, items in groups.items():
        subject = items[0].subject
        by_subject.append(SubjectLoad(
            subject=SubjectRef.model_validate(subject) if subject else None,
            pending_hours=round(sum(remaining.get(t.id, 0) for t in items), 2),
            estimated_hours=round(sum(t.estimated_hours for t in items), 2),
            logged_hours=round(sum(index.actual_hours.get(t.id, 0) for t in items), 2),
            task_count=len(items),
            open_count=sum(1 for t in items if t.status != TaskStatus.completed.value),
        ))
    by_subject.sort(key=lambda s: (-s.pending_hours, s.subject.name if s.subject else "~"))

    # ----- weeks ahead
    sessions = db.scalars(
        select(StudySession).where(
            StudySession.user_id == user.id,
            StudySession.starts_at >= week_start,
            StudySession.starts_at < weeks_end,
            StudySession.status != SessionStatus.skipped.value,
        )
    ).all()
    weeks: List[WeekLoad] = []
    for i in range(WEEKS_AHEAD):
        ws, we = week_start + timedelta(weeks=i), week_start + timedelta(weeks=i + 1)
        due = [t for t in open_tasks if ws <= t.deadline < we]
        categories: Dict[str, int] = defaultdict(int)
        for t in due:
            categories[t.category] += 1
        weeks.append(WeekLoad(
            week_start=ws.date(),
            label=f"{ws.day} {ws.strftime('%b')}",
            required_hours=round(sum(remaining[t.id] for t in due), 2),
            available_hours=round(capacity.hours_before(we) - capacity.hours_before(max(ws, now)), 2),
            planned_hours=round(sum((s.ends_at - s.starts_at).total_seconds() for s in sessions if ws <= s.starts_at < we) / 3600, 2),
            deadlines=len(due),
            by_category=dict(categories),
        ))

    # ----- history (logged study per past week)
    logs = db.execute(
        select(StudyLog.started_at, StudyLog.minutes).join(Task, Task.id == StudyLog.task_id)
        .where(Task.user_id == user.id, StudyLog.started_at >= week_start - timedelta(weeks=WEEKS_BACK))
    ).all()
    history = []
    for i in range(WEEKS_BACK, -1, -1):
        ws, we = week_start - timedelta(weeks=i), week_start - timedelta(weeks=i - 1)
        history.append(HistoryWeek(
            week_start=ws.date(),
            label=f"{ws.day} {ws.strftime('%b')}",
            logged_hours=round(sum(m for at, m in logs if ws <= at < we) / 60, 2),
            completed_tasks=sum(1 for t in tasks if t.completed_at and ws <= t.completed_at < we),
        ))

    # ----- cumulative pressure, deadline by deadline
    points: List[PressurePoint] = []
    cumulative = 0.0
    for t in future_open:
        cumulative += remaining[t.id]
        available = capacity.hours_before(t.deadline)
        points.append(PressurePoint(
            task_id=t.id, title=t.title, deadline=t.deadline,
            required_hours=round(cumulative, 2), available_hours=round(available, 2),
            shortfall_hours=round(max(cumulative - available, 0), 2),
        ))

    # ----- estimate accuracy (completed tasks that have logged time)
    measured = [t for t in tasks if t.status == TaskStatus.completed.value and index.actual_hours.get(t.id, 0) > 0]
    accuracy = None
    if measured:
        est = sum(t.estimated_hours for t in measured)
        act = sum(index.actual_hours[t.id] for t in measured)
        accuracy = EstimateAccuracy(tasks=len(measured), estimated_hours=round(est, 2), actual_hours=round(act, 2), ratio=round(act / est, 3))

    warnings, suggestions = _advice(now, tz, av, totals, points, weeks, overdue, remaining, future_open, accuracy)

    return WorkloadOut(
        generated_at=now,
        totals=totals,
        by_subject=by_subject,
        weeks=weeks,
        history=history,
        pressure_points=points,
        overdue=[
            OverdueItem(task_id=t.id, title=t.title, deadline=t.deadline, remaining_hours=round(remaining[t.id], 2),
                        days_overdue=(now.astimezone(tz).date() - t.deadline.astimezone(tz).date()).days,
                        subject=SubjectRef.model_validate(t.subject) if t.subject else None)
            for t in overdue
        ],
        estimate_accuracy=accuracy,
        warnings=warnings,
        suggestions=suggestions,
    )


def _extra_capacity_if_open(av: Availability, weekday: int, now: datetime, until: datetime) -> float:
    """Hours gained before `until` if `weekday` used a typical existing window."""
    if not av.windows:
        return 0.0
    windows = sorted(av.windows.values())
    typical = windows[len(windows) // 2]
    trial = Availability({**av.windows, weekday: typical}, av.session_minutes, av.break_minutes, av.max_daily_hours, av.tz)
    return CapacityIndex(generate_slots(trial, now, until)).total_hours - CapacityIndex(generate_slots(av, now, until)).total_hours


def _advice(now, tz, av, totals, points, weeks, overdue, remaining, future_open, accuracy):
    warnings: List[WorkloadWarning] = []
    suggestions: List[Suggestion] = []

    worst = max(points, key=lambda p: p.shortfall_hours, default=None)
    if worst and worst.shortfall_hours > 0:
        first = next(p for p in points if p.shortfall_hours > 0)
        warnings.append(WorkloadWarning(
            level="critical",
            title=f"Not enough study time before {_d(first.deadline, tz)}",
            detail=(f"Tasks due by then need {fmt_hours(first.required_hours)}, but your availability gives "
                    f"{fmt_hours(first.available_hours)}. No schedule can fit all of it (pigeonhole principle)."),
        ))
        study_days = max(1, sum(1 for d in range((worst.deadline.astimezone(tz).date() - now.astimezone(tz).date()).days + 1)
                                if ((now.astimezone(tz).date() + timedelta(days=d)).weekday() in av.windows)))
        per_day = worst.shortfall_hours / study_days * 60
        suggestions.append(Suggestion(
            title=f"Add about {fmt_hours(worst.shortfall_hours)} of study time before {_d(worst.deadline, tz)}",
            detail=f"That's roughly {round(per_day / 5) * 5 or 5} more minutes on each of your {study_days} study days until then, if your daily maximum allows it.",
        ))
        closed = [w for w in range(7) if w not in av.windows]
        gains = sorted(((_extra_capacity_if_open(av, w, now, worst.deadline), w) for w in closed), reverse=True)
        if gains and gains[0][0] > 0:
            hours, weekday = gains[0]
            suggestions.append(Suggestion(
                title=f"Open {WEEKDAY_NAMES[weekday]}s for study",
                detail=f"Using a typical window on {WEEKDAY_NAMES[weekday]}s adds {fmt_hours(hours)} before {_d(worst.deadline, tz)}.",
            ))
    if overdue:
        hours = sum(remaining[t.id] for t in overdue)
        warnings.append(WorkloadWarning(
            level="critical",
            title=f"{len(overdue)} overdue task{'s' if len(overdue) != 1 else ''} ({fmt_hours(hours)} of work)",
            detail="Overdue work isn't scheduled. Finish it, update the deadline, or remove it.",
        ))
        suggestions.append(Suggestion(
            title="Re-date or close overdue tasks",
            detail="Give each overdue task a realistic new deadline so the planner can fit it in, or mark it done if it no longer matters.",
        ))
    for week in weeks:
        if week.required_hours > week.available_hours + 1e-9 and week.required_hours > 0:
            due_that_week = [t for t in future_open if t.deadline.astimezone(tz).date() >= week.week_start and t.deadline.astimezone(tz).date() < week.week_start + timedelta(days=7)]
            biggest = max(due_that_week, key=lambda t: remaining[t.id], default=None)
            warnings.append(WorkloadWarning(
                level="warning",
                title=f"Week of {week.label} is heavier than that week's study time",
                detail=f"{fmt_hours(week.required_hours)} due vs {fmt_hours(week.available_hours)} available that week. Earlier weeks need to carry some of it.",
            ))
            if biggest is not None:
                suggestions.append(Suggestion(
                    title=f"Start “{biggest.title}” before that week",
                    detail=f"It needs {fmt_hours(remaining[biggest.id])} and is due {_d(biggest.deadline, tz)}. Generating a plan will pull it forward automatically.",
                ))
            break
    if accuracy and accuracy.tasks >= 3 and accuracy.ratio > 1.2:
        adjusted = totals.horizon_required_hours * accuracy.ratio
        warnings.append(WorkloadWarning(
            level="warning",
            title=f"Your estimates run {round((accuracy.ratio - 1) * 100)}% low",
            detail=f"Across {accuracy.tasks} finished tasks you spent {fmt_hours(accuracy.actual_hours)} against {fmt_hours(accuracy.estimated_hours)} estimated. At that rate the next {totals.horizon_days} days need about {fmt_hours(adjusted)}.",
        ))
        suggestions.append(Suggestion(
            title="Pad new estimates",
            detail=f"Multiply your gut estimate by about {accuracy.ratio:.1f} for similar tasks.",
        ))
    if not warnings and future_open:
        largest = max(future_open, key=lambda t: remaining[t.id])
        if totals.level in ("light", "balanced") and remaining[largest.id] > 0:
            suggestions.append(Suggestion(
                title=f"Get ahead on “{largest.title}”",
                detail=f"You have spare capacity. It's your largest open task ({fmt_hours(remaining[largest.id])}), due {_d(largest.deadline, tz)}.",
            ))
    return warnings, suggestions
