from datetime import date, datetime, time
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, Field, field_validator


class TransactionCreateRequest(BaseModel):
    person_name: str = Field(..., min_length=1, max_length=150)
    transaction_date: date
    transaction_time: Optional[time] = None
    amount: Decimal = Field(..., gt=0)
    transaction_type: str = Field(..., pattern="^(sent|received)$")
    payment_method: str = Field(default="UPI", pattern="^(Cash|UPI|Bank Transfer|Other)$")
    status: str = Field(default="Completed", pattern="^(Completed|Pending|Failed)$")
    reference_number: Optional[str] = Field(default=None, max_length=100)
    description: Optional[str] = None

    @field_validator("person_name")
    @classmethod
    def clean_person(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Person's name is required.")
        return cleaned


class TransactionUpdateRequest(TransactionCreateRequest):
    pass


class ConvertToExpenseRequest(BaseModel):
    category_id: int
    title: Optional[str] = Field(default=None, max_length=180)
    notes: Optional[str] = None


class TransactionResponse(BaseModel):
    id: int
    person_name: str
    transaction_date: date
    transaction_time: Optional[time] = None
    amount: float
    transaction_type: str
    payment_method: str
    status: str
    reference_number: Optional[str] = None
    description: Optional[str] = None
    categorized_as_expense: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class TransactionListResponse(BaseModel):
    items: List[TransactionResponse]
    total: int
    page: int
    page_size: int
