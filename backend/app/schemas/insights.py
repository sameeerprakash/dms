"""Read models for the dependency graph and the Overview."""
from __future__ import annotations

from datetime import datetime
from typing import List, Literal, Optional

from app.schemas.academic import SubjectRef
from app.schemas.common import UtcDatetime, OutputModel
from app.schemas.profile import SemesterOut
from app.schemas.task import TaskOut


class GraphNode(OutputModel):
    task: TaskOut
    level: int  # longest-path layer: 0 = no prerequisites


class GraphEdge(OutputModel):
    source: int  # prerequisite
    target: int  # dependent


class DeadlineConflict(OutputModel):
    prerequisite_id: int
    dependent_id: int
    message: str


class GraphOut(OutputModel):
    nodes: List[GraphNode]
    edges: List[GraphEdge]
    topological_order: List[int]
    cycle: Optional[List[int]]  # only if stored data somehow contains one
    redundant_edges: List[GraphEdge]
    deadline_conflicts: List[DeadlineConflict]


class TaskSummary(OutputModel):
    id: int
    title: str
    category: str
    deadline: UtcDatetime
    estimated_hours: float
    difficulty: int
    priority: int
    status: str
    subject: Optional[SubjectRef]


class FocusItem(OutputModel):
    task: TaskSummary
    reasons: List[str]
    score: float


class PlannedSession(OutputModel):
    id: int
    task_id: int
    task_title: str
    subject: Optional[SubjectRef]
    starts_at: UtcDatetime
    ends_at: UtcDatetime
    status: str


class AcademicAlert(OutputModel):
    id: str
    level: Literal["info", "warning", "critical"]
    title: str
    detail: str


class WorkloadSnapshot(OutputModel):
    level: Literal["light", "balanced", "heavy", "overloaded"]
    horizon_days: int
    required_hours: float
    available_hours: float


class OverviewStats(OutputModel):
    total: int
    completed: int
    pending: int
    overdue: int
    completion_rate: float
    studied_hours_week: float
    planned_hours_week: float


class ProfileSummary(OutputModel):
    name: str
    college: Optional[str]
    semester: Optional[SemesterOut]


class OverviewOut(OutputModel):
    generated_at: UtcDatetime
    profile: ProfileSummary
    stats: OverviewStats
    focus: List[FocusItem]
    today_sessions: List[PlannedSession]
    upcoming: List[TaskSummary]
    workload: WorkloadSnapshot
    alerts: List[AcademicAlert]
