"""Alembic environment shared by local and container startup."""

from alembic import context
from app import investment_purchase  # noqa: F401
from app.auth import models as auth_models  # noqa: F401
from app.budgeting import models as budgeting_models  # noqa: F401
from app.core.database import Base, engine

with engine.connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata, render_as_batch=True)
    with context.begin_transaction():
        context.run_migrations()
