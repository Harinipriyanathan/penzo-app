from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import re
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy.orm import Session

from app.core.audit import log_audit_event
from app.core.dependencies import get_current_user
from app.core.security import mask_account_number
from app.database.session import get_db
from app.models.calendar import CalendarEvent, NotificationPreference
from app.models.expense import ExpenseCategory, ExpenseTransaction
from app.models.income import IncomeRecord
from app.models.loan import EmiPayment, Loan
from app.models.salary import SalaryComponent, SalaryRecord
from app.models.savings import SavingGoal, SavingsEntry
from app.models.settings import BankAccount, PaymentCard, UserSetting
from app.models.tracking import MonthlyTrackingTarget
from app.models.transaction import Transaction
from app.models.user import User
from app.services.financial_calculator import (
    compute_card_metric,
    get_category_expense_breakdown,
    sum_expenses,
)
from app.utils.constants import DEFAULT_DASHBOARD_CARDS, DEFAULT_SIDEBAR_ITEMS
from app.utils.decimals import to_decimal

router = APIRouter(prefix="/settings", tags=["Settings"])


class SettingsUpdateRequest(BaseModel):
    theme: Optional[str] = Field(default=None, pattern="^(light|dark|sage|lavender|system)$")
    language: Optional[str] = Field(default=None, pattern="^(en|ta)$")
    currency_display: Optional[str] = Field(default=None, max_length=10)
    date_format: Optional[str] = Field(default=None, max_length=20)
    default_dashboard_range: Optional[str] = Field(default=None, max_length=30)
    sidebar_collapsed: Optional[bool] = None
    visible_sidebar_items: Optional[List[str]] = None
    visible_dashboard_cards: Optional[List[str]] = None
    chart_preferences: Optional[Dict[str, Any]] = None
    table_sort_preferences: Optional[Dict[str, Any]] = None


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    mobile_number: str = Field(..., min_length=8, max_length=20)

    @field_validator("mobile_number")
    @classmethod
    def clean_mobile(cls, v: str) -> str:
        digits = re.sub(r"[\s\-()]", "", v.strip())
        if not re.fullmatch(r"\+?\d{10,15}", digits):
            raise ValueError("Enter a valid mobile number (10 to 15 digits).")
        return digits


class NotificationPrefsUpdateRequest(BaseModel):
    salary_reminders: bool
    bill_reminders: bool
    emi_reminders: bool
    calendar_notifications: bool
    security_alerts: bool
    weekly_expense_summary: bool
    browser_notifications: bool


class BankAccountCreateRequest(BaseModel):
    bank_name: str = Field(..., min_length=1, max_length=120)
    account_nickname: str = Field(..., min_length=1, max_length=100)
    account_type: str = Field(default="Savings", pattern="^(Savings|Salary|Current)$")
    account_number: str = Field(..., min_length=4, max_length=32)
    ifsc_code: Optional[str] = Field(default=None, max_length=20)
    is_primary: bool = False


class PaymentCardCreateRequest(BaseModel):
    card_nickname: str = Field(..., min_length=1, max_length=100)
    bank_name: str = Field(..., min_length=1, max_length=120)
    card_type: str = Field(default="Debit", pattern="^(Debit|Credit)$")
    last_four_digits: str = Field(..., min_length=4, max_length=4, pattern=r"^\d{4}$")
    expiry_month: Optional[int] = Field(default=None, ge=1, le=12)
    expiry_year: Optional[int] = Field(default=None, ge=2024, le=2060)


def _get_or_create_settings(db: Session, user_id: int) -> UserSetting:
    st = db.query(UserSetting).filter(UserSetting.user_id == user_id).first()
    if not st:
        st = UserSetting(
            user_id=user_id,
            theme="light",
            language="en",
            currency_display="INR",
            date_format="DD MMM YYYY",
            default_dashboard_range="this_month",
            sidebar_collapsed=False,
            visible_sidebar_items=DEFAULT_SIDEBAR_ITEMS,
            visible_dashboard_cards=DEFAULT_DASHBOARD_CARDS,
        )
        db.add(st)
        db.commit()
        db.refresh(st)
    return st


def _get_or_create_notif_prefs(db: Session, user_id: int) -> NotificationPreference:
    pref = db.query(NotificationPreference).filter(NotificationPreference.user_id == user_id).first()
    if not pref:
        pref = NotificationPreference(user_id=user_id)
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return pref


@router.get("")
def get_settings(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    st = _get_or_create_settings(db, current_user.id)
    return {
        "theme": st.theme,
        "language": st.language,
        "currency_display": st.currency_display,
        "date_format": st.date_format,
        "default_dashboard_range": st.default_dashboard_range,
        "sidebar_collapsed": st.sidebar_collapsed,
        "visible_sidebar_items": st.visible_sidebar_items or DEFAULT_SIDEBAR_ITEMS,
        "visible_dashboard_cards": st.visible_dashboard_cards or DEFAULT_DASHBOARD_CARDS,
        "chart_preferences": st.chart_preferences or {},
        "table_sort_preferences": st.table_sort_preferences or {},
    }


@router.put("")
def update_settings(
    payload: SettingsUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    st = _get_or_create_settings(db, current_user.id)
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(st, field, value)
    db.commit()
    db.refresh(st)
    return get_settings(current_user, db)


@router.get("/profile")
def get_profile(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "mobile_number": current_user.mobile_number,
        "last_login_at": current_user.last_login_at,
        "created_at": current_user.created_at,
    }


@router.put("/profile")
def update_profile(
    payload: ProfileUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    email_norm = payload.email.strip().lower()
    if email_norm != current_user.email:
        if db.query(User).filter(User.email == email_norm, User.id != current_user.id).first():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email address already in use.")
    if payload.mobile_number != current_user.mobile_number:
        if db.query(User).filter(User.mobile_number == payload.mobile_number, User.id != current_user.id).first():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Mobile number already in use.")

    current_user.full_name = payload.full_name.strip()
    current_user.email = email_norm
    current_user.mobile_number = payload.mobile_number
    log_audit_event(db, action="profile_updated", user_id=current_user.id, request=request)
    db.commit()
    db.refresh(current_user)
    return get_profile(current_user)


@router.get("/notifications")
def get_notification_prefs(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pref = _get_or_create_notif_prefs(db, current_user.id)
    return {
        "salary_reminders": pref.salary_reminders,
        "bill_reminders": pref.bill_reminders,
        "emi_reminders": pref.emi_reminders,
        "calendar_notifications": pref.calendar_notifications,
        "security_alerts": pref.security_alerts,
        "weekly_expense_summary": pref.weekly_expense_summary,
        "browser_notifications": pref.browser_notifications,
    }


@router.put("/notifications")
def update_notification_prefs(
    payload: NotificationPrefsUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = _get_or_create_notif_prefs(db, current_user.id)
    for field, value in payload.model_dump().items():
        setattr(pref, field, value)
    db.commit()
    return payload.model_dump()


# ---- Bank Accounts (masked only, never passwords or PINs) ----

@router.get("/bank-accounts")
def list_bank_accounts(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(BankAccount).filter(BankAccount.user_id == current_user.id).all()
    return [
        {
            "id": b.id,
            "bank_name": b.bank_name,
            "account_nickname": b.account_nickname,
            "account_type": b.account_type,
            "masked_account_number": b.masked_account_number,
            "ifsc_code": b.ifsc_code,
            "is_primary": b.is_primary,
        }
        for b in rows
    ]


@router.post("/bank-accounts", status_code=status.HTTP_201_CREATED)
def add_bank_account(
    payload: BankAccountCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.is_primary:
        db.query(BankAccount).filter(BankAccount.user_id == current_user.id).update({"is_primary": False})
    acct = BankAccount(
        user_id=current_user.id,
        bank_name=payload.bank_name.strip(),
        account_nickname=payload.account_nickname.strip(),
        account_type=payload.account_type,
        masked_account_number=mask_account_number(payload.account_number),
        ifsc_code=payload.ifsc_code.strip().upper() if payload.ifsc_code else None,
        is_primary=payload.is_primary,
    )
    db.add(acct)
    db.commit()
    db.refresh(acct)
    return {
        "id": acct.id,
        "bank_name": acct.bank_name,
        "account_nickname": acct.account_nickname,
        "account_type": acct.account_type,
        "masked_account_number": acct.masked_account_number,
        "ifsc_code": acct.ifsc_code,
        "is_primary": acct.is_primary,
    }


@router.delete("/bank-accounts/{account_id}")
def delete_bank_account(
    account_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    acct = (
        db.query(BankAccount)
        .filter(BankAccount.id == account_id, BankAccount.user_id == current_user.id)
        .first()
    )
    if not acct:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bank account not found.")
    db.delete(acct)
    db.commit()
    return {"message": "Bank account removed."}


# ---- Payment Cards (last 4 digits only, never CVV or full card numbers) ----

@router.get("/cards")
def list_cards(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(PaymentCard).filter(PaymentCard.user_id == current_user.id).all()
    return [
        {
            "id": c.id,
            "card_nickname": c.card_nickname,
            "bank_name": c.bank_name,
            "card_type": c.card_type,
            "last_four_digits": c.last_four_digits,
            "expiry_month": c.expiry_month,
            "expiry_year": c.expiry_year,
        }
        for c in rows
    ]


@router.post("/cards", status_code=status.HTTP_201_CREATED)
def add_card(
    payload: PaymentCardCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    card = PaymentCard(
        user_id=current_user.id,
        card_nickname=payload.card_nickname.strip(),
        bank_name=payload.bank_name.strip(),
        card_type=payload.card_type,
        last_four_digits=payload.last_four_digits,
        expiry_month=payload.expiry_month,
        expiry_year=payload.expiry_year,
    )
    db.add(card)
    db.commit()
    db.refresh(card)
    return {
        "id": card.id,
        "card_nickname": card.card_nickname,
        "bank_name": card.bank_name,
        "card_type": card.card_type,
        "last_four_digits": card.last_four_digits,
        "expiry_month": card.expiry_month,
        "expiry_year": card.expiry_year,
    }


@router.delete("/cards/{card_id}")
def delete_card(
    card_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    card = (
        db.query(PaymentCard)
        .filter(PaymentCard.id == card_id, PaymentCard.user_id == current_user.id)
        .first()
    )
    if not card:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Card not found.")
    db.delete(card)
    db.commit()
    return {"message": "Card removed."}


# ---- Weekly Expense Summary (Section 16.6 – Saturday rule-based summary) ----

@router.get("/weekly-summary")
def weekly_expense_summary(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    today = date.today()
    week_start = today - timedelta(days=6)
    prev_end = week_start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=6)

    curr_total = sum_expenses(db, current_user.id, week_start, today)
    prev_total = sum_expenses(db, current_user.id, prev_start, prev_end)
    categories = get_category_expense_breakdown(db, current_user.id, week_start, today)
    highest = categories[0] if categories else None

    observations = []
    if curr_total > prev_total and prev_total > 0:
        observations.append(
            f"Weekly spending increased by ₹{(curr_total - prev_total):,.2f} compared to the previous week."
        )
    elif curr_total < prev_total:
        observations.append(
            f"Good discipline! You spent ₹{(prev_total - curr_total):,.2f} less than the previous week."
        )
    if highest:
        observations.append(
            f"Highest spending category this week: {highest['name']} ({highest['percentage']:.1f}% of weekly spend)."
        )
    if not observations:
        observations.append("No spending anomalies detected this week.")

    return {
        "period_start": week_start.isoformat(),
        "period_end": today.isoformat(),
        "comparison": compute_card_metric(curr_total, prev_total),
        "category_breakdown": categories,
        "highest_category": highest,
        "observations": observations,
    }


# ---- Backup & Restore (excludes passwords, tokens, passkeys, secrets – Section 16.7) ----

@router.get("/backup")
def export_backup(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    uid = current_user.id
    return {
        "app": "PAYNEST",
        "version": "1.0",
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "note": "Security credentials, passwords, session tokens, passkeys, and recovery codes are excluded.",
        "data": {
            "salary_records": [
                {
                    "employer_name": r.employer_name,
                    "salary_date": r.salary_date.isoformat(),
                    "month": r.month,
                    "year": r.year,
                    "basic_salary": str(r.basic_salary),
                    "total_earnings": str(r.total_earnings),
                    "total_deductions": str(r.total_deductions),
                    "net_salary": str(r.net_salary),
                    "description": r.description,
                }
                for r in db.query(SalaryRecord).filter(SalaryRecord.user_id == uid).all()
            ],
            "income_records": [
                {
                    "source": r.source,
                    "category": r.category,
                    "amount": str(r.amount),
                    "income_date": r.income_date.isoformat(),
                    "payment_method": r.payment_method,
                    "reference_number": r.reference_number,
                    "description": r.description,
                }
                for r in db.query(IncomeRecord).filter(IncomeRecord.user_id == uid).all()
            ],
            "expense_categories": [
                {"name": c.name, "icon": c.icon, "color": c.color, "is_active": c.is_active}
                for c in db.query(ExpenseCategory).filter(ExpenseCategory.user_id == uid).all()
            ],
            "expense_transactions": [
                {
                    "title": e.title,
                    "category_name": e.category.name if e.category else "Other",
                    "amount": str(e.amount),
                    "expense_date": e.expense_date.isoformat(),
                    "payment_method": e.payment_method,
                    "merchant_or_description": e.merchant_or_description,
                    "notes": e.notes,
                }
                for e in db.query(ExpenseTransaction).filter(ExpenseTransaction.user_id == uid).all()
            ],
            "transactions": [
                {
                    "person_name": t.person_name,
                    "transaction_date": t.transaction_date.isoformat(),
                    "amount": str(t.amount),
                    "transaction_type": t.transaction_type,
                    "payment_method": t.payment_method,
                    "status": t.status,
                    "reference_number": t.reference_number,
                    "description": t.description,
                }
                for t in db.query(Transaction).filter(Transaction.user_id == uid).all()
            ],
            "loans": [
                {
                    "loan_name": l.loan_name,
                    "category": l.category,
                    "lender_name": l.lender_name,
                    "original_amount": str(l.original_amount),
                    "interest_rate": str(l.interest_rate),
                    "start_date": l.start_date.isoformat(),
                    "duration_months": l.duration_months,
                    "monthly_emi": str(l.monthly_emi),
                    "status": l.status,
                    "description": l.description,
                }
                for l in db.query(Loan).filter(Loan.user_id == uid).all()
            ],
            "saving_goals": [
                {
                    "goal_name": g.goal_name,
                    "category": g.category,
                    "target_amount": str(g.target_amount),
                    "current_saved_amount": str(g.current_saved_amount),
                    "target_date": g.target_date.isoformat() if g.target_date else None,
                    "status": g.status,
                    "description": g.description,
                }
                for g in db.query(SavingGoal).filter(SavingGoal.user_id == uid).all()
            ],
            "monthly_tracking_targets": [
                {
                    "target_month": t.target_month,
                    "target_year": t.target_year,
                    "expected_income": str(t.expected_income),
                    "max_expense_budget": str(t.max_expense_budget),
                    "desired_savings": str(t.desired_savings),
                    "notes": t.notes,
                }
                for t in db.query(MonthlyTrackingTarget).filter(MonthlyTrackingTarget.user_id == uid).all()
            ],
            "calendar_events": [
                {
                    "title": ev.title,
                    "category": ev.category,
                    "event_date": ev.event_date.isoformat(),
                    "description": ev.description,
                    "reminder_schedule": ev.reminder_schedule,
                    "status": ev.status,
                }
                for ev in db.query(CalendarEvent).filter(CalendarEvent.user_id == uid).all()
            ],
        },
    }


@router.post("/restore")
def restore_backup(
    payload: Dict[str, Any],
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.get("app") != "PAYNEST" or not isinstance(payload.get("data"), dict):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid PAYNEST backup file.")

    uid = current_user.id
    data = payload["data"]
    restored = {
        "salary": 0,
        "income": 0,
        "expenses": 0,
        "transactions": 0,
        "loans": 0,
        "goals": 0,
        "targets": 0,
        "events": 0,
    }

    for sal in data.get("salary_records", []):
        dup = (
            db.query(SalaryRecord)
            .filter(
                SalaryRecord.user_id == uid,
                SalaryRecord.month == sal["month"],
                SalaryRecord.year == sal["year"],
                SalaryRecord.employer_name == sal["employer_name"],
            )
            .first()
        )
        if not dup:
            db.add(
                SalaryRecord(
                    user_id=uid,
                    employer_name=sal["employer_name"],
                    salary_date=date.fromisoformat(sal["salary_date"]),
                    month=sal["month"],
                    year=sal["year"],
                    basic_salary=to_decimal(sal.get("basic_salary", 0)),
                    total_earnings=to_decimal(sal.get("total_earnings", 0)),
                    total_deductions=to_decimal(sal.get("total_deductions", 0)),
                    net_salary=to_decimal(sal.get("net_salary", 0)),
                    description=sal.get("description"),
                )
            )
            restored["salary"] += 1

    # Ensure categories exist
    cat_map = {
        c.name: c.id
        for c in db.query(ExpenseCategory).filter(ExpenseCategory.user_id == uid).all()
    }
    for c in data.get("expense_categories", []):
        name = c.get("name")
        if name and name not in cat_map:
            new_cat = ExpenseCategory(
                user_id=uid, name=name, icon=c.get("icon", "tag"), color=c.get("color", "#2563eb")
            )
            db.add(new_cat)
            db.flush()
            cat_map[name] = new_cat.id

    for inc in data.get("income_records", []):
        db.add(
            IncomeRecord(
                user_id=uid,
                source=inc["source"],
                category=inc["category"],
                amount=to_decimal(inc["amount"]),
                income_date=date.fromisoformat(inc["income_date"]),
                payment_method=inc.get("payment_method", "Bank Transfer"),
                reference_number=inc.get("reference_number"),
                description=inc.get("description"),
            )
        )
        restored["income"] += 1

    fallback_cat_id = next(iter(cat_map.values()), None)
    for exp in data.get("expense_transactions", []):
        cid = cat_map.get(exp.get("category_name"), fallback_cat_id)
        if not cid:
            continue
        db.add(
            ExpenseTransaction(
                user_id=uid,
                category_id=cid,
                title=exp["title"],
                amount=to_decimal(exp["amount"]),
                expense_date=date.fromisoformat(exp["expense_date"]),
                payment_method=exp.get("payment_method", "UPI"),
                merchant_or_description=exp.get("merchant_or_description"),
                notes=exp.get("notes"),
            )
        )
        restored["expenses"] += 1

    for tx in data.get("transactions", []):
        db.add(
            Transaction(
                user_id=uid,
                person_name=tx["person_name"],
                transaction_date=date.fromisoformat(tx["transaction_date"]),
                amount=to_decimal(tx["amount"]),
                transaction_type=tx["transaction_type"],
                payment_method=tx.get("payment_method", "UPI"),
                status=tx.get("status", "Completed"),
                reference_number=tx.get("reference_number"),
                description=tx.get("description"),
            )
        )
        restored["transactions"] += 1

    for g in data.get("saving_goals", []):
        db.add(
            SavingGoal(
                user_id=uid,
                goal_name=g["goal_name"],
                category=g.get("category", "Future Savings"),
                target_amount=to_decimal(g["target_amount"]),
                current_saved_amount=to_decimal(g.get("current_saved_amount", 0)),
                target_date=date.fromisoformat(g["target_date"]) if g.get("target_date") else None,
                status=g.get("status", "Active"),
                description=g.get("description"),
            )
        )
        restored["goals"] += 1

    for t in data.get("monthly_tracking_targets", []):
        exists = (
            db.query(MonthlyTrackingTarget)
            .filter(
                MonthlyTrackingTarget.user_id == uid,
                MonthlyTrackingTarget.target_month == t["target_month"],
                MonthlyTrackingTarget.target_year == t["target_year"],
            )
            .first()
        )
        if not exists:
            db.add(
                MonthlyTrackingTarget(
                    user_id=uid,
                    target_month=t["target_month"],
                    target_year=t["target_year"],
                    expected_income=to_decimal(t.get("expected_income", 0)),
                    max_expense_budget=to_decimal(t.get("max_expense_budget", 0)),
                    desired_savings=to_decimal(t.get("desired_savings", 0)),
                    notes=t.get("notes"),
                )
            )
            restored["targets"] += 1

    for l in data.get("loans", []):
        db.add(
            Loan(
                user_id=uid,
                loan_name=l["loan_name"],
                category=l["category"],
                lender_name=l["lender_name"],
                original_amount=to_decimal(l["original_amount"]),
                interest_rate=to_decimal(l.get("interest_rate", 0)),
                start_date=date.fromisoformat(l["start_date"]),
                duration_months=int(l["duration_months"]),
                monthly_emi=to_decimal(l["monthly_emi"]),
                status=l.get("status", "Active"),
                description=l.get("description"),
            )
        )
        restored["loans"] += 1

    for ev in data.get("calendar_events", []):
        db.add(
            CalendarEvent(
                user_id=uid,
                title=ev["title"],
                category=ev["category"],
                event_date=date.fromisoformat(ev["event_date"]),
                description=ev.get("description"),
                reminder_schedule=ev.get("reminder_schedule", "on_due_date"),
                status=ev.get("status", "Upcoming"),
            )
        )
        restored["events"] += 1

    log_audit_event(db, action="backup_restored", user_id=uid, request=request, details=restored)
    db.commit()
    return {"message": "Backup restored successfully.", "restored": restored}
