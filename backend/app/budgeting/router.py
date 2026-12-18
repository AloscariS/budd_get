"""Budgeting HTTP endpoints; all data belongs to the authenticated user."""

from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.auth.models import User
from app.auth.service import current_user
from app.budgeting.models import Budget, Category, Transaction
from app.budgeting.overview import overview
from app.budgeting.queries import filtered_movements, movement_bounds, report
from app.budgeting.schemas import (
    BudgetInput,
    BulkDelete,
    CategoryInput,
    CategoryOrder,
    CategoryView,
    DeleteCategory,
    SavedTransaction,
    TransactionInput,
    TransactionView,
)
from app.budgeting.services import BudgetService, CategoryService, TransactionService
from app.core.database import get_db

router = APIRouter(prefix="/api", dependencies=[Depends(current_user)])


@router.post("/transactions/bulk-delete")
def bulk_delete(
    data: BulkDelete,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Delete selected owned movements atomically; reject missing or foreign IDs."""
    ids = set(data.ids)
    owned = set(
        db.scalars(
            select(Transaction.id).where(Transaction.user_id == user.id, Transaction.id.in_(ids))
        )
    )
    if owned != ids:
        raise HTTPException(404, "Uno o più movimenti non sono disponibili. Aggiorna la lista.")
    db.execute(delete(Transaction).where(Transaction.user_id == user.id, Transaction.id.in_(ids)))
    return {"deleted": len(ids)}


@router.get("/categories", response_model=list[CategoryView])
def categories(user: User = Depends(current_user), db: Session = Depends(get_db, scope="function")):
    """List the owner's category tree in display order."""
    return list(
        db.scalars(
            select(Category)
            .where(Category.user_id == user.id)
            .order_by(Category.position, Category.id)
        )
    )


@router.post("/categories", response_model=CategoryView)
def create_category(
    data: CategoryInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Create a category or subcategory."""
    return CategoryService(db, user.id).save(data)


@router.put("/categories/{category_id}", response_model=CategoryView)
def update_category(
    category_id: int,
    data: CategoryInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Rename, reorder or reparent a category without changing its ID."""
    return CategoryService(db, user.id).save(data, category_id)


@router.put("/categories/{category_id}/children")
def reorder_children(
    category_id: int,
    data: CategoryOrder,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Save sibling order atomically."""
    CategoryService(db, user.id).reorder_children(category_id, data.ids)
    return {"ok": True}


@router.get("/categories/{category_id}/deletion")
def preview(
    category_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Preview the records involved in deletion."""
    return CategoryService(db, user.id).preview(category_id)


@router.delete("/categories/{category_id}")
def delete_category(
    category_id: int,
    data: DeleteCategory,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Execute a confirmed category deletion policy."""
    CategoryService(db, user.id).remove(category_id, data)
    return {"ok": True}


def validate_range(start, end):
    """Reject reversed date intervals."""
    if (start is None) != (end is None):
        raise HTTPException(422, "Indica entrambe le date")
    if start is not None and end is not None and start > end:
        raise HTTPException(422, "La data iniziale deve precedere quella finale")


@router.get("/transactions", response_model=list[TransactionView])
def transactions(
    start: date | None = None,
    end: date | None = None,
    category_ids: Annotated[list[int] | None, Query()] = None,
    kind: Literal["income", "expense"] | None = None,
    recurring: bool | None = None,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """List the owner's movements, optionally filtered by date or category."""
    validate_range(start, end)
    return list(
        db.scalars(
            filtered_movements(
                user.id, start, end, category_ids=category_ids, kind=kind, recurring=recurring
            )
        )
    )


@router.get("/transactions/bounds")
def transaction_bounds(
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Return the owner's complete movement period."""
    start, end = movement_bounds(db, user.id)
    return {"start": start, "end": end} if start is not None else None


@router.post("/transactions", response_model=SavedTransaction)
def create_transaction(
    data: TransactionInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Record an income or expense."""
    movement, alerts = TransactionService(db, user.id).save(data)
    return SavedTransaction(**TransactionView.model_validate(movement).model_dump(), alerts=alerts)


@router.put("/transactions/{transaction_id}", response_model=SavedTransaction)
def update_transaction(
    transaction_id: int,
    data: TransactionInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Edit an owned movement."""
    movement, alerts = TransactionService(db, user.id).save(data, transaction_id)
    return SavedTransaction(**TransactionView.model_validate(movement).model_dump(), alerts=alerts)


@router.delete("/transactions/{transaction_id}")
def delete_transaction(
    transaction_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Delete an owned movement."""
    db.delete(TransactionService(db, user.id).get(transaction_id))
    return {"ok": True}


@router.put("/budgets")
def save_budget(
    data: BudgetInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Set an optional category/period target."""
    budget = BudgetService(db, user.id).save(data)
    return {"id": budget.id}


@router.delete("/budgets/{budget_id}")
def delete_budget(
    budget_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Remove a target so reports omit its comparison."""
    budget = db.scalar(select(Budget).where(Budget.user_id == user.id, Budget.id == budget_id))
    if not budget or budget.user_id != user.id:
        raise HTTPException(404, "Budget non trovato")
    db.delete(budget)
    return {"ok": True}


@router.get("/report")
def dashboard(
    start: date,
    end: date,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Return dashboard figures using the movement list's date boundaries."""
    validate_range(start, end)
    return report(db, user.id, start, end)


@router.get("/overview")
def overview_data(
    start: date | None = None,
    end: date | None = None,
    category_ids: Annotated[list[int] | None, Query()] = None,
    kind: Literal["income", "expense"] | None = None,
    recurring: bool | None = None,
    compare: bool = True,
    comparison_start: date | None = None,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Use the owner's full movement history when both dates are omitted."""
    validate_range(start, end)
    if comparison_start is not None and (start is None or comparison_start >= start):
        raise HTTPException(422, "Il confronto deve precedere il periodo selezionato")
    return overview(
        db,
        user.id,
        start,
        end,
        category_ids=category_ids or [],
        kind=kind,
        recurring=recurring,
        compare=compare,
        comparison_start=comparison_start,
    )
