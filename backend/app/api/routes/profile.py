"""Profile, onboarding, semesters, availability, demo data."""
from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_now
from app.db.session import get_db
from app.models import User
from app.schemas.common import InputModel, TimeZoneName
from app.schemas.profile import (
    AvailabilityIn,
    AvailabilityOut,
    OnboardingIn,
    ProfileOut,
    ProfilePatch,
    SemesterIn,
    SemesterOut,
    SemesterPatch,
)
from app.services import demo, profile

router = APIRouter(tags=["profile"])


@router.get("/me", response_model=ProfileOut)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> ProfileOut:
    return profile.profile_out(db, user)


@router.patch("/me", response_model=ProfileOut)
def update_me(patch: ProfilePatch, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> ProfileOut:
    return profile.profile_out(db, profile.update_profile(db, user, patch))


@router.post("/onboarding", response_model=ProfileOut, status_code=status.HTTP_201_CREATED)
def onboarding(data: OnboardingIn, db: Session = Depends(get_db), now: datetime = Depends(get_now)) -> ProfileOut:
    return profile.profile_out(db, profile.onboard(db, data, now))


@router.get("/semesters", response_model=List[SemesterOut])
def semesters(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return profile.list_semesters(db, user)


@router.post("/semesters", response_model=SemesterOut, status_code=status.HTTP_201_CREATED)
def create_semester(data: SemesterIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return profile.create_semester(db, user, data)


@router.patch("/semesters/{semester_id}", response_model=SemesterOut)
def update_semester(semester_id: int, patch: SemesterPatch, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return profile.update_semester(db, user, semester_id, patch)


@router.get("/availability", response_model=AvailabilityOut)
def availability(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> AvailabilityOut:
    return profile.get_availability(db, user)


@router.put("/availability", response_model=AvailabilityOut)
def set_availability(data: AvailabilityIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> AvailabilityOut:
    return profile.set_availability(db, user, data)


class DemoSeedIn(InputModel):
    timezone: Optional[TimeZoneName] = None


class DemoResetIn(InputModel):
    # Destructive: the client must send this literal to prove it asked the student.
    confirm: str


class OkOut(BaseModel):
    ok: bool = True


@router.post("/demo/seed", response_model=ProfileOut, status_code=status.HTTP_201_CREATED)
def seed_demo(data: DemoSeedIn, db: Session = Depends(get_db), now: datetime = Depends(get_now)) -> ProfileOut:
    return profile.profile_out(db, demo.seed(db, now, data.timezone))


@router.post("/demo/reset", response_model=OkOut)
def reset_all(data: DemoResetIn, db: Session = Depends(get_db)) -> OkOut:
    from app.core.errors import InvalidInput

    if data.confirm != "DELETE EVERYTHING":
        raise InvalidInput("Confirmation text doesn't match.", code="confirmation_required")
    demo.reset(db)
    return OkOut()
