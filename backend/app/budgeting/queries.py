"""Shared aggregation rules for dashboards and budget comparisons."""

from calendar import monthrange

from sqlalchemy import func, or_, select

from app.budgeting.models import Category, MonthlyBudget, Transaction


def movement_bounds(db, user_id):
    """Return the owner's first and last movement dates, if present."""
    return db.execute(
        select(func.min(Transaction.date), func.max(Transaction.date)).where(
            Transaction.user_id == user_id
        )
    ).one()


def filtered_movements(user_id, start, end, *, category_ids, kind, recurring):
    """Build the same owned movement query for the list and the overview."""
    statement = (
        select(Transaction)
        .join(Category, Transaction.category_id == Category.id)
        .where(
            Transaction.user_id == user_id,
            Category.user_id == user_id,
        )
    )
    if start is not None:
        statement = statement.where(Transaction.date.between(start, end))
    if category_ids:
        statement = statement.where(
            or_(Category.id.in_(category_ids), Category.parent_id.in_(category_ids))
        )
    if kind is not None:
        statement = statement.where(Category.kind == kind)
    if recurring is not None:
        statement = statement.where(Transaction.recurring == recurring)
    return statement.order_by(Transaction.date.desc(), Transaction.id.desc())


def report(db, user_id, start, end):
    """Aggregate each movement once and compare explicit full-month budgets.

    Args:
        db: Request session.
        user_id: Authenticated owner.
        start: Inclusive first date.
        end: Inclusive last date.

    Returns:
        Totals, category distribution, monthly trend and budget comparisons.
    """
    categories = {c.id: c for c in db.scalars(select(Category).where(Category.user_id == user_id))}
    movements = list(
        db.scalars(
            select(Transaction).where(
                Transaction.user_id == user_id,
                Transaction.date >= start,
                Transaction.date <= end,
            )
        )
    )
    totals = {"income": 0, "expense": 0}
    by_category, by_month = {}, {}
    for movement in movements:
        category = categories[movement.category_id]
        root = categories[category.parent_id] if category.parent_id else category
        totals[category.kind] += movement.amount_cents
        by_category[root.id] = by_category.get(root.id, 0) + movement.amount_cents
        month = movement.date.strftime("%Y-%m")
        row = by_month.setdefault(month, {"month": month, "income": 0, "expense": 0})
        row[category.kind] += movement.amount_cents
    comparisons = []
    budgets = db.scalars(
        select(MonthlyBudget).where(
            MonthlyBudget.user_id == user_id,
            MonthlyBudget.month >= start.strftime("%Y-%m"),
            MonthlyBudget.month <= end.strftime("%Y-%m"),
        )
    )
    # Compare against full-month actuals even when the dashboard range is partial.
    all_movements = list(
        db.scalars(
            select(Transaction).where(
                Transaction.user_id == user_id,
                Transaction.date >= start.replace(day=1),
                Transaction.date <= end.replace(day=monthrange(end.year, end.month)[1]),
            )
        )
    )
    for budget in budgets:
        ids = {budget.category_id} | {
            c.id for c in categories.values() if c.parent_id == budget.category_id
        }
        actual = sum(
            t.amount_cents
            for t in all_movements
            if t.category_id in ids and t.date.strftime("%Y-%m") == budget.month
        )
        comparisons.append(
            {
                "id": budget.id,
                "category_id": budget.category_id,
                "month": budget.month,
                "budget_cents": budget.amount_cents,
                "actual_cents": actual,
                "difference_cents": budget.amount_cents - actual,
            }
        )
    return {
        **totals,
        "balance": totals["income"] - totals["expense"],
        "categories": [
            {
                "id": key,
                "name": categories[key].name,
                "kind": categories[key].kind,
                "amount": amount,
            }
            for key, amount in by_category.items()
        ],
        "months": sorted(by_month.values(), key=lambda row: row["month"]),
        "budgets": comparisons,
    }
