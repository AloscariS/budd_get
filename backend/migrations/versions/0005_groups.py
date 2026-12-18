"""Separate groups from assignable categories without changing transaction IDs."""

from collections import defaultdict
from typing import Annotated
from unicodedata import normalize

import sqlalchemy as sa
from alembic import op
from pydantic import Field, TypeAdapter, ValidationError

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

_group_char = TypeAdapter(
    Annotated[
        str,
        Field(
            pattern=r"^[^/\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20e3\uFE0F\u200d]+$"
        ),
    ]
)


def _group_name(name):
    result = []
    for char in name:
        try:
            result.append(_group_char.validate_python(char))
        except ValidationError:
            result.append(" ")
    return "".join(result).strip() or "Gruppo"


def _unique(name, used):
    candidate = name
    number = 1
    while normalize("NFC", candidate).casefold() in used:
        number += 1
        suffix = f" ({number})"
        candidate = name[: 80 - len(suffix)] + suffix
    key = normalize("NFC", candidate).casefold()
    used.add(key)
    return dict(name=candidate, name_key=key)


def _named_columns():
    return (
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("name_key", sa.String, nullable=False),
        sa.Column("original_name", sa.String(80)),
        sa.Column("position", sa.Integer, nullable=False),
        sa.UniqueConstraint("user_id", "id"),
    )


def _create_tables():
    groups = op.create_table(
        "groups",
        *_named_columns(),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("color", sa.String(7)),
        sa.Column("system", sa.Boolean, nullable=False),
        sa.UniqueConstraint("user_id", "name_key"),
        sa.CheckConstraint("kind IN ('income','expense')"),
        sqlite_autoincrement=True,
    )
    categories = op.create_table(
        "categories",
        *_named_columns(),
        sa.Column("group_id", sa.Integer, nullable=False, index=True),
        sa.ForeignKeyConstraint(["user_id", "group_id"], ["groups.user_id", "groups.id"]),
        sa.UniqueConstraint("group_id", "name_key"),
        sqlite_autoincrement=True,
    )
    op.create_table(
        "transactions",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("category_id", sa.Integer, nullable=False, index=True),
        sa.Column("description", sa.String(200), nullable=False),
        sa.Column("amount_cents", sa.Integer, nullable=False),
        sa.Column("date", sa.Date, nullable=False, index=True),
        sa.Column("recurring", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.ForeignKeyConstraint(
            ["user_id", "category_id"], ["categories.user_id", "categories.id"]
        ),
        sa.CheckConstraint("amount_cents > 0"),
    )
    op.create_table(
        "budgets",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("category_id", sa.Integer),
        sa.Column("group_id", sa.Integer),
        sa.Column("start", sa.Date, nullable=False),
        sa.Column("end", sa.Date, nullable=False),
        sa.Column("name", sa.String(80)),
        sa.Column("amount_cents", sa.Integer, nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id", "category_id"], ["categories.user_id", "categories.id"]
        ),
        sa.ForeignKeyConstraint(["user_id", "group_id"], ["groups.user_id", "groups.id"]),
        sa.UniqueConstraint("user_id", "category_id", "start", "end"),
        sa.UniqueConstraint("user_id", "group_id", "start", "end"),
        sa.CheckConstraint("(category_id IS NULL) <> (group_id IS NULL)"),
        sa.CheckConstraint("start <= end"),
        sa.CheckConstraint("amount_cents >= 0"),
    )
    return groups, categories


def _copy_categories(db, groups, categories):
    rows = (
        db.execute(sa.text("SELECT * FROM old_categories ORDER BY position, id")).mappings().all()
    )
    by_id = {row.id: row for row in rows}
    parents = set()
    for row in rows:
        if row.parent_id is None:
            continue
        parent = by_id.get(row.parent_id)
        if (
            parent is None
            or parent.parent_id is not None
            or parent.user_id != row.user_id
            or parent.kind != row.kind
            or parent.system
            or row.system
        ):
            raise ValueError(f"Inconsistent hierarchy for category {row.id}")
        parents.add(parent.id)
    direct = set(db.scalars(sa.text("SELECT DISTINCT category_id FROM old_transactions")))
    group_names, category_names = defaultdict(set), defaultdict(set)
    for row in rows:
        if row.id not in parents:
            continue
        name = _unique(_group_name(row.name), group_names[row.user_id])
        db.execute(
            groups.insert().values(
                **name,
                id=row.id,
                user_id=row.user_id,
                kind=row.kind,
                system=False,
                position=row.position,
                original_name=row.name if row.name != name["name"] else None,
            )
        )

    # Standalone categories keep their IDs and targets. Never merge unrelated names.
    containers = {}
    for row in rows:
        if row.id in parents and row.id not in direct:
            continue
        group_id = row.parent_id
        if row.id in parents:
            group_id = row.id
        if group_id is None:
            key = row.user_id, row.kind, row.system
            if key not in containers:
                label = "entrate" if row.kind == "income" else "uscite"
                title = ("Non classificate · " if row.system else "Altre ") + label
                result = db.execute(
                    groups.insert().values(
                        **_unique(title, group_names[row.user_id]),
                        user_id=row.user_id,
                        kind=row.kind,
                        system=row.system,
                        position=row.position,
                    )
                )
                containers[key] = result.inserted_primary_key[0]
            group_id = containers[key]
        name = _unique("Senza categoria" if row.system else row.name, category_names[group_id])
        db.execute(
            categories.insert().values(
                **name,
                id=row.id,
                user_id=row.user_id,
                position=row.position,
                group_id=group_id,
                original_name=row.name if row.name != name["name"] else None,
            )
        )


def upgrade():
    """Copy the SQLite schema in dependency order with foreign keys enabled."""
    db = op.get_bind()
    # Start a real SQLite write transaction before renaming any tables.
    db.execute(sa.text("UPDATE categories SET position = position WHERE 0"))
    for table in ("transactions", "budgets", "categories"):
        for index in sa.inspect(db).get_indexes(table):
            op.drop_index(index["name"], table_name=table)
        op.rename_table(table, "old_" + table)
    _copy_categories(db, *_create_tables())
    db.execute(
        sa.text("""
        INSERT INTO transactions (id,user_id,category_id,description,amount_cents,date,recurring)
        SELECT id,user_id,category_id,description,amount_cents,date,recurring FROM old_transactions
    """)
    )
    db.execute(
        sa.text("""
        INSERT INTO budgets (id,user_id,category_id,group_id,start,"end",name,amount_cents)
        SELECT b.id,b.user_id,
               CASE WHEN p.id IS NULL THEN b.category_id END, p.id,
               b.start,b."end",b.name,b.amount_cents
        FROM old_budgets b
        LEFT JOIN (SELECT DISTINCT user_id,parent_id AS id FROM old_categories) p
          ON p.user_id = b.user_id AND p.id = b.category_id
    """)
    )
    if db.dialect.name == "sqlite" and db.execute(sa.text("PRAGMA foreign_key_check")).first():
        raise ValueError("Invalid owner or missing reference in category data")
    for table in ("old_transactions", "old_budgets", "old_categories"):
        op.drop_table(table)


def downgrade():
    """Avoid discarding group colors, ownership or independent budget targets."""
    raise RuntimeError("Restore the pre-0005 backup to return to the previous model.")
