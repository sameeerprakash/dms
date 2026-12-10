"""Importing this package registers every table on Base.metadata (needed by Alembic and tests)."""
from app.models.academic import ClassSlot, Semester, Subject, Topic
from app.models.planning import AvailabilityDay, AvailabilitySettings, ScheduleRun, StudySession
from app.models.task import StudyLog, Task, TaskDependency
from app.models.user import User, UserPreferences

__all__ = [
    "AvailabilityDay",
    "ClassSlot",
    "AvailabilitySettings",
    "ScheduleRun",
    "Semester",
    "StudyLog",
    "StudySession",
    "Subject",
    "Task",
    "TaskDependency",
    "Topic",
    "User",
    "UserPreferences",
]
