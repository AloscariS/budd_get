"""Aggregate the selected overview and its immediately preceding period."""

from calendar import monthrange
from datetime import date

from app.budgeting.models import Group
from app.budgeting.queries import filtered_movements, movement_bounds
from app.budgeting.schemas import TransactionView


def _granularity(days):
    if days <= 32:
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


def overview(
    db,
    user_id,
    start,
    end,
    *,
    group_ids,
    category_ids,
    kind,
    recurring,
    compare,
    comparison_start=None,
):
    """Return statistics and recent movements for one owner.

    Args:
        db: Request database session.
        user_id: Authenticated owner.
        start: Inclusive first date, or None to use all movements.
        end: Inclusive last date, or None to use all movements.
        group_ids: Include all members of the selected groups.
        category_ids: Include individual categories in the same union.
        kind: Optional income or expense filter.
        recurring: Optional recurrence filter.
        compare: Include the preceding interval.
        comparison_start: Optional start of a calendar-aligned comparison.

    Returns:
        Filtered totals, time series, category distributions, and recent movements.
    """
    if start is None:
        start, end = movement_bounds(db, user_id)
    if start is None:
        return {
            "period": None,
            "previous_period": None,
            "current": None,
            "previous": None,
            "granularity": None,
            "series": [],
            "breakdown": [],
            "movements": [],
        }

    days = (end - start).days + 1
    previous_start = None
    if compare:
        previous_start = comparison_start
        if previous_start is None and start.toordinal() > days:
            previous_start = date.fromordinal(start.toordinal() - days)
    previous_end = date.fromordinal(start.toordinal() - 1) if previous_start else None
    movements = filtered_movements(
        user_id,
        previous_start or start,
        end,
        group_ids=group_ids,
        category_ids=category_ids,
        kind=kind,
        recurring=recurring,
    )

    granularity = _granularity(days)
    series = _series(start, end, granularity)
    totals = {"income": 0, "expense": 0}
    previous = totals.copy()
    direct, recent = {}, []
    for movement, kind in db.execute(movements.add_columns(Group.kind)):
        if movement.date < start:
            previous[kind] += movement.amount_cents
            continue
        totals[kind] += movement.amount_cents
        series[_bucket(movement.date, granularity)][kind] += movement.amount_cents
        direct[movement.category_id] = direct.get(movement.category_id, 0) + movement.amount_cents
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
        "breakdown": [{"id": key, "amount": amount} for key, amount in direct.items()],
        "movements": [TransactionView.model_validate(movement) for movement in recent],
    }
