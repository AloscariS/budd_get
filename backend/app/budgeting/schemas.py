"""Validated inputs; financial values are integer cents."""

from calendar import monthrange
from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class NamedInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=80)


class GroupInput(NamedInput):
    name: str = Field(
        min_length=1,
        max_length=80,
        pattern=r"^[^/\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20e3\uFE0F]+$",
    )
    kind: Literal["income", "expense"]
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")


class CategoryInput(NamedInput):
    group_id: int | None = Field(default=None, gt=0, strict=True)
    kind: Literal["income", "expense"] | None = None

    @model_validator(mode="after")
    def validate_kind(self):
        """Require one source of truth for the category's sign."""
        if (self.group_id is None) == (self.kind is None):
            raise ValueError("Scegli un gruppo oppure il tipo della categoria senza gruppo")
        return self


class CategoryView(CategoryInput):
    model_config = ConfigDict(from_attributes=True)
    id: int
    position: int


class GroupView(GroupInput):
    model_config = ConfigDict(from_attributes=True)
    id: int
    position: int
    system: bool


class TransactionInput(BaseModel):
    category_id: int
    description: str = Field(min_length=1, max_length=200)
    amount_cents: int = Field(gt=0, le=999999999999, strict=True)
    date: date
    recurring: bool = False


class ImportRow(TransactionInput):
    row: int = Field(ge=2, le=1_048_576)
    category_id: int | None = Field(gt=0)
    kind: Literal["income", "expense"]


class MovementImport(BaseModel):
    rows: list[ImportRow] = Field(min_length=1, max_length=1000)
    missing: Literal["unknown"] | int | None = None


class TransactionView(TransactionInput):
    model_config = ConfigDict(from_attributes=True)
    id: int


class TransactionPage(BaseModel):
    items: list[TransactionView]
    total: int
    page: int
    size: int


class BudgetComparison(BaseModel):
    id: int
    category_id: int | None
    group_id: int | None
    name: str | None
    month: str | None
    start: date
    end: date
    budget_cents: int
    actual_cents: int
    difference_cents: int


class SavedTransaction(TransactionView):
    alerts: list[BudgetComparison]


class BudgetInput(BaseModel):
    category_id: int | None = Field(default=None, gt=0, strict=True)
    group_id: int | None = Field(default=None, gt=0, strict=True)
    month: str | None = Field(default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    start: date | None = None
    end: date | None = None
    name: str | None = Field(default=None, max_length=80)
    amount_cents: int = Field(ge=0, le=999999999999, strict=True)

    @model_validator(mode="after")
    def validate_period(self):
        """Normalize a calendar month or validate an inclusive date range."""
        if (self.category_id is None) == (self.group_id is None):
            raise ValueError("Scegli un gruppo oppure una categoria")
        if self.month is not None:
            if self.start is not None or self.end is not None:
                raise ValueError("Scegli un mese oppure un intervallo")
            self.start = date.fromisoformat(f"{self.month}-01")
            self.end = self.start.replace(day=monthrange(self.start.year, self.start.month)[1])
        if not self.start or not self.end or self.start > self.end:
            raise ValueError("Intervallo non valido")
        self.name = (self.name or "").strip() or None
        return self


class CategoryOrder(BaseModel):
    ids: list[int] = Field(min_length=2)


class ConfirmedDeletion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    confirmed: Literal[True]
    revision: str


class DeleteGroup(ConfirmedDeletion):
    action: Literal["transfer", "ungroup", "delete"]
    destinations: dict[int, int] = Field(default_factory=dict)
    movements: Literal["unknown", "delete"] | None = None

    @model_validator(mode="after")
    def validate_policy(self):
        """Require explicit movement handling only when deleting categories."""
        if (self.action == "delete") != (self.movements is not None):
            raise ValueError("Specifica come gestire i movimenti delle categorie da eliminare")
        if self.destinations and self.action != "transfer":
            raise ValueError("Destinazioni non previste")
        return self


class DeleteCategory(ConfirmedDeletion):
    action: Literal["reassign", "delete", "unknown"]
    target_id: int | None = None


MAX_BULK_DELETE = 1000


class BulkDelete(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=MAX_BULK_DELETE)
