from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, Field


class LoanCreateRequest(BaseModel):
    loan_name: str = Field(..., min_length=1, max_length=180)
    category: str = Field(..., min_length=1, max_length=100)
    lender_name: str = Field(..., min_length=1, max_length=180)
    original_amount: Decimal = Field(..., gt=0)
    interest_rate: Decimal = Field(default=Decimal("0.000"), ge=0, le=100)
    start_date: date
    duration_months: int = Field(..., ge=1, le=600)
    monthly_emi: Decimal = Field(..., gt=0)
    next_due_date: Optional[date] = None
    accounting_model: str = Field(
        default="principal_reduction", pattern="^(principal_reduction|total_payable)$"
    )
    description: Optional[str] = None


class LoanUpdateRequest(LoanCreateRequest):
    status: Optional[str] = Field(default="Active", pattern="^(Active|Closed)$")


class EmiCreateRequest(BaseModel):
    loan_id: int
    payment_date: date
    due_date: Optional[date] = None
    amount_paid: Decimal = Field(..., gt=0)
    principal_component: Optional[Decimal] = Field(default=None, ge=0)
    interest_component: Optional[Decimal] = Field(default=None, ge=0)
    payment_method: str = Field(default="Bank Transfer", max_length=50)
    status: str = Field(default="Paid", pattern="^(Paid|Pending|Late)$")
    reference_number: Optional[str] = Field(default=None, max_length=100)
    notes: Optional[str] = None


class EmiUpdateRequest(BaseModel):
    payment_date: date
    due_date: Optional[date] = None
    amount_paid: Decimal = Field(..., gt=0)
    principal_component: Optional[Decimal] = Field(default=None, ge=0)
    interest_component: Optional[Decimal] = Field(default=None, ge=0)
    payment_method: str = Field(default="Bank Transfer", max_length=50)
    status: str = Field(default="Paid", pattern="^(Paid|Pending|Late)$")
    reference_number: Optional[str] = Field(default=None, max_length=100)
    notes: Optional[str] = None


class EmiResponse(BaseModel):
    id: int
    loan_id: int
    loan_name: Optional[str] = None
    payment_date: date
    due_date: Optional[date] = None
    amount_paid: float
    principal_component: Optional[float] = None
    interest_component: Optional[float] = None
    payment_method: str
    status: str
    reference_number: Optional[str] = None
    notes: Optional[str] = None
    recorded_in_expenses: bool
    created_at: datetime


class LoanResponse(BaseModel):
    id: int
    loan_name: str
    category: str
    lender_name: str
    original_amount: float
    interest_rate: float
    start_date: date
    duration_months: int
    expected_end_date: Optional[date] = None
    monthly_emi: float
    next_due_date: Optional[date] = None
    status: str
    accounting_model: str
    description: Optional[str] = None
    amount_repaid: float = 0.0
    outstanding_balance: float = 0.0
    paid_count: int = 0
    emi_payments: List[EmiResponse] = []
    created_at: datetime
    updated_at: datetime
