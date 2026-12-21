"""Estimate real sale results and save private purchase references."""

from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.auth.models import User
from app.auth.service import current_user
from app.core.database import get_db
from app.investment_purchase import InvestmentPurchase

router = APIRouter(prefix="/api/investments", dependencies=[Depends(current_user)])
MAX_CENTS = 10**14
PositiveMoney = Annotated[int, Field(gt=0, le=MAX_CENTS)]
Cost = Annotated[int, Field(ge=0, le=MAX_CENTS)]
Db = Annotated[Session, Depends(get_db, scope="function")]
Owner = Annotated[User, Depends(current_user)]


class Sale(BaseModel):
    invested_cents: PositiveMoney
    purchase_date: date
    gross_gain_cents: int = Field(ge=-MAX_CENTS, le=MAX_CENTS)
    sale_fee_cents: Cost
    tax_percent: Decimal = Field(ge=0, le=100, decimal_places=4)
    annual_inflation: Decimal = Field(gt=-100, le=1000, decimal_places=4)


class Purchase(BaseModel):
    date: date
    amount_cents: PositiveMoney
    fee_cents: Cost
    unit_price_cents: PositiveMoney


class SavedPurchase(Purchase):
    id: int
    shares: Decimal


def _days_held(purchase_date: date) -> int:
    days = (date.today() - purchase_date).days
    if days < 0:
        raise HTTPException(422, "La data di acquisto deve essere oggi o precedente.")
    if purchase_date.year < 1900:
        raise HTTPException(422, "Inserisci una data di acquisto dal 1900 in poi.")
    return days


def _round(value: Decimal) -> int:
    return int(value.to_integral_value(rounding=ROUND_HALF_UP))


@router.post("/simulate")
def simulate(sale: Sale) -> dict[str, int]:
    """Estimate tax on positive gains after fees and compare against today's cost."""
    days = _days_held(sale.purchase_date)
    after_fees = sale.gross_gain_cents - sale.sale_fee_cents
    tax = _round(max(after_fees, 0) * sale.tax_percent / 100)
    nominal = after_fees - tax
    factor = (1 + sale.annual_inflation / 100) ** (Decimal(days) / Decimal("365.2425"))
    adjustment = _round(sale.invested_cents * (factor - 1))
    if abs(adjustment) > MAX_CENTS:
        raise HTTPException(422, "Controlla il tasso di inflazione e la data di acquisto.")
    return {
        "net_gain_cents": nominal,
        "tax_cents": tax,
        "inflation_adjustment_cents": adjustment,
        "real_gain_cents": nominal - adjustment,
    }


def _saved(row: InvestmentPurchase) -> SavedPurchase:
    shares = (Decimal(row.amount_cents) / row.unit_price_cents).quantize(
        Decimal("0.000001"), rounding=ROUND_HALF_UP
    )
    return SavedPurchase(
        id=row.id,
        date=row.date,
        amount_cents=row.amount_cents,
        fee_cents=row.fee_cents,
        unit_price_cents=row.unit_price_cents,
        shares=shares,
    )


@router.get("/purchases")
def list_purchases(db: Db, owner: Owner) -> list[SavedPurchase]:
    """List purchase references belonging to the signed-in account."""
    purchases = db.scalars(
        select(InvestmentPurchase)
        .where(InvestmentPurchase.user_id == owner.id)
        .order_by(InvestmentPurchase.date.desc(), InvestmentPurchase.id.desc())
    )
    return [_saved(purchase) for purchase in purchases]


@router.post("/purchases", status_code=201)
def save_purchase(purchase: Purchase, db: Db, owner: Owner) -> SavedPurchase:
    """Save a purchase reference and derive the number of shares."""
    _days_held(purchase.date)
    row = InvestmentPurchase(user_id=owner.id, **purchase.model_dump())
    db.add(row)
    db.flush()
    return _saved(row)


@router.put("/purchases/{purchase_id}")
def replace_purchase(purchase_id: int, purchase: Purchase, db: Db, owner: Owner) -> SavedPurchase:
    """Replace the editable fields of a purchase belonging to the account."""
    _days_held(purchase.date)
    row = db.scalars(
        update(InvestmentPurchase)
        .where(InvestmentPurchase.id == purchase_id, InvestmentPurchase.user_id == owner.id)
        .values(**purchase.model_dump())
        .returning(InvestmentPurchase)
    ).one_or_none()
    if row is None:
        raise HTTPException(404, "Acquisto non trovato.")
    return _saved(row)


@router.delete("/purchases/{purchase_id}")
def delete_purchase(purchase_id: int, db: Db, owner: Owner) -> dict[str, bool]:
    """Remove a purchase belonging to the account."""
    removed = db.scalar(
        delete(InvestmentPurchase)
        .where(InvestmentPurchase.id == purchase_id, InvestmentPurchase.user_id == owner.id)
        .returning(InvestmentPurchase.id)
    )
    if removed is None:
        raise HTTPException(404, "Acquisto non trovato.")
    return {"ok": True}
