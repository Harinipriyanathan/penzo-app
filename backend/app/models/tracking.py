from decimal import Decimal
from sqlalchemy import (
    CheckConstraint,
    Column,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database.base import Base, TimestampMixin


class MonthlyTrackingTarget(Base, TimestampMixin):
    __tablename__ = "monthly_tracking_targets"
    __table_args__ = (
        UniqueConstraint("user_id", "target_month", "target_year", name="uq_tracking_target_user_period"),
        CheckConstraint("target_month >= 1 AND target_month <= 12", name="ck_target_month_range"),
        CheckConstraint("target_year >= 2000 AND target_year <= 2100", name="ck_target_year_range"),
        Index("ix_tracking_targets_user_period", "user_id", "target_year", "target_month"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    target_month = Column(Integer, nullable=False)
    target_year = Column(Integer, nullable=False)
    expected_income = Column(Numeric(15, 2), nullable=False, default=Decimal("0.00"))
    max_expense_budget = Column(Numeric(15, 2), nullable=False, default=Decimal("0.00"))
    desired_savings = Column(Numeric(15, 2), nullable=False, default=Decimal("0.00"))
    notes = Column(Text, nullable=True)

    user = relationship("User", back_populates="tracking_targets")


class TrackingSuggestionStatus(Base, TimestampMixin):
    __tablename__ = "tracking_suggestion_status"
    __table_args__ = (
        UniqueConstraint("user_id", "suggestion_key", name="uq_suggestion_user_key"),
        Index("ix_suggestion_status_user_period", "user_id", "year", "month"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    suggestion_key = Column(String(180), nullable=False)
    month = Column(Integer, nullable=False)
    year = Column(Integer, nullable=False)
    category_name = Column(String(120), nullable=False)
    status = Column(String(30), nullable=False, default="Active")  # Active | Reviewed | Not Relevant
    notes = Column(Text, nullable=True)
