"""Run Alembic migrations from code (used at server start-up and in tests)."""
from __future__ import annotations

from typing import Optional

from alembic import command
from alembic.config import Config

from app.core.config import BACKEND_DIR


def alembic_config(database_url: Optional[str] = None) -> Config:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    cfg.attributes["configure_logger"] = False
    if database_url:
        cfg.attributes["database_url"] = database_url
    return cfg


def upgrade_to_head(database_url: Optional[str] = None) -> None:
    command.upgrade(alembic_config(database_url), "head")
