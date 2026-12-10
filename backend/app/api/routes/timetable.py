"""The weekly class timetable."""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import User
from app.schemas.timetable import ClassSlotOut, TimetableIn
from app.services import timetable

router = APIRouter(tags=["timetable"])


@router.get("/classes", response_model=List[ClassSlotOut])
def list_classes(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return timetable.list_classes(db, user)


@router.put("/classes", response_model=List[ClassSlotOut])
def replace_classes(data: TimetableIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return timetable.replace_classes(db, user, data)
