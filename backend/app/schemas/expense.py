from datetime import date, datetime, time
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, Field, field_validator


class ExpenseCategoryCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    icon: str = Field(default="tag", max_length=50)
    color: str = Field(default="#2563eb", max_length=20)
    monthly_budget_hint: Optional[Decimal] = Field(default=None, ge=0)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        c = v.strip()
        if not c:
            raise ValueError("Category name is required.")
        return c


class ExpenseCategoryUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    icon: Optional[str] = Field(default=None, max_length=50)
    color: Optional[str] = Field(default=None, max_length=20)
    is_active: Optional[bool] = None
    monthly_budget_hint: Optional[Decimal] = Field(default=None, ge=0)


class ExpenseCategoryResponse(BaseModel):
    id: int
    name: str
    icon: str
    color: str
    is_default: bool
    is_active: bool
    monthly_budget_hint: Optional[float] = None
    display_order: int
    total_spent: float = 0.0
    transaction_count: int = 0
    percentage: float = 0.0


class ExpenseCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=180)
    category_id: int
    amount: Decimal = Field(..., gt=0)
    expense_date: date
    expense_time: Optional[time] = None
    payment_method: str = Field(default="UPI", max_length=50)
    merchant_or_description: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = None


class ExpenseUpdateRequest(ExpenseCreateRequest):
    pass


class ExpenseResponse(BaseModel):
    id: int
    category_id: int
    category_name: str
    category_icon: str
    category_color: str
    title: str
    amount: float
    expense_date: date
    expense_time: Optional[time] = None
    payment_method: str
    merchant_or_description: Optional[str] = None
    notes: Optional[str] = None
    linked_transaction_id: Optional[int] = None
    linked_emi_payment_id: Optional[int] = None
    created_at: datetime
    updated_at: datetime


class ExpenseListResponse(BaseModel):
    items: List[ExpenseResponse]
    total: int
    page: int
    page_size: int
