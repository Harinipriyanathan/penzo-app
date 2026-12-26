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
)
from sqlalchemy.orm import relationship

from app.database.base import Base, TimestampMixin


class Transaction(Base, TimestampMixin):
    """Personal money transfers (sent / received), strictly independent from ordinary expenses."""

    __tablename__ = "transactions"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_tx_positive_amount"),
        Index("ix_transactions_user_date", "user_id", "transaction_date"),
        Index("ix_transactions_user_type_status", "user_id", "transaction_type", "status"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    person_name = Column(String(150), nullable=False, index=True)
    transaction_date = Column(Date, nullable=False)
    transaction_time = Column(Time, nullable=True)
    amount = Column(Numeric(15, 2), nullable=False, default=Decimal("0.00"))
    transaction_type = Column(String(20), nullable=False)  # 'sent' | 'received'
    payment_method = Column(String(40), nullable=False, default="UPI")  # Cash, UPI, Bank Transfer, Other
    status = Column(String(20), nullable=False, default="Completed")    # Completed, Pending, Failed
    reference_number = Column(String(100), nullable=True)
    description = Column(Text, nullable=True)
    categorized_as_expense = Column(Boolean, nullable=False, default=False)

    user = relationship("User", back_populates="transactions")
