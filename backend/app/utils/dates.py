import calendar
from datetime import date, timedelta
from typing import List, Optional, Tuple


MONTH_NAMES = [
    "",
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
]


def month_bounds(year: int, month: int) -> Tuple[date, date]:
    """Return inclusive (first_day, last_day) for the given calendar month."""
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, last_day)


def shift_month(year: int, month: int, delta: int) -> Tuple[int, int]:
    """Shift (year, month) by delta months (positive or negative)."""
    total = (year * 12 + (month - 1)) + delta
    return total // 12, (total % 12) + 1


def last_n_months(count: int, ref_date: Optional[date] = None) -> List[Tuple[int, int]]:
    """Return chronological list of (year, month) tuples ending at ref_date's month."""
    ref = ref_date or date.today()
    return [shift_month(ref.year, ref.month, -i) for i in range(count - 1, -1, -1)]


def add_months(d: date, months: int) -> date:
    """Add calendar months clamping day to the target month's last day."""
    year, month = shift_month(d.year, d.month, months)
    day = min(d.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def resolve_date_range(
    preset: Optional[str] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    ref_date: Optional[date] = None,
) -> Tuple[date, date]:
    """Resolve UI filter presets into strict inclusive [start_date, end_date] ranges."""
    today = ref_date or date.today()

    if preset == "custom" and start_date and end_date:
        return (start_date, end_date) if start_date <= end_date else (end_date, start_date)

    if preset == "last_7_days":
        return today - timedelta(days=6), today
    if preset == "this_week":
        monday = today - timedelta(days=today.weekday())
        return monday, monday + timedelta(days=6)
    if preset == "last_week":
        monday = today - timedelta(days=today.weekday() + 7)
        return monday, monday + timedelta(days=6)
    if preset in ("last_month", "previous_month"):
        py, pm = shift_month(today.year, today.month, -1)
        return month_bounds(py, pm)
    if preset == "last_3_months":
        sy, sm = shift_month(today.year, today.month, -2)
        s, _ = month_bounds(sy, sm)
        _, e = month_bounds(today.year, today.month)
        return s, e
    if preset == "last_6_months":
        sy, sm = shift_month(today.year, today.month, -5)
        s, _ = month_bounds(sy, sm)
        _, e = month_bounds(today.year, today.month)
        return s, e
    if preset == "this_year":
        return date(today.year, 1, 1), date(today.year, 12, 31)

    # Default: this_month
    return month_bounds(today.year, today.month)


def previous_period(start: date, end: date) -> Tuple[date, date]:
    """Return the immediately preceding period of matching duration."""
    if start.day == 1 and end == month_bounds(start.year, start.month)[1]:
        py, pm = shift_month(start.year, start.month, -1)
        return month_bounds(py, pm)
    days = (end - start).days + 1
    prev_end = start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=days - 1)
    return prev_start, prev_end
