from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import User
from app.schemas.academic import SubjectIn, SubjectOut, SubjectPatch, TopicIn, TopicNode
from app.services import academic

router = APIRouter(tags=["subjects"])


def _out(db: Session, user: User, subject_id: int) -> SubjectOut:
    return next(s for s in academic.list_subjects(db, user) if s.id == subject_id)


@router.get("/subjects", response_model=List[SubjectOut])
def list_subjects(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return academic.list_subjects(db, user)


@router.post("/subjects", response_model=SubjectOut, status_code=status.HTTP_201_CREATED)
def create_subject(data: SubjectIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _out(db, user, academic.create_subject(db, user, data).id)


@router.patch("/subjects/{subject_id}", response_model=SubjectOut)
def update_subject(subject_id: int, patch: SubjectPatch, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    academic.update_subject(db, user, subject_id, patch)
    return _out(db, user, subject_id)


@router.delete("/subjects/{subject_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_subject(subject_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    academic.delete_subject(db, user, subject_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/subjects/{subject_id}/topics", response_model=List[TopicNode])
def topics(subject_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return academic.topic_tree(db, user, subject_id)


@router.post("/subjects/{subject_id}/topics", response_model=List[TopicNode], status_code=status.HTTP_201_CREATED)
def create_topic(subject_id: int, data: TopicIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    academic.create_topic(db, user, subject_id, data)
    return academic.topic_tree(db, user, subject_id)


@router.delete("/topics/{topic_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_topic(topic_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    academic.delete_topic(db, user, topic_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
