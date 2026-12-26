from decimal import Decimal
from sqlalchemy import (
    CheckConstraint,
    Column,
    Date,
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


class SalaryRecord(Base, TimestampMixin):
    __tablename__ = "salary_records"
    __table_args__ = (
        UniqueConstraint("user_id", "month", "year", "employer_name", name="uq_salary_user_period_employer"),
        CheckConstraint("month >= 1 AND month <= 12", name="ck_salary_month_range"),
        CheckConstraint("year >= 2000 AND year <= 2100", name="ck_salary_year_range"),
        Index("ix_salary_records_user_date", "user_id", "salary_date"),
        Index("ix_salary_records_user_year_month", "user_id", "year", "month"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    employer_name = Column(String(180), nullable=False)
    salary_date = Column(Date, nullable=False)
    month = Column(Integer, nullable=False)
    year = Column(Integer, nullable=False)
    basic_salary = Column(Numeric(15, 2), nullable=False, default=Decimal("0.00"))
    total_earnings = Column(Numeric(15, 2), nullable=False, default=Decimal("0.00"))
    total_deductions = Column(Numeric(15, 2), nullable=False, default=Decimal("0.00"))
    net_salary = Column(Numeric(15, 2), nullable=False, default=Decimal("0.00"))
    description = Column(Text, nullable=True)

    user = relationship("User", back_populates="salary_records")
    components = relationship(
        "SalaryComponent", back_populates="salary_record", cascade="all, delete-orphan"
    )


class SalaryComponent(Base, TimestampMixin):
    __tablename__ = "salary_components"
    __table_args__ = (
        Index("ix_salary_components_record_type", "salary_record_id", "component_type"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    salary_record_id = Column(
        Integer, ForeignKey("salary_records.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    component_type = Column(String(20), nullable=False)  # 'earning' | 'deduction'
    category_key = Column(String(50), nullable=False)    # hra, travel, medical, special, bonus, tax, pf, etc.
    name = Column(String(100), nullable=False)
    amount = Column(Numeric(15, 2), nullable=False, default=Decimal("0.00"))

    salary_record = relationship("SalaryRecord", back_populates="components")
