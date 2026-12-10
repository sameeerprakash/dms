from __future__ import annotations

from datetime import time
from typing import List, Literal, Optional

from pydantic import Field, StringConstraints, model_validator
from typing_extensions import Annotated

from app.schemas.academic import SubjectRef
from app.schemas.common import InputModel, OutputModel

ClassKind = Literal["lecture", "tutorial", "lab", "other"]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Short = Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)]


class ClassSlotIn(InputModel):
    weekday: int = Field(ge=0, le=6)
    start_time: time
    end_time: time
    title: Title
    kind: ClassKind = "lecture"
    subject_id: Optional[int] = None
    room: Optional[Short] = None
    staff: Optional[Short] = None

    @model_validator(mode="after")
    def _ordered(self):  # type: ignore[no-untyped-def]
        if self.end_time <= self.start_time:
            raise ValueError("a class must end after it starts")
        return self


class TimetableIn(InputModel):
    classes: List[ClassSlotIn] = Field(max_length=120)


class ClassSlotOut(OutputModel):
    id: int
    weekday: int
    start_time: time
    end_time: time
    title: str
    kind: ClassKind
    subject: Optional[SubjectRef]
    room: Optional[str]
    staff: Optional[str]
