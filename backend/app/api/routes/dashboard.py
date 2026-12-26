from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session, joinedload

from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.calendar import CalendarEvent
from app.models.expense import ExpenseTransaction
from app.models.income import IncomeRecord
from app.models.loan import Loan
from app.models.savings import SavingGoal
from app.models.transaction import Transaction
from app.models.user import User
from app.services.financial_calculator import (
    compute_card_metric,
    compute_loan_balances,
    get_category_expense_breakdown,
    get_goal_progress,
    get_month_target,
    get_monthly_series,
    get_period_summary,
)
from app.utils.dates import previous_period, resolve_date_range, shift_month
from app.utils.decimals import ZERO, to_decimal

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/overview")
def get_dashboard_overview(
    preset: str = Query(default="this_month"),
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start, end = resolve_date_range(preset, start_date, end_date)
    p_start, p_end = previous_period(start, end)

    curr = get_period_summary(db, current_user.id, start, end)
    prev = get_period_summary(db, current_user.id, p_start, p_end)

    # Monthly savings target (for selected month vs previous month)
    curr_target_rec = get_month_target(db, current_user.id, end.year, end.month)
    py, pm = shift_month(end.year, end.month, -1)
    prev_target_rec = get_month_target(db, current_user.id, py, pm)
    curr_target = to_decimal(curr_target_rec.desired_savings) if curr_target_rec else ZERO
    prev_target = to_decimal(prev_target_rec.desired_savings) if prev_target_rec else ZERO

    # Charts
    six_month_series = get_monthly_series(db, current_user.id, count=6)
    expense_categories = get_category_expense_breakdown(db, current_user.id, start, end)

    # Recent activity combining latest expenses, income, and personal transactions
    recent_expenses = (
        db.query(ExpenseTransaction)
        .options(joinedload(ExpenseTransaction.category))
        .filter(ExpenseTransaction.user_id == current_user.id)
        .order_by(desc(ExpenseTransaction.expense_date), desc(ExpenseTransaction.id))
        .limit(5)
        .all()
    )
    recent_income = (
        db.query(IncomeRecord)
        .filter(IncomeRecord.user_id == current_user.id)
        .order_by(desc(IncomeRecord.income_date), desc(IncomeRecord.id))
        .limit(4)
        .all()
    )
    recent_tx = (
        db.query(Transaction)
        .filter(Transaction.user_id == current_user.id)
        .order_by(desc(Transaction.transaction_date), desc(Transaction.id))
        .limit(6)
        .all()
    )

    recent_activity = []
    for e in recent_expenses:
        recent_activity.append(
            {
                "id": f"exp-{e.id}",
                "name": e.title,
                "category": e.category.name if e.category else "Expense",
                "date": e.expense_date.isoformat(),
                "amount": float(to_decimal(e.amount)),
                "type": "Expense",
                "status": "Completed",
            }
        )
    for inc in recent_income:
        recent_activity.append(
            {
                "id": f"inc-{inc.id}",
                "name": inc.source,
                "category": inc.category,
                "date": inc.income_date.isoformat(),
                "amount": float(to_decimal(inc.amount)),
                "type": "Income",
                "status": "Completed",
            }
        )
    for tx in recent_tx[:4]:
        recent_activity.append(
            {
                "id": f"tx-{tx.id}",
                "name": tx.person_name,
                "category": "Personal Transfer",
                "date": tx.transaction_date.isoformat(),
                "amount": float(to_decimal(tx.amount)),
                "type": "Money Sent" if tx.transaction_type == "sent" else "Money Received",
                "status": tx.status,
            }
        )
    recent_activity.sort(key=lambda x: x["date"], reverse=True)

    # Upcoming EMI Payments
    upcoming_loans = (
        db.query(Loan)
        .filter(Loan.user_id == current_user.id, Loan.status == "Active", Loan.next_due_date.isnot(None))
        .order_by(Loan.next_due_date.asc())
        .limit(4)
        .all()
    )
    upcoming_emis = []
    for loan in upcoming_loans:
        bal = compute_loan_balances(db, loan)
        upcoming_emis.append(
            {
                "id": loan.id,
                "loan_name": loan.loan_name,
                "lender_name": loan.lender_name,
                "monthly_emi": float(to_decimal(loan.monthly_emi)),
                "next_due_date": loan.next_due_date.isoformat() if loan.next_due_date else None,
                "outstanding_balance": float(bal["outstanding_balance"]),
            }
        )

    # Upcoming Bills / Reminders
    upcoming_bills = (
        db.query(CalendarEvent)
        .filter(
            CalendarEvent.user_id == current_user.id,
            CalendarEvent.status.in_(["Upcoming", "Overdue"]),
            CalendarEvent.event_date >= date.today(),
        )
        .order_by(CalendarEvent.event_date.asc())
        .limit(5)
        .all()
    )

    # Saving Goals Progress
    goals = (
        db.query(SavingGoal)
        .filter(SavingGoal.user_id == current_user.id, SavingGoal.status == "Active")
        .order_by(SavingGoal.created_at.desc())
        .limit(4)
        .all()
    )

    return {
        "period": {
            "preset": preset,
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
        },
        "cards": {
            "total_income": compute_card_metric(curr["total_income"], prev["total_income"]),
            "total_expenses": compute_card_metric(curr["total_expenses"], prev["total_expenses"]),
            "remaining_balance": compute_card_metric(curr["remaining_balance"], prev["remaining_balance"]),
            "total_spent": compute_card_metric(curr["total_spent"], prev["total_spent"]),
            "actual_savings": compute_card_metric(curr["actual_savings"], prev["actual_savings"]),
            "monthly_target": compute_card_metric(curr_target, prev_target),
        },
        "charts": {
            "monthly_series": six_month_series,
            "expense_categories": expense_categories,
        },
        "recent_activity": recent_activity[:8],
        "recent_transactions": [
            {
                "id": t.id,
                "person_name": t.person_name,
                "transaction_date": t.transaction_date.isoformat(),
                "amount": float(to_decimal(t.amount)),
                "transaction_type": t.transaction_type,
                "status": t.status,
            }
            for t in recent_tx
        ],
        "upcoming_emis": upcoming_emis,
        "upcoming_bills": [
            {
                "id": b.id,
                "title": b.title,
                "category": b.category,
                "event_date": b.event_date.isoformat(),
                "status": b.status,
            }
            for b in upcoming_bills
        ],
        "saving_goals": [
            {
                "id": g.id,
                "goal_name": g.goal_name,
                "target_date": g.target_date.isoformat() if g.target_date else None,
                **get_goal_progress(g),
            }
            for g in goals
        ],
    }
