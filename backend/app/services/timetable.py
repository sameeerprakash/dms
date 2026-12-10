"""The weekly class timetable of the current semester."""
from __future__ import annotations

from typing import Dict, List

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, InvalidInput
from app.models import ClassSlot, Subject, User
from app.schemas.academic import SubjectRef
from app.schemas.timetable import ClassSlotOut, TimetableIn
from app.services.profile import current_semester


def list_classes(db: Session, user: User) -> List[ClassSlotOut]:
    semester = current_semester(db, user)
    if semester is None:
        return []
    rows = db.scalars(
        select(ClassSlot).where(ClassSlot.semester_id == semester.id).order_by(ClassSlot.weekday, ClassSlot.start_time)
    ).all()
    subjects: Dict[int, Subject] = {s.id: s for s in db.scalars(select(Subject).where(Subject.semester_id == semester.id))}
    out = []
    for c in rows:
        subject = subjects.get(c.subject_id) if c.subject_id else None
        out.append(
            ClassSlotOut(
                id=c.id,
                weekday=c.weekday,
                start_time=c.start_time,
                end_time=c.end_time,
                title=c.title,
                kind=c.kind,  # type: ignore[arg-type]
                subject=SubjectRef(id=subject.id, name=subject.name, color=subject.color) if subject else None,
                room=c.room,
                staff=c.staff,
            )
        )
    return out


def replace_classes(db: Session, user: User, data: TimetableIn) -> List[ClassSlotOut]:
    """Replace the whole week at once: a timetable is edited and saved as one thing."""
    semester = current_semester(db, user)
    if semester is None:
        raise Conflict("Set up a semester before adding classes.", code="no_semester")
    subject_ids = set(db.scalars(select(Subject.id).where(Subject.semester_id == semester.id)))
    by_day: Dict[int, list] = {}
    for c in data.classes:
        if c.subject_id is not None and c.subject_id not in subject_ids:
            raise InvalidInput(f"“{c.title}” refers to a subject that isn't in this semester.", code="unknown_subject")
        for other in by_day.get(c.weekday, []):
            if c.start_time < other.end_time and other.start_time < c.end_time:
                raise InvalidInput(f"“{c.title}” overlaps “{other.title}”.", code="classes_overlap")
        by_day.setdefault(c.weekday, []).append(c)
    db.execute(delete(ClassSlot).where(ClassSlot.semester_id == semester.id))
    for c in data.classes:
        db.add(ClassSlot(user_id=user.id, semester_id=semester.id, **c.model_dump()))
    db.commit()
    return list_classes(db, user)
