"""Centralized Financial Calculation Service (Section 21).

Single source of truth for all monetary aggregations across Dashboard, Salary,
Income, Expenses, Loans, Analytics, Reports, Saving Goals, and Tracking.
Enforces strict Decimal arithmetic and all 10 non-negotiable accounting rules.
"""

from datetime import date
from decimal import Decimal
from typing import Dict, List, Optional, Tuple

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.expense import ExpenseCategory, ExpenseTransaction
from app.models.income import IncomeRecord
from app.models.loan import EmiPayment, Loan
from app.models.salary import SalaryRecord
from app.models.savings import SavingGoal
from app.models.tracking import MonthlyTrackingTarget
from app.models.transaction import Transaction
from app.utils.dates import MONTH_NAMES, last_n_months, month_bounds
from app.utils.decimals import ZERO, pct_change, pct_of, to_decimal


def sum_salary_net(db: Session, user_id: int, start_date: date, end_date: date) -> Decimal:
    val = (
        db.query(func.coalesce(func.sum(SalaryRecord.net_salary), 0))
        .filter(
            SalaryRecord.user_id == user_id,
            SalaryRecord.salary_date >= start_date,
            SalaryRecord.salary_date <= end_date,
        )
        .scalar()
    )
    return to_decimal(val)


def sum_salary_gross(db: Session, user_id: int, start_date: date, end_date: date) -> Decimal:
    val = (
        db.query(func.coalesce(func.sum(SalaryRecord.total_earnings), 0))
        .filter(
            SalaryRecord.user_id == user_id,
            SalaryRecord.salary_date >= start_date,
            SalaryRecord.salary_date <= end_date,
        )
        .scalar()
    )
    return to_decimal(val)


def sum_additional_income(db: Session, user_id: int, start_date: date, end_date: date) -> Decimal:
    val = (
        db.query(func.coalesce(func.sum(IncomeRecord.amount), 0))
        .filter(
            IncomeRecord.user_id == user_id,
            IncomeRecord.income_date >= start_date,
            IncomeRecord.income_date <= end_date,
        )
        .scalar()
    )
    return to_decimal(val)


def sum_expenses(db: Session, user_id: int, start_date: date, end_date: date) -> Decimal:
    val = (
        db.query(func.coalesce(func.sum(ExpenseTransaction.amount), 0))
        .filter(
            ExpenseTransaction.user_id == user_id,
            ExpenseTransaction.expense_date >= start_date,
            ExpenseTransaction.expense_date <= end_date,
        )
        .scalar()
    )
    return to_decimal(val)


def sum_emi_payments(db: Session, user_id: int, start_date: date, end_date: date) -> Decimal:
    val = (
        db.query(func.coalesce(func.sum(EmiPayment.amount_paid), 0))
        .filter(
            EmiPayment.user_id == user_id,
            EmiPayment.status == "Paid",
            EmiPayment.payment_date >= start_date,
            EmiPayment.payment_date <= end_date,
        )
        .scalar()
    )
    return to_decimal(val)


def count_completed_personal_transactions(
    db: Session, user_id: int, start_date: date, end_date: date
) -> int:
    return (
        db.query(func.count(Transaction.id))
        .filter(
            Transaction.user_id == user_id,
            Transaction.status == "Completed",
            Transaction.transaction_date >= start_date,
            Transaction.transaction_date <= end_date,
        )
        .scalar()
        or 0
    )


def get_period_summary(
    db: Session, user_id: int, start_date: date, end_date: date
) -> Dict[str, Decimal | int]:
    """Compute consistent financial totals for an inclusive [start_date, end_date] range.

    Rules enforced:
    - Total Income = Net Salary + Additional Income (Rule 1: no double counting)
    - Personal transfers (transactions) are excluded from Income/Expenses (Rules 2, 3, 7)
    - Actual Savings = Total Income - Total Expenses (never mixes targets/manual entries, Rules 5, 6)
    """
    salary_income = sum_salary_net(db, user_id, start_date, end_date)
    salary_gross = sum_salary_gross(db, user_id, start_date, end_date)
    additional_income = sum_additional_income(db, user_id, start_date, end_date)
    total_income = to_decimal(salary_income + additional_income)
    total_expenses = sum_expenses(db, user_id, start_date, end_date)
    remaining_balance = to_decimal(total_income - total_expenses)
    actual_savings = remaining_balance
    savings_pct = pct_of(max(actual_savings, ZERO), total_income) if actual_savings > ZERO else ZERO
    loan_payments = sum_emi_payments(db, user_id, start_date, end_date)
    tx_count = count_completed_personal_transactions(db, user_id, start_date, end_date)

    return {
        "salary_income": salary_income,
        "salary_gross": salary_gross,
        "additional_income": additional_income,
        "total_income": total_income,
        "total_expenses": total_expenses,
        "remaining_balance": remaining_balance,
        "total_spent": total_expenses,
        "actual_savings": actual_savings,
        "savings_percentage": savings_pct,
        "loan_payments": loan_payments,
        "transaction_count": tx_count,
    }


def get_month_target(db: Session, user_id: int, year: int, month: int) -> Optional[MonthlyTrackingTarget]:
    return (
        db.query(MonthlyTrackingTarget)
        .filter(
            MonthlyTrackingTarget.user_id == user_id,
            MonthlyTrackingTarget.target_year == year,
            MonthlyTrackingTarget.target_month == month,
        )
        .first()
    )


def get_category_expense_breakdown(
    db: Session, user_id: int, start_date: date, end_date: date
) -> List[Dict]:
    rows = (
        db.query(
            ExpenseCategory.id,
            ExpenseCategory.name,
            ExpenseCategory.icon,
            ExpenseCategory.color,
            func.coalesce(func.sum(ExpenseTransaction.amount), 0).label("total"),
            func.count(ExpenseTransaction.id).label("tx_count"),
        )
        .join(ExpenseTransaction, ExpenseTransaction.category_id == ExpenseCategory.id)
        .filter(
            ExpenseTransaction.user_id == user_id,
            ExpenseTransaction.expense_date >= start_date,
            ExpenseTransaction.expense_date <= end_date,
        )
        .group_by(
            ExpenseCategory.id,
            ExpenseCategory.name,
            ExpenseCategory.icon,
            ExpenseCategory.color,
        )
        .order_by(func.sum(ExpenseTransaction.amount).desc())
        .all()
    )
    grand_total = sum((to_decimal(r.total) for r in rows), ZERO)
    return [
        {
            "category_id": r.id,
            "name": r.name,
            "icon": r.icon,
            "color": r.color,
            "amount": float(to_decimal(r.total)),
            "count": int(r.tx_count or 0),
            "percentage": float(pct_of(to_decimal(r.total), grand_total)),
        }
        for r in rows
    ]


def get_income_source_breakdown(
    db: Session, user_id: int, start_date: date, end_date: date
) -> List[Dict]:
    result = []
    salary_net = sum_salary_net(db, user_id, start_date, end_date)
    if salary_net > ZERO:
        result.append({"source": "Monthly Salary (Net)", "amount": float(salary_net)})

    rows = (
        db.query(
            IncomeRecord.category,
            func.coalesce(func.sum(IncomeRecord.amount), 0).label("total"),
        )
        .filter(
            IncomeRecord.user_id == user_id,
            IncomeRecord.income_date >= start_date,
            IncomeRecord.income_date <= end_date,
        )
        .group_by(IncomeRecord.category)
        .order_by(func.sum(IncomeRecord.amount).desc())
        .all()
    )
    for r in rows:
        result.append({"source": r.category, "amount": float(to_decimal(r.total))})
    return result


def get_monthly_series(
    db: Session,
    user_id: int,
    months: Optional[List[Tuple[int, int]]] = None,
    count: int = 6,
) -> List[Dict]:
    """Build chronological monthly series for charts, tracking, and reports."""
    periods = months if months is not None else last_n_months(count)
    output = []
    for year, month in periods:
        start, end = month_bounds(year, month)
        summary = get_period_summary(db, user_id, start, end)
        target_rec = get_month_target(db, user_id, year, month)
        target_savings = to_decimal(target_rec.desired_savings) if target_rec else ZERO
        target_budget = to_decimal(target_rec.max_expense_budget) if target_rec else ZERO
        achievement = (
            pct_of(max(summary["actual_savings"], ZERO), target_savings)
            if target_savings > ZERO
            else ZERO
        )
        output.append(
            {
                "year": year,
                "month_number": month,
                "month": MONTH_NAMES[month],
                "month_short": MONTH_NAMES[month][:3],
                "label": f"{MONTH_NAMES[month][:3]} {year}",
                "income": float(summary["total_income"]),
                "salary_income": float(summary["salary_income"]),
                "additional_income": float(summary["additional_income"]),
                "expenses": float(summary["total_expenses"]),
                "savings": float(summary["actual_savings"]),
                "savings_percentage": float(summary["savings_percentage"]),
                "target": float(target_savings),
                "expense_budget": float(target_budget),
                "loan_payments": float(summary["loan_payments"]),
                "target_achievement": float(achievement),
            }
        )
    return output


def compute_loan_balances(db: Session, loan: Loan) -> Dict[str, Decimal | int]:
    """Calculate consistent loan repayment totals from recorded Paid EMI payments."""
    payments = (
        db.query(EmiPayment)
        .filter(EmiPayment.loan_id == loan.id, EmiPayment.status == "Paid")
        .all()
    )
    total_paid = sum((to_decimal(p.amount_paid) for p in payments), ZERO)
    if loan.accounting_model == "total_payable":
        total_obligation = to_decimal(loan.monthly_emi * loan.duration_months)
        repaid = total_paid
        outstanding = max(to_decimal(total_obligation - repaid), ZERO)
    else:
        # principal_reduction: reduce original amount using principal_component when provided, else amount_paid
        repaid = sum(
            (
                to_decimal(p.principal_component)
                if p.principal_component is not None
                else to_decimal(p.amount_paid)
                for p in payments
            ),
            ZERO,
        )
        outstanding = max(to_decimal(loan.original_amount - repaid), ZERO)

    return {
        "amount_repaid": to_decimal(repaid),
        "total_paid_all_components": to_decimal(total_paid),
        "outstanding_balance": to_decimal(outstanding),
        "paid_count": len(payments),
    }


def compute_card_metric(current: Decimal, previous: Decimal) -> Dict[str, float]:
    c = to_decimal(current)
    p = to_decimal(previous)
    diff = to_decimal(c - p)
    pct = pct_change(c, p)
    return {
        "current": float(c),
        "previous": float(p),
        "difference": float(diff),
        "percent_change": float(pct),
    }


def get_goal_progress(goal: SavingGoal) -> Dict[str, float]:
    target = to_decimal(goal.target_amount)
    saved = to_decimal(goal.current_saved_amount)
    remaining = max(to_decimal(target - saved), ZERO)
    completion = pct_of(saved, target)
    if completion > Decimal("100.00"):
        completion = Decimal("100.00")
    return {
        "target_amount": float(target),
        "current_saved_amount": float(saved),
        "remaining_amount": float(remaining),
        "completion_percentage": float(completion),
    }
