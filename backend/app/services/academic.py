"""Subjects (per semester) and their topic trees."""
from __future__ import annotations

from collections import Counter
from typing import Dict, List

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, InvalidInput, NotFound
from app.models import Subject, Task, Topic, User
from app.models.enums import TaskStatus
from app.schemas.academic import SubjectIn, SubjectOut, SubjectPatch, TopicIn, TopicNode
from app.services.profile import current_semester


def _owned_subject(db: Session, user: User, subject_id: int) -> Subject:
    subject = db.get(Subject, subject_id)
    if subject is None or subject.user_id != user.id:
        raise NotFound("Subject not found.")
    return subject


def _ensure_unique_name(db: Session, semester_id: int, name: str, exclude_id: int = 0) -> None:
    names = db.scalars(select(Subject.name).where(Subject.semester_id == semester_id, Subject.id != exclude_id))
    if name.casefold() in {n.casefold() for n in names}:
        raise Conflict(f"You already have a subject called “{name}”.", code="duplicate_subject")


def _next_color(db: Session, semester_id: int) -> int:
    used = Counter(db.scalars(select(Subject.color).where(Subject.semester_id == semester_id)))
    return min(range(1, 9), key=lambda c: (used[c], c))


def list_subjects(db: Session, user: User) -> List[SubjectOut]:
    semester = current_semester(db, user)
    if semester is None:
        return []
    subjects = db.scalars(select(Subject).where(Subject.semester_id == semester.id).order_by(Subject.name)).all()
    counts = dict(
        db.execute(select(Task.subject_id, func.count()).where(Task.user_id == user.id).group_by(Task.subject_id)).all()
    )
    pending = dict(
        db.execute(
            select(Task.subject_id, func.count())
            .where(Task.user_id == user.id, Task.status != TaskStatus.completed.value)
            .group_by(Task.subject_id)
        ).all()
    )
    return [
        SubjectOut(id=s.id, name=s.name, code=s.code, color=s.color, task_count=counts.get(s.id, 0), pending_count=pending.get(s.id, 0))
        for s in subjects
    ]


def create_subject(db: Session, user: User, data: SubjectIn) -> Subject:
    semester = current_semester(db, user)
    if semester is None:
        raise Conflict("Set up a semester before adding subjects.", code="no_semester")
    _ensure_unique_name(db, semester.id, data.name)
    subject = Subject(
        user_id=user.id,
        semester_id=semester.id,
        name=data.name,
        code=data.code or None,
        color=data.color or _next_color(db, semester.id),
    )
    db.add(subject)
    db.commit()
    return subject


def update_subject(db: Session, user: User, subject_id: int, patch: SubjectPatch) -> Subject:
    subject = _owned_subject(db, user, subject_id)
    changes = patch.changes()
    if "name" in changes:
        _ensure_unique_name(db, subject.semester_id, changes["name"], exclude_id=subject.id)
    for key, value in changes.items():
        setattr(subject, key, (value or None) if key == "code" else value)
    db.commit()
    return subject


def delete_subject(db: Session, user: User, subject_id: int) -> None:
    """Tasks keep existing and become unassigned (FK ON DELETE SET NULL)."""
    _owned_subject(db, user, subject_id)
    db.execute(delete(Subject).where(Subject.id == subject_id))
    db.commit()


# ---------- topics: a rooted tree per subject ----------

def topic_tree(db: Session, user: User, subject_id: int) -> List[TopicNode]:
    _owned_subject(db, user, subject_id)
    topics = db.scalars(select(Topic).where(Topic.subject_id == subject_id).order_by(Topic.position, Topic.id)).all()
    nodes: Dict[int, TopicNode] = {t.id: TopicNode(id=t.id, name=t.name, parent_id=t.parent_id) for t in topics}
    roots: List[TopicNode] = []
    for topic in topics:
        node = nodes[topic.id]
        if topic.parent_id is None:
            roots.append(node)
        else:
            nodes[topic.parent_id].children.append(node)
    return roots


def create_topic(db: Session, user: User, subject_id: int, data: TopicIn) -> Topic:
    _owned_subject(db, user, subject_id)
    if data.parent_id is not None:
        parent = db.get(Topic, data.parent_id)
        if parent is None or parent.subject_id != subject_id:
            raise InvalidInput("The parent topic must belong to the same subject.", code="invalid_parent")
    position = db.scalar(select(func.count()).select_from(Topic).where(Topic.subject_id == subject_id, Topic.parent_id.is_(data.parent_id) if data.parent_id is None else Topic.parent_id == data.parent_id)) or 0
    topic = Topic(subject_id=subject_id, parent_id=data.parent_id, name=data.name, position=position)
    db.add(topic)
    db.commit()
    return topic


def delete_topic(db: Session, user: User, topic_id: int) -> None:
    topic = db.get(Topic, topic_id)
    if topic is None:
        raise NotFound("Topic not found.")
    _owned_subject(db, user, topic.subject_id)
    db.execute(delete(Topic).where(Topic.id == topic_id))  # children cascade
    db.commit()
