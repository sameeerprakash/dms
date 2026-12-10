"""Profile, onboarding, semesters and study availability."""
from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from pydantic import ValidationError

from app.core.errors import Conflict, InvalidInput, NotFound
from app.engine.slots import Availability, availability_from_rows, daily_capacity_hours, empty_availability
from app.models import AvailabilityDay, AvailabilitySettings, ClassSlot, Semester, Subject, User, UserPreferences
from app.schemas.profile import (
    AvailabilityDayOut,
    AvailabilityIn,
    AvailabilityOut,
    OnboardingIn,
    ProfileOut,
    ProfilePatch,
    SemesterIn,
    SemesterOut,
    SemesterPatch,
)


def current_semester(db: Session, user: User) -> Optional[Semester]:
    return db.scalars(
        select(Semester).where(Semester.user_id == user.id, Semester.is_current.is_(True)).order_by(Semester.id.desc())
    ).first()


def preferences(db: Session, user: User) -> UserPreferences:
    prefs = db.get(UserPreferences, user.id)
    if prefs is None:
        prefs = UserPreferences(user_id=user.id, timezone="UTC", week_starts_on=1)
        db.add(prefs)
        db.flush()
    return prefs


def profile_out(db: Session, user: User) -> ProfileOut:
    prefs = preferences(db, user)
    semester = current_semester(db, user)
    return ProfileOut(
        id=user.id,
        name=user.name,
        college=user.college,
        timezone=prefs.timezone,
        week_starts_on=prefs.week_starts_on,
        onboarded_at=user.onboarded_at,
        semester=SemesterOut.model_validate(semester) if semester else None,
    )


def onboard(db: Session, data: OnboardingIn, now: datetime) -> User:
    if db.scalars(select(User).where(User.onboarded_at.is_not(None))).first() is not None:
        raise Conflict("lockin. is already set up on this device.", code="already_onboarded")
    user = User(name=data.name, college=data.college, onboarded_at=now, created_at=now)
    db.add(user)
    db.flush()
    db.add(UserPreferences(user_id=user.id, timezone=data.timezone, week_starts_on=data.week_starts_on))
    semester = Semester(user_id=user.id, is_current=True, **data.semester.model_dump())
    db.add(semester)
    db.flush()
    for index, subject in enumerate(data.subjects):
        db.add(Subject(user_id=user.id, semester_id=semester.id, name=subject.name, color=subject.color or (index % 8) + 1))
    _write_availability(db, user, data.availability)
    db.commit()
    return user


def update_profile(db: Session, user: User, patch: ProfilePatch) -> User:
    changes = patch.changes()
    prefs = preferences(db, user)
    for key in ("name", "college"):
        if key in changes:
            setattr(user, key, changes[key] or None if key == "college" else changes[key])
    for key in ("timezone", "week_starts_on"):
        if key in changes:
            setattr(prefs, key, changes[key])
    db.commit()
    return user


# ---------- semesters ----------

def list_semesters(db: Session, user: User) -> List[Semester]:
    return list(db.scalars(select(Semester).where(Semester.user_id == user.id).order_by(Semester.start_date.desc())))


def create_semester(db: Session, user: User, data: SemesterIn) -> Semester:
    """A new semester becomes the current one; subjects are per-semester."""
    for existing in list_semesters(db, user):
        existing.is_current = False
    semester = Semester(user_id=user.id, is_current=True, **data.model_dump())
    db.add(semester)
    db.commit()
    return semester


def update_semester(db: Session, user: User, semester_id: int, patch: SemesterPatch) -> Semester:
    semester = db.get(Semester, semester_id)
    if semester is None or semester.user_id != user.id:
        raise NotFound("Semester not found.")
    changes = patch.changes()
    start = changes.get("start_date", semester.start_date)
    end = changes.get("end_date", semester.end_date)
    try:  # re-validate the dates together
        SemesterIn(name=changes.get("name", semester.name), start_date=start, end_date=end)
    except ValidationError as exc:
        raise InvalidInput(exc.errors()[0]["msg"].removeprefix("Value error, ") if hasattr(str, "removeprefix") else exc.errors()[0]["msg"], code="invalid_semester") from None
    for key, value in changes.items():
        setattr(semester, key, value)
    db.commit()
    return semester


# ---------- availability ----------

def _write_availability(db: Session, user: User, data: AvailabilityIn) -> None:
    settings = db.get(AvailabilitySettings, user.id)
    if settings is None:
        settings = AvailabilitySettings(user_id=user.id)
        db.add(settings)
    settings.session_minutes = data.session_minutes
    settings.break_minutes = data.break_minutes
    settings.max_daily_hours = data.max_daily_hours
    existing = {d.weekday: d for d in db.scalars(select(AvailabilityDay).where(AvailabilityDay.user_id == user.id))}
    for day in data.days:
        row = existing.get(day.weekday)
        if row is None:
            row = AvailabilityDay(user_id=user.id, weekday=day.weekday)
            db.add(row)
        row.is_available = day.is_available
        row.start_time = day.start_time
        row.end_time = day.end_time


def set_availability(db: Session, user: User, data: AvailabilityIn) -> AvailabilityOut:
    _write_availability(db, user, data)
    db.commit()
    return get_availability(db, user)


def load_availability(db: Session, user: User) -> Availability:
    """The engine's view of the student's availability (empty if never configured)."""
    tz = preferences(db, user).timezone
    settings = db.get(AvailabilitySettings, user.id)
    if settings is None:
        return empty_availability(tz)
    days = db.scalars(select(AvailabilityDay).where(AvailabilityDay.user_id == user.id)).all()
    busy: dict = {}
    semester = current_semester(db, user)
    if semester is not None:
        for c in db.scalars(select(ClassSlot).where(ClassSlot.semester_id == semester.id)):
            busy.setdefault(c.weekday, []).append((c.start_time, c.end_time))
    return availability_from_rows(
        [(d.weekday, d.is_available, d.start_time, d.end_time) for d in days],
        settings.session_minutes,
        settings.break_minutes,
        settings.max_daily_hours,
        tz,
        busy,
    )


def get_availability(db: Session, user: User) -> AvailabilityOut:
    settings = db.get(AvailabilitySettings, user.id)
    if settings is None:
        raise NotFound("Study availability hasn't been set yet.", code="availability_missing")
    days = db.scalars(select(AvailabilityDay).where(AvailabilityDay.user_id == user.id).order_by(AvailabilityDay.weekday)).all()
    av = load_availability(db, user)
    return AvailabilityOut(
        days=[AvailabilityDayOut.model_validate(d) for d in days],
        session_minutes=settings.session_minutes,
        break_minutes=settings.break_minutes,
        max_daily_hours=settings.max_daily_hours,
        weekly_capacity_hours=round(sum(daily_capacity_hours(av, w) for w in range(7)), 2),
    )
