"""Financial records with owner-scoped references and integer EUR cents."""

from datetime import date as Date
from unicodedata import normalize

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    UniqueConstraint,
    false,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, validates

from app.core.database import Base


class NamedRecord:
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    name_key: Mapped[str]
    original_name: Mapped[str | None] = mapped_column(String(80))
    position: Mapped[int] = mapped_column(default=0)

    @validates("name")
    def _normalize(self, key, value):
        self.name_key = normalize("NFC", value).casefold()
        return value


class Group(NamedRecord, Base):
    __tablename__ = "groups"
    __table_args__ = (
        UniqueConstraint("user_id", "id"),
        UniqueConstraint("user_id", "name_key"),
        CheckConstraint("kind IN ('income','expense')"),
        {"sqlite_autoincrement": True},
    )
    kind: Mapped[str] = mapped_column(String(10))
    color: Mapped[str | None] = mapped_column(String(7))
    system: Mapped[bool] = mapped_column(default=False)


class Category(NamedRecord, Base):
    __tablename__ = "categories"
    __table_args__ = (
        ForeignKeyConstraint(["user_id", "group_id"], ["groups.user_id", "groups.id"]),
        UniqueConstraint("user_id", "id"),
        UniqueConstraint("group_id", "name_key"),
        CheckConstraint(
            "(group_id IS NULL) <> (kind IS NULL) AND (kind IS NULL OR kind IN ('income','expense'))",
            name="category_kind_source",
        ),
        Index(
            "uq_ungrouped_name",
            "user_id",
            "name_key",
            unique=True,
            sqlite_where=text("group_id IS NULL"),
        ),
        {"sqlite_autoincrement": True},
    )
    group_id: Mapped[int | None] = mapped_column(index=True)
    kind: Mapped[str | None] = mapped_column(String(10))


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (
        Index("ix_transactions_owner_date_id", "user_id", "date", "id"),
        CheckConstraint("amount_cents > 0"),
        ForeignKeyConstraint(["user_id", "category_id"], ["categories.user_id", "categories.id"]),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    category_id: Mapped[int] = mapped_column(index=True)
    description: Mapped[str] = mapped_column(String(200))
    amount_cents: Mapped[int]
    date: Mapped[Date] = mapped_column(index=True)
    recurring: Mapped[bool] = mapped_column(default=False, server_default=false())


class Budget(Base):
    __tablename__ = "budgets"
    __table_args__ = (
        ForeignKeyConstraint(["user_id", "category_id"], ["categories.user_id", "categories.id"]),
        ForeignKeyConstraint(["user_id", "group_id"], ["groups.user_id", "groups.id"]),
        UniqueConstraint("user_id", "category_id", "start", "end"),
        UniqueConstraint("user_id", "group_id", "start", "end"),
        CheckConstraint("(category_id IS NULL) <> (group_id IS NULL)"),
        CheckConstraint("start <= end"),
        CheckConstraint("amount_cents >= 0"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    category_id: Mapped[int | None]
    group_id: Mapped[int | None]
    start: Mapped[Date]
    end: Mapped[Date]
    name: Mapped[str | None] = mapped_column(String(80))
    amount_cents: Mapped[int]
