"""Shared aggregation rules for dashboards and budget comparisons."""

from calendar import monthrange

from sqlalchemy import func, or_, select

from app.budgeting.models import Budget, Category, Transaction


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


def budget_comparisons(db, user_id, start, end, category_ids=None):
    """Compare overlapping targets against their entire period, including children."""
    actual = (
        select(func.coalesce(func.sum(Transaction.amount_cents), 0))
        .join(Category, Transaction.category_id == Category.id)
        .where(
            Transaction.user_id == user_id,
            Category.user_id == user_id,
            Transaction.date.between(Budget.start, Budget.end),
            or_(Category.id == Budget.category_id, Category.parent_id == Budget.category_id),
        )
        .correlate(Budget)
        .scalar_subquery()
    )
    statement = select(Budget, actual).where(
        Budget.user_id == user_id, Budget.start <= end, Budget.end >= start
    )
    if category_ids is not None:
        statement = statement.where(Budget.category_id.in_(category_ids))
    comparisons = []
    for budget, amount in db.execute(statement.order_by(Budget.start, Budget.id)):
        first = budget.start
        monthly = first.day == 1 and budget.end == first.replace(
            day=monthrange(first.year, first.month)[1]
        )
        comparisons.append(
            {
                "id": budget.id,
                "category_id": budget.category_id,
                "name": budget.name,
                "month": first.isoformat()[:7] if monthly else None,
                "start": first,
                "end": budget.end,
                "budget_cents": budget.amount_cents,
                "actual_cents": amount,
                "difference_cents": budget.amount_cents - amount,
            }
        )
    return comparisons


def report(db, user_id, start, end):
    """Aggregate each movement once and compare explicit full-period budgets.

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
        "budgets": budget_comparisons(db, user_id, start, end),
    }
