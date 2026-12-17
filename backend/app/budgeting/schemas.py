"""Validated inputs; financial values are integer cents."""

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class CategoryInput(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    kind: Literal["income", "expense"]
    parent_id: int | None = None
    position: int = Field(default=0, ge=0)


class CategoryView(CategoryInput):
    model_config = ConfigDict(from_attributes=True)
    id: int
    system: bool


class TransactionInput(BaseModel):
    category_id: int
    description: str = Field(min_length=1, max_length=200)
    amount_cents: int = Field(gt=0, le=999999999999, strict=True)
    date: date
    recurring: bool = False


class TransactionView(TransactionInput):
    model_config = ConfigDict(from_attributes=True)
    id: int


class BudgetInput(BaseModel):
    category_id: int
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    amount_cents: int = Field(ge=0, le=999999999999, strict=True)


class DeleteCategory(BaseModel):
    action: Literal["reassign", "delete", "unknown"]
    target_id: int | None = None


class BulkDelete(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=1000)
