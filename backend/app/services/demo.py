"""
Optional sample data for demonstrations. Clearly labelled as a demo profile, dated relative to
"now" so it always looks like a live semester, and only ever added to an empty workspace.
"""
from __future__ import annotations

from datetime import datetime, time, timedelta
from typing import Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.errors import Conflict
from app.models import Semester, StudyLog, Subject, Task, TaskDependency, User, UserPreferences
from app.models.enums import TaskStatus
from app.schemas.profile import AvailabilityDayIn, AvailabilityIn
from app.services.profile import _write_availability, current_semester

SUBJECTS: List[Tuple[str, str]] = [
    ("Database Management Systems", "CS301"),
    ("Discrete Mathematics", "MA201"),
    ("Operating Systems", "CS302"),
    ("Computer Networks", "CS303"),
    ("Design & Analysis of Algorithms", "CS304"),
]

# key, title, subject index, category, (day offset, hour, minute), hours, difficulty, priority, done, prerequisites
TASKS = [
    ("er", "ER diagram for library system", 0, "assignment", (-6, 23, 59), 2.0, 2, 2, True, []),
    ("norm", "Normalization worksheet (1NF–BCNF)", 0, "assignment", (1, 23, 59), 3.0, 3, 3, False, ["er"]),
    ("sqllab", "SQL joins lab record", 0, "lab_record", (3, 17, 0), 1.5, 2, 2, False, ["er"]),
    ("dbmid", "DBMS mid-semester exam", 0, "exam", (10, 9, 30), 10.0, 4, 4, False, ["norm", "sqllab"]),
    ("logic", "Propositional logic problem set", 1, "assignment", (-2, 17, 0), 2.0, 3, 2, False, []),
    ("rel", "Relations & closures notes", 1, "personal_study", (2, 21, 0), 1.5, 3, 2, False, ["logic"]),
    ("graphquiz", "Graph theory quiz", 1, "quiz", (4, 10, 0), 2.5, 4, 3, False, ["rel"]),
    ("sched", "CPU scheduling lab record", 2, "lab_record", (0, 21, 0), 1.5, 2, 4, False, []),
    ("deadlock", "Read: deadlocks chapter", 2, "personal_study", (5, 20, 0), 1.0, 2, 1, True, []),
    ("osproj", "Mini shell project", 2, "project", (16, 23, 59), 8.0, 4, 3, False, ["sched"]),
    ("subnet", "Subnetting problem set", 3, "assignment", (6, 17, 0), 2.0, 3, 2, False, []),
    ("cnquiz", "Transport layer quiz", 3, "quiz", (8, 11, 0), 1.5, 3, 2, False, ["subnet"]),
    ("dp", "Dynamic programming practice", 4, "personal_study", (7, 20, 0), 3.0, 5, 2, False, []),
    ("daaasg", "Greedy algorithms assignment", 4, "assignment", (12, 23, 59), 2.5, 4, 3, False, ["dp"]),
]

# key, days ago, hour, minutes
LOGS = [("er", 7, 18, 75), ("er", 6, 19, 50), ("norm", 1, 18, 50), ("logic", 3, 19, 40), ("deadlock", 2, 20, 55), ("sched", 1, 20, 30)]


def _at(now: datetime, tz: ZoneInfo, days: int, hour: int, minute: int) -> datetime:
    day = now.astimezone(tz).date() + timedelta(days=days)
    return datetime.combine(day, time(hour, minute), tzinfo=tz)


def _demo_availability() -> AvailabilityIn:
    days = [
        AvailabilityDayIn(weekday=w, is_available=True, start_time=time(17, 30), end_time=time(21, 30))
        for w in range(5)
    ] + [
        AvailabilityDayIn(weekday=w, is_available=True, start_time=time(10, 0), end_time=time(14, 0))
        for w in (5, 6)
    ]
    return AvailabilityIn(days=days, session_minutes=50, break_minutes=10, max_daily_hours=3.5)


def seed(db: Session, now: datetime, timezone: Optional[str]) -> User:
    tz_name = timezone or "UTC"
    tz = ZoneInfo(tz_name)
    user = db.scalars(select(User).where(User.onboarded_at.is_not(None)).order_by(User.id)).first()
    if user is None:
        user = User(name="Alex (demo)", college="Sample data", onboarded_at=now, created_at=now)
        db.add(user)
        db.flush()
        db.add(UserPreferences(user_id=user.id, timezone=tz_name, week_starts_on=1))
        today = now.astimezone(tz).date()
        db.add(Semester(user_id=user.id, name="Semester 4 (demo)", start_date=today - timedelta(days=95), end_date=today + timedelta(days=40), is_current=True))
        db.flush()
        _write_availability(db, user, _demo_availability())
    else:
        has_tasks = db.scalar(select(func.count()).select_from(Task).where(Task.user_id == user.id))
        if has_tasks:
            raise Conflict("Sample data can only be added to an empty workspace.", code="workspace_not_empty")
        tz = ZoneInfo(db.get(UserPreferences, user.id).timezone if db.get(UserPreferences, user.id) else tz_name)

    semester = current_semester(db, user)
    existing = {s.name.casefold(): s for s in db.scalars(select(Subject).where(Subject.semester_id == semester.id))}
    subjects: List[Subject] = []
    for i, (name, code) in enumerate(SUBJECTS):
        subject = existing.get(name.casefold())
        if subject is None:
            subject = Subject(user_id=user.id, semester_id=semester.id, name=name, code=code, color=[1, 5, 2, 3, 4][i])
            db.add(subject)
        subjects.append(subject)
    db.flush()

    ids: Dict[str, int] = {}
    for key, title, subj, category, (d, h, m), hours, difficulty, priority, done, _ in TASKS:
        deadline = _at(now, tz, d, h, m)
        task = Task(
            user_id=user.id,
            subject_id=subjects[subj].id,
            title=title,
            description="",
            category=category,
            deadline=deadline,
            estimated_hours=hours,
            difficulty=difficulty,
            priority=priority,
            status=TaskStatus.completed.value if done else TaskStatus.pending.value,
            completed_at=min(deadline, now) - timedelta(hours=3) if done else None,
            created_at=now - timedelta(days=14),
            updated_at=now,
        )
        db.add(task)
        db.flush()
        ids[key] = task.id
    for key, *_rest, prereqs in TASKS:
        for p in prereqs:
            db.add(TaskDependency(task_id=ids[key], depends_on_id=ids[p]))
    for key, days_ago, hour, minutes in LOGS:
        db.add(StudyLog(task_id=ids[key], started_at=_at(now, tz, -days_ago, hour, 0), minutes=minutes, note="", created_at=now))
        task = db.get(Task, ids[key])
        if task.status == TaskStatus.pending.value:
            task.status = TaskStatus.in_progress.value
    db.commit()
    return user


def reset(db: Session) -> None:
    """Delete every user and everything they own (FK cascades). Used by Settings → Reset."""
    db.execute(delete(User))
    db.commit()
