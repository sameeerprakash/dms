from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import List, Optional

from pydantic import AfterValidator, AwareDatetime, Field, StringConstraints
from typing_extensions import Annotated

from app.models.enums import TaskCategory, TaskStatus
from app.schemas.academic import SubjectRef
from app.schemas.common import UtcDatetime, InputModel, OutputModel, PatchModel

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
Hours = Annotated[float, Field(gt=0, le=200), AfterValidator(lambda v: round(v, 2))]
Difficulty = Annotated[int, Field(ge=1, le=5)]
Priority = Annotated[int, Field(ge=1, le=4)]
IdList = Annotated[List[int], Field(max_length=50)]


class TaskIn(InputModel):
    title: Title
    description: Description = ""
    subject_id: Optional[int] = None
    topic_id: Optional[int] = None
    category: TaskCategory
    deadline: AwareDatetime
    estimated_hours: Hours
    difficulty: Difficulty = 3
    priority: Priority = 2
    prerequisite_ids: IdList = Field(default_factory=list)


class TaskPatch(PatchModel):
    NON_NULLABLE = ("title", "description", "category", "deadline", "estimated_hours", "difficulty", "priority", "status")
    title: Optional[Title] = None
    description: Optional[Description] = None
    subject_id: Optional[int] = None
    topic_id: Optional[int] = None
    category: Optional[TaskCategory] = None
    deadline: Optional[AwareDatetime] = None
    estimated_hours: Optional[Hours] = None
    difficulty: Optional[Difficulty] = None
    priority: Optional[Priority] = None
    status: Optional[TaskStatus] = None
    prerequisite_ids: Optional[IdList] = None


class CompletionIn(InputModel):
    completed: bool


class TaskOut(OutputModel):
    id: int
    title: str
    description: str
    category: TaskCategory
    deadline: UtcDatetime
    estimated_hours: float
    actual_hours: float
    difficulty: int
    priority: int
    status: TaskStatus
    completed_at: Optional[UtcDatetime]
    created_at: UtcDatetime
    updated_at: UtcDatetime
    subject: Optional[SubjectRef]
    topic_id: Optional[int]
    prerequisite_ids: List[int]
    dependent_ids: List[int]
    is_overdue: bool
    is_blocked: bool


class TaskSort(str, Enum):
    deadline = "deadline"
    priority = "priority"
    created = "created"
    title = "title"


class StatusFilter(str, Enum):
    all = "all"
    active = "active"
    completed = "completed"


class StudyLogIn(InputModel):
    started_at: AwareDatetime
    minutes: int = Field(ge=1, le=720)
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""


class StudyLogOut(OutputModel):
    id: int
    task_id: int
    started_at: UtcDatetime
    minutes: int
    note: str


class DependencyIn(InputModel):
    depends_on_id: int
