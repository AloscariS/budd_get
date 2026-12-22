"""Store each owner's instruments and dated activity."""

import sqlalchemy as sa
from alembic import op

revision = "0008"
down_revision = "0007"


def upgrade():
    """Add the investment ledger."""
    op.create_table(
        "investment_positions",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("category", sa.String, nullable=False),
        sa.Column("isin", sa.String, nullable=False),
        sa.Column("entries", sa.JSON, nullable=False),
        sa.Column("revision", sa.Integer, nullable=False),
        sa.UniqueConstraint("user_id", "name"),
    )


def downgrade():
    """Remove investment positions."""
    op.drop_table("investment_positions")
