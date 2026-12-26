from datetime import date, datetime, time
from decimal import Decimal
import re
from typing import List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import asc, desc
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.calendar import CalendarEvent, Notification
from app.models.user import User
from app.tasks.scheduler import process_due_reminders
from app.utils.decimals import to_decimal

router = APIRouter(prefix="/calendar", tags=["Calendar & Reminders"])

_AMOUNT_TAG_RE = re.compile(r"^\[PAYNEST_AMT:([0-9]+(?:\.[0-9]{1,2})?)\]\n?")


def _pack_description(description: Optional[str], amount: Optional[Decimal]) -> Optional[str]:
    clean_desc = (description or "").strip()
    if amount is not None and amount > 0:
        amt_str = f"{to_decimal(amount):.2f}"
        return f"[PAYNEST_AMT:{amt_str}]\n{clean_desc}" if clean_desc else f"[PAYNEST_AMT:{amt_str}]"
    return clean_desc or None


def _unpack_description(raw: Optional[str]) -> Tuple[Optional[str], Optional[float]]:
    if not raw:
        return None, None
    match = _AMOUNT_TAG_RE.match(raw)
    if not match:
        return raw, None
    amount = float(to_decimal(match.group(1)))
    clean_desc = raw[match.end():].strip() or None
    return clean_desc, amount


def _serialize_event(ev: CalendarEvent) -> dict:
    clean_desc, amount = _unpack_description(ev.description)
    return {
        "id": ev.id,
        "title": ev.title,
        "category": ev.category,
        "event_date": ev.event_date,
        "event_time": ev.event_time,
        "amount": amount,
        "description": clean_desc,
        "reminder_schedule": ev.reminder_schedule,
        "status": ev.status,
        "related_loan_id": ev.related_loan_id,
        "notified_at": ev.notified_at,
        "created_at": ev.created_at,
        "updated_at": ev.updated_at,
    }


class CalendarEventCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=180)
    category: str = Field(..., min_length=1, max_length=60)
    event_date: date
    event_time: Optional[time] = None
    amount: Optional[Decimal] = Field(default=None, ge=0)
    description: Optional[str] = None
    reminder_schedule: str = Field(
        default="on_due_date",
        pattern="^(7_days_before|3_days_before|1_day_before|on_due_date)$",
    )
    status: str = Field(default="Upcoming", pattern="^(Upcoming|Completed|Dismissed|Overdue)$")
    related_loan_id: Optional[int] = None


class CalendarEventUpdate(CalendarEventCreate):
    pass


class CalendarEventResponse(BaseModel):
    id: int
    title: str
    category: str
    event_date: date
    event_time: Optional[time] = None
    amount: Optional[float] = None
    description: Optional[str] = None
    reminder_schedule: str
    status: str
    related_loan_id: Optional[int] = None
    notified_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class NotificationResponse(BaseModel):
    id: int
    event_id: Optional[int] = None
    notification_type: str
    title: str
    message: str
    is_read: bool
    sent_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}


@router.get("/events", response_model=List[CalendarEventResponse])
def list_events(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    category: Optional[str] = None,
    event_status: Optional[str] = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    db.query(CalendarEvent).filter(
        CalendarEvent.user_id == current_user.id,
        CalendarEvent.status == "Upcoming",
        CalendarEvent.event_date < today,
    ).update({"status": "Overdue"}, synchronize_session=False)
    db.commit()

    q = db.query(CalendarEvent).filter(CalendarEvent.user_id == current_user.id)
    if start_date:
        q = q.filter(CalendarEvent.event_date >= start_date)
    if end_date:
        q = q.filter(CalendarEvent.event_date <= end_date)
    if category:
        q = q.filter(CalendarEvent.category == category)
    if event_status:
        q = q.filter(CalendarEvent.status == event_status)

    rows = q.order_by(asc(CalendarEvent.event_date), asc(CalendarEvent.event_time)).all()
    return [_serialize_event(ev) for ev in rows]


@router.post("/events", response_model=CalendarEventResponse, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: CalendarEventCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = CalendarEvent(
        user_id=current_user.id,
        title=payload.title.strip(),
        category=payload.category,
        event_date=payload.event_date,
        event_time=payload.event_time,
        description=_pack_description(payload.description, payload.amount),
        reminder_schedule=payload.reminder_schedule,
        status=payload.status,
        related_loan_id=payload.related_loan_id,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return _serialize_event(ev)


@router.put("/events/{event_id}", response_model=CalendarEventResponse)
def update_event(
    event_id: int,
    payload: CalendarEventUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = (
        db.query(CalendarEvent)
        .filter(CalendarEvent.id == event_id, CalendarEvent.user_id == current_user.id)
        .first()
    )
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")

    ev.title = payload.title.strip()
    ev.category = payload.category
    ev.event_date = payload.event_date
    ev.event_time = payload.event_time
    ev.description = _pack_description(payload.description, payload.amount)
    ev.reminder_schedule = payload.reminder_schedule
    ev.status = payload.status
    ev.related_loan_id = payload.related_loan_id
    if ev.event_date >= date.today() and ev.status == "Upcoming":
        ev.notified_at = None

    db.commit()
    db.refresh(ev)
    return _serialize_event(ev)


@router.put("/events/{event_id}/status")
def set_event_status(
    event_id: int,
    new_status: str = Query(..., pattern="^(Upcoming|Completed|Dismissed|Overdue)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = (
        db.query(CalendarEvent)
        .filter(CalendarEvent.id == event_id, CalendarEvent.user_id == current_user.id)
        .first()
    )
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    ev.status = new_status
    db.commit()
    return {"message": f"Reminder marked as {new_status}."}


@router.delete("/events/{event_id}")
def delete_event(
    event_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = (
        db.query(CalendarEvent)
        .filter(CalendarEvent.id == event_id, CalendarEvent.user_id == current_user.id)
        .first()
    )
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    db.delete(ev)
    db.commit()
    return {"message": "Reminder deleted successfully."}


@router.get("/notifications")
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(desc(Notification.created_at))
        .limit(40)
        .all()
    )
    unread_count = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .count()
    )
    return {
        "unread_count": unread_count,
        "items": [NotificationResponse.model_validate(n) for n in items],
    }


@router.put("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == current_user.id)
        .first()
    )
    if not n:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    n.is_read = True
    db.commit()
    return {"message": "Marked as read."}


@router.put("/notifications/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(
        Notification.user_id == current_user.id, Notification.is_read.is_(False)
    ).update({"is_read": True}, synchronize_session=False)
    db.commit()
    return {"message": "All notifications marked as read."}


@router.post("/reminders/process")
def trigger_reminder_processing(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    created = process_due_reminders(db)
    return {"processed": True, "notifications_created": created}
