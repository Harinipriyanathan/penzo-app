"""Import all SQLAlchemy models here so Alembic and Base.metadata discover all 24 tables."""

from app.models.audit import AuditLog
from app.models.calendar import CalendarEvent, Notification, NotificationPreference
from app.models.expense import ExpenseAttachment, ExpenseCategory, ExpenseTransaction
from app.models.income import IncomeRecord
from app.models.loan import EmiPayment, Loan
from app.models.salary import SalaryComponent, SalaryRecord
from app.models.savings import SavingGoal, SavingsEntry
from app.models.settings import BankAccount, PaymentCard, UserSetting
from app.models.tracking import MonthlyTrackingTarget, TrackingSuggestionStatus
from app.models.transaction import Transaction
from app.models.user import PasskeyCredential, RecoveryCode, User, UserSession

__all__ = [
    "User",
    "UserSession",
    "PasskeyCredential",
    "RecoveryCode",
    "SalaryRecord",
    "SalaryComponent",
    "IncomeRecord",
    "ExpenseCategory",
    "ExpenseTransaction",
    "ExpenseAttachment",
    "Transaction",
    "Loan",
    "EmiPayment",
    "CalendarEvent",
    "Notification",
    "NotificationPreference",
    "SavingGoal",
    "SavingsEntry",
    "MonthlyTrackingTarget",
    "TrackingSuggestionStatus",
    "BankAccount",
    "PaymentCard",
    "UserSetting",
    "AuditLog",
]
