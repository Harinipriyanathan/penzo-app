from decimal import Decimal
from sqlalchemy import CheckConstraint, Column, Date, ForeignKey, Index, Integer, Numeric, String, Text
from sqlalchemy.orm import relationship

from app.database.base import Base, TimestampMixin


class SavingGoal(Base, TimestampMixin):
    __tablename__ = "saving_goals"
    __table_args__ = (
        CheckConstraint("target_amount > 0", name="ck_goal_target_positive"),
        CheckConstraint("current_saved_amount >= 0", name="ck_goal_current_non_negative"),
        Index("ix_saving_goals_user_status", "user_id", "status"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    goal_name = Column(String(180), nullable=False)
    category = Column(String(100), nullable=True, default="Future Savings")
    target_amount = Column(Numeric(15, 2), nullable=False)
    current_saved_amount = Column(Numeric(15, 2), nullable=False, default=Decimal("0.00"))
    target_date = Column(Date, nullable=True)
    description = Column(Text, nullable=True)
    status = Column(String(20), nullable=False, default="Active")  # Active | Completed

    user = relationship("User", back_populates="saving_goals")
    entries = relationship("SavingsEntry", back_populates="goal", cascade="all, delete-orphan")


class SavingsEntry(Base, TimestampMixin):
    """Manual savings contributions/withdrawals kept strictly separate from Actual Savings = Income - Expenses."""

    __tablename__ = "savings_entries"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_savings_entry_positive"),
        Index("ix_savings_entries_user_date", "user_id", "entry_date"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    goal_id = Column(Integer, ForeignKey("saving_goals.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    amount = Column(Numeric(15, 2), nullable=False)
    entry_date = Column(Date, nullable=False)
    entry_type = Column(String(20), nullable=False, default="contribution")  # contribution | withdrawal
    notes = Column(Text, nullable=True)

    goal = relationship("SavingGoal", back_populates="entries")
