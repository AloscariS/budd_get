"""Budgeting HTTP endpoints; all data belongs to the authenticated user."""

from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.auth.models import User
from app.auth.service import current_user
from app.budgeting.catalog import Catalog
from app.budgeting.models import Budget, Transaction
from app.budgeting.overview import overview
from app.budgeting.queries import filtered_movements, movement_bounds, report
from app.budgeting.schemas import (
    MAX_BULK_DELETE,
    BudgetInput,
    BulkDelete,
    CategoryInput,
    CategoryOrder,
    CategoryView,
    DeleteCategory,
    DeleteGroup,
    GroupInput,
    GroupView,
    MovementImport,
    SavedTransaction,
    TransactionInput,
    TransactionPage,
    TransactionView,
)
from app.budgeting.services import BudgetService, TransactionService
from app.core.database import get_db

router = APIRouter(prefix="/api", dependencies=[Depends(current_user)])


@router.post("/transactions/import")
def import_movements(
    data: MovementImport,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Import the confirmed spreadsheet preview in one transaction."""
    alerts = TransactionService(db, user.id).import_rows(data)
    return {"count": len(data.rows), "alerts": alerts}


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


@router.get("/groups", response_model=list[GroupView])
def groups(user: User = Depends(current_user), db: Session = Depends(get_db, scope="function")):
    """List the owner's groups."""
    return Catalog(db, user.id).groups()


@router.post("/groups", response_model=GroupView)
def create_group(
    data: GroupInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Create a group with an explicit kind."""
    return Catalog(db, user.id).save_group(data)


@router.put("/groups/{group_id}", response_model=GroupView)
def update_group(
    group_id: int,
    data: GroupInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Update a group's name, color or kind."""
    return Catalog(db, user.id).save_group(data, group_id)


@router.get("/groups/{group_id}/deletion")
def preview_group(
    group_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Preview removal of a group."""
    return Catalog(db, user.id).preview_group(group_id)


@router.delete("/groups/{group_id}")
def delete_group(
    group_id: int,
    data: DeleteGroup | None = None,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Resolve category and movement choices before removing a group."""
    Catalog(db, user.id).remove_group(group_id, data)
    return {"ok": True}


@router.get("/categories", response_model=list[CategoryView])
def categories(user: User = Depends(current_user), db: Session = Depends(get_db, scope="function")):
    """List the owner's categories in display order."""
    return Catalog(db, user.id).categories()


@router.post("/categories", response_model=CategoryView)
def create_category(
    data: CategoryInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Create a category in an existing group."""
    return Catalog(db, user.id).save_category(data)


@router.put("/categories/{category_id}", response_model=CategoryView)
def update_category(
    category_id: int,
    data: CategoryInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Rename or move a category without changing its ID."""
    return Catalog(db, user.id).save_category(data, category_id)


@router.put("/groups/{group_id}/order")
def reorder_categories(
    group_id: int,
    data: CategoryOrder,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Save category order within one group."""
    Catalog(db, user.id).reorder(group_id, data.ids)
    return {"ok": True}


@router.get("/categories/{category_id}/deletion")
def preview(
    category_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Preview the records involved in deletion."""
    return Catalog(db, user.id).preview_category(category_id)


@router.delete("/categories/{category_id}")
def delete_category(
    category_id: int,
    data: DeleteCategory,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Execute a confirmed category deletion policy."""
    Catalog(db, user.id).remove_category(category_id, data)
    return {"ok": True}


def validate_range(start, end):
    """Reject reversed date intervals."""
    if (start is None) != (end is None):
        raise HTTPException(422, "Indica entrambe le date")
    if start is not None and end is not None and start > end:
        raise HTTPException(422, "La data iniziale deve precedere quella finale")


def movement_statement(
    start: date | None = None,
    end: date | None = None,
    group_ids: Annotated[list[int] | None, Query()] = None,
    category_ids: Annotated[list[int] | None, Query()] = None,
    kind: Literal["income", "expense"] | None = None,
    recurring: bool | None = None,
    user: User = Depends(current_user),
):
    """Build the owner-scoped query used by listing, export and selection."""
    validate_range(start, end)
    return filtered_movements(
        user.id,
        start,
        end,
        group_ids=group_ids,
        category_ids=category_ids,
        kind=kind,
        recurring=recurring,
    )


@router.get("/transactions", response_model=list[TransactionView])
def transactions(
    statement: Annotated[Select, Depends(movement_statement)],
    db: Session = Depends(get_db, scope="function"),
):
    """Return all filtered movements for explicit exports and existing clients."""
    return list(db.scalars(statement))


@router.get("/transactions/page", response_model=TransactionPage)
def transaction_page(
    statement: Annotated[Select, Depends(movement_statement)],
    page: Annotated[int, Query(ge=1)] = 1,
    size: Annotated[int, Query(ge=1, le=100)] = 50,
    db: Session = Depends(get_db, scope="function"),
):
    """Return a page in date and ID order with the full filtered count."""
    count = statement.with_only_columns(func.count(Transaction.id)).order_by(None)
    total = db.scalar(count)
    page = min(page, max(1, (total + size - 1) // size))
    items = list(db.scalars(statement.limit(size).offset((page - 1) * size)))
    return TransactionPage(items=items, total=total, page=page, size=size)


@router.get("/transactions/selection", response_model=list[int])
def transaction_selection(
    statement: Annotated[Select, Depends(movement_statement)],
    db: Session = Depends(get_db, scope="function"),
):
    """Return matching IDs if they fit within the bulk deletion limit."""
    ids = list(db.scalars(statement.with_only_columns(Transaction.id).limit(MAX_BULK_DELETE + 1)))
    if len(ids) > MAX_BULK_DELETE:
        raise HTTPException(422, "Seleziona al massimo 1.000 movimenti per operazione.")
    return ids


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
    group_ids: Annotated[list[int] | None, Query()] = None,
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
        category_ids=category_ids,
        group_ids=group_ids,
        kind=kind,
        recurring=recurring,
        compare=compare,
        comparison_start=comparison_start,
    )
