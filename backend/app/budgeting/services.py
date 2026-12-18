"""Owner-scoped financial rules, executed in the request transaction."""

from fastapi import HTTPException
from sqlalchemy import select

from app.budgeting.catalog import Catalog
from app.budgeting.models import Budget, Transaction
from app.budgeting.queries import budget_comparisons


class TransactionService:
    def __init__(self, db, user_id):
        self.db, self.user_id = db, user_id

    def get(self, transaction_id):
        """Return an owned movement or raise 404."""
        movement = self.db.scalar(
            select(Transaction).where(
                Transaction.user_id == self.user_id, Transaction.id == transaction_id
            )
        )
        if not movement or movement.user_id != self.user_id:
            raise HTTPException(404, "Movimento non trovato")
        return movement

    def save(self, data, transaction_id=None):
        """Save a movement and check its category and group targets."""
        movement = (
            self.get(transaction_id)
            if transaction_id is not None
            else Transaction(user_id=self.user_id)
        )
        category, _ = Catalog(self.db, self.user_id).category(
            data.category_id, allow_system=movement.category_id == data.category_id
        )
        if not data.description.strip():
            raise HTTPException(422, "Inserisci una descrizione")
        for key, value in data.model_dump(exclude_unset=True).items():
            setattr(movement, key, value.strip() if key == "description" else value)
        self.db.add(movement)
        self.db.flush()
        comparisons = budget_comparisons(
            self.db, self.user_id, data.date, data.date, category.id, category.group_id
        )
        return movement, [row for row in comparisons if row["difference_cents"] < 0]


class BudgetService:
    def __init__(self, db, user_id):
        self.db, self.user_id = db, user_id

    def save(self, data):
        """Upsert an explicit period target, including zero."""
        catalog = Catalog(self.db, self.user_id)
        if data.category_id is not None:
            catalog.category(data.category_id)
        else:
            catalog.group(data.group_id)
        budget = self.db.scalar(
            select(Budget).where(
                Budget.user_id == self.user_id,
                Budget.category_id == data.category_id,
                Budget.group_id == data.group_id,
                Budget.start == data.start,
                Budget.end == data.end,
            )
        )
        if not budget:
            budget = Budget(user_id=self.user_id, **data.model_dump(exclude={"month"}))
            self.db.add(budget)
        budget.name = data.name
        budget.amount_cents = data.amount_cents
        self.db.flush()
        return budget
