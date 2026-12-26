from datetime import date
from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.audit import log_audit_event
from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.tracking import MonthlyTrackingTarget, TrackingSuggestionStatus
from app.models.user import User
from app.services.financial_calculator import (
    compute_card_metric,
    get_category_expense_breakdown,
    get_month_target,
    get_monthly_series,
    get_period_summary,
)
from app.utils.constants import DEFAULT_SUGGESTION_ACTION, SAVING_SUGGESTION_RULES
from app.utils.dates import MONTH_NAMES, month_bounds, shift_month
from app.utils.decimals import ZERO, pct_of, to_decimal

router = APIRouter(prefix="/tracking", tags=["Tracking"])


class TargetUpsertRequest(BaseModel):
    target_month: int = Field(..., ge=1, le=12)
    target_year: int = Field(..., ge=2000, le=2100)
    expected_income: Decimal = Field(default=Decimal("0.00"), ge=0)
    max_expense_budget: Decimal = Field(..., ge=0)
    desired_savings: Decimal = Field(default=Decimal("0.00"), ge=0)
    notes: Optional[str] = None


class SuggestionStatusRequest(BaseModel):
    status: str = Field(..., pattern="^(Active|Reviewed|Not Relevant)$")
    month: Optional[int] = Field(default=None, ge=1, le=12)
    year: Optional[int] = Field(default=None, ge=2000, le=2100)
    category_name: Optional[str] = None
    notes: Optional[str] = None


def _build_target_progress(db: Session, user_id: int, target: MonthlyTrackingTarget) -> dict:
    s, e = month_bounds(target.target_year, target.target_month)
    py, pm = shift_month(target.target_year, target.target_month, -1)
    ps, pe = month_bounds(py, pm)

    curr = get_period_summary(db, user_id, s, e)
    prev = get_period_summary(db, user_id, ps, pe)

    budget = to_decimal(target.max_expense_budget)
    curr_exp = to_decimal(curr["total_expenses"])
    prev_exp = to_decimal(prev["total_expenses"])
    remaining_budget = to_decimal(budget - curr_exp)
    amount_reduced = to_decimal(prev_exp - curr_exp)
    achievement = pct_of(curr_exp, budget) if budget > ZERO else ZERO

    if budget > ZERO and curr_exp <= budget and (prev_exp == ZERO or curr_exp <= prev_exp):
        target_status = "Target Achieved" if curr_exp < budget and curr_exp > ZERO else "On Track"
    elif budget > ZERO and curr_exp > budget:
        target_status = "Needs Attention"
    else:
        target_status = "On Track"

    return {
        "id": target.id,
        "target_month": target.target_month,
        "target_year": target.target_year,
        "month_label": f"{MONTH_NAMES[target.target_month]} {target.target_year}",
        "expected_income": float(to_decimal(target.expected_income)),
        "max_expense_budget": float(budget),
        "desired_savings": float(to_decimal(target.desired_savings)),
        "notes": target.notes,
        "previous_month_expenses": float(prev_exp),
        "current_month_expenses": float(curr_exp),
        "remaining_budget": float(remaining_budget),
        "amount_reduced": float(amount_reduced),
        "target_achievement_percentage": float(min(achievement, Decimal("100.00"))),
        "utilization_percentage": float(achievement),
        "status": target_status,
    }


@router.get("/overview")
def tracking_overview(
    month: Optional[int] = Query(default=None, ge=1, le=12),
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    sel_y = year or today.year
    sel_m = month or today.month
    py, pm = shift_month(sel_y, sel_m, -1)

    cs, ce = month_bounds(sel_y, sel_m)
    ps, pe = month_bounds(py, pm)
    curr = get_period_summary(db, current_user.id, cs, ce)
    prev = get_period_summary(db, current_user.id, ps, pe)

    c_target_rec = get_month_target(db, current_user.id, sel_y, sel_m)
    p_target_rec = get_month_target(db, current_user.id, py, pm)
    c_target = to_decimal(c_target_rec.desired_savings) if c_target_rec else ZERO
    p_target = to_decimal(p_target_rec.desired_savings) if p_target_rec else ZERO

    return {
        "selected_month": sel_m,
        "selected_year": sel_y,
        "label": f"{MONTH_NAMES[sel_m]} {sel_y}",
        "cards": {
            "monthly_income": compute_card_metric(curr["total_income"], prev["total_income"]),
            "monthly_expenses": compute_card_metric(curr["total_expenses"], prev["total_expenses"]),
            "monthly_savings": compute_card_metric(curr["actual_savings"], prev["actual_savings"]),
            "monthly_target": compute_card_metric(c_target, p_target),
        },
    }


@router.get("/six-month-summary")
def six_month_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Dynamic latest 6 months grouped bar chart data (Section 15.2)."""
    return get_monthly_series(db, current_user.id, count=6)


@router.get("/monthly-comparison")
def monthly_comparison(
    month: Optional[int] = Query(default=None, ge=1, le=12),
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    sel_y = year or today.year
    sel_m = month or today.month
    py, pm = shift_month(sel_y, sel_m, -1)

    cs, ce = month_bounds(sel_y, sel_m)
    ps, pe = month_bounds(py, pm)
    curr = get_period_summary(db, current_user.id, cs, ce)
    prev = get_period_summary(db, current_user.id, ps, pe)

    c_t = get_month_target(db, current_user.id, sel_y, sel_m)
    p_t = get_month_target(db, current_user.id, py, pm)
    c_target = to_decimal(c_t.desired_savings) if c_t else ZERO
    p_target = to_decimal(p_t.desired_savings) if p_t else ZERO

    return {
        "current_label": f"{MONTH_NAMES[sel_m]} {sel_y}",
        "previous_label": f"{MONTH_NAMES[pm]} {py}",
        "metrics": [
            {"label": "Income", "invert": False, **compute_card_metric(curr["total_income"], prev["total_income"])},
            {"label": "Expenses", "invert": True, **compute_card_metric(curr["total_expenses"], prev["total_expenses"])},
            {"label": "Actual Savings", "invert": False, **compute_card_metric(curr["actual_savings"], prev["actual_savings"])},
            {"label": "Savings Target", "invert": False, **compute_card_metric(c_target, p_target)},
        ],
        "category_breakdown": get_category_expense_breakdown(db, current_user.id, cs, ce),
    }


@router.get("/targets")
def list_targets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    targets = (
        db.query(MonthlyTrackingTarget)
        .filter(MonthlyTrackingTarget.user_id == current_user.id)
        .order_by(desc(MonthlyTrackingTarget.target_year), desc(MonthlyTrackingTarget.target_month))
        .all()
    )
    return [_build_target_progress(db, current_user.id, t) for t in targets]


@router.post("/targets", status_code=status.HTTP_201_CREATED)
def create_target(
    payload: TargetUpsertRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = (
        db.query(MonthlyTrackingTarget)
        .filter(
            MonthlyTrackingTarget.user_id == current_user.id,
            MonthlyTrackingTarget.target_month == payload.target_month,
            MonthlyTrackingTarget.target_year == payload.target_year,
        )
        .first()
    )
    if existing:
        existing.expected_income = to_decimal(payload.expected_income)
        existing.max_expense_budget = to_decimal(payload.max_expense_budget)
        existing.desired_savings = to_decimal(payload.desired_savings)
        existing.notes = payload.notes
        target = existing
    else:
        target = MonthlyTrackingTarget(
            user_id=current_user.id,
            target_month=payload.target_month,
            target_year=payload.target_year,
            expected_income=to_decimal(payload.expected_income),
            max_expense_budget=to_decimal(payload.max_expense_budget),
            desired_savings=to_decimal(payload.desired_savings),
            notes=payload.notes,
        )
        db.add(target)
    db.flush()
    log_audit_event(
        db, action="tracking_target_saved", user_id=current_user.id, entity_type="monthly_tracking_target", entity_id=target.id, request=request
    )
    db.commit()
    db.refresh(target)
    return _build_target_progress(db, current_user.id, target)


@router.put("/targets/{target_id}")
def update_target(
    target_id: int,
    payload: TargetUpsertRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = (
        db.query(MonthlyTrackingTarget)
        .filter(
            MonthlyTrackingTarget.id == target_id,
            MonthlyTrackingTarget.user_id == current_user.id,
        )
        .first()
    )
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target not found.")
    target.target_month = payload.target_month
    target.target_year = payload.target_year
    target.expected_income = to_decimal(payload.expected_income)
    target.max_expense_budget = to_decimal(payload.max_expense_budget)
    target.desired_savings = to_decimal(payload.desired_savings)
    target.notes = payload.notes
    log_audit_event(
        db, action="tracking_target_updated", user_id=current_user.id, entity_type="monthly_tracking_target", entity_id=target.id, request=request
    )
    db.commit()
    db.refresh(target)
    return _build_target_progress(db, current_user.id, target)


@router.delete("/targets/{target_id}")
def delete_target(
    target_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = (
        db.query(MonthlyTrackingTarget)
        .filter(
            MonthlyTrackingTarget.id == target_id,
            MonthlyTrackingTarget.user_id == current_user.id,
        )
        .first()
    )
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target not found.")
    db.delete(target)
    log_audit_event(
        db, action="tracking_target_deleted", user_id=current_user.id, entity_type="monthly_tracking_target", entity_id=target_id, request=request
    )
    db.commit()
    return {"message": "Target deleted successfully."}


@router.get("/suggestions")
def get_saving_suggestions(
    month: Optional[int] = Query(default=None, ge=1, le=12),
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Pure rule-based saving suggestions (NO AI/ML). Compares current vs previous month by category."""
    today = date.today()
    sel_y = year or today.year
    sel_m = month or today.month
    py, pm = shift_month(sel_y, sel_m, -1)

    cs, ce = month_bounds(sel_y, sel_m)
    ps, pe = month_bounds(py, pm)

    curr_map = {r["name"]: to_decimal(r["amount"]) for r in get_category_expense_breakdown(db, current_user.id, cs, ce)}
    prev_map = {r["name"]: to_decimal(r["amount"]) for r in get_category_expense_breakdown(db, current_user.id, ps, pe)}

    saved_statuses = {
        s.suggestion_key: s
        for s in db.query(TrackingSuggestionStatus)
        .filter(
            TrackingSuggestionStatus.user_id == current_user.id,
            TrackingSuggestionStatus.year == sel_y,
            TrackingSuggestionStatus.month == sel_m,
        )
        .all()
    }

    suggestions = []
    for cat_name, curr_amt in curr_map.items():
        prev_amt = prev_map.get(cat_name, ZERO)
        diff = to_decimal(curr_amt - prev_amt)
        if diff > ZERO:
            key = f"{sel_y}-{sel_m:02d}:{cat_name}"
            st = saved_statuses.get(key)
            suggestions.append(
                {
                    "id": key,
                    "month": sel_m,
                    "year": sel_y,
                    "category": cat_name,
                    "previous_amount": float(prev_amt),
                    "current_amount": float(curr_amt),
                    "difference": float(diff),
                    "suggested_action": SAVING_SUGGESTION_RULES.get(cat_name, DEFAULT_SUGGESTION_ACTION),
                    "status": st.status if st else "Active",
                }
            )
    suggestions.sort(key=lambda x: x["difference"], reverse=True)
    return suggestions


@router.put("/suggestions/{suggestion_key:path}/status")
def update_suggestion_status(
    suggestion_key: str,
    payload: SuggestionStatusRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    parts = suggestion_key.split(":", 1)
    ym = parts[0].split("-") if len(parts) == 2 else []
    yr = payload.year or (int(ym[0]) if len(ym) == 2 and ym[0].isdigit() else date.today().year)
    mo = payload.month or (int(ym[1]) if len(ym) == 2 and ym[1].isdigit() else date.today().month)
    cat = payload.category_name or (parts[1] if len(parts) == 2 else "General")

    rec = (
        db.query(TrackingSuggestionStatus)
        .filter(
            TrackingSuggestionStatus.user_id == current_user.id,
            TrackingSuggestionStatus.suggestion_key == suggestion_key,
        )
        .first()
    )
    if rec:
        rec.status = payload.status
        rec.notes = payload.notes
    else:
        rec = TrackingSuggestionStatus(
            user_id=current_user.id,
            suggestion_key=suggestion_key,
            year=yr,
            month=mo,
            category_name=cat,
            status=payload.status,
            notes=payload.notes,
        )
        db.add(rec)
    db.commit()
    return {"id": suggestion_key, "status": rec.status}


@router.get("/history")
def tracking_history(
    months: int = Query(default=12, ge=1, le=36),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    series = get_monthly_series(db, current_user.id, count=months)
    series.reverse()
    return series
