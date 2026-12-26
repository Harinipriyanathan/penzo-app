from sqlalchemy import Boolean, Column, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import relationship

from app.database.base import Base, TimestampMixin


class BankAccount(Base, TimestampMixin):
    """Stores non-sensitive bank metadata only (never passwords, PINs, or full numbers)."""

    __tablename__ = "bank_accounts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    bank_name = Column(String(120), nullable=False)
    account_nickname = Column(String(100), nullable=False)
    account_type = Column(String(40), nullable=False, default="Savings")  # Savings, Salary, Current
    masked_account_number = Column(String(32), nullable=False)            # e.g., XXXX-XXXX-4521
    ifsc_code = Column(String(20), nullable=True)
    is_primary = Column(Boolean, nullable=False, default=False)

    user = relationship("User", back_populates="bank_accounts")


class PaymentCard(Base, TimestampMixin):
    """Stores card nicknames and last 4 digits only (never full card #, CVV, or PIN)."""

    __tablename__ = "payment_cards"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    card_nickname = Column(String(100), nullable=False)
    bank_name = Column(String(120), nullable=False)
    card_type = Column(String(30), nullable=False, default="Debit")  # Debit | Credit
    last_four_digits = Column(String(4), nullable=False)
    expiry_month = Column(Integer, nullable=True)
    expiry_year = Column(Integer, nullable=True)

    user = relationship("User", back_populates="payment_cards")


class UserSetting(Base, TimestampMixin):
    __tablename__ = "user_settings"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    theme = Column(String(20), nullable=False, default="light")  # light | dark | system
    language = Column(String(10), nullable=False, default="en")  # en | ta
    currency_display = Column(String(10), nullable=False, default="INR")
    date_format = Column(String(20), nullable=False, default="DD MMM YYYY")
    default_dashboard_range = Column(String(30), nullable=False, default="this_month")
    sidebar_collapsed = Column(Boolean, nullable=False, default=False)
    visible_sidebar_items = Column(JSON, nullable=True)
    visible_dashboard_cards = Column(JSON, nullable=True)
    chart_preferences = Column(JSON, nullable=True)
    table_sort_preferences = Column(JSON, nullable=True)

    user = relationship("User", back_populates="settings")
