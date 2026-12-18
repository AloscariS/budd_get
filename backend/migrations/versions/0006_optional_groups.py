"""Allow standalone categories, preserving the kind of existing groups."""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def _rebuild(*, standalone):
    db = op.get_bind()
    # SQLite cannot rebuild a referenced table while its children have rows.
    # Keep FK enforcement on, and stage the dependents in the same transaction.
    db.execute(sa.text("UPDATE categories SET position = position WHERE 0"))
    sequence = db.scalar(sa.text("SELECT seq FROM sqlite_sequence WHERE name='categories'"))
    for table in ("transactions", "budgets"):
        db.execute(sa.text(f"CREATE TEMP TABLE saved_{table} AS SELECT * FROM {table}"))
        db.execute(sa.text(f"DELETE FROM {table}"))
    with op.batch_alter_table(
        "categories", recreate="always", table_kwargs={"sqlite_autoincrement": True}
    ) as batch:
        batch.alter_column("group_id", existing_type=sa.Integer(), nullable=standalone)
        if standalone:
            batch.add_column(sa.Column("kind", sa.String(10)))
            batch.create_check_constraint(
                "category_kind_source",
                "(group_id IS NULL) <> (kind IS NULL) AND (kind IS NULL OR kind IN ('income','expense'))",
            )
            batch.create_index(
                "uq_ungrouped_name",
                ["user_id", "name_key"],
                unique=True,
                sqlite_where=sa.text("group_id IS NULL"),
            )
        else:
            batch.drop_index("uq_ungrouped_name")
            batch.drop_constraint("category_kind_source", type_="check")
            batch.drop_column("kind")
    if sequence is not None:
        db.execute(
            sa.text("UPDATE sqlite_sequence SET seq=:seq WHERE name='categories'"),
            {"seq": sequence},
        )
    for table in ("transactions", "budgets"):
        db.execute(sa.text(f"INSERT INTO {table} SELECT * FROM saved_{table}"))
        db.execute(sa.text(f"DROP TABLE saved_{table}"))
    if db.execute(sa.text("PRAGMA foreign_key_check")).first():
        raise ValueError("Invalid references after rebuilding categories")


def upgrade():
    """Keep all current categories grouped until explicitly detached."""
    _rebuild(standalone=True)


def downgrade():
    """Return to mandatory groups only when no standalone categories remain."""
    if op.get_bind().scalar(sa.text("SELECT 1 FROM categories WHERE group_id IS NULL LIMIT 1")):
        raise ValueError("Assign all categories to groups before downgrading.")
    _rebuild(standalone=False)
