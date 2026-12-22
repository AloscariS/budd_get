"""Add an owner-scoped register of investment purchases."""

import sqlalchemy as sa
from alembic import op

revision = "0010"
down_revision = "0009"


def upgrade():
    """Create the purchase register."""
    op.create_table(
        "investment_purchases",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("date", sa.Date, nullable=False),
        sa.Column("amount_cents", sa.Integer, nullable=False),
        sa.Column("fee_cents", sa.Integer, nullable=False),
        sa.Column("unit_price_cents", sa.Integer, nullable=False),
        sa.CheckConstraint("amount_cents > 0 AND fee_cents >= 0 AND unit_price_cents > 0"),
    )
    op.create_index(
        "ix_investment_purchases_owner_date_id", "investment_purchases", ["user_id", "date", "id"]
    )


def downgrade():
    """Remove the purchase register."""
    op.drop_table("investment_purchases")
