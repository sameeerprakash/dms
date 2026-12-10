"""Mounts every route module under /api/v1."""
from fastapi import APIRouter

from app.api.routes import dms, health, planner, profile, subjects, tasks, timetable

api_router = APIRouter()
for module in (health, profile, subjects, timetable, tasks, planner, dms):
    api_router.include_router(module.router)
