from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.audit import log_audit_event
from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.loan import EmiPayment, Loan
from app.models.user import User
from app.schemas.loan import (
    EmiCreateRequest,
    EmiResponse,
    EmiUpdateRequest,
    LoanCreateRequest,
    LoanResponse,
    LoanUpdateRequest,
)
from app.services.financial_calculator import compute_loan_balances
from app.utils.constants import DEFAULT_LOAN_CATEGORIES
from app.utils.dates import add_months
from app.utils.decimals import ZERO, to_decimal

loans_router = APIRouter(prefix="/loans", tags=["Loans"])
emi_router = APIRouter(prefix="/emi", tags=["EMI"])


def _serialize_emi(p: EmiPayment, loan_name: Optional[str] = None) -> EmiResponse:
    return EmiResponse(
        id=p.id,
        loan_id=p.loan_id,
        loan_name=loan_name or (p.loan.loan_name if p.loan else None),
        payment_date=p.payment_date,
        due_date=p.due_date,
        amount_paid=float(to_decimal(p.amount_paid)),
        principal_component=float(to_decimal(p.principal_component)) if p.principal_component is not None else None,
        interest_component=float(to_decimal(p.interest_component)) if p.interest_component is not None else None,
        payment_method=p.payment_method,
        status=p.status,
        reference_number=p.reference_number,
        notes=p.notes,
        recorded_in_expenses=p.recorded_in_expenses,
        created_at=p.created_at,
    )


def _serialize_loan(db: Session, loan: Loan, include_payments: bool = False) -> LoanResponse:
    bal = compute_loan_balances(db, loan)
    payments = []
    if include_payments:
        rows = (
            db.query(EmiPayment)
            .filter(EmiPayment.loan_id == loan.id)
            .order_by(desc(EmiPayment.payment_date), desc(EmiPayment.id))
            .all()
        )
        payments = [_serialize_emi(p, loan.loan_name) for p in rows]

    return LoanResponse(
        id=loan.id,
        loan_name=loan.loan_name,
        category=loan.category,
        lender_name=loan.lender_name,
        original_amount=float(to_decimal(loan.original_amount)),
        interest_rate=float(loan.interest_rate),
        start_date=loan.start_date,
        duration_months=loan.duration_months,
        expected_end_date=loan.expected_end_date,
        monthly_emi=float(to_decimal(loan.monthly_emi)),
        next_due_date=loan.next_due_date,
        status=loan.status,
        accounting_model=loan.accounting_model,
        description=loan.description,
        amount_repaid=float(bal["amount_repaid"]),
        outstanding_balance=float(bal["outstanding_balance"]),
        paid_count=bal["paid_count"],
        emi_payments=payments,
        created_at=loan.created_at,
        updated_at=loan.updated_at,
    )


@loans_router.get("/categories")
def list_loan_categories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    custom = (
        db.query(Loan.category)
        .filter(Loan.user_id == current_user.id)
        .distinct()
        .all()
    )
    merged = list(DEFAULT_LOAN_CATEGORIES)
    for (cat,) in custom:
        if cat and cat not in merged:
            merged.append(cat)
    return {"categories": merged}


@loans_router.get("/summary")
def get_loan_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    loans = db.query(Loan).filter(Loan.user_id == current_user.id).all()
    total_loan = ZERO
    total_repaid = ZERO
    total_outstanding = ZERO
    monthly_emi_total = ZERO
    upcoming_emi = None

    active_with_due = []
    for loan in loans:
        bal = compute_loan_balances(db, loan)
        total_loan += to_decimal(loan.original_amount)
        total_repaid += bal["amount_repaid"]
        total_outstanding += bal["outstanding_balance"]
        if loan.status == "Active":
            monthly_emi_total += to_decimal(loan.monthly_emi)
            if loan.next_due_date:
                active_with_due.append(loan)

    if active_with_due:
        active_with_due.sort(key=lambda l: l.next_due_date)
        nearest = active_with_due[0]
        upcoming_emi = {
            "loan_id": nearest.id,
            "loan_name": nearest.loan_name,
            "amount": float(to_decimal(nearest.monthly_emi)),
            "due_date": nearest.next_due_date.isoformat(),
        }

    return {
        "total_loan_amount": float(to_decimal(total_loan)),
        "total_repaid_amount": float(to_decimal(total_repaid)),
        "total_outstanding_amount": float(to_decimal(total_outstanding)),
        "monthly_emi": float(to_decimal(monthly_emi_total)),
        "upcoming_emi": upcoming_emi,
        "active_loans_count": sum(1 for l in loans if l.status == "Active"),
    }


@loans_router.get("", response_model=List[LoanResponse])
def list_loans(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    loans = (
        db.query(Loan)
        .filter(Loan.user_id == current_user.id)
        .order_by(Loan.status.asc(), desc(Loan.created_at))
        .all()
    )
    return [_serialize_loan(db, l, include_payments=False) for l in loans]


@loans_router.get("/{loan_id}", response_model=LoanResponse)
def get_loan(
    loan_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    loan = (
        db.query(Loan)
        .filter(Loan.id == loan_id, Loan.user_id == current_user.id)
        .first()
    )
    if not loan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Loan not found.")
    return _serialize_loan(db, loan, include_payments=True)


@loans_router.post("", response_model=LoanResponse, status_code=status.HTTP_201_CREATED)
def create_loan(
    payload: LoanCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    expected_end = add_months(payload.start_date, payload.duration_months)
    next_due = payload.next_due_date or add_months(payload.start_date, 1)

    loan = Loan(
        user_id=current_user.id,
        loan_name=payload.loan_name.strip(),
        category=payload.category.strip(),
        lender_name=payload.lender_name.strip(),
        original_amount=to_decimal(payload.original_amount),
        interest_rate=payload.interest_rate,
        start_date=payload.start_date,
        duration_months=payload.duration_months,
        expected_end_date=expected_end,
        monthly_emi=to_decimal(payload.monthly_emi),
        next_due_date=next_due,
        accounting_model=payload.accounting_model,
        description=payload.description,
    )
    db.add(loan)
    db.flush()
    log_audit_event(
        db, action="loan_created", user_id=current_user.id, entity_type="loan", entity_id=loan.id, request=request
    )
    db.commit()
    db.refresh(loan)
    return _serialize_loan(db, loan, include_payments=True)


@loans_router.put("/{loan_id}", response_model=LoanResponse)
def update_loan(
    loan_id: int,
    payload: LoanUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    loan = (
        db.query(Loan)
        .filter(Loan.id == loan_id, Loan.user_id == current_user.id)
        .first()
    )
    if not loan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Loan not found.")

    loan.loan_name = payload.loan_name.strip()
    loan.category = payload.category.strip()
    loan.lender_name = payload.lender_name.strip()
    loan.original_amount = to_decimal(payload.original_amount)
    loan.interest_rate = payload.interest_rate
    loan.start_date = payload.start_date
    loan.duration_months = payload.duration_months
    loan.expected_end_date = add_months(payload.start_date, payload.duration_months)
    loan.monthly_emi = to_decimal(payload.monthly_emi)
    loan.next_due_date = payload.next_due_date
    loan.accounting_model = payload.accounting_model
    loan.status = payload.status or loan.status
    loan.description = payload.description

    log_audit_event(
        db, action="loan_updated", user_id=current_user.id, entity_type="loan", entity_id=loan.id, request=request
    )
    db.commit()
    db.refresh(loan)
    return _serialize_loan(db, loan, include_payments=True)


@loans_router.delete("/{loan_id}")
def delete_loan(
    loan_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    loan = (
        db.query(Loan)
        .filter(Loan.id == loan_id, Loan.user_id == current_user.id)
        .first()
    )
    if not loan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Loan not found.")
    db.delete(loan)
    log_audit_event(
        db, action="loan_deleted", user_id=current_user.id, entity_type="loan", entity_id=loan_id, request=request
    )
    db.commit()
    return {"message": "Loan deleted successfully."}


# ---- EMI Endpoints ----

@emi_router.get("", response_model=List[EmiResponse])
def list_emi_payments(
    loan_id: Optional[int] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(EmiPayment).filter(EmiPayment.user_id == current_user.id)
    if loan_id:
        q = q.filter(EmiPayment.loan_id == loan_id)
    rows = q.order_by(desc(EmiPayment.payment_date), desc(EmiPayment.id)).all()
    return [_serialize_emi(p) for p in rows]


@emi_router.post("", response_model=EmiResponse, status_code=status.HTTP_201_CREATED)
def record_emi_payment(
    payload: EmiCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    loan = (
        db.query(Loan)
        .filter(Loan.id == payload.loan_id, Loan.user_id == current_user.id)
        .first()
    )
    if not loan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Loan not found.")

    payment = EmiPayment(
        loan_id=loan.id,
        user_id=current_user.id,
        payment_date=payload.payment_date,
        due_date=payload.due_date or loan.next_due_date,
        amount_paid=to_decimal(payload.amount_paid),
        principal_component=to_decimal(payload.principal_component)
        if payload.principal_component is not None
        else None,
        interest_component=to_decimal(payload.interest_component)
        if payload.interest_component is not None
        else None,
        payment_method=payload.payment_method,
        status=payload.status,
        reference_number=payload.reference_number,
        notes=payload.notes,
        recorded_in_expenses=False,
    )
    db.add(payment)
    db.flush()

    if payload.status == "Paid":
        bal = compute_loan_balances(db, loan)
        if bal["outstanding_balance"] <= ZERO:
            loan.status = "Closed"
            loan.next_due_date = None
        elif loan.next_due_date:
            loan.next_due_date = add_months(loan.next_due_date, 1)

    log_audit_event(
        db, action="emi_recorded", user_id=current_user.id, entity_type="emi_payment", entity_id=payment.id, request=request
    )
    db.commit()
    db.refresh(payment)
    return _serialize_emi(payment, loan.loan_name)


@emi_router.put("/{emi_id}", response_model=EmiResponse)
def update_emi_payment(
    emi_id: int,
    payload: EmiUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    payment = (
        db.query(EmiPayment)
        .filter(EmiPayment.id == emi_id, EmiPayment.user_id == current_user.id)
        .first()
    )
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="EMI payment not found.")

    payment.payment_date = payload.payment_date
    payment.due_date = payload.due_date
    payment.amount_paid = to_decimal(payload.amount_paid)
    payment.principal_component = (
        to_decimal(payload.principal_component) if payload.principal_component is not None else None
    )
    payment.interest_component = (
        to_decimal(payload.interest_component) if payload.interest_component is not None else None
    )
    payment.payment_method = payload.payment_method
    payment.status = payload.status
    payment.reference_number = payload.reference_number
    payment.notes = payload.notes

    loan = db.query(Loan).filter(Loan.id == payment.loan_id).first()
    if loan:
        bal = compute_loan_balances(db, loan)
        loan.status = "Closed" if bal["outstanding_balance"] <= ZERO else "Active"

    log_audit_event(
        db, action="emi_updated", user_id=current_user.id, entity_type="emi_payment", entity_id=payment.id, request=request
    )
    db.commit()
    db.refresh(payment)
    return _serialize_emi(payment, loan.loan_name if loan else None)


@emi_router.delete("/{emi_id}")
def delete_emi_payment(
    emi_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    payment = (
        db.query(EmiPayment)
        .filter(EmiPayment.id == emi_id, EmiPayment.user_id == current_user.id)
        .first()
    )
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="EMI payment not found.")
    loan_id = payment.loan_id
    db.delete(payment)
    db.flush()

    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if loan:
        bal = compute_loan_balances(db, loan)
        if bal["outstanding_balance"] > ZERO and loan.status == "Closed":
            loan.status = "Active"

    log_audit_event(
        db, action="emi_deleted", user_id=current_user.id, entity_type="emi_payment", entity_id=emi_id, request=request
    )
    db.commit()
    return {"message": "EMI payment deleted successfully."}
