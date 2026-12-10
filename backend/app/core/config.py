"""Application settings, read from environment variables and backend/.env."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import List

from typing_extensions import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "lockin."
    app_env: str = "development"
    api_prefix: str = "/api/v1"
    database_url: str = f"sqlite:///{BACKEND_DIR / 'lockin.db'}"
    # Run Alembic migrations on start-up (keeps a local install zero-setup).
    auto_migrate: bool = True
    # NoDecode: accept a plain comma-separated string in .env instead of JSON.
    cors_origins: Annotated[List[str], NoDecode] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_origins(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip().startswith("["):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator("database_url")
    @classmethod
    def anchor_sqlite_path(cls, value: str) -> str:
        # A relative SQLite path ("sqlite:///./lockin.db") is resolved against backend/,
        # so the same database file is used no matter which directory the server starts from.
        prefix = "sqlite:///"
        if value.startswith(prefix) and not value.startswith(prefix + "/") and ":memory:" not in value:
            relative = value[len(prefix):]
            return prefix + str((BACKEND_DIR / relative).resolve())
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
