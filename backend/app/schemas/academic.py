from __future__ import annotations

from typing import List, Optional

from pydantic import Field

from typing_extensions import Annotated
from pydantic import StringConstraints

from app.schemas.common import Code, Color, InputModel, Name, OutputModel, PatchModel

TopicName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


class SubjectIn(InputModel):
    name: Name
    code: Optional[Code] = None
    color: Optional[Color] = None


class SubjectPatch(PatchModel):
    NON_NULLABLE = ("name", "color")
    name: Optional[Name] = None
    code: Optional[Code] = None
    color: Optional[Color] = None


class SubjectRef(OutputModel):
    id: int
    name: str
    color: int


class SubjectOut(SubjectRef):
    code: Optional[str]
    task_count: int = 0
    pending_count: int = 0


class TopicIn(InputModel):
    name: TopicName
    parent_id: Optional[int] = None


class TopicNode(OutputModel):
    id: int
    name: str
    parent_id: Optional[int]
    children: List["TopicNode"] = Field(default_factory=list)


TopicNode.model_rebuild()
