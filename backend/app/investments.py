"""One-off sale estimates without portfolio storage."""

from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.auth.service import current_user

router = APIRouter(prefix="/api/investments", dependencies=[Depends(current_user)])
MAX_CENTS = 10**14
Unit = Annotated[Decimal, Field(ge=0, max_digits=18, decimal_places=8)]


class Totals(BaseModel):
    model_config = ConfigDict(extra="forbid")
    value_cents: int = Field(ge=0, le=MAX_CENTS)
    gain_cents: int = Field(ge=-MAX_CENTS, le=MAX_CENTS)


class Prices(BaseModel):
    model_config = ConfigDict(extra="forbid")
    shares: Unit = Field(gt=0)
    buy_in: Unit = Field(gt=0)
    price: Unit


class Sale(BaseModel):
    position: Totals | Prices
    months: int = Field(ge=1, le=1200)
    inflation: Decimal = Field(gt=-100, le=1000, decimal_places=4)
    costs_cents: int = Field(ge=0, le=MAX_CENTS, default=0)


def _round(value: Decimal) -> int:
    return int(value.to_integral_value(rounding=ROUND_HALF_UP))


@router.post("/simulate")
def simulate(sale: Sale) -> dict[str, int]:
    """Estimate a full sale against the original cost and its equivalent today."""
    position = sale.position
    if isinstance(position, Totals):
        value = position.value_cents
        cost = value - position.gain_cents
    else:
        value = _round(position.price * position.shares * 100)
        cost = _round(position.buy_in * position.shares * 100)
    if cost <= 0:
        raise HTTPException(422, "Controlla i dati. Il capitale iniziale deve essere positivo.")
    factor = (1 + sale.inflation / 100) ** (Decimal(sale.months) / 12)
    adjusted = _round(cost * factor)
    if max(value, cost, adjusted) > MAX_CENTS:
        raise HTTPException(422, "Importi troppo elevati. Controlla prezzi, durata e tasso.")
    proceeds = value - sale.costs_cents
    return {
        "cost": cost,
        "value": value,
        "proceeds": proceeds,
        "gain": proceeds - cost,
        "adjusted_cost": adjusted,
        "real_gain": proceeds - adjusted,
    }
