from __future__ import annotations

from datetime import date, datetime, time
from typing import List, Optional

from pydantic import Field, StringConstraints, field_validator, model_validator
from typing_extensions import Annotated

from app.schemas.common import UtcDatetime, Color, InputModel, Name, OutputModel, PatchModel, ShortText, TimeZoneName

SemesterName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


# ---------- semester ----------

class SemesterIn(InputModel):
    name: SemesterName
    start_date: date
    end_date: date

    @model_validator(mode="after")
    def _dates(self):  # type: ignore[no-untyped-def]
        if self.end_date <= self.start_date:
            raise ValueError("The semester must end after it starts.")
        if (self.end_date - self.start_date).days > 366:
            raise ValueError("A semester can be at most a year long.")
        return self


class SemesterPatch(PatchModel):
    NON_NULLABLE = ("name", "start_date", "end_date")
    name: Optional[SemesterName] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None


class SemesterOut(OutputModel):
    id: int
    name: str
    start_date: date
    end_date: date
    is_current: bool


# ---------- availability ----------

class AvailabilityDayIn(InputModel):
    weekday: int = Field(ge=0, le=6, description="0 = Monday … 6 = Sunday")
    is_available: bool
    start_time: time
    end_time: time

    @model_validator(mode="after")
    def _window(self):  # type: ignore[no-untyped-def]
        if self.end_time <= self.start_time:
            raise ValueError("A study window must end after it starts.")
        return self


class AvailabilityIn(InputModel):
    days: List[AvailabilityDayIn] = Field(min_length=7, max_length=7)
    session_minutes: int = Field(ge=15, le=180)
    break_minutes: int = Field(ge=0, le=60)
    max_daily_hours: float = Field(gt=0, le=16)

    @model_validator(mode="after")
    def _consistent(self):  # type: ignore[no-untyped-def]
        if sorted(d.weekday for d in self.days) != list(range(7)):
            raise ValueError("Provide each weekday (0–6) exactly once.")
        available = [d for d in self.days if d.is_available]
        if not available:
            raise ValueError("Pick at least one day you can study.")
        for d in available:
            minutes = (d.end_time.hour * 60 + d.end_time.minute) - (d.start_time.hour * 60 + d.start_time.minute)
            if minutes < self.session_minutes:
                raise ValueError("Each study window must be at least one session long.")
        if self.max_daily_hours * 60 < 15:
            raise ValueError("Allow at least 15 minutes of study per day.")
        return self


class AvailabilityDayOut(OutputModel):
    weekday: int
    is_available: bool
    start_time: time
    end_time: time


class AvailabilityOut(OutputModel):
    days: List[AvailabilityDayOut]
    session_minutes: int
    break_minutes: int
    max_daily_hours: float
    weekly_capacity_hours: float


# ---------- profile ----------

class SubjectSeed(InputModel):
    name: Name
    color: Optional[Color] = None


class OnboardingIn(InputModel):
    name: Name
    college: Optional[ShortText] = None
    timezone: TimeZoneName
    week_starts_on: int = Field(1, ge=0, le=1)
    semester: SemesterIn
    subjects: List[SubjectSeed] = Field(default_factory=list, max_length=20)
    availability: AvailabilityIn

    @field_validator("college")
    @classmethod
    def _blank_college(cls, value: Optional[str]) -> Optional[str]:
        return value or None

    @model_validator(mode="after")
    def _unique_subjects(self):  # type: ignore[no-untyped-def]
        names = [s.name.casefold() for s in self.subjects]
        if len(names) != len(set(names)):
            raise ValueError("Subject names must be unique.")
        return self


class ProfilePatch(PatchModel):
    NON_NULLABLE = ("name", "timezone", "week_starts_on")
    name: Optional[Name] = None
    college: Optional[ShortText] = None
    timezone: Optional[TimeZoneName] = None
    week_starts_on: Optional[Annotated[int, Field(ge=0, le=1)]] = None


class ProfileOut(OutputModel):
    id: int
    name: str
    college: Optional[str]
    timezone: str
    week_starts_on: int
    onboarded_at: UtcDatetime
    semester: Optional[SemesterOut]
