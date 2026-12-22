"""Store the optional recurring schedule alongside the instrument."""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"


def upgrade():
    """Add optional plans for existing and new positions."""
    op.add_column("investment_positions", sa.Column("plan", sa.JSON, nullable=True))


def downgrade():
    """Remove recurring schedules."""
    op.drop_column("investment_positions", "plan")
