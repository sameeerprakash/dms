from sqlalchemy import inspect

import app.models  # noqa: F401
from app.db.base import Base
from app.db.migrate import upgrade_to_head
from app.db.session import build_engine


def test_migrations_create_exactly_the_model_tables(tmp_path):
    url = f"sqlite:///{tmp_path / 'm.db'}"
    upgrade_to_head(url)
    engine = build_engine(url)
    tables = set(inspect(engine).get_table_names()) - {"alembic_version"}
    engine.dispose()
    assert tables == set(Base.metadata.tables)


def test_migrations_have_no_pending_model_changes(tmp_path):
    """Fails if a model changed without a migration (alembic check)."""
    from alembic import command
    from app.db.migrate import alembic_config

    url = f"sqlite:///{tmp_path / 'c.db'}"
    upgrade_to_head(url)
    command.check(alembic_config(url))
