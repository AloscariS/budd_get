"""Shared aggregation rules for dashboards and budget comparisons."""

from calendar import monthrange

from sqlalchemy import and_, extract, func, or_, select

from app.budgeting.models import Budget, Category, Group, Transaction


def movement_bounds(db, user_id):
    """Return the owner's first and last movement dates, if present."""
    return db.execute(
        select(func.min(Transaction.date), func.max(Transaction.date)).where(
            Transaction.user_id == user_id
        )
    ).one()


movement_kind = func.coalesce(Group.kind, Category.kind)


def filtered_movements(user_id, start, end, *, group_ids, category_ids, kind, recurring):
    """Build the same owned movement query for the list and the overview."""
    statement = (
        select(Transaction)
        .join(Category, Transaction.category_id == Category.id)
        .outerjoin(Group, and_(Category.group_id == Group.id, Group.user_id == user_id))
        .where(
            Transaction.user_id == user_id,
            Category.user_id == user_id,
        )
    )
    if start is not None:
        statement = statement.where(Transaction.date.between(start, end))
    if group_ids or category_ids:
        statement = statement.where(
            or_(Category.id.in_(category_ids or []), Group.id.in_(group_ids or []))
        )
    if kind is not None:
        statement = statement.where(movement_kind == kind)
    if recurring is not None:
        statement = statement.where(Transaction.recurring == recurring)
    return statement.order_by(Transaction.date.desc(), Transaction.id.desc())


def period_amounts(db, movements, granularity):
    """Sum filtered amounts by kind and date bucket.

    Args:
        db: Request database session.
        movements: Owner-scoped movement query.
        granularity: Day, week, month or year. Weeks use daily subtotals.

    Returns:
        Rows containing a representative date, movement kind and integer total.
    """
    day = Transaction.date
    bucket = [day]
    if granularity in ("month", "year"):
        bucket = [extract("year", day)]
        if granularity == "month":
            bucket.append(extract("month", day))
    first = func.min(day)
    return db.execute(
        movements.with_only_columns(first, movement_kind, func.sum(Transaction.amount_cents))
        .order_by(None)
        .group_by(*bucket, movement_kind)
        .order_by(first)
    )


def budget_comparisons(db, user_id, start, end, category_id=None, group_id=None):
    """Compare overlapping targets against their entire period, for each target."""
    actual = (
        select(func.coalesce(func.sum(Transaction.amount_cents), 0))
        .join(Category, Transaction.category_id == Category.id)
        .where(
            Transaction.user_id == user_id,
            Category.user_id == user_id,
            Transaction.date.between(Budget.start, Budget.end),
            or_(Category.id == Budget.category_id, Category.group_id == Budget.group_id),
        )
        .correlate(Budget)
        .scalar_subquery()
    )
    statement = select(Budget, actual).where(
        Budget.user_id == user_id, Budget.start <= end, Budget.end >= start
    )
    if category_id is not None:
        target = Budget.category_id == category_id
        if group_id is not None:
            target = or_(target, Budget.group_id == group_id)
        statement = statement.where(target)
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
                "group_id": budget.group_id,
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
        Totals, group distribution, monthly trend and budget comparisons.
    """
    movements = filtered_movements(
        user_id, start, end, group_ids=None, category_ids=None, kind=None, recurring=None
    )
    totals = {"income": 0, "expense": 0}
    by_group, standalone, by_month = [], [], {}
    item_id = func.coalesce(Group.id, Category.id)
    item_name = func.coalesce(Group.name, Category.name)
    fields = [Group.id, item_id, item_name, movement_kind, Group.color]
    distribution = (
        movements.with_only_columns(*fields, func.sum(Transaction.amount_cents))
        .order_by(None)
        .group_by(*fields)
        .order_by(func.max(Transaction.date).desc(), item_id)
    )
    for group_id, key, name, kind, color, amount in db.execute(distribution):
        bucket = by_group if group_id is not None else standalone
        bucket.append({"id": key, "name": name, "kind": kind, "color": color, "amount": amount})

    for day, kind, amount in period_amounts(db, movements, "month"):
        totals[kind] += amount
        month = day.isoformat()[:7]
        row = by_month.setdefault(month, {"month": month, "income": 0, "expense": 0})
        row[kind] = amount
    return {
        **totals,
        "balance": totals["income"] - totals["expense"],
        "groups": by_group,
        "ungrouped": standalone,
        "months": sorted(by_month.values(), key=lambda row: row["month"]),
        "budgets": budget_comparisons(db, user_id, start, end),
    }
