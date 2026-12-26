from datetime import date, datetime, timedelta, timezone
import logging

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database.session import SessionLocal
from app.models.calendar import CalendarEvent, Notification, NotificationPreference
from app.models.expense import ExpenseTransaction
from app.models.user import User
from app.utils.decimals import to_decimal

logger = logging.getLogger("paynest.scheduler")

SCHEDULE_DAYS_MAP = {
    "7_days_before": 7,
    "3_days_before": 3,
    "1_day_before": 1,
    "on_due_date": 0,
}

_scheduler: BackgroundScheduler | None = None


def _preference_allows(pref: NotificationPreference | None, category: str) -> bool:
    if not pref:
        return True
    if category == "Bill Payments":
        return bool(pref.bill_reminders)
    if category == "EMI Payments":
        return bool(pref.emi_reminders)
    if category == "Salary Dates":
        return bool(pref.salary_reminders)
    return bool(pref.calendar_notifications)


def process_due_reminders(db: Session | None = None) -> int:
    """Scan upcoming calendar events and create persistent DB notifications when due."""
    owns_session = db is None
    session = db or SessionLocal()
    created = 0
    try:
        today = date.today()
        now = datetime.now(timezone.utc)

        # Mark past due Upcoming events as Overdue
        session.query(CalendarEvent).filter(
            CalendarEvent.status == "Upcoming",
            CalendarEvent.event_date < today,
        ).update({"status": "Overdue"}, synchronize_session=False)

        events = (
            session.query(CalendarEvent)
            .filter(
                CalendarEvent.status.in_(["Upcoming", "Overdue"]),
                CalendarEvent.notified_at.is_(None),
            )
            .all()
        )
        for ev in events:
            days_before = SCHEDULE_DAYS_MAP.get(ev.reminder_schedule, 0)
            trigger_date = ev.event_date - timedelta(days=days_before)
            if today >= trigger_date:
                pref = (
                    session.query(NotificationPreference)
                    .filter(NotificationPreference.user_id == ev.user_id)
                    .first()
                )
                if _preference_allows(pref, ev.category):
                    session.add(
                        Notification(
                            user_id=ev.user_id,
                            event_id=ev.id,
                            notification_type="reminder",
                            title=f"Reminder: {ev.title}",
                            message=f"{ev.category} due on {ev.event_date.strftime('%d %b %Y')}.",
                            is_read=False,
                            scheduled_for=now,
                            sent_at=now,
                        )
                    )
                    created += 1
                ev.notified_at = now

        session.commit()
    except Exception as exc:
        session.rollback()
        logger.warning("Reminder scheduler check failed: %s", exc)
    finally:
        if owns_session:
            session.close()
    return created


def generate_weekly_expense_summaries(db: Session | None = None) -> int:
    """Generate Saturday Weekly Expense Summary notifications for opted-in users."""
    owns_session = db is None
    session = db or SessionLocal()
    created = 0
    try:
        today = date.today()
        week_start = today - timedelta(days=6)
        now = datetime.now(timezone.utc)

        users = session.query(User).filter(User.is_active.is_(True)).all()
        for user in users:
            pref = (
                session.query(NotificationPreference)
                .filter(NotificationPreference.user_id == user.id)
                .first()
            )
            if pref and not pref.weekly_expense_summary:
                continue

            total = to_decimal(
                session.query(func.coalesce(func.sum(ExpenseTransaction.amount), 0))
                .filter(
                    ExpenseTransaction.user_id == user.id,
                    ExpenseTransaction.expense_date >= week_start,
                    ExpenseTransaction.expense_date <= today,
                )
                .scalar()
            )
            session.add(
                Notification(
                    user_id=user.id,
                    notification_type="weekly_summary",
                    title="Weekly Expense Summary",
                    message=f"Total spending from {week_start.strftime('%d %b')} to {today.strftime('%d %b')}: ₹{total:,.2f}.",
                    is_read=False,
                    sent_at=now,
                )
            )
            created += 1

        session.commit()
    except Exception as exc:
        session.rollback()
        logger.warning("Weekly summary job failed: %s", exc)
    finally:
        if owns_session:
            session.close()
    return created


def start_scheduler() -> None:
    global _scheduler
    if not settings.ENABLE_SCHEDULER or _scheduler is not None:
        return
    _scheduler = BackgroundScheduler(timezone="Asia/Kolkata")
    _scheduler.add_job(
        process_due_reminders,
        "interval",
        minutes=settings.REMINDER_CHECK_INTERVAL_MINUTES,
        id="paynest_reminder_check",
        replace_existing=True,
    )
    _scheduler.add_job(
        generate_weekly_expense_summaries,
        "cron",
        day_of_week=settings.WEEKLY_SUMMARY_DAY,
        hour=settings.WEEKLY_SUMMARY_HOUR,
        minute=settings.WEEKLY_SUMMARY_MINUTE,
        id="paynest_weekly_summary",
        replace_existing=True,
    )
    _scheduler.start()
    logger.info("PAYNEST background scheduler started.")


def stop_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None
