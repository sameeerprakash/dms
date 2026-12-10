"""FastAPI application factory."""
from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.api.router import api_router
from app.core.config import get_settings
from app.core.errors import register_error_handlers


def create_app(run_migrations: Optional[bool] = None) -> FastAPI:
    settings = get_settings()
    migrate = settings.auto_migrate if run_migrations is None else run_migrations

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if migrate:
            # Bring the database schema up to date before serving requests.
            from app.db.migrate import upgrade_to_head

            upgrade_to_head()
        yield

    app = FastAPI(title="lockin. API", description="Less scrolling. More becoming.", version=__version__, lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    register_error_handlers(app)
    app.include_router(api_router, prefix=settings.api_prefix)
    return app


app = create_app()
