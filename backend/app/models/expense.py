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
    Time,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database.base import Base, TimestampMixin


class ExpenseCategory(Base, TimestampMixin):
    __tablename__ = "expense_categories"
    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_expense_cat_user_name"),
        Index("ix_expense_categories_user_active", "user_id", "is_active"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    icon = Column(String(50), nullable=False, default="tag")
    color = Column(String(20), nullable=False, default="#2563eb")
    is_default = Column(Boolean, nullable=False, default=False)
    is_active = Column(Boolean, nullable=False, default=True)
    monthly_budget_hint = Column(Numeric(15, 2), nullable=True)
    display_order = Column(Integer, nullable=False, default=0)

    user = relationship("User", back_populates="expense_categories")
    expenses = relationship("ExpenseTransaction", back_populates="category")


class ExpenseTransaction(Base, TimestampMixin):
    __tablename__ = "expense_transactions"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_expense_positive_amount"),
        Index("ix_expense_tx_user_date", "user_id", "expense_date"),
        Index("ix_expense_tx_user_category", "user_id", "category_id"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id = Column(
        Integer, ForeignKey("expense_categories.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    title = Column(String(180), nullable=False)
    amount = Column(Numeric(15, 2), nullable=False, default=Decimal("0.00"))
    expense_date = Column(Date, nullable=False)
    expense_time = Column(Time, nullable=True)
    payment_method = Column(String(50), nullable=False, default="UPI")
    merchant_or_description = Column(String(255), nullable=True)
    notes = Column(Text, nullable=True)

    # Unique links prevent double counting across modules (Rule 2 & Rule 4)
    linked_transaction_id = Column(
        Integer, ForeignKey("transactions.id", ondelete="SET NULL"), nullable=True, unique=True
    )
    linked_emi_payment_id = Column(
        Integer, ForeignKey("emi_payments.id", ondelete="SET NULL"), nullable=True, unique=True
    )

    user = relationship("User", back_populates="expense_transactions")
    category = relationship("ExpenseCategory", back_populates="expenses")
    attachments = relationship(
        "ExpenseAttachment", back_populates="expense", cascade="all, delete-orphan"
    )


class ExpenseAttachment(Base, TimestampMixin):
    __tablename__ = "expense_attachments"

    id = Column(Integer, primary_key=True, autoincrement=True)
    expense_id = Column(
        Integer, ForeignKey("expense_transactions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    mime_type = Column(String(100), nullable=False)
    file_size = Column(Integer, nullable=False, default=0)

    expense = relationship("ExpenseTransaction", back_populates="attachments")
