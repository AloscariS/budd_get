"""Verify data preservation and rollback across SQLite schema upgrades."""

from datetime import date

import pytest
from alembic import command
from alembic.config import Config
from app.auth.models import User
from app.budgeting.defaults import initialize_account
from app.budgeting.queries import report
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


def test_migrate_direct_children_standalone_and_group_budgets(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    monkeypatch.setattr("app.core.database.engine", engine)
    config = Config("backend/alembic.ini")
    with engine.begin() as db:
        db.execute(text("PRAGMA foreign_keys=ON"))
    command.upgrade(config, "0004")
    with engine.begin() as db:
        db.execute(
            text("INSERT INTO users VALUES (1,'a','hash','light',1),(2,'b','hash','dark',1)")
        )
        db.execute(
            text("""INSERT INTO categories VALUES
           (1,1,'🏠 Casa','expense',NULL,0,0),
           (2,1,'Affitto','expense',1,1,0),
           (3,1,'💼Stipendio','income',NULL,1,0),
           (4,1,'Unknown','expense',NULL,0,1),
           (5,1,'Casa','expense',NULL,2,0),
           (6,1,'Affitto','expense',5,0,0),
           (7,2,'Casa','income',NULL,2,0),
           (8,2,'Affitto','income',7,0,0),
           (9,1,'Affitto','expense',1,2,0)
        """)
        )
        db.execute(
            text("""INSERT INTO transactions VALUES
           (1,1,1,'direct',100,'2026-01-01',1),
           (2,1,2,'child',200,'2026-01-12',0),
           (3,1,3,'single',500,'2026-01-10',0),
           (4,1,4,'unknown',10,'2026-01-05',0),
           (5,2,8,'other',50,'2026-01-10',0)
        """)
        )
        db.execute(
            text("""INSERT INTO budgets (id,user_id,category_id,amount_cents,start,"end",name)
           VALUES (1,1,1,0,'2026-01-01','2026-01-31','All'),
                  (2,1,2,40,'2026-01-01','2026-01-31',NULL),
                  (3,1,3,200,'2026-01-01','2026-01-31',NULL)
        """)
        )
    command.upgrade(config, "head")

    with Session(engine) as db:
        assert not db.execute(text("PRAGMA foreign_key_check")).first()
        assert db.execute(
            text("SELECT id,category_id,recurring FROM transactions ORDER BY id")
        ).all() == [(1, 1, 1), (2, 2, 0), (3, 3, 0), (4, 4, 0), (5, 8, 0)]
        assert db.execute(text("SELECT name,original_name FROM groups WHERE id=1")).one() == (
            "Casa",
            "🏠 Casa",
        )
        assert db.scalar(text("SELECT name FROM groups WHERE id=5")) == "Casa (2)"
        assert db.scalar(text("SELECT name FROM categories WHERE id=9")) == "Affitto (2)"
        assert db.scalar(text("SELECT name FROM categories WHERE id=3")) == "💼Stipendio"
        data = report(db, 1, date(2026, 1, 1), date(2026, 1, 31))
        assert data["balance"] == 190
        assert [(b["group_id"], b["category_id"], b["actual_cents"]) for b in data["budgets"]] == [
            (1, None, 300),
            (None, 2, 200),
            (None, 3, 500),
        ]
    engine.dispose()


def test_invalid_legacy_kind_rolls_back(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'broken.db'}")
    monkeypatch.setattr("app.core.database.engine", engine)
    config = Config("backend/alembic.ini")
    command.upgrade(config, "0004")
    with engine.begin() as db:
        db.execute(text("INSERT INTO users VALUES (1,'a','hash','light',1)"))
        db.execute(
            text("""INSERT INTO categories VALUES
           (1,1,'Casa','expense',NULL,0,0),
           (2,1,'Affitto','income',1,1,0)""")
        )
        db.execute(text("INSERT INTO transactions VALUES (1,1,2,'Rent',100,'2026-01-01',0)"))
    with pytest.raises(ValueError, match="Inconsistent hierarchy"):
        command.upgrade(config, "head")
    with engine.connect() as db:
        assert db.scalar(text("SELECT version_num FROM alembic_version")) == "0004"
        assert db.scalar(text("SELECT kind FROM categories WHERE id=2")) == "income"
        assert db.scalar(text("SELECT amount_cents FROM transactions")) == 100
    engine.dispose()
