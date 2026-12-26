from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import asc, desc, extract, func
from sqlalchemy.orm import Session

from app.core.audit import log_audit_event
from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.expense import ExpenseCategory, ExpenseTransaction
from app.models.transaction import Transaction
from app.models.user import User
from app.schemas.transaction import (
    ConvertToExpenseRequest,
    TransactionCreateRequest,
    TransactionListResponse,
    TransactionResponse,
    TransactionUpdateRequest,
)
from app.utils.decimals import to_decimal

router = APIRouter(prefix="/transactions", tags=["Transactions"])


@router.get("/summary")
def get_transaction_summary(
    month: Optional[int] = Query(default=None, ge=1, le=12),
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Rule 7: Only Completed transactions count toward Money Sent / Money Received totals."""
    base = db.query(Transaction).filter(Transaction.user_id == current_user.id)
    if month:
        base = base.filter(extract("month", Transaction.transaction_date) == month)
    if year:
        base = base.filter(extract("year", Transaction.transaction_date) == year)

    total_tx = base.count()
    completed_tx = base.filter(Transaction.status == "Completed").count()
    pending_tx = base.filter(Transaction.status == "Pending").count()

    sent_total = (
        base.filter(Transaction.transaction_type == "sent", Transaction.status == "Completed")
        .with_entities(func.coalesce(func.sum(Transaction.amount), 0))
        .scalar()
    )
    received_total = (
        base.filter(Transaction.transaction_type == "received", Transaction.status == "Completed")
        .with_entities(func.coalesce(func.sum(Transaction.amount), 0))
        .scalar()
    )

    return {
        "total_sent": float(to_decimal(sent_total)),
        "total_received": float(to_decimal(received_total)),
        "total_transactions": total_tx,
        "completed_transactions": completed_tx,
        "pending_transactions": pending_tx,
    }


@router.get("", response_model=TransactionListResponse)
def list_transactions(
    search: Optional[str] = None,
    tx_date: Optional[date] = Query(default=None, alias="date"),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    transaction_type: Optional[str] = Query(default=None, pattern="^(sent|received)$"),
    tx_status: Optional[str] = Query(default=None, alias="status", pattern="^(Completed|Pending|Failed)$"),
    sort: str = Query(default="newest", pattern="^(newest|oldest|highest|lowest)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Transaction).filter(Transaction.user_id == current_user.id)

    if search:
        like = f"%{search.strip()}%"
        q = q.filter(Transaction.person_name.ilike(like))
    if tx_date:
        q = q.filter(Transaction.transaction_date == tx_date)
    if month:
        q = q.filter(extract("month", Transaction.transaction_date) == month)
    if year:
        q = q.filter(extract("year", Transaction.transaction_date) == year)
    if transaction_type:
        q = q.filter(Transaction.transaction_type == transaction_type)
    if tx_status:
        q = q.filter(Transaction.status == tx_status)

    if sort == "oldest":
        q = q.order_by(asc(Transaction.transaction_date), asc(Transaction.id))
    elif sort == "highest":
        q = q.order_by(desc(Transaction.amount), desc(Transaction.transaction_date))
    elif sort == "lowest":
        q = q.order_by(asc(Transaction.amount), desc(Transaction.transaction_date))
    else:
        q = q.order_by(desc(Transaction.transaction_date), desc(Transaction.id))

    total = q.count()
    rows = q.offset((page - 1) * page_size).limit(page_size).all()
    return TransactionListResponse(items=rows, total=total, page=page, page_size=page_size)


@router.get("/{transaction_id}", response_model=TransactionResponse)
def get_transaction(
    transaction_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tx = (
        db.query(Transaction)
        .filter(Transaction.id == transaction_id, Transaction.user_id == current_user.id)
        .first()
    )
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found.")
    return tx


@router.post("", response_model=TransactionResponse, status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tx = Transaction(
        user_id=current_user.id,
        person_name=payload.person_name,
        transaction_date=payload.transaction_date,
        transaction_time=payload.transaction_time,
        amount=to_decimal(payload.amount),
        transaction_type=payload.transaction_type,
        payment_method=payload.payment_method,
        status=payload.status,
        reference_number=payload.reference_number,
        description=payload.description,
    )
    db.add(tx)
    db.flush()
    log_audit_event(
        db,
        action="transaction_created",
        user_id=current_user.id,
        entity_type="transaction",
        entity_id=tx.id,
        request=request,
    )
    db.commit()
    db.refresh(tx)
    return tx


@router.put("/{transaction_id}", response_model=TransactionResponse)
def update_transaction(
    transaction_id: int,
    payload: TransactionUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tx = (
        db.query(Transaction)
        .filter(Transaction.id == transaction_id, Transaction.user_id == current_user.id)
        .first()
    )
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found.")

    tx.person_name = payload.person_name
    tx.transaction_date = payload.transaction_date
    tx.transaction_time = payload.transaction_time
    tx.amount = to_decimal(payload.amount)
    tx.transaction_type = payload.transaction_type
    tx.payment_method = payload.payment_method
    tx.status = payload.status
    tx.reference_number = payload.reference_number
    tx.description = payload.description

    log_audit_event(
        db,
        action="transaction_updated",
        user_id=current_user.id,
        entity_type="transaction",
        entity_id=tx.id,
        request=request,
    )
    db.commit()
    db.refresh(tx)
    return tx


@router.delete("/{transaction_id}")
def delete_transaction(
    transaction_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tx = (
        db.query(Transaction)
        .filter(Transaction.id == transaction_id, Transaction.user_id == current_user.id)
        .first()
    )
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found.")
    db.delete(tx)
    log_audit_event(
        db,
        action="transaction_deleted",
        user_id=current_user.id,
        entity_type="transaction",
        entity_id=transaction_id,
        request=request,
    )
    db.commit()
    return {"message": "Transaction deleted successfully."}


@router.post("/{transaction_id}/convert-to-expense")
def convert_sent_transaction_to_expense(
    transaction_id: int,
    payload: ConvertToExpenseRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Optional user-confirmed action to categorize a Completed Sent payment as an Expense.

    Uses unique linked_transaction_id to strictly prevent duplicate counting (Rule 2).
    """
    tx = (
        db.query(Transaction)
        .filter(Transaction.id == transaction_id, Transaction.user_id == current_user.id)
        .first()
    )
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found.")
    if tx.transaction_type != "sent":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only Money Sent transactions can be categorized as an expense.",
        )
    if tx.status != "Completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only Completed transactions can be categorized as an expense.",
        )
    if tx.categorized_as_expense:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This transaction is already categorized as an expense (duplicate prevented).",
        )

    existing_link = (
        db.query(ExpenseTransaction)
        .filter(ExpenseTransaction.linked_transaction_id == tx.id)
        .first()
    )
    if existing_link:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An expense entry is already linked to this transaction.",
        )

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
        title=payload.title or f"Transfer to {tx.person_name}",
        amount=tx.amount,
        expense_date=tx.transaction_date,
        expense_time=tx.transaction_time,
        payment_method=tx.payment_method,
        merchant_or_description=tx.person_name,
        notes=payload.notes or tx.description,
        linked_transaction_id=tx.id,
    )
    tx.categorized_as_expense = True
    db.add(expense)
    db.flush()

    log_audit_event(
        db,
        action="transaction_converted_to_expense",
        user_id=current_user.id,
        entity_type="expense_transaction",
        entity_id=expense.id,
        request=request,
        details={"transaction_id": tx.id},
    )
    db.commit()
    return {"message": "Transaction categorized as an expense.", "expense_id": expense.id}
