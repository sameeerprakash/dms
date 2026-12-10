"""Shared fixtures: every test gets an isolated in-memory database and a frozen clock."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Iterator
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401  (register tables)
from app.api.deps import get_now
from app.db.base import Base
from app.db.session import build_engine, get_db
from app.main import create_app

TZ = "Asia/Kolkata"
# Wednesday 9 December 2026, 14:00 in Kolkata.
NOW = datetime(2026, 12, 9, 14, 0, tzinfo=ZoneInfo(TZ)).astimezone(timezone.utc)


def local_iso(day: int, hour: int, minute: int = 0, month: int = 12, year: int = 2026) -> str:
    return datetime(year, month, day, hour, minute, tzinfo=ZoneInfo(TZ)).isoformat()


@pytest.fixture
def db_session():
    # build_engine turns on SQLite foreign keys, so ON DELETE CASCADE / SET NULL are exercised.
    engine = build_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


@pytest.fixture
def clock():
    """Mutable frozen time: tests can move `clock['now']`."""
    return {"now": NOW}


@pytest.fixture
def client(db_session, clock) -> Iterator[TestClient]:
    app = create_app(run_migrations=False)
    app.dependency_overrides[get_db] = lambda: db_session
    app.dependency_overrides[get_now] = lambda: clock["now"]
    with TestClient(app) as test_client:
        yield test_client


def availability_payload(days=(0, 1, 2, 3, 4), start="18:00", end="21:00", session=50, pause=10, cap=4):
    return {
        "days": [
            {"weekday": w, "is_available": w in days, "start_time": start, "end_time": end}
            for w in range(7)
        ],
        "session_minutes": session,
        "break_minutes": pause,
        "max_daily_hours": cap,
    }


def onboarding_payload(**overrides):
    payload = {
        "name": "Priya Nair",
        "college": "Example University",
        "timezone": TZ,
        "semester": {"name": "Semester 4", "start_date": "2026-08-01", "end_date": "2026-12-20"},
        "subjects": [{"name": "Database Systems"}, {"name": "Discrete Mathematics"}],
        "availability": availability_payload(),
    }
    payload.update(overrides)
    return payload


@pytest.fixture
def onboarded(client):
    response = client.post("/api/v1/onboarding", json=onboarding_payload())
    assert response.status_code == 201, response.text
    return response.json()


@pytest.fixture
def subjects(client, onboarded):
    return {s["name"]: s for s in client.get("/api/v1/subjects").json()}


@pytest.fixture
def make_task(client, onboarded):
    def _make(title="Task", **fields):
        body = {"title": title, "category": "assignment", "deadline": local_iso(12, 23, 59), "estimated_hours": 2}
        body.update(fields)
        response = client.post("/api/v1/tasks", json=body)
        assert response.status_code == 201, response.text
        return response.json()

    return _make
