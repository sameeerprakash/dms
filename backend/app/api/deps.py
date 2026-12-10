"""Shared request dependencies.

lockin. currently runs as a single local user. Everything is still scoped by user id, so adding
real authentication later means replacing `get_current_user` only.
"""
from __future__ import annotations

from datetime import datetime

from fastapi import Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import OnboardingRequired
from app.db.session import get_db
from app.db.types import utcnow
from app.models import User


def get_now() -> datetime:
    """The current instant. Overridden in tests to freeze time."""
    return utcnow()


def get_current_user(db: Session = Depends(get_db)) -> User:
    user = db.scalars(select(User).where(User.onboarded_at.is_not(None)).order_by(User.id)).first()
    if user is None:
        raise OnboardingRequired()
    return user
