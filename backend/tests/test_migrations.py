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
        db.execute(text("INSERT INTO categories VALUES (1, 1, 'Home', 'expense', NULL, 0, 0)"))
        db.execute(text("INSERT INTO monthly_budgets VALUES (42, 1, 1, '2024-02', 0)"))
    command.upgrade(config, "head")
    with engine.connect() as db:
        assert db.execute(
            text('SELECT id, start, "end", amount_cents, name FROM budgets')
        ).one() == (42, "2024-02-01", "2024-02-29", 0, None)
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
