from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.audit import log_audit_event
from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.savings import SavingGoal, SavingsEntry
from app.models.user import User
from app.services.financial_calculator import get_goal_progress, get_period_summary
from app.utils.dates import month_bounds, shift_month
from app.utils.decimals import ZERO, to_decimal

router = APIRouter(prefix="/savings", tags=["Saving Goals"])


class GoalCreateRequest(BaseModel):
    goal_name: str = Field(..., min_length=1, max_length=180)
    category: Optional[str] = Field(default="Future Savings", max_length=100)
    target_amount: Decimal = Field(..., gt=0)
    current_saved_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    target_date: Optional[date] = None
    description: Optional[str] = None


class GoalUpdateRequest(GoalCreateRequest):
    status: Optional[str] = Field(default="Active", pattern="^(Active|Completed)$")


class SavingsEntryCreateRequest(BaseModel):
    goal_id: int
    amount: Decimal = Field(..., gt=0)
    entry_date: date
    entry_type: str = Field(default="contribution", pattern="^(contribution|withdrawal)$")
    notes: Optional[str] = None


def _serialize_goal(g: SavingGoal) -> dict:
    return {
        "id": g.id,
        "goal_name": g.goal_name,
        "category": g.category,
        "target_date": g.target_date.isoformat() if g.target_date else None,
        "description": g.description,
        "status": g.status,
        **get_goal_progress(g),
        "created_at": g.created_at.isoformat() if g.created_at else None,
    }


@router.get("/overview")
def savings_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    ms, me = month_bounds(today.year, today.month)
    py, pm = shift_month(today.year, today.month, -1)
    ps, pe = month_bounds(py, pm)

    this_month = get_period_summary(db, current_user.id, ms, me)
    prev_month = get_period_summary(db, current_user.id, ps, pe)

    goals = db.query(SavingGoal).filter(SavingGoal.user_id == current_user.id).all()
    active_count = sum(1 for g in goals if g.status == "Active")
    completed_count = sum(1 for g in goals if g.status == "Completed")
    manual_total = sum((to_decimal(g.current_saved_amount) for g in goals), ZERO)

    return {
        "this_month_actual_savings": float(this_month["actual_savings"]),
        "previous_month_actual_savings": float(prev_month["actual_savings"]),
        "active_goals": active_count,
        "completed_goals": completed_count,
        "total_manual_goal_savings": float(manual_total),
    }


@router.get("/goals")
def list_goals(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goals = (
        db.query(SavingGoal)
        .filter(SavingGoal.user_id == current_user.id)
        .order_by(SavingGoal.status.asc(), desc(SavingGoal.created_at))
        .all()
    )
    return [_serialize_goal(g) for g in goals]


@router.post("/goals", status_code=status.HTTP_201_CREATED)
def create_goal(
    payload: GoalCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    saved = to_decimal(payload.current_saved_amount)
    target = to_decimal(payload.target_amount)
    goal = SavingGoal(
        user_id=current_user.id,
        goal_name=payload.goal_name.strip(),
        category=payload.category or "Future Savings",
        target_amount=target,
        current_saved_amount=saved,
        target_date=payload.target_date,
        description=payload.description,
        status="Completed" if saved >= target else "Active",
    )
    db.add(goal)
    db.flush()
    log_audit_event(
        db, action="saving_goal_created", user_id=current_user.id, entity_type="saving_goal", entity_id=goal.id, request=request
    )
    db.commit()
    db.refresh(goal)
    return _serialize_goal(goal)


@router.put("/goals/{goal_id}")
def update_goal(
    goal_id: int,
    payload: GoalUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goal = (
        db.query(SavingGoal)
        .filter(SavingGoal.id == goal_id, SavingGoal.user_id == current_user.id)
        .first()
    )
    if not goal:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saving goal not found.")

    saved = to_decimal(payload.current_saved_amount)
    target = to_decimal(payload.target_amount)
    goal.goal_name = payload.goal_name.strip()
    goal.category = payload.category or "Future Savings"
    goal.target_amount = target
    goal.current_saved_amount = saved
    goal.target_date = payload.target_date
    goal.description = payload.description
    goal.status = payload.status or ("Completed" if saved >= target else "Active")

    log_audit_event(
        db, action="saving_goal_updated", user_id=current_user.id, entity_type="saving_goal", entity_id=goal.id, request=request
    )
    db.commit()
    db.refresh(goal)
    return _serialize_goal(goal)


@router.delete("/goals/{goal_id}")
def delete_goal(
    goal_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goal = (
        db.query(SavingGoal)
        .filter(SavingGoal.id == goal_id, SavingGoal.user_id == current_user.id)
        .first()
    )
    if not goal:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saving goal not found.")
    db.delete(goal)
    log_audit_event(
        db, action="saving_goal_deleted", user_id=current_user.id, entity_type="saving_goal", entity_id=goal_id, request=request
    )
    db.commit()
    return {"message": "Saving goal deleted successfully."}


@router.get("/entries")
def list_entries(
    goal_id: Optional[int] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(SavingsEntry).filter(SavingsEntry.user_id == current_user.id)
    if goal_id:
        q = q.filter(SavingsEntry.goal_id == goal_id)
    entries = q.order_by(desc(SavingsEntry.entry_date), desc(SavingsEntry.id)).limit(100).all()
    return [
        {
            "id": e.id,
            "goal_id": e.goal_id,
            "goal_name": e.goal.goal_name if e.goal else "",
            "amount": float(to_decimal(e.amount)),
            "entry_date": e.entry_date.isoformat(),
            "entry_type": e.entry_type,
            "notes": e.notes,
        }
        for e in entries
    ]


@router.post("/entries", status_code=status.HTTP_201_CREATED)
def add_entry(
    payload: SavingsEntryCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Record a manual goal contribution/withdrawal (strictly separate from Actual Savings = Income - Expenses)."""
    goal = (
        db.query(SavingGoal)
        .filter(SavingGoal.id == payload.goal_id, SavingGoal.user_id == current_user.id)
        .first()
    )
    if not goal:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saving goal not found.")

    amt = to_decimal(payload.amount)
    current = to_decimal(goal.current_saved_amount)
    if payload.entry_type == "withdrawal":
        if amt > current:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Withdrawal amount exceeds current saved amount for this goal.",
            )
        goal.current_saved_amount = to_decimal(current - amt)
    else:
        goal.current_saved_amount = to_decimal(current + amt)

    goal.status = "Completed" if to_decimal(goal.current_saved_amount) >= to_decimal(goal.target_amount) else "Active"

    entry = SavingsEntry(
        goal_id=goal.id,
        user_id=current_user.id,
        amount=amt,
        entry_date=payload.entry_date,
        entry_type=payload.entry_type,
        notes=payload.notes,
    )
    db.add(entry)
    db.flush()
    log_audit_event(
        db,
        action="savings_entry_added",
        user_id=current_user.id,
        entity_type="savings_entry",
        entity_id=entry.id,
        request=request,
        details={"goal_id": goal.id, "type": payload.entry_type},
    )
    db.commit()
    return {"message": "Savings entry recorded.", "goal": _serialize_goal(goal)}
