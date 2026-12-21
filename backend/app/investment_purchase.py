"""Private investment purchase references."""

from datetime import date as Date

from sqlalchemy import CheckConstraint, ForeignKey, Index
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class InvestmentPurchase(Base):
    __tablename__ = "investment_purchases"
    __table_args__ = (
        CheckConstraint("amount_cents > 0 AND fee_cents >= 0 AND unit_price_cents > 0"),
        Index("ix_investment_purchases_owner_date_id", "user_id", "date", "id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    date: Mapped[Date]
    amount_cents: Mapped[int]
    fee_cents: Mapped[int]
    unit_price_cents: Mapped[int]
