"""One-time starter categories and ten clearly labelled example movements."""

from datetime import date

from sqlalchemy import update

from app.auth.models import User
from app.budgeting.models import Category, Group, Transaction


def initialize_account(db, user_id: int) -> int | None:
    """Seed a new account once, in the login transaction.

    Args:
        db: Login database session.
        user_id: Authenticated account identifier.

    Returns:
        Example year on first login, otherwise None.
    """
    claimed = db.execute(
        update(User).where(User.id == user_id, User.initialized.is_(False)).values(initialized=True)
    )
    if not claimed.rowcount:
        return None
    categories = {}
    for position, (group_name, kind, names) in enumerate(
        [
            ("Necessità", "expense", ["🏠Casa", "🍛Spesa/Cibo", "🩺Sanità", "🚌Trasporti"]),
            ("Extra", "expense", ["🍽️Cibo Fuori", "🎬Intrattenimento", "✈️Viaggi", "🎁Regali"]),
            ("Lavoro", "income", ["💼Stipendio", "💰Extra"]),
        ]
    ):
        group = Group(user_id=user_id, name=group_name, kind=kind, position=position)
        db.add(group)
        db.flush()
        for index, name in enumerate(names):
            category = Category(user_id=user_id, name=name, group_id=group.id, position=index)
            db.add(category)
            db.flush()
            categories[name] = category.id
    year = date.today().year
    examples = [
        (1, 5, "💼Stipendio", "Stipendio", 220000),
        (1, 10, "🏠Casa", "Affitto", 70000),
        (1, 18, "🍛Spesa/Cibo", "Spesa", 16500),
        (2, 5, "💼Stipendio", "Stipendio", 220000),
        (2, 10, "🏠Casa", "Affitto", 70000),
        (2, 14, "🎁Regali", "Regalo Anna", 6500),
        (2, 22, "🎬Intrattenimento", "Cinema", 2400),
        (3, 5, "💼Stipendio", "Stipendio", 230000),
        (3, 12, "✈️Viaggi", "Weekend fuori porta", 32000),
        (3, 20, "🍽️Cibo Fuori", "Cena con amici", 7800),
    ]
    for month, day, category, description, amount in examples:
        db.add(
            Transaction(
                user_id=user_id,
                category_id=categories[category],
                description=f"[Esempio] {description}",
                amount_cents=amount,
                date=date(year, month, day),
            )
        )
    return year
