from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import asc, desc, func, or_
from sqlalchemy.orm import Session

from app.core.audit import log_audit_event
from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.income import IncomeRecord
from app.models.user import User
from app.schemas.income import (
    IncomeCreateRequest,
    IncomeListResponse,
    IncomeResponse,
    IncomeUpdateRequest,
)
from app.services.financial_calculator import (
    compute_card_metric,
    sum_additional_income,
    sum_salary_net,
)
from app.utils.constants import DEFAULT_INCOME_CATEGORIES
from app.utils.dates import previous_period, resolve_date_range
from app.utils.decimals import to_decimal

router = APIRouter(prefix="/income", tags=["Income"])


@router.get("/categories")
def list_income_categories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    custom = (
        db.query(IncomeRecord.category)
        .filter(IncomeRecord.user_id == current_user.id)
        .distinct()
        .all()
    )
    merged = list(DEFAULT_INCOME_CATEGORIES)
    for (cat,) in custom:
        if cat and cat not in merged:
            merged.append(cat)
    return {"categories": merged}


@router.get("/summary")
def get_income_summary(
    preset: str = Query(default="this_month"),
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start, end = resolve_date_range(preset, start_date, end_date)
    p_start, p_end = previous_period(start, end)

    add_curr = sum_additional_income(db, current_user.id, start, end)
    add_prev = sum_additional_income(db, current_user.id, p_start, p_end)
    sal_curr = sum_salary_net(db, current_user.id, start, end)
    sal_prev = sum_salary_net(db, current_user.id, p_start, p_end)
    count = (
        db.query(func.count(IncomeRecord.id))
        .filter(
            IncomeRecord.user_id == current_user.id,
            IncomeRecord.income_date >= start,
            IncomeRecord.income_date <= end,
        )
        .scalar()
        or 0
    )

    by_category = (
        db.query(
            IncomeRecord.category,
            func.coalesce(func.sum(IncomeRecord.amount), 0).label("total"),
            func.count(IncomeRecord.id).label("count"),
        )
        .filter(
            IncomeRecord.user_id == current_user.id,
            IncomeRecord.income_date >= start,
            IncomeRecord.income_date <= end,
        )
        .group_by(IncomeRecord.category)
        .order_by(desc(func.sum(IncomeRecord.amount)))
        .all()
    )

    return {
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "additional_income": compute_card_metric(add_curr, add_prev),
        "salary_income": compute_card_metric(sal_curr, sal_prev),
        "total_income": compute_card_metric(sal_curr + add_curr, sal_prev + add_prev),
        "entry_count": int(count),
        "by_category": [
            {"category": r.category, "amount": float(to_decimal(r.total)), "count": int(r.count)}
            for r in by_category
        ],
    }


@router.get("", response_model=IncomeListResponse)
def list_income(
    search: Optional[str] = None,
    category: Optional[str] = None,
    preset: Optional[str] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    sort_by: str = Query(default="income_date"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(IncomeRecord).filter(IncomeRecord.user_id == current_user.id)

    if search:
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                IncomeRecord.source.ilike(like),
                IncomeRecord.category.ilike(like),
                IncomeRecord.description.ilike(like),
            )
        )
    if category:
        q = q.filter(IncomeRecord.category == category)
    if preset or start_date or end_date:
        s, e = resolve_date_range(preset or "custom", start_date, end_date)
        q = q.filter(IncomeRecord.income_date >= s, IncomeRecord.income_date <= e)

    sort_cols = {
        "income_date": IncomeRecord.income_date,
        "amount": IncomeRecord.amount,
        "source": IncomeRecord.source,
        "category": IncomeRecord.category,
    }
    col = sort_cols.get(sort_by, IncomeRecord.income_date)
    q = q.order_by(asc(col) if sort_order == "asc" else desc(col), desc(IncomeRecord.id))

    total = q.count()
    rows = q.offset((page - 1) * page_size).limit(page_size).all()
    return IncomeListResponse(items=rows, total=total, page=page, page_size=page_size)


@router.get("/{income_id}", response_model=IncomeResponse)
def get_income(
    income_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(IncomeRecord)
        .filter(IncomeRecord.id == income_id, IncomeRecord.user_id == current_user.id)
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Income record not found.")
    return record


@router.post("", response_model=IncomeResponse, status_code=status.HTTP_201_CREATED)
def create_income(
    payload: IncomeCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = IncomeRecord(
        user_id=current_user.id,
        source=payload.source,
        category=payload.category,
        amount=to_decimal(payload.amount),
        income_date=payload.income_date,
        payment_method=payload.payment_method,
        reference_number=payload.reference_number,
        description=payload.description,
    )
    db.add(record)
    db.flush()
    log_audit_event(
        db,
        action="income_created",
        user_id=current_user.id,
        entity_type="income_record",
        entity_id=record.id,
        request=request,
    )
    db.commit()
    db.refresh(record)
    return record


@router.put("/{income_id}", response_model=IncomeResponse)
def update_income(
    income_id: int,
    payload: IncomeUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(IncomeRecord)
        .filter(IncomeRecord.id == income_id, IncomeRecord.user_id == current_user.id)
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Income record not found.")

    record.source = payload.source
    record.category = payload.category
    record.amount = to_decimal(payload.amount)
    record.income_date = payload.income_date
    record.payment_method = payload.payment_method
    record.reference_number = payload.reference_number
    record.description = payload.description

    log_audit_event(
        db,
        action="income_updated",
        user_id=current_user.id,
        entity_type="income_record",
        entity_id=record.id,
        request=request,
    )
    db.commit()
    db.refresh(record)
    return record


@router.delete("/{income_id}")
def delete_income(
    income_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(IncomeRecord)
        .filter(IncomeRecord.id == income_id, IncomeRecord.user_id == current_user.id)
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Income record not found.")
    db.delete(record)
    log_audit_event(
        db,
        action="income_deleted",
        user_id=current_user.id,
        entity_type="income_record",
        entity_id=income_id,
        request=request,
    )
    db.commit()
    return {"message": "Income record deleted successfully."}
