from decimal import Decimal
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.database.base import Base, TimestampMixin


class Loan(Base, TimestampMixin):
    __tablename__ = "loans"
    __table_args__ = (
        CheckConstraint("original_amount > 0", name="ck_loan_original_positive"),
        CheckConstraint("monthly_emi > 0", name="ck_loan_emi_positive"),
        CheckConstraint("duration_months > 0", name="ck_loan_duration_positive"),
        Index("ix_loans_user_status", "user_id", "status"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    loan_name = Column(String(180), nullable=False)
    category = Column(String(100), nullable=False)
    lender_name = Column(String(180), nullable=False)
    original_amount = Column(Numeric(15, 2), nullable=False)
    interest_rate = Column(Numeric(6, 3), nullable=False, default=Decimal("0.000"))
    start_date = Column(Date, nullable=False)
    duration_months = Column(Integer, nullable=False)
    expected_end_date = Column(Date, nullable=True)
    monthly_emi = Column(Numeric(15, 2), nullable=False)
    next_due_date = Column(Date, nullable=True)
    status = Column(String(20), nullable=False, default="Active")  # Active | Closed
    accounting_model = Column(String(40), nullable=False, default="principal_reduction")
    description = Column(Text, nullable=True)

    user = relationship("User", back_populates="loans")
    emi_payments = relationship("EmiPayment", back_populates="loan", cascade="all, delete-orphan")


class EmiPayment(Base, TimestampMixin):
    __tablename__ = "emi_payments"
    __table_args__ = (
        CheckConstraint("amount_paid > 0", name="ck_emi_amount_positive"),
        Index("ix_emi_payments_user_date", "user_id", "payment_date"),
        Index("ix_emi_payments_loan_date", "loan_id", "payment_date"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    loan_id = Column(Integer, ForeignKey("loans.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    payment_date = Column(Date, nullable=False)
    due_date = Column(Date, nullable=True)
    amount_paid = Column(Numeric(15, 2), nullable=False)
    principal_component = Column(Numeric(15, 2), nullable=True)
    interest_component = Column(Numeric(15, 2), nullable=True)
    payment_method = Column(String(50), nullable=False, default="Bank Transfer")
    status = Column(String(20), nullable=False, default="Paid")  # Paid | Pending | Late
    reference_number = Column(String(100), nullable=True)
    notes = Column(Text, nullable=True)
    recorded_in_expenses = Column(Boolean, nullable=False, default=False)

    loan = relationship("Loan", back_populates="emi_payments")
