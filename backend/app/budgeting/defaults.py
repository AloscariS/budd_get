"""One-time starter categories and ten clearly labelled example movements."""

from datetime import date

from sqlalchemy import update

from app.auth.models import User
from app.budgeting.models import Category, Transaction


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
    for parent_name, children in [
        ("Necessità", ["🏠Casa", "🍛Spesa/Cibo", "🩺Sanità", "🚌Trasporti"]),
        ("Extra", ["🍽️Cibo Fuori", "🎬Intrattenimento", "✈️Viaggi", "🎁Regali"]),
    ]:
        parent = Category(
            user_id=user_id, name=parent_name, kind="expense", position=len(categories)
        )
        db.add(parent)
        db.flush()
        for position, name in enumerate(children):
            child = Category(
                user_id=user_id, name=name, kind="expense", parent_id=parent.id, position=position
            )
            db.add(child)
            db.flush()
            categories[name] = child.id
    for position, name in enumerate(["💼Stipendio", "💰Extra"]):
        category = Category(user_id=user_id, name=name, kind="income", position=position)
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
