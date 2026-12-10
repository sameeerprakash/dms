"""Liveness + database connectivity check, used by the frontend status indicator."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import __version__
from app.core.config import get_settings
from app.db.session import get_db

router = APIRouter(tags=["health"])


class HealthOut(BaseModel):
    status: str
    app: str
    version: str
    environment: str
    database: str


@router.get("/health", response_model=HealthOut)
def health(db: Session = Depends(get_db)) -> HealthOut:
    settings = get_settings()
    try:
        db.execute(text("SELECT 1"))
        database = "ok"
    except SQLAlchemyError:
        database = "unavailable"
    return HealthOut(
        status="ok" if database == "ok" else "degraded",
        app=settings.app_name,
        version=__version__,
        environment=settings.app_env,
        database=database,
    )
