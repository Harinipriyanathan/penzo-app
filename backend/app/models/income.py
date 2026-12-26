from decimal import Decimal
from sqlalchemy import CheckConstraint, Column, Date, ForeignKey, Index, Integer, Numeric, String, Text
from sqlalchemy.orm import relationship

from app.database.base import Base, TimestampMixin


class IncomeRecord(Base, TimestampMixin):
    __tablename__ = "income_records"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_income_positive_amount"),
        Index("ix_income_records_user_date", "user_id", "income_date"),
        Index("ix_income_records_user_category", "user_id", "category"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    source = Column(String(180), nullable=False)
    category = Column(String(100), nullable=False)
    amount = Column(Numeric(15, 2), nullable=False, default=Decimal("0.00"))
    income_date = Column(Date, nullable=False)
    payment_method = Column(String(50), nullable=False, default="Bank Transfer")
    reference_number = Column(String(100), nullable=True)
    description = Column(Text, nullable=True)

    user = relationship("User", back_populates="income_records")
