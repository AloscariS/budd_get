"""Ensure onboarding preserves existing accounts across schema upgrades."""

from alembic import command
from alembic.config import Config
from app.auth.models import User
from app.budgeting.defaults import initialize_account
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session


def test_onboarding_migration(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'migration.db'}")
    monkeypatch.setattr("app.core.database.engine", engine)
    config = Config("backend/alembic.ini")
    command.upgrade(config, "0001")
    with engine.begin() as db:
        db.execute(
            text(
                "INSERT INTO users (username, password_hash, theme) VALUES ('old', 'hash', 'light')"
            )
        )
    command.upgrade(config, "head")
    with Session(engine) as db, db.begin():
        existing = db.get(User, 1)
        assert existing.initialized is True
        assert initialize_account(db, existing.id) is None
        new = User(username="new", password_hash="hash")
        db.add(new)
        db.flush()
        assert new.initialized is False
        assert initialize_account(db, new.id) is not None
    engine.dispose()
