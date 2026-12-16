"""Verify password reset revokes sessions and SQLite backups restore data."""

import sqlite3

from app import cli
from app.auth.models import LoginSession, User
from app.auth.service import passwords
from app.core.database import Base
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker


def test_admin_reset_backup_and_restore(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'source.db'}")
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine)
    monkeypatch.setattr(cli, "engine", engine)
    monkeypatch.setattr(cli, "SessionLocal", factory)
    monkeypatch.setattr(cli.getpass, "getpass", lambda _: "first-password")
    monkeypatch.setattr("sys.argv", ["cli", "create-user", "alice"])
    cli.main()
    with factory.begin() as db:
        user = db.scalar(select(User))
        assert passwords.verify("first-password", user.password_hash)
        assert "first-password" not in user.password_hash
        db.add(
            LoginSession(
                token_hash="test-session",
                user_id=user.id,
                csrf_token="test-csrf",
                expires_at=9999999999,
            )
        )
    monkeypatch.setattr(cli.getpass, "getpass", lambda _: "second-password")
    monkeypatch.setattr("sys.argv", ["cli", "reset-password", "alice"])
    cli.main()
    with factory() as db:
        assert db.scalar(select(LoginSession)) is None
        assert passwords.verify("second-password", db.scalar(select(User)).password_hash)
    backup = tmp_path / "backup.db"
    monkeypatch.setattr("sys.argv", ["cli", "backup", str(backup)])
    cli.main()
    with sqlite3.connect(backup) as source, sqlite3.connect(tmp_path / "restored.db") as restored:
        source.backup(restored)
        assert restored.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert restored.execute("SELECT username FROM users").fetchone()[0] == "alice"
    engine.dispose()
