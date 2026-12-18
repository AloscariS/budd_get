"""Store each budget as an inclusive period, preserving monthly targets."""

from calendar import monthrange
from datetime import date

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def _create_table(name, *period):
    return op.create_table(
        name,
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("category_id", sa.Integer, sa.ForeignKey("categories.id"), nullable=False),
        sa.Column("amount_cents", sa.Integer, nullable=False),
        sa.CheckConstraint("amount_cents >= 0"),
        *period,
    )


def _month_end(start):
    return start.replace(day=monthrange(start.year, start.month)[1])


def upgrade():
    """Convert each existing month to its actual first and last day."""
    budgets = _create_table(
        "budgets",
        sa.Column("start", sa.Date, nullable=False),
        sa.Column("end", sa.Date, nullable=False),
        sa.Column("name", sa.String(80)),
        sa.CheckConstraint("start <= end"),
        sa.UniqueConstraint("user_id", "category_id", "start", "end"),
    )
    db = op.get_bind()
    for row in db.execute(sa.text("SELECT * FROM monthly_budgets")).mappings():
        values = dict(row)
        start = date.fromisoformat(values.pop("month") + "-01")
        db.execute(budgets.insert().values(**values, start=start, end=_month_end(start)))
    op.drop_table("monthly_budgets")


def downgrade():
    """Refuse a downgrade that would discard names or custom periods."""
    db = op.get_bind()
    budgets = sa.Table("budgets", sa.MetaData(), autoload_with=db)
    rows = []
    for row in db.execute(sa.select(budgets)).mappings():
        values = dict(row)
        start = values.pop("start")
        if values.pop("name") or start.day != 1 or values.pop("end") != _month_end(start):
            raise ValueError("Remove budget names and non-monthly periods before downgrading")
        rows.append(dict(values, month=start.isoformat()[:7]))
    monthly = _create_table(
        "monthly_budgets",
        sa.Column("month", sa.String(7), nullable=False),
        sa.UniqueConstraint("user_id", "category_id", "month"),
    )
    if rows:
        db.execute(monthly.insert(), rows)
    op.drop_table("budgets")
