"""
The Overview: every number is computed here from stored tasks, logs, sessions and availability.
"""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import List
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.engine.slots import CapacityIndex, generate_slots
from app.engine.urgency import TaskFacts, score
from app.models import StudyLog, StudySession, Task, User
from app.models.enums import SessionStatus, TaskCategory, TaskStatus
from app.schemas.academic import SubjectRef
from app.schemas.insights import (
    AcademicAlert,
    FocusItem,
    OverviewOut,
    OverviewStats,
    PlannedSession,
    ProfileSummary,
    TaskSummary,
    WorkloadSnapshot,
)
from app.schemas.profile import SemesterOut
from app.services.profile import current_semester, load_availability, preferences
from app.services.tasks import TaskIndex, load_index
from app.dms import graphs

HORIZON_DAYS = 14
FOCUS_LIMIT = 5
UPCOMING_LIMIT = 6
ALERT_LIMIT = 6


def local_day_bounds(now: datetime, tz: ZoneInfo):
    start = datetime.combine(now.astimezone(tz).date(), datetime.min.time(), tzinfo=tz)
    return start, start + timedelta(days=1)


def local_week_bounds(now: datetime, tz: ZoneInfo, week_starts_on: int):
    today = now.astimezone(tz).date()
    offset = today.weekday() if week_starts_on == 1 else (today.weekday() + 1) % 7
    start = datetime.combine(today - timedelta(days=offset), datetime.min.time(), tzinfo=tz)
    return start, start + timedelta(days=7)


def describe_moment(moment: datetime, tz: ZoneInfo) -> str:
    local = moment.astimezone(tz)
    return f"{local.strftime('%a')} {local.day} {local.strftime('%b')}, {local.strftime('%H:%M')}"


def fmt_hours(hours: float) -> str:
    return f"{hours:.1f}".rstrip("0").rstrip(".") + " h"


def workload_level(required: float, available: float) -> str:
    if required <= 0:
        return "light"
    if available <= 0:
        return "overloaded"
    ratio = required / available
    if ratio < 0.5:
        return "light"
    if ratio < 0.85:
        return "balanced"
    if ratio <= 1.0:
        return "heavy"
    return "overloaded"


def summary(task: Task) -> TaskSummary:
    return TaskSummary(
        id=task.id,
        title=task.title,
        category=task.category,
        deadline=task.deadline,
        estimated_hours=task.estimated_hours,
        difficulty=task.difficulty,
        priority=task.priority,
        status=task.status,
        subject=SubjectRef.model_validate(task.subject) if task.subject else None,
    )


def pending_descendant_counts(index: TaskIndex) -> dict:
    adj = index.adjacency()
    return {
        t: sum(1 for d in graphs.descendants(adj, t) if not index.is_completed(d))
        for t in index.tasks
    }


def build_overview(db: Session, user: User, now: datetime) -> OverviewOut:
    prefs = preferences(db, user)
    tz = ZoneInfo(prefs.timezone)
    index = load_index(db, user)
    tasks = list(index.tasks.values())
    availability = load_availability(db, user)
    horizon_end = now + timedelta(days=HORIZON_DAYS)

    # Capacity up to the latest relevant deadline (at least the horizon).
    open_tasks = [t for t in tasks if t.status != TaskStatus.completed.value]
    latest = max([horizon_end] + [t.deadline for t in open_tasks if t.deadline > now])
    capacity = CapacityIndex(generate_slots(availability, now, latest))

    # ----- stats
    completed = [t for t in tasks if t.status == TaskStatus.completed.value]
    overdue = [t for t in open_tasks if t.deadline < now]
    week_start, week_end = local_week_bounds(now, tz, prefs.week_starts_on)
    logged_minutes = db.scalars(
        select(StudyLog.minutes)
        .join(Task, Task.id == StudyLog.task_id)
        .where(Task.user_id == user.id, StudyLog.started_at >= week_start, StudyLog.started_at < week_end)
    ).all()
    week_sessions = db.scalars(
        select(StudySession).where(
            StudySession.user_id == user.id,
            StudySession.starts_at >= week_start,
            StudySession.starts_at < week_end,
            StudySession.status != SessionStatus.skipped.value,
        )
    ).all()
    stats = OverviewStats(
        total=len(tasks),
        completed=len(completed),
        pending=len(open_tasks),
        overdue=len(overdue),
        completion_rate=round(len(completed) / len(tasks), 4) if tasks else 0.0,
        studied_hours_week=round(sum(logged_minutes) / 60, 2),
        planned_hours_week=round(sum((s.ends_at - s.starts_at).total_seconds() for s in week_sessions) / 3600, 2),
    )

    # ----- focus: eligible tasks ranked by urgency
    unlocks = pending_descendant_counts(index)
    focus: List[FocusItem] = []
    scored = []
    for task in open_tasks:
        if index.is_blocked(task.id):
            continue
        relevant = task.deadline <= horizon_end or task.priority >= 3
        if not relevant:
            continue
        facts = TaskFacts(
            id=task.id,
            deadline=task.deadline,
            remaining_hours=index.remaining_hours(task.id),
            priority=task.priority,
            difficulty=task.difficulty,
            category=task.category,
            unlocks=unlocks[task.id],
            available_hours_before_deadline=capacity.hours_before(task.deadline),
        )
        scored.append((score(facts, now, tz), task))
    scored.sort(key=lambda pair: (-pair[0].score, pair[1].deadline, pair[1].id))
    for urgency, task in scored[:FOCUS_LIMIT]:
        focus.append(FocusItem(task=summary(task), reasons=urgency.reasons[:3], score=urgency.score))

    # ----- today's sessions
    day_start, day_end = local_day_bounds(now, tz)
    sessions = db.scalars(
        select(StudySession)
        .where(StudySession.user_id == user.id, StudySession.starts_at >= day_start, StudySession.starts_at < day_end)
        .order_by(StudySession.starts_at)
    ).all()
    today_sessions = []
    for s in sessions:
        task = index.tasks.get(s.task_id)
        if task is None:
            continue
        today_sessions.append(
            PlannedSession(
                id=s.id,
                task_id=s.task_id,
                task_title=task.title,
                subject=SubjectRef.model_validate(task.subject) if task.subject else None,
                starts_at=s.starts_at,
                ends_at=s.ends_at,
                status=s.status,
            )
        )

    # ----- upcoming deadlines
    upcoming = sorted((t for t in open_tasks if t.deadline >= now), key=lambda t: (t.deadline, t.id))[:UPCOMING_LIMIT]

    # ----- workload over the horizon
    required = sum(index.remaining_hours(t.id) for t in open_tasks if t.deadline <= horizon_end)
    available = capacity.hours_before(horizon_end)
    workload = WorkloadSnapshot(
        level=workload_level(required, available),
        horizon_days=HORIZON_DAYS,
        required_hours=round(required, 2),
        available_hours=round(available, 2),
    )

    alerts = build_alerts(index, open_tasks, now, tz, capacity, workload)

    semester = current_semester(db, user)
    return OverviewOut(
        generated_at=now,
        profile=ProfileSummary(
            name=user.name,
            college=user.college,
            semester=SemesterOut.model_validate(semester) if semester else None,
        ),
        stats=stats,
        focus=focus,
        today_sessions=today_sessions,
        upcoming=[summary(t) for t in upcoming],
        workload=workload,
        alerts=alerts,
    )


def build_alerts(
    index: TaskIndex,
    open_tasks: List[Task],
    now: datetime,
    tz: ZoneInfo,
    capacity: CapacityIndex,
    workload: WorkloadSnapshot,
) -> List[AcademicAlert]:
    alerts: List[AcademicAlert] = []

    overdue = sorted((t for t in open_tasks if t.deadline < now), key=lambda t: t.deadline)
    for task in overdue[:3]:
        alerts.append(
            AcademicAlert(
                id=f"overdue-{task.id}",
                level="critical",
                title=f"“{task.title}” is overdue",
                detail=f"It was due {describe_moment(task.deadline, tz)}. Finish it, or update the deadline if it moved.",
            )
        )
    if len(overdue) > 3:
        alerts.append(
            AcademicAlert(
                id="overdue-more",
                level="critical",
                title=f"{len(overdue) - 3} more overdue task{'s' if len(overdue) - 3 != 1 else ''}",
                detail="Open My Tasks → Overdue to see them all.",
            )
        )

    for task in sorted((t for t in open_tasks if t.deadline >= now), key=lambda t: t.deadline):
        remaining = index.remaining_hours(task.id)
        free = capacity.hours_before(task.deadline)
        if remaining > free:
            alerts.append(
                AcademicAlert(
                    id=f"nofit-{task.id}",
                    level="critical",
                    title=f"“{task.title}” won't fit before its deadline",
                    detail=(
                        f"It needs {fmt_hours(remaining)} more, but your study hours before "
                        f"{describe_moment(task.deadline, tz)} allow {fmt_hours(free)}. "
                        "Add study time, lower the estimate, or start today."
                    ),
                )
            )

    for prereq_id, dependents in index.dependents.items():
        if index.is_completed(prereq_id):
            continue
        prereq = index.tasks[prereq_id]
        for dep_id in dependents:
            dependent = index.tasks[dep_id]
            if not index.is_completed(dep_id) and prereq.deadline > dependent.deadline:
                alerts.append(
                    AcademicAlert(
                        id=f"order-{prereq_id}-{dep_id}",
                        level="warning",
                        title="Deadlines are in the wrong order",
                        detail=f"“{dependent.title}” needs “{prereq.title}” first, but it's due earlier.",
                    )
                )

    for task in open_tasks:
        if now <= task.deadline <= now + timedelta(days=3) and index.is_blocked(task.id):
            waiting = [index.tasks[p].title for p in index.prereqs.get(task.id, []) if not index.is_completed(p)]
            alerts.append(
                AcademicAlert(
                    id=f"blocked-{task.id}",
                    level="warning",
                    title=f"“{task.title}” is waiting on {len(waiting)} task{'s' if len(waiting) != 1 else ''}",
                    detail="Finish " + ", ".join(f"“{w}”" for w in waiting) + " first.",
                )
            )

    if workload.level == "overloaded":
        alerts.append(
            AcademicAlert(
                id="workload",
                level="warning",
                title="The next two weeks are overloaded",
                detail=(
                    f"Deadlines in the next {workload.horizon_days} days need {fmt_hours(workload.required_hours)}; "
                    f"your availability gives {fmt_hours(workload.available_hours)}."
                ),
            )
        )

    for task in sorted(open_tasks, key=lambda t: t.deadline):
        if task.category == TaskCategory.exam.value and now <= task.deadline <= now + timedelta(days=7):
            days = (task.deadline.astimezone(tz).date() - now.astimezone(tz).date()).days
            when = "today" if days == 0 else "tomorrow" if days == 1 else f"in {days} days"
            alerts.append(
                AcademicAlert(
                    id=f"exam-{task.id}",
                    level="info",
                    title=f"Exam {when}: {task.title}",
                    detail=f"{describe_moment(task.deadline, tz)} · {fmt_hours(index.remaining_hours(task.id))} of preparation left.",
                )
            )

    order = {"critical": 0, "warning": 1, "info": 2}
    alerts.sort(key=lambda a: order[a.level])
    return alerts[:ALERT_LIMIT]
