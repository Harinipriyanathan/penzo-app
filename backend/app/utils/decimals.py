from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Optional

TWO_PLACES = Decimal("0.01")
ZERO = Decimal("0.00")


def to_decimal(value: Any, default: Decimal = ZERO) -> Decimal:
    """Convert numeric input safely into a 2-decimal-place Decimal."""
    if value is None or value == "":
        return default
    if isinstance(value, Decimal):
        return value.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    return Decimal(str(value)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def pct_change(current: Decimal, previous: Decimal) -> Decimal:
    """Compute percentage difference cleanly using Decimal arithmetic."""
    current = to_decimal(current)
    previous = to_decimal(previous)
    if previous == ZERO:
        return Decimal("100.00") if current > ZERO else ZERO
    return (((current - previous) / abs(previous)) * Decimal("100")).quantize(
        TWO_PLACES, rounding=ROUND_HALF_UP
    )


def pct_of(part: Decimal, whole: Decimal) -> Decimal:
    part = to_decimal(part)
    whole = to_decimal(whole)
    if whole <= ZERO:
        return ZERO
    return ((part / whole) * Decimal("100")).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def decimal_to_float(value: Optional[Decimal]) -> float:
    """Only for final JSON serialization if explicitly required by charting consumers."""
    return float(to_decimal(value))
