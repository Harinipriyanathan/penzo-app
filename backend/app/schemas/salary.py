from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, Field, field_validator


class SalaryComponentItem(BaseModel):
    component_type: str = Field(..., pattern="^(earning|deduction)$")
    category_key: str = Field(..., min_length=1, max_length=50)
    name: str = Field(..., min_length=1, max_length=100)
    amount: Decimal = Field(..., ge=0)


class SalaryComponentResponse(SalaryComponentItem):
    id: int

    model_config = {"from_attributes": True}


class SalaryCreateRequest(BaseModel):
    employer_name: str = Field(..., min_length=1, max_length=180)
    salary_date: date
    month: int = Field(..., ge=1, le=12)
    year: int = Field(..., ge=2000, le=2100)
    basic_salary: Decimal = Field(..., ge=0)
    hra: Decimal = Field(default=Decimal("0.00"), ge=0)
    travel_allowance: Decimal = Field(default=Decimal("0.00"), ge=0)
    medical_allowance: Decimal = Field(default=Decimal("0.00"), ge=0)
    special_allowance: Decimal = Field(default=Decimal("0.00"), ge=0)
    bonus: Decimal = Field(default=Decimal("0.00"), ge=0)
    other_earnings: Decimal = Field(default=Decimal("0.00"), ge=0)
    tax: Decimal = Field(default=Decimal("0.00"), ge=0)
    pf: Decimal = Field(default=Decimal("0.00"), ge=0)
    professional_tax: Decimal = Field(default=Decimal("0.00"), ge=0)
    insurance: Decimal = Field(default=Decimal("0.00"), ge=0)
    other_deductions: Decimal = Field(default=Decimal("0.00"), ge=0)
    description: Optional[str] = None

    @field_validator("employer_name")
    @classmethod
    def clean_employer(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Employer name is required.")
        return cleaned


class SalaryUpdateRequest(SalaryCreateRequest):
    pass


class SalaryResponse(BaseModel):
    id: int
    employer_name: str
    salary_date: date
    month: int
    year: int
    basic_salary: float
    total_earnings: float
    total_deductions: float
    net_salary: float
    description: Optional[str] = None
    hra: float = 0.0
    travel_allowance: float = 0.0
    medical_allowance: float = 0.0
    special_allowance: float = 0.0
    bonus: float = 0.0
    other_earnings: float = 0.0
    tax: float = 0.0
    pf: float = 0.0
    professional_tax: float = 0.0
    insurance: float = 0.0
    other_deductions: float = 0.0
    components: List[SalaryComponentResponse] = []
    created_at: datetime
    updated_at: datetime


class SalaryListResponse(BaseModel):
    items: List[SalaryResponse]
    total: int
    page: int
    page_size: int
