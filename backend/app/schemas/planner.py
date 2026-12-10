from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import AwareDatetime, Field, model_validator

from app.models.enums import SessionStatus
from app.schemas.academic import SubjectRef
from app.schemas.common import InputModel, OutputModel, PatchModel, UtcDatetime


class SessionOut(OutputModel):
    id: int
    task_id: int
    task_title: str
    task_category: str
    subject: Optional[SubjectRef]
    starts_at: UtcDatetime
    ends_at: UtcDatetime
    status: SessionStatus
    source: str
    is_locked: bool
    explanation: str


class ProposedSession(OutputModel):
    task_id: int
    task_title: str
    subject: Optional[SubjectRef]
    starts_at: UtcDatetime
    ends_at: UtcDatetime
    explanation: str


class TaskOutcomeOut(OutputModel):
    task_id: int
    title: str
    status: Literal["scheduled", "partial", "unscheduled", "blocked", "overdue", "nothing_to_do"]
    needed_hours: float
    scheduled_hours: float
    missing_hours: float
    sessions: int
    explanation: str


class SchedulePreviewOut(OutputModel):
    run_id: int
    generated_at: UtcDatetime
    sessions: List[ProposedSession]
    kept: List[SessionOut]  # locked / manual / completed sessions that stay exactly as they are
    replaced_count: int  # unlocked future sessions that applying would replace
    outcomes: List[TaskOutcomeOut]
    conflicts: List[str]
    violations: List[str]
    method: str


class ApplyIn(InputModel):
    run_id: int


class ApplyOut(OutputModel):
    created: int
    removed: int


def _check_order(starts_at, ends_at):
    if starts_at is not None and ends_at is not None:
        if ends_at <= starts_at:
            raise ValueError("A session must end after it starts.")
        minutes = (ends_at - starts_at).total_seconds() / 60
        if minutes < 15 or minutes > 240:
            raise ValueError("Sessions must be between 15 minutes and 4 hours.")


class SessionIn(InputModel):
    task_id: int
    starts_at: AwareDatetime
    ends_at: AwareDatetime

    @model_validator(mode="after")
    def _times(self):  # type: ignore[no-untyped-def]
        _check_order(self.starts_at, self.ends_at)
        return self


class SessionPatch(PatchModel):
    NON_NULLABLE = ("starts_at", "ends_at", "status", "is_locked", "task_id")
    task_id: Optional[int] = None
    starts_at: Optional[AwareDatetime] = None
    ends_at: Optional[AwareDatetime] = None
    status: Optional[SessionStatus] = None
    is_locked: Optional[bool] = None

    @model_validator(mode="after")
    def _times(self):  # type: ignore[no-untyped-def]
        if (self.starts_at is None) != (self.ends_at is None):
            raise ValueError("Send both starts_at and ends_at to move a session.")
        _check_order(self.starts_at, self.ends_at)
        return self


class RangeQuery(InputModel):
    start: AwareDatetime
    end: AwareDatetime = Field(...)
