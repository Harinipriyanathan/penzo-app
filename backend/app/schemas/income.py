from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, Field, field_validator


class IncomeCreateRequest(BaseModel):
    source: str = Field(..., min_length=1, max_length=180)
    category: str = Field(..., min_length=1, max_length=100)
    amount: Decimal = Field(..., gt=0)
    income_date: date
    payment_method: str = Field(default="Bank Transfer", max_length=50)
    reference_number: Optional[str] = Field(default=None, max_length=100)
    description: Optional[str] = None

    @field_validator("source", "category")
    @classmethod
    def non_empty(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("This field cannot be empty.")
        return cleaned


class IncomeUpdateRequest(IncomeCreateRequest):
    pass


class IncomeResponse(BaseModel):
    id: int
    source: str
    category: str
    amount: float
    income_date: date
    payment_method: str
    reference_number: Optional[str] = None
    description: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class IncomeListResponse(BaseModel):
    items: List[IncomeResponse]
    total: int
    page: int
    page_size: int
