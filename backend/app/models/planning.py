from __future__ import annotations

from datetime import datetime, time
from typing import Any, Optional

from sqlalchemy import JSON, Boolean, CheckConstraint, Float, ForeignKey, Integer, String, Text, Time, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.db.types import UTCDateTime, utcnow
from app.models.enums import SessionSource, SessionStatus, sql_in


class AvailabilitySettings(Base):
    __tablename__ = "availability_settings"
    __table_args__ = (
        CheckConstraint("session_minutes BETWEEN 15 AND 180", name="session_range"),
        CheckConstraint("break_minutes BETWEEN 0 AND 60", name="break_range"),
        CheckConstraint("max_daily_hours > 0 AND max_daily_hours <= 16", name="daily_range"),
    )

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    session_minutes: Mapped[int] = mapped_column(Integer, default=50)
    break_minutes: Mapped[int] = mapped_column(Integer, default=10)
    max_daily_hours: Mapped[float] = mapped_column(Float, default=4)


class AvailabilityDay(Base):
    """Study window for one weekday. weekday: 0 = Monday … 6 = Sunday (Python's convention)."""

    __tablename__ = "availability_days"
    __table_args__ = (
        UniqueConstraint("user_id", "weekday"),
        CheckConstraint("weekday BETWEEN 0 AND 6", name="weekday_range"),
        CheckConstraint("end_time > start_time", name="window_ordered"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    weekday: Mapped[int] = mapped_column(Integer)
    is_available: Mapped[bool] = mapped_column(Boolean, default=True)
    start_time: Mapped[time] = mapped_column(Time)
    end_time: Mapped[time] = mapped_column(Time)


class ScheduleRun(Base):
    """One invocation of the scheduling engine and what it reported."""

    __tablename__ = "schedule_runs"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    applied: Mapped[bool] = mapped_column(Boolean, default=False)
    params: Mapped[Any] = mapped_column(JSON, default=dict)
    unscheduled: Mapped[Any] = mapped_column(JSON, default=list)
    conflicts: Mapped[Any] = mapped_column(JSON, default=list)


class StudySession(Base):
    __tablename__ = "study_sessions"
    __table_args__ = (
        CheckConstraint("ends_at > starts_at", name="ordered"),
        CheckConstraint(f"status IN ({sql_in(SessionStatus)})", name="status"),
        CheckConstraint(f"source IN ({sql_in(SessionSource)})", name="source"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    task_id: Mapped[int] = mapped_column(ForeignKey("tasks.id", ondelete="CASCADE"), index=True)
    schedule_run_id: Mapped[Optional[int]] = mapped_column(ForeignKey("schedule_runs.id", ondelete="SET NULL"))
    starts_at: Mapped[datetime] = mapped_column(UTCDateTime, index=True)
    ends_at: Mapped[datetime] = mapped_column(UTCDateTime)
    status: Mapped[str] = mapped_column(String(20), default=SessionStatus.planned.value)
    source: Mapped[str] = mapped_column(String(20), default=SessionSource.generated.value)
    # Locked sessions (moved or created by the student, or completed) survive regeneration.
    is_locked: Mapped[bool] = mapped_column(Boolean, default=False)
    explanation: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)
