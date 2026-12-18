"""Serve an isolated disposable database for browser acceptance tests."""

import os
import subprocess
import sys
from tempfile import TemporaryDirectory


def main():
    """Apply real migrations, seed only a synthetic account, then serve."""
    with TemporaryDirectory(prefix="budd-get-e2e-") as directory:
        os.environ["DATABASE_URL"] = f"sqlite:///{directory}/test.db"
        os.environ["APP_ORIGIN"] = "http://localhost:3001"
        os.environ["COOKIE_SECURE"] = "false"
        subprocess.run(
            [sys.executable, "-m", "alembic", "-c", "backend/alembic.ini", "upgrade", "head"],
            check=True,
        )
        import uvicorn
        from app.auth.models import User
        from app.auth.service import passwords
        from app.core.database import SessionLocal, engine
        from app.main import app

        with SessionLocal.begin() as db:
            db.add_all(
                User(
                    username=username,
                    password_hash=passwords.hash("synthetic-test-password"),
                    initialized=True,
                )
                for username in (
                    "browser-test",
                    "period-test",
                    "export-test",
                    "pagination-test",
                    "overview-test",
                )
            )
        try:
            uvicorn.run(app, host="127.0.0.1", port=8001)
        finally:
            engine.dispose()


if __name__ == "__main__":
    main()
