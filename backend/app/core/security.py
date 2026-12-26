import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import List, Tuple

import bcrypt

from app.core.config import settings


def hash_password(plain_password: str, rounds: int = 10) -> str:
    """Hash a password securely with bcrypt."""
    salt = bcrypt.gensalt(rounds=rounds)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a password against a stored bcrypt hash in constant time."""
    if not plain_password or not password_hash:
        return False
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def generate_session_token() -> Tuple[str, str]:
    """Return (raw_token, sha256_token_hash). Only the hash is stored in MySQL."""
    raw_token = secrets.token_urlsafe(48)
    return raw_token, hash_token(raw_token)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(f"{raw_token}:{settings.SECRET_KEY}".encode("utf-8")).hexdigest()


def session_expiry() -> datetime:
    return datetime.now(timezone.utc) + timedelta(hours=settings.SESSION_EXPIRE_HOURS)


def generate_recovery_codes(count: int = 8) -> List[Tuple[str, str]]:
    """Generate human-readable single-use recovery codes and their bcrypt hashes."""
    pairs: List[Tuple[str, str]] = []
    for _ in range(count):
        part1 = secrets.token_hex(2).upper()
        part2 = secrets.token_hex(2).upper()
        plain_code = f"{part1}-{part2}"
        pairs.append((plain_code, hash_password(plain_code, rounds=8)))
    return pairs


def parse_device_name(user_agent: str | None) -> str:
    if not user_agent:
        return "Web Browser"
    ua = user_agent.lower()
    if "edg/" in ua:
        browser = "Edge"
    elif "chrome/" in ua and "chromium" not in ua:
        browser = "Chrome"
    elif "firefox/" in ua:
        browser = "Firefox"
    elif "safari/" in ua:
        browser = "Safari"
    else:
        browser = "Browser"

    if "windows" in ua:
        os_name = "Windows"
    elif "android" in ua:
        os_name = "Android"
    elif "iphone" in ua or "ipad" in ua:
        os_name = "iOS"
    elif "mac os" in ua:
        os_name = "macOS"
    elif "linux" in ua:
        os_name = "Linux"
    else:
        os_name = "Device"

    return f"{browser} on {os_name}"


def mask_account_number(raw: str) -> str:
    """Keep only last 4 alphanumeric digits visible."""
    cleaned = "".join(ch for ch in raw if ch.isalnum())
    if len(cleaned) <= 4:
        return cleaned
    return f"XXXX-XXXX-{cleaned[-4:]}"
