from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_now
from app.db.session import get_db
from app.models import User
from app.models.enums import TaskCategory
from app.schemas.insights import GraphOut, OverviewOut
from app.schemas.task import (
    CompletionIn,
    DependencyIn,
    StatusFilter,
    StudyLogIn,
    StudyLogOut,
    TaskIn,
    TaskOut,
    TaskPatch,
    TaskSort,
)
from app.services import overview, tasks

router = APIRouter(tags=["tasks"])


@router.get("/tasks", response_model=List[TaskOut])
def list_tasks(
    status_: StatusFilter = Query(StatusFilter.all, alias="status"),
    overdue: bool = False,
    category: Optional[TaskCategory] = None,
    subject_id: Optional[int] = None,
    q: Optional[str] = Query(None, max_length=100),
    sort: TaskSort = TaskSort.deadline,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    now: datetime = Depends(get_now),
):
    return tasks.list_tasks(
        db, user, now, status=status_, overdue=overdue, category=category.value if category else None,
        subject_id=subject_id, q=q, sort=sort,
    )


@router.post("/tasks", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(data: TaskIn, user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    task = tasks.create_task(db, user, data, now)
    return tasks.task_out(db, user, task.id, now)


@router.get("/tasks/{task_id}", response_model=TaskOut)
def get_task(task_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    return tasks.task_out(db, user, task_id, now)


@router.patch("/tasks/{task_id}", response_model=TaskOut)
def update_task(task_id: int, patch: TaskPatch, user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    tasks.update_task(db, user, task_id, patch, now)
    return tasks.task_out(db, user, task_id, now)


@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    tasks.delete_task(db, user, task_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/tasks/{task_id}/complete", response_model=TaskOut)
def complete_task(task_id: int, data: CompletionIn, user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    tasks.set_completed(db, user, task_id, data.completed, now)
    return tasks.task_out(db, user, task_id, now)


@router.post("/tasks/{task_id}/dependencies", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def add_dependency(task_id: int, data: DependencyIn, user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    tasks.add_prerequisite(db, user, task_id, data.depends_on_id)
    return tasks.task_out(db, user, task_id, now)


@router.delete("/tasks/{task_id}/dependencies/{depends_on_id}", response_model=TaskOut)
def remove_dependency(task_id: int, depends_on_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    tasks.remove_prerequisite(db, user, task_id, depends_on_id)
    return tasks.task_out(db, user, task_id, now)


@router.get("/tasks/{task_id}/logs", response_model=List[StudyLogOut])
def list_logs(task_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return tasks.list_logs(db, user, task_id)


@router.post("/tasks/{task_id}/logs", response_model=StudyLogOut, status_code=status.HTTP_201_CREATED)
def add_log(task_id: int, data: StudyLogIn, user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    return tasks.add_log(db, user, task_id, data, now)


@router.delete("/tasks/{task_id}/logs/{log_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_log(task_id: int, log_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    tasks.delete_log(db, user, task_id, log_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/graph", response_model=GraphOut)
def graph(user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    return tasks.dependency_graph(db, user, now)


@router.get("/analytics/overview", response_model=OverviewOut)
def analytics_overview(user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    return overview.build_overview(db, user, now)
