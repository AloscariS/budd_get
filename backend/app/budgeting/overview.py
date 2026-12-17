"""Aggregate the selected overview and its immediately preceding period."""

from calendar import monthrange
from datetime import date

from sqlalchemy import func, select

from app.budgeting.models import Category, Transaction
from app.budgeting.schemas import TransactionView


def _granularity(days):
    if days <= 31:
        return "day"
    if days <= 120:
        return "week"
    if days <= 730:
        return "month"
    return "year"


def _bucket(day, granularity):
    if granularity == "day":
        return day
    if granularity == "week":
        return date.fromordinal(day.toordinal() - day.weekday())
    return day.replace(day=1) if granularity == "month" else day.replace(month=1, day=1)


def _series(start, end, granularity):
    first, last = _bucket(start, granularity), _bucket(end, granularity)
    if granularity in ("day", "week"):
        step = 1 if granularity == "day" else 7
        dates = (date.fromordinal(n) for n in range(first.toordinal(), last.toordinal() + 1, step))
    else:
        step = 1 if granularity == "month" else 12
        dates = (
            date(year, month + 1, 1)
            for n in range(first.year * 12 + first.month - 1, last.year * 12 + last.month, step)
            for year, month in [divmod(n, 12)]
        )
    return {day: {"date": day, "income": 0, "expense": 0} for day in dates}


def _summary(totals, start, end):
    income, expense = totals["income"], totals["expense"]
    balance = income - expense
    days = (end - start).days + 1
    start_month = monthrange(start.year, start.month)[1]
    month_gap = (end.year - start.year) * 12 + end.month - start.month
    months = days / start_month
    if month_gap:
        months = (
            month_gap
            - 1
            + (start_month - start.day + 1) / start_month
            + end.day / monthrange(end.year, end.month)[1]
        )
    return {
        **totals,
        "balance": balance,
        "savings_rate": 100 * balance / income if income else None,
        "daily_expense": round(expense / days),
        "monthly_expense": round(expense / months),
    }


def overview(db, user_id, start, end, *, category_ids, kind, recurring, compare):
    """Return statistics and recent movements for one owner.

    Args:
        db: Request database session.
        user_id: Authenticated owner.
        start: Inclusive first date, or None to use all movements.
        end: Inclusive last date, or None to use all movements.
        category_ids: Category IDs, including selected parents' children.
        kind: Optional income or expense filter.
        recurring: Optional recurrence filter.
        compare: Include the preceding interval of equal duration.

    Returns:
        Filtered totals, time series, expense distribution, and recent movements.
    """
    owned = Transaction.user_id == user_id
    if start is None:
        start, end = db.execute(
            select(func.min(Transaction.date), func.max(Transaction.date)).where(owned)
        ).one()
    if start is None:
        return {
            "period": None,
            "previous_period": None,
            "current": None,
            "previous": None,
            "granularity": None,
            "series": [],
            "categories": [],
            "movements": [],
        }

    days = (end - start).days + 1
    previous_start = (
        date.fromordinal(start.toordinal() - days) if compare and start.toordinal() > days else None
    )
    previous_end = date.fromordinal(start.toordinal() - 1) if previous_start else None
    categories = {c.id: c for c in db.scalars(select(Category).where(Category.user_id == user_id))}
    selected = set(category_ids)
    allowed = [
        c.id
        for c in categories.values()
        if (kind is None or c.kind == kind)
        and (not selected or c.id in selected or c.parent_id in selected)
    ]
    movements = select(Transaction).where(
        owned,
        Transaction.date.between(previous_start or start, end),
        Transaction.category_id.in_(allowed),
    )
    if recurring is not None:
        movements = movements.where(Transaction.recurring == recurring)
    movements = movements.order_by(Transaction.date.desc(), Transaction.id.desc())

    granularity = _granularity(days)
    series = _series(start, end, granularity)
    totals = {"income": 0, "expense": 0}
    previous = totals.copy()
    distribution, recent = {}, []
    for movement in db.scalars(movements):
        category = categories[movement.category_id]
        if movement.date < start:
            previous[category.kind] += movement.amount_cents
            continue
        totals[category.kind] += movement.amount_cents
        series[_bucket(movement.date, granularity)][category.kind] += movement.amount_cents
        if category.kind == "expense":
            group = category.parent_id or category.id
            if category.id in selected and group not in selected:
                group = category.id
            distribution[group] = distribution.get(group, 0) + movement.amount_cents
        if len(recent) < 5:
            recent.append(movement)

    return {
        "period": {"start": start, "end": end},
        "previous_period": {"start": previous_start, "end": previous_end}
        if previous_start
        else None,
        "current": _summary(totals, start, end),
        "previous": _summary(previous, previous_start, previous_end) if previous_start else None,
        "granularity": granularity,
        "series": [{**row, "balance": row["income"] - row["expense"]} for row in series.values()],
        "categories": [
            {"id": key, "name": categories[key].name, "amount": amount}
            for key, amount in sorted(distribution.items(), key=lambda item: (-item[1], item[0]))
        ],
        "movements": [TransactionView.model_validate(movement) for movement in recent],
    }
