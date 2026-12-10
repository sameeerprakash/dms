"""
Planner service: feeds stored data to the pure scheduling engine and manages study sessions.

Regeneration never silently discards the student's changes:
  * sessions that are locked (moved/created by hand), completed or skipped are passed to the engine
    as fixed and are never deleted;
  * generating only produces a *preview* (stored as a ScheduleRun); nothing changes until the student
    applies it;
  * applying is refused if any input changed since the preview (fingerprint check).
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timedelta
from typing import List, Optional, Tuple

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, InvalidInput, NotFound
from app.engine.scheduler import FixedSession, SchedTask, SchedulingError, schedule
from app.models import ScheduleRun, StudyLog, StudySession, Task, User
from app.models.enums import SessionSource, SessionStatus, TaskStatus
from app.schemas.academic import SubjectRef
from app.schemas.planner import (
    ApplyOut,
    ProposedSession,
    SchedulePreviewOut,
    SessionIn,
    SessionOut,
    SessionPatch,
    TaskOutcomeOut,
)
from app.services.profile import load_availability
from app.services.tasks import TaskIndex, get_task, load_index

METHOD = (
    "Constraint-aware heuristic (least-slack-first list scheduling). Hard constraints — availability, "
    "no overlaps, deadlines, dependency order, daily maximum — are guaranteed and re-checked by an "
    "independent validator. The result is a good plan, not a mathematically proven optimum."
)
FIXED_LOOKBACK = timedelta(days=14)


def _session_out(s: StudySession, index: TaskIndex) -> SessionOut:
    task = index.tasks[s.task_id]
    return SessionOut(
        id=s.id,
        task_id=s.task_id,
        task_title=task.title,
        task_category=task.category,
        subject=SubjectRef.model_validate(task.subject) if task.subject else None,
        starts_at=s.starts_at,
        ends_at=s.ends_at,
        status=s.status,
        source=s.source,
        is_locked=s.is_locked,
        explanation=s.explanation,
    )


def _is_fixed(s: StudySession) -> bool:
    return s.is_locked or s.source == SessionSource.manual.value or s.status != SessionStatus.planned.value


def _inputs(db: Session, user: User, now: datetime) -> Tuple[List[SchedTask], List[FixedSession], List[StudySession], List[StudySession], TaskIndex]:
    index = load_index(db, user)
    tasks = [
        SchedTask(
            id=t.id,
            title=t.title,
            deadline=t.deadline,
            remaining_hours=index.remaining_hours(t.id),
            priority=t.priority,
            difficulty=t.difficulty,
            prerequisites=tuple(index.prereqs.get(t.id, [])),
            completed=t.status == TaskStatus.completed.value,
        )
        for t in index.tasks.values()
    ]
    sessions = db.scalars(
        select(StudySession).where(StudySession.user_id == user.id, StudySession.ends_at > now - FIXED_LOOKBACK)
    ).all()
    fixed_rows = [s for s in sessions if _is_fixed(s) and s.status != SessionStatus.skipped.value]
    replaceable = [s for s in sessions if not _is_fixed(s) and s.starts_at >= now]
    fixed = [
        FixedSession(
            id=s.id,
            task_id=s.task_id,
            start=s.starts_at,
            end=s.ends_at,
            counts_toward_task=s.status == SessionStatus.planned.value,
        )
        for s in fixed_rows
    ]
    return tasks, fixed, fixed_rows, replaceable, index


def _fingerprint(tasks: List[SchedTask], fixed: List[FixedSession], db: Session, user: User) -> str:
    av = load_availability(db, user)
    payload = {
        "tasks": [[t.id, t.deadline.isoformat(), round(t.remaining_hours, 4), t.priority, t.difficulty, list(t.prerequisites), t.completed] for t in sorted(tasks, key=lambda t: t.id)],
        "fixed": [[f.id, f.task_id, f.start.isoformat(), f.end.isoformat(), f.counts_toward_task] for f in sorted(fixed, key=lambda f: f.id)],
        "av": [sorted((k, v[0].isoformat(), v[1].isoformat()) for k, v in av.windows.items()), av.session_minutes, av.break_minutes, av.max_daily_hours, str(av.tz)],
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()


def preview(db: Session, user: User, now: datetime) -> SchedulePreviewOut:
    tasks, fixed, fixed_rows, replaceable, index = _inputs(db, user, now)
    av = load_availability(db, user)
    if not av.windows:
        raise Conflict("Set your study availability in Settings first.", code="availability_missing")
    try:
        result = schedule(tasks, av, now, fixed)
    except SchedulingError as exc:
        raise Conflict(str(exc), code="dependency_cycle") from None

    def subject(tid: int) -> Optional[SubjectRef]:
        t = index.tasks[tid]
        return SubjectRef.model_validate(t.subject) if t.subject else None

    proposed = [
        ProposedSession(task_id=s.task_id, task_title=index.tasks[s.task_id].title, subject=subject(s.task_id),
                        starts_at=s.start, ends_at=s.end, explanation=s.explanation)
        for s in result.sessions
    ]
    outcomes = [
        TaskOutcomeOut(task_id=o.task_id, title=o.title, status=o.status, needed_hours=o.needed_hours,
                       scheduled_hours=o.scheduled_hours, missing_hours=o.missing_hours, sessions=o.sessions,
                       explanation=o.explanation)
        for o in sorted(result.outcomes.values(), key=lambda o: (index.tasks[o.task_id].deadline, o.task_id))
    ]
    run = ScheduleRun(
        user_id=user.id,
        created_at=now,
        applied=False,
        params={
            "fingerprint": _fingerprint(tasks, fixed, db, user),
            "sessions": [[s.task_id, s.start.isoformat(), s.end.isoformat(), s.explanation] for s in result.sessions],
        },
        unscheduled=[o.model_dump() for o in outcomes if o.status in ("partial", "unscheduled", "blocked", "overdue")],
        conflicts=result.conflicts,
    )
    db.add(run)
    db.commit()
    return SchedulePreviewOut(
        run_id=run.id,
        generated_at=now,
        sessions=proposed,
        kept=[_session_out(s, index) for s in sorted(fixed_rows, key=lambda s: s.starts_at) if s.ends_at > now],
        replaced_count=len(replaceable),
        outcomes=outcomes,
        conflicts=result.conflicts,
        violations=result.violations,
        method=METHOD,
    )


def apply(db: Session, user: User, run_id: int, now: datetime) -> ApplyOut:
    run = db.get(ScheduleRun, run_id)
    if run is None or run.user_id != user.id:
        raise NotFound("That schedule preview no longer exists.")
    if run.applied:
        raise Conflict("This preview was already applied.", code="already_applied")
    tasks, fixed, _fixed_rows, replaceable, _index = _inputs(db, user, now)
    if _fingerprint(tasks, fixed, db, user) != run.params.get("fingerprint"):
        raise Conflict("Your tasks or sessions changed since this preview. Generate it again.", code="stale_preview")
    removed = len(replaceable)
    if replaceable:
        db.execute(delete(StudySession).where(StudySession.id.in_([s.id for s in replaceable])))
    created = 0
    for task_id, start, end, explanation in run.params.get("sessions", []):
        starts_at = datetime.fromisoformat(start)
        if starts_at < now:  # preview got old; never create sessions in the past
            continue
        db.add(StudySession(
            user_id=user.id, task_id=task_id, schedule_run_id=run.id, starts_at=starts_at,
            ends_at=datetime.fromisoformat(end), status=SessionStatus.planned.value,
            source=SessionSource.generated.value, is_locked=False, explanation=explanation,
            created_at=now, updated_at=now,
        ))
        created += 1
    run.applied = True
    db.commit()
    return ApplyOut(created=created, removed=removed)


# ---------- sessions ----------

def list_sessions(db: Session, user: User, start: datetime, end: datetime) -> List[SessionOut]:
    if end <= start or end - start > timedelta(days=62):
        raise InvalidInput("Pick a range of up to two months.", code="invalid_range")
    index = load_index(db, user)
    rows = db.scalars(
        select(StudySession)
        .where(StudySession.user_id == user.id, StudySession.starts_at < end, StudySession.ends_at > start)
        .order_by(StudySession.starts_at)
    ).all()
    return [_session_out(s, index) for s in rows]


def _get_session(db: Session, user: User, session_id: int) -> StudySession:
    s = db.get(StudySession, session_id)
    if s is None or s.user_id != user.id:
        raise NotFound("Session not found.")
    return s


def _check_overlap(db: Session, user: User, start: datetime, end: datetime, exclude: int = 0) -> None:
    clash = db.scalars(
        select(StudySession).where(
            StudySession.user_id == user.id,
            StudySession.id != exclude,
            StudySession.status != SessionStatus.skipped.value,
            StudySession.starts_at < end,
            StudySession.ends_at > start,
        )
    ).first()
    if clash is not None:
        title = db.get(Task, clash.task_id).title
        raise Conflict(f"That overlaps another session (“{title}”).", code="session_overlap")


def create_session(db: Session, user: User, data: SessionIn, now: datetime) -> SessionOut:
    get_task(db, user, data.task_id)
    _check_overlap(db, user, data.starts_at, data.ends_at)
    s = StudySession(
        user_id=user.id, task_id=data.task_id, starts_at=data.starts_at, ends_at=data.ends_at,
        status=SessionStatus.planned.value, source=SessionSource.manual.value, is_locked=True,
        explanation="Added by you. Kept as is when the plan is regenerated.", created_at=now, updated_at=now,
    )
    db.add(s)
    db.commit()
    return _session_out(s, load_index(db, user))


def update_session(db: Session, user: User, session_id: int, patch: SessionPatch, now: datetime) -> SessionOut:
    s = _get_session(db, user, session_id)
    changes = patch.changes()
    if "task_id" in changes:
        get_task(db, user, changes["task_id"])
        s.task_id = changes["task_id"]
        s.is_locked = True
    if "starts_at" in changes:
        _check_overlap(db, user, changes["starts_at"], changes["ends_at"], exclude=s.id)
        s.starts_at, s.ends_at = changes["starts_at"], changes["ends_at"]
        s.is_locked = True
        s.explanation = "Moved by you. Kept as is when the plan is regenerated."
    if "is_locked" in changes:
        s.is_locked = changes["is_locked"]
    if "status" in changes:
        new = changes["status"]
        log = db.scalars(select(StudyLog).where(StudyLog.session_id == s.id)).first()
        if new == SessionStatus.completed and log is None:
            minutes = int(round((s.ends_at - s.starts_at).total_seconds() / 60))
            db.add(StudyLog(task_id=s.task_id, session_id=s.id, started_at=s.starts_at, minutes=minutes,
                            note="Completed study session", created_at=now))
            task = db.get(Task, s.task_id)
            if task.status == TaskStatus.pending.value:
                task.status = TaskStatus.in_progress.value
        elif new != SessionStatus.completed and log is not None:
            db.delete(log)
        s.status = new.value
        if new != SessionStatus.planned:
            s.is_locked = True
    s.updated_at = now
    db.commit()
    return _session_out(s, load_index(db, user))


def delete_session(db: Session, user: User, session_id: int) -> None:
    s = _get_session(db, user, session_id)
    db.execute(delete(StudyLog).where(StudyLog.session_id == s.id))
    db.execute(delete(StudySession).where(StudySession.id == s.id))
    db.commit()
