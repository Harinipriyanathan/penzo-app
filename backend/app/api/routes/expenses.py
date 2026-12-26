from datetime import date, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import asc, desc, func, or_
from sqlalchemy.orm import Session, joinedload

from app.core.audit import log_audit_event
from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.expense import ExpenseCategory, ExpenseTransaction
from app.models.user import User
from app.schemas.expense import (
    ExpenseCategoryCreate,
    ExpenseCategoryResponse,
    ExpenseCategoryUpdate,
    ExpenseCreateRequest,
    ExpenseListResponse,
    ExpenseResponse,
    ExpenseUpdateRequest,
)
from app.services.financial_calculator import (
    compute_card_metric,
    get_category_expense_breakdown,
    sum_expenses,
)
from app.utils.dates import month_bounds, previous_period, resolve_date_range, shift_month
from app.utils.decimals import ZERO, pct_of, to_decimal

router = APIRouter(prefix="/expenses", tags=["Expenses"])


def _serialize_expense(e: ExpenseTransaction) -> ExpenseResponse:
    return ExpenseResponse(
        id=e.id,
        category_id=e.category_id,
        category_name=e.category.name if e.category else "Uncategorized",
        category_icon=e.category.icon if e.category else "tag",
        category_color=e.category.color if e.category else "#64748b",
        title=e.title,
        amount=float(to_decimal(e.amount)),
        expense_date=e.expense_date,
        expense_time=e.expense_time,
        payment_method=e.payment_method,
        merchant_or_description=e.merchant_or_description,
        notes=e.notes,
        linked_transaction_id=e.linked_transaction_id,
        linked_emi_payment_id=e.linked_emi_payment_id,
        created_at=e.created_at,
        updated_at=e.updated_at,
    )


@router.get("/categories", response_model=List[ExpenseCategoryResponse])
def list_categories(
    include_inactive: bool = False,
    preset: str = Query(default="this_month"),
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start, end = resolve_date_range(preset, start_date, end_date)
    q = db.query(ExpenseCategory).filter(ExpenseCategory.user_id == current_user.id)
    if not include_inactive:
        q = q.filter(ExpenseCategory.is_active.is_(True))
    categories = q.order_by(ExpenseCategory.display_order, ExpenseCategory.name).all()

    stats_rows = (
        db.query(
            ExpenseTransaction.category_id,
            func.coalesce(func.sum(ExpenseTransaction.amount), 0).label("total"),
            func.count(ExpenseTransaction.id).label("cnt"),
        )
        .filter(
            ExpenseTransaction.user_id == current_user.id,
            ExpenseTransaction.expense_date >= start,
            ExpenseTransaction.expense_date <= end,
        )
        .group_by(ExpenseTransaction.category_id)
        .all()
    )
    stats_map = {r.category_id: (to_decimal(r.total), int(r.cnt)) for r in stats_rows}
    grand_total = sum((v[0] for v in stats_map.values()), ZERO)

    return [
        ExpenseCategoryResponse(
            id=cat.id,
            name=cat.name,
            icon=cat.icon,
            color=cat.color,
            is_default=cat.is_default,
            is_active=cat.is_active,
            monthly_budget_hint=float(to_decimal(cat.monthly_budget_hint))
            if cat.monthly_budget_hint is not None
            else None,
            display_order=cat.display_order,
            total_spent=float(stats_map.get(cat.id, (ZERO, 0))[0]),
            transaction_count=stats_map.get(cat.id, (ZERO, 0))[1],
            percentage=float(pct_of(stats_map.get(cat.id, (ZERO, 0))[0], grand_total)),
        )
        for cat in categories
    ]


@router.post("/categories", response_model=ExpenseCategoryResponse, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: ExpenseCategoryCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    exists = (
        db.query(ExpenseCategory)
        .filter(ExpenseCategory.user_id == current_user.id, ExpenseCategory.name == payload.name)
        .first()
    )
    if exists:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Category already exists.")

    max_order = (
        db.query(func.coalesce(func.max(ExpenseCategory.display_order), 0))
        .filter(ExpenseCategory.user_id == current_user.id)
        .scalar()
        or 0
    )
    cat = ExpenseCategory(
        user_id=current_user.id,
        name=payload.name,
        icon=payload.icon,
        color=payload.color,
        is_default=False,
        is_active=True,
        monthly_budget_hint=payload.monthly_budget_hint,
        display_order=int(max_order) + 1,
    )
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return ExpenseCategoryResponse(
        id=cat.id,
        name=cat.name,
        icon=cat.icon,
        color=cat.color,
        is_default=cat.is_default,
        is_active=cat.is_active,
        monthly_budget_hint=float(cat.monthly_budget_hint) if cat.monthly_budget_hint is not None else None,
        display_order=cat.display_order,
    )


@router.put("/categories/{category_id}", response_model=ExpenseCategoryResponse)
def update_category(
    category_id: int,
    payload: ExpenseCategoryUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cat = (
        db.query(ExpenseCategory)
        .filter(ExpenseCategory.id == category_id, ExpenseCategory.user_id == current_user.id)
        .first()
    )
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")

    if payload.name is not None and payload.name.strip() != cat.name:
        dup = (
            db.query(ExpenseCategory)
            .filter(
                ExpenseCategory.user_id == current_user.id,
                ExpenseCategory.name == payload.name.strip(),
                ExpenseCategory.id != category_id,
            )
            .first()
        )
        if dup:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Category name already in use.")
        cat.name = payload.name.strip()
    if payload.icon is not None:
        cat.icon = payload.icon
    if payload.color is not None:
        cat.color = payload.color
    if payload.is_active is not None:
        cat.is_active = payload.is_active
    if payload.monthly_budget_hint is not None:
        cat.monthly_budget_hint = payload.monthly_budget_hint

    db.commit()
    db.refresh(cat)
    return ExpenseCategoryResponse(
        id=cat.id,
        name=cat.name,
        icon=cat.icon,
        color=cat.color,
        is_default=cat.is_default,
        is_active=cat.is_active,
        monthly_budget_hint=float(cat.monthly_budget_hint) if cat.monthly_budget_hint is not None else None,
        display_order=cat.display_order,
    )


@router.get("/categories/{category_id}/details")
def get_category_details(
    category_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cat = (
        db.query(ExpenseCategory)
        .filter(ExpenseCategory.id == category_id, ExpenseCategory.user_id == current_user.id)
        .first()
    )
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")

    today = date.today()
    m_start, m_end = month_bounds(today.year, today.month)
    py, pm = shift_month(today.year, today.month, -1)
    pm_start, pm_end = month_bounds(py, pm)
    seven_days_ago = today - timedelta(days=6)

    def _sum_range(s: date, e: date):
        return to_decimal(
            db.query(func.coalesce(func.sum(ExpenseTransaction.amount), 0))
            .filter(
                ExpenseTransaction.user_id == current_user.id,
                ExpenseTransaction.category_id == category_id,
                ExpenseTransaction.expense_date >= s,
                ExpenseTransaction.expense_date <= e,
            )
            .scalar()
        )

    total_all = to_decimal(
        db.query(func.coalesce(func.sum(ExpenseTransaction.amount), 0))
        .filter(
            ExpenseTransaction.user_id == current_user.id,
            ExpenseTransaction.category_id == category_id,
        )
        .scalar()
    )
    monthly_total = _sum_range(m_start, m_end)
    prev_month_total = _sum_range(pm_start, pm_end)

    recent_7d = (
        db.query(ExpenseTransaction)
        .options(joinedload(ExpenseTransaction.category))
        .filter(
            ExpenseTransaction.user_id == current_user.id,
            ExpenseTransaction.category_id == category_id,
            ExpenseTransaction.expense_date >= seven_days_ago,
            ExpenseTransaction.expense_date <= today,
        )
        .order_by(desc(ExpenseTransaction.expense_date), desc(ExpenseTransaction.id))
        .all()
    )

    return {
        "category": {
            "id": cat.id,
            "name": cat.name,
            "icon": cat.icon,
            "color": cat.color,
            "monthly_budget_hint": float(cat.monthly_budget_hint) if cat.monthly_budget_hint is not None else None,
        },
        "total_spending": float(total_all),
        "monthly_comparison": compute_card_metric(monthly_total, prev_month_total),
        "recent_7_day_transactions": [_serialize_expense(e) for e in recent_7d],
    }


@router.get("/summary")
def get_expense_summary(
    preset: str = Query(default="this_month"),
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start, end = resolve_date_range(preset, start_date, end_date)
    p_start, p_end = previous_period(start, end)
    curr = sum_expenses(db, current_user.id, start, end)
    prev = sum_expenses(db, current_user.id, p_start, p_end)
    count = (
        db.query(func.count(ExpenseTransaction.id))
        .filter(
            ExpenseTransaction.user_id == current_user.id,
            ExpenseTransaction.expense_date >= start,
            ExpenseTransaction.expense_date <= end,
        )
        .scalar()
        or 0
    )
    return {
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "total_expenses": compute_card_metric(curr, prev),
        "transaction_count": int(count),
        "by_category": get_category_expense_breakdown(db, current_user.id, start, end),
    }


@router.get("", response_model=ExpenseListResponse)
def list_expenses(
    search: Optional[str] = None,
    category_id: Optional[int] = None,
    payment_method: Optional[str] = None,
    preset: Optional[str] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    sort_by: str = Query(default="expense_date"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=15, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = (
        db.query(ExpenseTransaction)
        .options(joinedload(ExpenseTransaction.category))
        .filter(ExpenseTransaction.user_id == current_user.id)
    )

    if search:
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                ExpenseTransaction.title.ilike(like),
                ExpenseTransaction.merchant_or_description.ilike(like),
                ExpenseTransaction.notes.ilike(like),
            )
        )
    if category_id:
        q = q.filter(ExpenseTransaction.category_id == category_id)
    if payment_method:
        q = q.filter(ExpenseTransaction.payment_method == payment_method)
    if preset or start_date or end_date:
        s, e = resolve_date_range(preset or "custom", start_date, end_date)
        q = q.filter(ExpenseTransaction.expense_date >= s, ExpenseTransaction.expense_date <= e)

    sort_cols = {
        "expense_date": ExpenseTransaction.expense_date,
        "amount": ExpenseTransaction.amount,
        "title": ExpenseTransaction.title,
    }
    col = sort_cols.get(sort_by, ExpenseTransaction.expense_date)
    q = q.order_by(asc(col) if sort_order == "asc" else desc(col), desc(ExpenseTransaction.id))

    total = q.count()
    rows = q.offset((page - 1) * page_size).limit(page_size).all()
    return ExpenseListResponse(
        items=[_serialize_expense(e) for e in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{expense_id}", response_model=ExpenseResponse)
def get_expense(
    expense_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    e = (
        db.query(ExpenseTransaction)
        .options(joinedload(ExpenseTransaction.category))
        .filter(ExpenseTransaction.id == expense_id, ExpenseTransaction.user_id == current_user.id)
        .first()
    )
    if not e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Expense not found.")
    return _serialize_expense(e)


@router.post("", response_model=ExpenseResponse, status_code=status.HTTP_201_CREATED)
def create_expense(
    payload: ExpenseCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cat = (
        db.query(ExpenseCategory)
        .filter(ExpenseCategory.id == payload.category_id, ExpenseCategory.user_id == current_user.id)
        .first()
    )
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Expense category not found.")

    expense = ExpenseTransaction(
        user_id=current_user.id,
        category_id=cat.id,
        title=payload.title.strip(),
        amount=to_decimal(payload.amount),
        expense_date=payload.expense_date,
        expense_time=payload.expense_time,
        payment_method=payload.payment_method,
        merchant_or_description=payload.merchant_or_description,
        notes=payload.notes,
    )
    db.add(expense)
    db.flush()
    log_audit_event(
        db,
        action="expense_created",
        user_id=current_user.id,
        entity_type="expense_transaction",
        entity_id=expense.id,
        request=request,
    )
    db.commit()
    db.refresh(expense)
    return _serialize_expense(expense)


@router.put("/{expense_id}", response_model=ExpenseResponse)
def update_expense(
    expense_id: int,
    payload: ExpenseUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    expense = (
        db.query(ExpenseTransaction)
        .filter(ExpenseTransaction.id == expense_id, ExpenseTransaction.user_id == current_user.id)
        .first()
    )
    if not expense:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Expense not found.")

    cat = (
        db.query(ExpenseCategory)
        .filter(ExpenseCategory.id == payload.category_id, ExpenseCategory.user_id == current_user.id)
        .first()
    )
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Expense category not found.")

    expense.category_id = cat.id
    expense.title = payload.title.strip()
    expense.amount = to_decimal(payload.amount)
    expense.expense_date = payload.expense_date
    expense.expense_time = payload.expense_time
    expense.payment_method = payload.payment_method
    expense.merchant_or_description = payload.merchant_or_description
    expense.notes = payload.notes

    log_audit_event(
        db,
        action="expense_updated",
        user_id=current_user.id,
        entity_type="expense_transaction",
        entity_id=expense.id,
        request=request,
    )
    db.commit()
    db.refresh(expense)
    return _serialize_expense(expense)


@router.delete("/{expense_id}")
def delete_expense(
    expense_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    expense = (
        db.query(ExpenseTransaction)
        .filter(ExpenseTransaction.id == expense_id, ExpenseTransaction.user_id == current_user.id)
        .first()
    )
    if not expense:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Expense not found.")

    # Reset linked transfer flag if this expense was converted from a personal transaction
    if expense.linked_transaction_id:
        from app.models.transaction import Transaction
        tx = db.query(Transaction).filter(Transaction.id == expense.linked_transaction_id).first()
        if tx:
            tx.categorized_as_expense = False

    db.delete(expense)
    log_audit_event(
        db,
        action="expense_deleted",
        user_id=current_user.id,
        entity_type="expense_transaction",
        entity_id=expense_id,
        request=request,
    )
    db.commit()
    return {"message": "Expense deleted successfully."}
