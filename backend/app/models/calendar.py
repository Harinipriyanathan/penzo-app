from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Time,
)
from sqlalchemy.orm import relationship

from app.database.base import Base, TimestampMixin


class CalendarEvent(Base, TimestampMixin):
    __tablename__ = "calendar_events"
    __table_args__ = (
        Index("ix_calendar_events_user_date", "user_id", "event_date"),
        Index("ix_calendar_events_user_status", "user_id", "status"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(180), nullable=False)
    category = Column(String(60), nullable=False)  # Bill Payments, EMI Payments, Salary Dates, Personal Reminders, Other Financial Events
    event_date = Column(Date, nullable=False)
    event_time = Column(Time, nullable=True)
    description = Column(Text, nullable=True)
    reminder_schedule = Column(String(30), nullable=False, default="on_due_date")  # 7_days_before, 3_days_before, 1_day_before, on_due_date
    status = Column(String(20), nullable=False, default="Upcoming")  # Upcoming | Completed | Dismissed | Overdue
    related_loan_id = Column(Integer, ForeignKey("loans.id", ondelete="SET NULL"), nullable=True)
    notified_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="calendar_events")


class Notification(Base, TimestampMixin):
    __tablename__ = "notifications"
    __table_args__ = (
        Index("ix_notifications_user_read", "user_id", "is_read"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    event_id = Column(Integer, ForeignKey("calendar_events.id", ondelete="SET NULL"), nullable=True)
    notification_type = Column(String(50), nullable=False)  # reminder, security, weekly_summary, system
    title = Column(String(180), nullable=False)
    message = Column(Text, nullable=False)
    is_read = Column(Boolean, nullable=False, default=False)
    scheduled_for = Column(DateTime(timezone=True), nullable=True)
    sent_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="notifications")


class NotificationPreference(Base, TimestampMixin):
    __tablename__ = "notification_preferences"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    salary_reminders = Column(Boolean, nullable=False, default=True)
    bill_reminders = Column(Boolean, nullable=False, default=True)
    emi_reminders = Column(Boolean, nullable=False, default=True)
    calendar_notifications = Column(Boolean, nullable=False, default=True)
    security_alerts = Column(Boolean, nullable=False, default=True)
    weekly_expense_summary = Column(Boolean, nullable=False, default=True)
    browser_notifications = Column(Boolean, nullable=False, default=False)

    user = relationship("User", back_populates="notification_preferences")
