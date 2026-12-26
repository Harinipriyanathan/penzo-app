from datetime import date
from decimal import Decimal

from app.core.security import hash_password, mask_account_number, verify_password
from app.utils.dates import month_bounds, resolve_date_range, shift_month
from app.utils.decimals import pct_change, pct_of, to_decimal


def test_decimal_calculations():
    assert to_decimal("12500.5") == Decimal("12500.50")
    assert pct_change(Decimal("12000"), Decimal("10000")) == Decimal("20.00")
    assert pct_change(Decimal("8000"), Decimal("10000")) == Decimal("-20.00")
    assert pct_change(Decimal("5000"), Decimal("0")) == Decimal("100.00")
    assert pct_of(Decimal("2500"), Decimal("10000")) == Decimal("25.00")
    assert pct_of(Decimal("500"), Decimal("0")) == Decimal("0.00")


def test_date_helpers():
    assert shift_month(2026, 1, -1) == (2025, 12)
    assert shift_month(2026, 12, 1) == (2027, 1)
    start, end = month_bounds(2026, 2)
    assert start == date(2026, 2, 1)
    assert end == date(2026, 2, 28)
    s, e = resolve_date_range("last_month", ref_date=date(2026, 12, 25))
    assert s == date(2026, 11, 1)
    assert e == date(2026, 11, 30)


def test_security_helpers():
    pw = "StrongPass@123"
    hashed = hash_password(pw)
    assert hashed != pw
    assert verify_password(pw, hashed) is True
    assert verify_password("wrong", hashed) is False
    assert mask_account_number("123456789012") == "XXXX-XXXX-9012"
