from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_session, get_current_user
from app.database.session import get_db
from app.models.user import PasskeyCredential, User, UserSession
from app.schemas.auth import (
    AuthResponse,
    ChangePasswordRequest,
    LoginRequest,
    PasskeyRegisterRequest,
    PasskeyResponse,
    RecoveryRequest,
    RegisterRequest,
    SessionResponse,
    UserResponse,
)
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    raw_token, session, user, recovery_codes = auth_service.register_user(db, payload, request)
    return AuthResponse(
        access_token=raw_token,
        expires_at=session.expires_at,
        user=user,
        recovery_codes=recovery_codes,
    )


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    raw_token, session, user = auth_service.login_user(db, payload, request)
    return AuthResponse(
        access_token=raw_token,
        expires_at=session.expires_at,
        user=user,
    )


@router.post("/logout")
def logout(
    request: Request,
    session: UserSession = Depends(get_current_session),
    db: Session = Depends(get_db),
):
    auth_service.logout_session(db, session, request)
    return {"message": "Signed out successfully."}


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/recovery")
def recover_account(payload: RecoveryRequest, request: Request, db: Session = Depends(get_db)):
    auth_service.recover_account(db, payload, request)
    return {"message": "Password reset successfully. Please sign in with your new password."}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    current_session: UserSession = Depends(get_current_session),
    db: Session = Depends(get_db),
):
    auth_service.change_password(db, current_user, current_session, payload, request)
    return {"message": "Password updated successfully."}


@router.get("/sessions", response_model=List[SessionResponse])
def list_sessions(
    current_user: User = Depends(get_current_user),
    current_session: UserSession = Depends(get_current_session),
    db: Session = Depends(get_db),
):
    return auth_service.list_user_sessions(db, current_user, current_session)


@router.delete("/sessions/{session_id}")
def revoke_session(
    session_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    auth_service.revoke_session(db, current_user, session_id, request)
    return {"message": "Session revoked successfully."}


@router.post("/recovery-codes/regenerate")
def regenerate_codes(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    codes = auth_service.regenerate_recovery_codes(db, current_user, request)
    return {"recovery_codes": codes}


@router.get("/passkeys", response_model=List[PasskeyResponse])
def list_passkeys(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(PasskeyCredential)
        .filter(PasskeyCredential.user_id == current_user.id)
        .order_by(PasskeyCredential.created_at.desc())
        .all()
    )


@router.post("/passkeys", response_model=PasskeyResponse, status_code=status.HTTP_201_CREATED)
def add_passkey(
    payload: PasskeyRegisterRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return auth_service.register_passkey(db, current_user, payload, request)


@router.delete("/passkeys/{passkey_id}")
def delete_passkey(
    passkey_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cred = (
        db.query(PasskeyCredential)
        .filter(
            PasskeyCredential.id == passkey_id,
            PasskeyCredential.user_id == current_user.id,
        )
        .first()
    )
    if not cred:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Passkey not found.")
    db.delete(cred)
    db.commit()
    return {"message": "Passkey removed."}
