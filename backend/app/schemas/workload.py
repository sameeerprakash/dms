from __future__ import annotations

from datetime import date
from typing import Dict, List, Literal, Optional

from app.schemas.academic import SubjectRef
from app.schemas.common import OutputModel, UtcDatetime


class WorkloadTotals(OutputModel):
    pending_hours: float
    available_hours: float  # study time between now and the last open deadline
    horizon_days: int
    horizon_required_hours: float
    horizon_available_hours: float
    overdue_hours: float
    overdue_count: int
    pressure: Optional[float]  # required ÷ available over the horizon (None = needs time, none available)
    level: Literal["light", "balanced", "heavy", "overloaded"]
    weekly_capacity_hours: float


class SubjectLoad(OutputModel):
    subject: Optional[SubjectRef]
    pending_hours: float
    estimated_hours: float
    logged_hours: float
    task_count: int
    open_count: int


class WeekLoad(OutputModel):
    week_start: date
    label: str
    required_hours: float
    available_hours: float
    planned_hours: float
    deadlines: int
    by_category: Dict[str, int]


class HistoryWeek(OutputModel):
    week_start: date
    label: str
    logged_hours: float
    completed_tasks: int


class PressurePoint(OutputModel):
    task_id: int
    title: str
    deadline: UtcDatetime
    required_hours: float  # cumulative
    available_hours: float  # cumulative
    shortfall_hours: float


class OverdueItem(OutputModel):
    task_id: int
    title: str
    deadline: UtcDatetime
    remaining_hours: float
    days_overdue: int
    subject: Optional[SubjectRef]


class EstimateAccuracy(OutputModel):
    tasks: int
    estimated_hours: float
    actual_hours: float
    ratio: float


class WorkloadWarning(OutputModel):
    level: Literal["warning", "critical"]
    title: str
    detail: str


class Suggestion(OutputModel):
    title: str
    detail: str


class WorkloadOut(OutputModel):
    generated_at: UtcDatetime
    totals: WorkloadTotals
    by_subject: List[SubjectLoad]
    weeks: List[WeekLoad]
    history: List[HistoryWeek]
    pressure_points: List[PressurePoint]
    overdue: List[OverdueItem]
    estimate_accuracy: Optional[EstimateAccuracy]
    warnings: List[WorkloadWarning]
    suggestions: List[Suggestion]
