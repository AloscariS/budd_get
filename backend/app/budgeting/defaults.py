"""One-time starter categories and ten clearly labelled example movements."""

from datetime import date

from sqlalchemy import update

from app.auth.models import User
from app.budgeting.models import Category, Group, Transaction

STARTER_GROUPS = (
    (
        "Necessità",
        "expense",
        (
            ("🏠", "Casa"),
            ("🍲", "Cibo/Spesa"),
            ("🚑", "Sanità"),
            ("🏋️", "Palestra e affini"),
            ("📱", "Telefono"),
            ("🚌", "Trasporti"),
            ("👕", "Vestiti"),
            ("🧮", "Tasse"),
        ),
    ),
    (
        "Extra",
        "expense",
        (
            ("🎫", "Abbonamenti"),
            ("🍔", "Cibo fuori"),
            ("🎬", "Intrattenimento"),
            ("🎁", "Regali"),
            ("✈️", "Viaggi/Vacanze"),
            ("📚", "Cultura"),
            ("💅", "Cura personale"),
            ("☀️", "Altro extra"),
            ("🍹", "Bere"),
            ("🪙", "Acquisto Investimenti"),
        ),
    ),
    (
        "Entrate",
        "income",
        (
            ("💸", "Stipendio"),
            ("🪙", "Altre entrate"),
            ("🔄", "Rimborso"),
            ("🏦", "Interessi"),
            ("💎", "Vendita Investimenti"),
        ),
    ),
)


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
    for position, (group_name, kind, entries) in enumerate(STARTER_GROUPS):
        group = Group(user_id=user_id, name=group_name, kind=kind, position=position)
        db.add(group)
        db.flush()
        for index, (emoji, name) in enumerate(entries):
            category = Category(
                user_id=user_id, name=f"{emoji} {name}", group_id=group.id, position=index
            )
            db.add(category)
            categories[group_name, name] = category
    db.flush()

    year = date.today().year
    examples = [
        (1, 5, ("Entrate", "Stipendio"), "Stipendio", 220000),
        (1, 10, ("Necessità", "Casa"), "Affitto", 70000),
        (1, 18, ("Necessità", "Cibo/Spesa"), "Spesa", 16500),
        (2, 5, ("Entrate", "Stipendio"), "Stipendio", 220000),
        (2, 10, ("Necessità", "Casa"), "Affitto", 70000),
        (2, 14, ("Extra", "Regali"), "Regalo Anna", 6500),
        (2, 22, ("Extra", "Intrattenimento"), "Cinema", 2400),
        (3, 5, ("Entrate", "Stipendio"), "Stipendio", 230000),
        (3, 12, ("Extra", "Viaggi/Vacanze"), "Weekend fuori porta", 32000),
        (3, 20, ("Extra", "Cibo fuori"), "Cena con amici", 7800),
    ]
    for month, day, category, description, amount in examples:
        db.add(
            Transaction(
                user_id=user_id,
                category_id=categories[category].id,
                description=f"[Esempio] {description}",
                amount_cents=amount,
                date=date(year, month, day),
            )
        )
    return year
