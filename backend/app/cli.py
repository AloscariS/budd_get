"""Administrative commands: python -m app.cli create-user|reset-password|backup."""

import argparse
import getpass
import sqlite3
from pathlib import Path

from sqlalchemy import delete, select

from app.auth.models import LoginAttempt, LoginSession, User
from app.auth.service import digest, passwords
from app.core.database import SessionLocal, engine


def main():
    """Manage accounts interactively or create a coherent SQLite backup."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["create-user", "reset-password", "backup"])
    parser.add_argument("value", help="Username, or destination path for backup")
    args = parser.parse_args()
    if args.command == "backup":
        if engine.dialect.name != "sqlite":
            parser.error("Use your database provider's backup tool")
        destination = Path(args.value)
        if destination.exists():
            parser.error("Destination already exists")
        destination.parent.mkdir(parents=True, exist_ok=True)
        with (
            sqlite3.connect(engine.url.database) as source,
            sqlite3.connect(destination) as target,
        ):
            source.backup(target)
        print("Backup created:", destination)
        return
    if not 1 <= len(args.value) <= 80 or args.value != args.value.strip():
        parser.error("Username must contain 1–80 characters without surrounding spaces")
    with SessionLocal.begin() as db:
        user = db.scalar(select(User).where(User.username == args.value))
        if (args.command == "create-user") == bool(user):
            parser.error("Account already exists" if user else "Account not found")
        password = getpass.getpass("New password (at least 12 characters): ")
        if (
            len(password) < 12
            or len(password) > 1024
            or password != getpass.getpass("Confirm password: ")
        ):
            parser.error("Password too short/long or confirmation differs")
        if not user:
            user = User(username=args.value)
            db.add(user)
        else:
            db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
            db.execute(
                delete(LoginAttempt).where(
                    LoginAttempt.key == digest(user.username.lower())
                )
            )
        user.password_hash = passwords.hash(password)
    print("Account updated. You can now sign in.")


if __name__ == "__main__":
    main()
