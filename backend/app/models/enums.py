"""Enumerations stored as short strings (portable: no native DB enum types)."""
from enum import Enum


class TaskCategory(str, Enum):
    exam = "exam"
    assignment = "assignment"
    quiz = "quiz"
    lab_record = "lab_record"
    project = "project"
    personal_study = "personal_study"


class TaskStatus(str, Enum):
    pending = "pending"
    in_progress = "in_progress"
    completed = "completed"


class SessionStatus(str, Enum):
    planned = "planned"
    completed = "completed"
    skipped = "skipped"


class SessionSource(str, Enum):
    generated = "generated"
    manual = "manual"


def sql_in(enum_cls) -> str:
    """`'a', 'b', 'c'` for CHECK constraints."""
    return ", ".join(f"'{member.value}'" for member in enum_cls)
