from datetime import datetime, timezone
from typing import List, Optional, Tuple

from fastapi import HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.audit import log_audit_event
from app.core.config import settings
from app.core.security import (
    generate_recovery_codes,
    generate_session_token,
    hash_password,
    parse_device_name,
    session_expiry,
    verify_password,
)
from app.models.calendar import Notification, NotificationPreference
from app.models.expense import ExpenseCategory
from app.models.settings import UserSetting
from app.models.user import PasskeyCredential, RecoveryCode, User, UserSession
from app.schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    PasskeyRegisterRequest,
    RecoveryRequest,
    RegisterRequest,
)
from app.utils.constants import (
    DEFAULT_DASHBOARD_CARDS,
    DEFAULT_EXPENSE_CATEGORIES,
    DEFAULT_SIDEBAR_ITEMS,
)


def _seed_user_defaults(db: Session, user_id: int) -> None:
    """Create sensible default categories, settings, and notification preferences for a new user."""
    for item in DEFAULT_EXPENSE_CATEGORIES:
        db.add(
            ExpenseCategory(
                user_id=user_id,
                name=item["name"],
                icon=item["icon"],
                color=item["color"],
                is_default=True,
                is_active=True,
                display_order=item["order"],
            )
        )

    db.add(
        UserSetting(
            user_id=user_id,
            theme="light",
            language="en",
            currency_display="INR",
            date_format="DD MMM YYYY",
            default_dashboard_range="this_month",
            sidebar_collapsed=False,
            visible_sidebar_items=DEFAULT_SIDEBAR_ITEMS,
            visible_dashboard_cards=DEFAULT_DASHBOARD_CARDS,
            chart_preferences={"default_range": "last_6_months"},
            table_sort_preferences={"default_order": "newest"},
        )
    )

    db.add(NotificationPreference(user_id=user_id))


def _create_session(
    db: Session,
    user: User,
    request: Request,
    device_name: Optional[str] = None,
) -> Tuple[str, UserSession]:
    raw_token, token_hash = generate_session_token()
    ua = request.headers.get("user-agent", "")[:500] or None
    ip = request.client.host if request.client else None
    now = datetime.now(timezone.utc)
    expires = session_expiry()

    session = UserSession(
        user_id=user.id,
        token_hash=token_hash,
        device_name=(device_name or parse_device_name(ua))[:150],
        user_agent=ua,
        ip_address=ip,
        is_active=True,
        expires_at=expires,
        last_used_at=now,
    )
    db.add(session)
    user.last_login_at = now
    db.flush()
    return raw_token, session


def _create_recovery_codes(db: Session, user_id: int) -> List[str]:
    # Invalidate old unused codes when regenerating
    db.query(RecoveryCode).filter(RecoveryCode.user_id == user_id).delete(synchronize_session=False)
    code_pairs = generate_recovery_codes(settings.RECOVERY_CODE_COUNT)
    plain_codes = []
    for plain_code, code_hash in code_pairs:
        plain_codes.append(plain_code)
        db.add(RecoveryCode(user_id=user_id, code_hash=code_hash, is_used=False))
    db.flush()
    return plain_codes


def register_user(db: Session, payload: RegisterRequest, request: Request):
    email_norm = payload.email.strip().lower()
    if db.query(User).filter(User.email == email_norm).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )
    if db.query(User).filter(User.mobile_number == payload.mobile_number).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this mobile number already exists.",
        )

    user = User(
        full_name=payload.full_name,
        email=email_norm,
        mobile_number=payload.mobile_number,
        password_hash=hash_password(payload.password),
        is_active=True,
        is_verified=False,
    )
    db.add(user)
    db.flush()

    _seed_user_defaults(db, user.id)
    recovery_codes = _create_recovery_codes(db, user.id)
    raw_token, session = _create_session(db, user, request)

    log_audit_event(
        db,
        action="user_registered",
        user_id=user.id,
        entity_type="user",
        entity_id=user.id,
        request=request,
    )
    db.commit()
    db.refresh(user)
    return raw_token, session, user, recovery_codes


def login_user(db: Session, payload: LoginRequest, request: Request):
    email_norm = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email_norm).first()

    if not user or not verify_password(payload.password, user.password_hash):
        log_audit_event(
            db,
            action="login_failed",
            user_id=user.id if user else None,
            request=request,
            details={"email": email_norm},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email address or password.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    raw_token, session = _create_session(db, user, request, device_name=payload.device_name)

    prefs = (
        db.query(NotificationPreference)
        .filter(NotificationPreference.user_id == user.id)
        .first()
    )
    if prefs and prefs.security_alerts:
        db.add(
            Notification(
                user_id=user.id,
                notification_type="security",
                title="New sign-in detected",
                message=f"Signed in from {session.device_name}.",
                is_read=False,
                sent_at=datetime.now(timezone.utc),
            )
        )

    log_audit_event(
        db,
        action="user_logged_in",
        user_id=user.id,
        entity_type="user_session",
        entity_id=session.id,
        request=request,
        details={"device_name": session.device_name},
    )
    db.commit()
    db.refresh(user)
    return raw_token, session, user


def logout_session(db: Session, session: UserSession, request: Request) -> None:
    session.is_active = False
    session.revoked_at = datetime.now(timezone.utc)
    log_audit_event(
        db,
        action="user_logged_out",
        user_id=session.user_id,
        entity_type="user_session",
        entity_id=session.id,
        request=request,
    )
    db.commit()


def recover_account(db: Session, payload: RecoveryRequest, request: Request) -> None:
    email_norm = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email_norm, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid email address or recovery code.",
        )

    code_norm = payload.recovery_code.strip().upper().replace(" ", "")
    if len(code_norm) == 8 and "-" not in code_norm:
        code_norm = f"{code_norm[:4]}-{code_norm[4:]}"
    codes = (
        db.query(RecoveryCode)
        .filter(RecoveryCode.user_id == user.id, RecoveryCode.is_used.is_(False))
        .all()
    )
    matched = next((c for c in codes if verify_password(code_norm, c.code_hash)), None)
    if not matched:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid email address or recovery code.",
        )

    now = datetime.now(timezone.utc)
    matched.is_used = True
    matched.used_at = now
    user.password_hash = hash_password(payload.new_password)

    # Revoke all existing sessions after password recovery
    db.query(UserSession).filter(
        UserSession.user_id == user.id, UserSession.is_active.is_(True)
    ).update({"is_active": False, "revoked_at": now})

    log_audit_event(
        db,
        action="account_recovered",
        user_id=user.id,
        entity_type="user",
        entity_id=user.id,
        request=request,
    )
    db.commit()


def change_password(
    db: Session,
    user: User,
    current_session: UserSession,
    payload: ChangePasswordRequest,
    request: Request,
) -> None:
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    if payload.current_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from your current password.",
        )

    user.password_hash = hash_password(payload.new_password)
    now = datetime.now(timezone.utc)
    # Revoke other sessions on password change
    db.query(UserSession).filter(
        UserSession.user_id == user.id,
        UserSession.id != current_session.id,
        UserSession.is_active.is_(True),
    ).update({"is_active": False, "revoked_at": now})

    log_audit_event(
        db,
        action="password_changed",
        user_id=user.id,
        entity_type="user",
        entity_id=user.id,
        request=request,
    )
    db.commit()


def list_user_sessions(db: Session, user: User, current_session: UserSession) -> List[dict]:
    sessions = (
        db.query(UserSession)
        .filter(UserSession.user_id == user.id, UserSession.is_active.is_(True))
        .order_by(UserSession.last_used_at.desc())
        .all()
    )
    return [
        {
            "id": s.id,
            "device_name": s.device_name,
            "ip_address": s.ip_address,
            "is_active": s.is_active,
            "is_current": s.id == current_session.id,
            "last_used_at": s.last_used_at,
            "expires_at": s.expires_at,
            "created_at": s.created_at,
        }
        for s in sessions
    ]


def revoke_session(db: Session, user: User, session_id: int, request: Request) -> None:
    session = (
        db.query(UserSession)
        .filter(UserSession.id == session_id, UserSession.user_id == user.id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    session.is_active = False
    session.revoked_at = datetime.now(timezone.utc)
    log_audit_event(
        db,
        action="session_revoked",
        user_id=user.id,
        entity_type="user_session",
        entity_id=session.id,
        request=request,
    )
    db.commit()


def regenerate_recovery_codes(db: Session, user: User, request: Request) -> List[str]:
    codes = _create_recovery_codes(db, user.id)
    log_audit_event(
        db,
        action="recovery_codes_regenerated",
        user_id=user.id,
        entity_type="user",
        entity_id=user.id,
        request=request,
    )
    db.commit()
    return codes


def register_passkey(db: Session, user: User, payload: PasskeyRegisterRequest, request: Request):
    existing = (
        db.query(PasskeyCredential)
        .filter(PasskeyCredential.credential_id == payload.credential_id)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This passkey credential is already registered.",
        )
    cred = PasskeyCredential(
        user_id=user.id,
        credential_id=payload.credential_id,
        public_key=payload.public_key,
        device_name=payload.device_name,
        transports=payload.transports,
    )
    db.add(cred)
    log_audit_event(
        db,
        action="passkey_registered",
        user_id=user.id,
        entity_type="passkey_credential",
        request=request,
    )
    db.commit()
    db.refresh(cred)
    return cred
