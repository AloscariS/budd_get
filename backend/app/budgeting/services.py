"""Owner-scoped financial rules, executed in the request transaction."""

from fastapi import HTTPException
from sqlalchemy import delete, exists, func, select, update

from app.budgeting.models import Category, MonthlyBudget, Transaction


class CategoryService:
    def __init__(self, db, user_id):
        self.db, self.user_id = db, user_id

    def get(self, category_id):
        """Return an owned category or raise 404."""
        category = self.db.get(Category, category_id)
        if not category or category.user_id != self.user_id:
            raise HTTPException(404, "Categoria non trovata")
        return category

    def save(self, data, category_id=None):
        """Create or update a category while preserving the two-level tree."""
        category = self.get(category_id) if category_id else Category(user_id=self.user_id)
        if category.system:
            raise HTTPException(409, "Unknown è una categoria di sistema")
        if not data.name.strip():
            raise HTTPException(422, "Inserisci un nome")
        children = (
            self.db.scalar(
                select(func.count()).select_from(Category).where(Category.parent_id == category_id)
            )
            if category_id
            else 0
        )
        if data.parent_id:
            parent = self.get(data.parent_id)
            if (
                parent.id == category_id
                or parent.parent_id
                or parent.kind != data.kind
                or children
                or parent.system
            ):
                raise HTTPException(
                    409,
                    "Gerarchia non valida: sono ammessi categoria e sottocategoria dello stesso tipo",
                )
        if category_id and category.kind != data.kind:
            used = any(
                self.db.scalar(
                    select(func.count()).select_from(model).where(model.category_id == category_id)
                )
                for model in (Transaction, MonthlyBudget)
            )
            if used or children:
                raise HTTPException(
                    409,
                    "Il tipo non può cambiare con movimenti, budget o sottocategorie associati",
                )
        for key, value in data.model_dump().items():
            setattr(category, key, value.strip() if key == "name" else value)
        self.db.add(category)
        self.db.flush()
        return category

    def preview(self, category_id):
        """Count records affected by a category deletion."""
        self.get(category_id)
        return {
            "transactions": self.db.scalar(
                select(func.count())
                .select_from(Transaction)
                .where(Transaction.category_id == category_id)
            ),
            "budgets": self.db.scalar(
                select(func.count())
                .select_from(MonthlyBudget)
                .where(MonthlyBudget.category_id == category_id)
            ),
            "children": self.db.scalar(
                select(func.count()).select_from(Category).where(Category.parent_id == category_id)
            ),
        }

    def remove(self, category_id, data):
        """Apply the explicit deletion policy atomically."""
        category = self.get(category_id)
        if category.system or self.preview(category_id)["children"]:
            raise HTTPException(
                409,
                "Sposta o elimina prima le sottocategorie; Unknown non è eliminabile",
            )
        if data.action == "delete":
            self.db.execute(delete(Transaction).where(Transaction.category_id == category_id))
        else:
            if data.action == "unknown":
                target = self.db.scalar(
                    select(Category).where(
                        Category.user_id == self.user_id,
                        Category.system.is_(True),
                        Category.kind == category.kind,
                    )
                )
                if not target:
                    target = Category(
                        user_id=self.user_id,
                        name="Unknown",
                        kind=category.kind,
                        system=True,
                    )
                    self.db.add(target)
                    self.db.flush()
            else:
                target = self.get(data.target_id)
            if target.id == category.id or target.kind != category.kind:
                raise HTTPException(409, "Scegli un’altra categoria dello stesso tipo")
            self.db.execute(
                update(Transaction)
                .where(Transaction.category_id == category_id)
                .values(category_id=target.id)
            )
        self.db.execute(delete(MonthlyBudget).where(MonthlyBudget.category_id == category_id))
        self.db.delete(category)


class TransactionService:
    def __init__(self, db, user_id):
        self.db, self.user_id = db, user_id

    def get(self, transaction_id):
        """Return an owned movement or raise 404."""
        movement = self.db.get(Transaction, transaction_id)
        if not movement or movement.user_id != self.user_id:
            raise HTTPException(404, "Movimento non trovato")
        return movement

    def save(self, data, transaction_id=None):
        """Save a movement and require a leaf for new category assignments."""
        movement = self.get(transaction_id) if transaction_id else Transaction(user_id=self.user_id)
        category = CategoryService(self.db, self.user_id).get(data.category_id)
        if category.id != movement.category_id and self.db.scalar(
            select(
                exists().where(Category.user_id == self.user_id, Category.parent_id == category.id)
            )
        ):
            raise HTTPException(422, "Scegli una categoria senza sottocategorie")
        if not data.description.strip():
            raise HTTPException(422, "Inserisci una descrizione")
        for key, value in data.model_dump(exclude_unset=True).items():
            setattr(movement, key, value.strip() if key == "description" else value)
        self.db.add(movement)
        self.db.flush()
        return movement


class BudgetService:
    def __init__(self, db, user_id):
        self.db, self.user_id = db, user_id

    def save(self, data):
        """Upsert an explicit monthly target, including zero."""
        CategoryService(self.db, self.user_id).get(data.category_id)
        budget = self.db.scalar(
            select(MonthlyBudget).where(
                MonthlyBudget.user_id == self.user_id,
                MonthlyBudget.category_id == data.category_id,
                MonthlyBudget.month == data.month,
            )
        )
        if not budget:
            budget = MonthlyBudget(user_id=self.user_id, **data.model_dump())
            self.db.add(budget)
        budget.amount_cents = data.amount_cents
        self.db.flush()
        return budget
