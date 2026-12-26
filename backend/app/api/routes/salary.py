from decimal import Decimal
from typing import Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import asc, desc
from sqlalchemy.orm import Session

from app.core.audit import log_audit_event
from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.salary import SalaryComponent, SalaryRecord
from app.models.user import User
from app.schemas.salary import (
    SalaryCreateRequest,
    SalaryListResponse,
    SalaryResponse,
    SalaryUpdateRequest,
)
from app.utils.dates import shift_month
from app.utils.decimals import ZERO, to_decimal

router = APIRouter(prefix="/salary", tags=["Salary"])

EARNING_FIELDS = [
    ("hra", "HRA"),
    ("travel_allowance", "Travel Allowance"),
    ("medical_allowance", "Medical Allowance"),
    ("special_allowance", "Special Allowance"),
    ("bonus", "Bonus"),
    ("other_earnings", "Other Earnings"),
]

DEDUCTION_FIELDS = [
    ("tax", "Tax"),
    ("pf", "PF"),
    ("professional_tax", "Professional Tax"),
    ("insurance", "Insurance"),
    ("other_deductions", "Other Deductions"),
]


def _serialize_salary(record: SalaryRecord) -> SalaryResponse:
    comp_map: Dict[str, float] = {}
    for c in record.components:
        comp_map[c.category_key] = float(to_decimal(c.amount))
    return SalaryResponse(
        id=record.id,
        employer_name=record.employer_name,
        salary_date=record.salary_date,
        month=record.month,
        year=record.year,
        basic_salary=float(to_decimal(record.basic_salary)),
        total_earnings=float(to_decimal(record.total_earnings)),
        total_deductions=float(to_decimal(record.total_deductions)),
        net_salary=float(to_decimal(record.net_salary)),
        description=record.description,
        hra=comp_map.get("hra", 0.0),
        travel_allowance=comp_map.get("travel_allowance", 0.0),
        medical_allowance=comp_map.get("medical_allowance", 0.0),
        special_allowance=comp_map.get("special_allowance", 0.0),
        bonus=comp_map.get("bonus", 0.0),
        other_earnings=comp_map.get("other_earnings", 0.0),
        tax=comp_map.get("tax", 0.0),
        pf=comp_map.get("pf", 0.0),
        professional_tax=comp_map.get("professional_tax", 0.0),
        insurance=comp_map.get("insurance", 0.0),
        other_deductions=comp_map.get("other_deductions", 0.0),
        components=record.components,
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


def _compute_and_apply_components(
    db: Session, user_id: int, record: SalaryRecord, payload: SalaryCreateRequest
) -> None:
    """Authoritative server-side salary calculation preventing duplicate counting."""
    basic = to_decimal(payload.basic_salary)
    total_earnings = basic
    total_deductions = ZERO

    # Replace child components cleanly
    db.query(SalaryComponent).filter(SalaryComponent.salary_record_id == record.id).delete()

    for key, label in EARNING_FIELDS:
        amt = to_decimal(getattr(payload, key))
        total_earnings += amt
        if amt > ZERO:
            db.add(
                SalaryComponent(
                    salary_record_id=record.id,
                    user_id=user_id,
                    component_type="earning",
                    category_key=key,
                    name=label,
                    amount=amt,
                )
            )

    for key, label in DEDUCTION_FIELDS:
        amt = to_decimal(getattr(payload, key))
        total_deductions += amt
        if amt > ZERO:
            db.add(
                SalaryComponent(
                    salary_record_id=record.id,
                    user_id=user_id,
                    component_type="deduction",
                    category_key=key,
                    name=label,
                    amount=amt,
                )
            )

    record.basic_salary = basic
    record.total_earnings = to_decimal(total_earnings)
    record.total_deductions = to_decimal(total_deductions)
    record.net_salary = to_decimal(total_earnings - total_deductions)


@router.get("/summary")
def get_salary_summary(
    month: Optional[int] = Query(default=None, ge=1, le=12),
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from datetime import date

    today = date.today()
    sel_year = year or today.year
    sel_month = month or today.month
    py, pm = shift_month(sel_year, sel_month, -1)

    current_rows = (
        db.query(SalaryRecord)
        .filter(
            SalaryRecord.user_id == current_user.id,
            SalaryRecord.year == sel_year,
            SalaryRecord.month == sel_month,
        )
        .all()
    )
    prev_rows = (
        db.query(SalaryRecord)
        .filter(
            SalaryRecord.user_id == current_user.id,
            SalaryRecord.year == py,
            SalaryRecord.month == pm,
        )
        .all()
    )
    all_rows = db.query(SalaryRecord).filter(SalaryRecord.user_id == current_user.id).all()

    total_earnings = sum((to_decimal(r.total_earnings) for r in current_rows), ZERO)
    total_deductions = sum((to_decimal(r.total_deductions) for r in current_rows), ZERO)
    net_salary = sum((to_decimal(r.net_salary) for r in current_rows), ZERO)
    prev_net = sum((to_decimal(r.net_salary) for r in prev_rows), ZERO)
    lifetime_net = sum((to_decimal(r.net_salary) for r in all_rows), ZERO)

    return {
        "selected_month": sel_month,
        "selected_year": sel_year,
        "total_salary": float(total_earnings),
        "total_earnings": float(total_earnings),
        "total_deductions": float(total_deductions),
        "net_salary": float(net_salary),
        "previous_month_salary": float(prev_net),
        "lifetime_net_salary": float(lifetime_net),
        "record_count": len(all_rows),
    }


@router.get("", response_model=SalaryListResponse)
def list_salaries(
    search: Optional[str] = None,
    month: Optional[int] = Query(default=None, ge=1, le=12),
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    sort_by: str = Query(default="salary_date"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(SalaryRecord).filter(SalaryRecord.user_id == current_user.id)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(SalaryRecord.employer_name.ilike(like))
    if month:
        q = q.filter(SalaryRecord.month == month)
    if year:
        q = q.filter(SalaryRecord.year == year)

    sort_cols = {
        "salary_date": SalaryRecord.salary_date,
        "employer_name": SalaryRecord.employer_name,
        "total_earnings": SalaryRecord.total_earnings,
        "total_deductions": SalaryRecord.total_deductions,
        "net_salary": SalaryRecord.net_salary,
        "year": SalaryRecord.year,
    }
    col = sort_cols.get(sort_by, SalaryRecord.salary_date)
    q = q.order_by(asc(col) if sort_order == "asc" else desc(col))

    total = q.count()
    rows = q.offset((page - 1) * page_size).limit(page_size).all()
    return SalaryListResponse(
        items=[_serialize_salary(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{salary_id}", response_model=SalaryResponse)
def get_salary(
    salary_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(SalaryRecord)
        .filter(SalaryRecord.id == salary_id, SalaryRecord.user_id == current_user.id)
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Salary record not found.")
    return _serialize_salary(record)


@router.post("", response_model=SalaryResponse, status_code=status.HTTP_201_CREATED)
def create_salary(
    payload: SalaryCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    duplicate = (
        db.query(SalaryRecord)
        .filter(
            SalaryRecord.user_id == current_user.id,
            SalaryRecord.month == payload.month,
            SalaryRecord.year == payload.year,
            SalaryRecord.employer_name == payload.employer_name,
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A salary record for this employer, month, and year already exists.",
        )

    record = SalaryRecord(
        user_id=current_user.id,
        employer_name=payload.employer_name,
        salary_date=payload.salary_date,
        month=payload.month,
        year=payload.year,
        description=payload.description,
    )
    db.add(record)
    db.flush()
    _compute_and_apply_components(db, current_user.id, record, payload)

    log_audit_event(
        db,
        action="salary_created",
        user_id=current_user.id,
        entity_type="salary_record",
        entity_id=record.id,
        request=request,
    )
    db.commit()
    db.refresh(record)
    return _serialize_salary(record)


@router.put("/{salary_id}", response_model=SalaryResponse)
def update_salary(
    salary_id: int,
    payload: SalaryUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(SalaryRecord)
        .filter(SalaryRecord.id == salary_id, SalaryRecord.user_id == current_user.id)
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Salary record not found.")

    dup = (
        db.query(SalaryRecord)
        .filter(
            SalaryRecord.user_id == current_user.id,
            SalaryRecord.id != salary_id,
            SalaryRecord.month == payload.month,
            SalaryRecord.year == payload.year,
            SalaryRecord.employer_name == payload.employer_name,
        )
        .first()
    )
    if dup:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Another salary record already exists for this employer, month, and year.",
        )

    record.employer_name = payload.employer_name
    record.salary_date = payload.salary_date
    record.month = payload.month
    record.year = payload.year
    record.description = payload.description
    _compute_and_apply_components(db, current_user.id, record, payload)

    log_audit_event(
        db,
        action="salary_updated",
        user_id=current_user.id,
        entity_type="salary_record",
        entity_id=record.id,
        request=request,
    )
    db.commit()
    db.refresh(record)
    return _serialize_salary(record)


@router.delete("/{salary_id}")
def delete_salary(
    salary_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(SalaryRecord)
        .filter(SalaryRecord.id == salary_id, SalaryRecord.user_id == current_user.id)
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Salary record not found.")
    db.delete(record)
    log_audit_event(
        db,
        action="salary_deleted",
        user_id=current_user.id,
        entity_type="salary_record",
        entity_id=salary_id,
        request=request,
    )
    db.commit()
    return {"message": "Salary record deleted successfully."}
