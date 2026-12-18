"""Index owner-scoped movement lists and date ranges."""

from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade():
    """Add the index shared by paginated lists and statistics."""
    op.create_index("ix_transactions_owner_date_id", "transactions", ["user_id", "date", "id"])


def downgrade():
    """Remove the movement order index."""
    op.drop_index("ix_transactions_owner_date_id", table_name="transactions")
