from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, ClassVar, Dict, Tuple

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints, model_validator
from typing_extensions import Annotated

# Trimmed strings with length limits; whitespace-only input fails min_length.
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
Code = Annotated[str, StringConstraints(strip_whitespace=True, max_length=20)]
Color = Annotated[int, Field(ge=1, le=8)]


def _check_timezone(value: str) -> str:
    from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

    try:
        ZoneInfo(value)
    except (ZoneInfoNotFoundError, ValueError):
        raise ValueError(f"unknown time zone '{value}'") from None
    return value


def _to_utc(value: datetime) -> datetime:
    return value.astimezone(timezone.utc) if value.tzinfo else value.replace(tzinfo=timezone.utc)


# Every datetime the API returns is normalised to UTC; clients convert to local time for display.
UtcDatetime = Annotated[datetime, AfterValidator(_to_utc)]

TimeZoneName = Annotated[str, StringConstraints(min_length=1, max_length=64), AfterValidator(_check_timezone)]


class InputModel(BaseModel):
    """Base for request bodies: unknown fields are rejected, not silently ignored."""

    model_config = ConfigDict(extra="forbid")


class PatchModel(InputModel):
    """Partial update. Fields listed in NON_NULLABLE may be omitted but not set to null."""

    NON_NULLABLE: ClassVar[Tuple[str, ...]] = ()

    @model_validator(mode="after")
    def _no_nulls(self):  # type: ignore[no-untyped-def]
        for name in self.NON_NULLABLE:
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null")
        return self

    def changes(self) -> Dict[str, Any]:
        return {name: getattr(self, name) for name in self.model_fields_set}


class OutputModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)
