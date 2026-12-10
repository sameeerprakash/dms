from __future__ import annotations

from datetime import datetime
from typing import List

from fastapi import APIRouter, Depends, Query, Response, status
from pydantic import AwareDatetime
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_now
from app.db.session import get_db
from app.models import User
from app.schemas.planner import ApplyIn, ApplyOut, SchedulePreviewOut, SessionIn, SessionOut, SessionPatch
from app.schemas.workload import WorkloadOut
from app.services import planner, workload

router = APIRouter(tags=["planner"])


@router.post("/schedule/preview", response_model=SchedulePreviewOut)
def preview(user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    return planner.preview(db, user, now)


@router.post("/schedule/apply", response_model=ApplyOut)
def apply(data: ApplyIn, user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    return planner.apply(db, user, data.run_id, now)


@router.get("/sessions", response_model=List[SessionOut])
def list_sessions(
    start: AwareDatetime = Query(...),
    end: AwareDatetime = Query(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return planner.list_sessions(db, user, start, end)


@router.post("/sessions", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
def create_session(data: SessionIn, user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    return planner.create_session(db, user, data, now)


@router.patch("/sessions/{session_id}", response_model=SessionOut)
def update_session(session_id: int, patch: SessionPatch, user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    return planner.update_session(db, user, session_id, patch, now)


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_session(session_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    planner.delete_session(db, user, session_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/analytics/workload", response_model=WorkloadOut)
def analytics_workload(user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    return workload.build_workload(db, user, now)
