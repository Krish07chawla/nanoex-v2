"""Register, login, profile and the live-socket ticket."""

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app import config
from app.core import constants as c
from app.core.clock import utcnow
from app.core.security import create_token, create_ws_ticket, get_current_user, hash_password, verify_password
from app.database import get_db
from app.models import LoginAttempt, User
from app.schemas.auth import LoginIn, PasswordIn, ProfileIn, RegisterIn, user_to_dict
from app.services import wallet_service

router = APIRouter(prefix="/auth", tags=["auth"])


def recent_failures(db: Session, email: str) -> int:
    since = utcnow() - timedelta(seconds=config.LOGIN_WINDOW_SECONDS)
    return db.query(LoginAttempt).filter(LoginAttempt.email == email, LoginAttempt.created_at >= since).count()


@router.get("/options")
def options():
    """What the login page should offer (public)."""
    return {"self_register": config.ALLOW_SELF_REGISTER}


@router.post("/register")
def register(data: RegisterIn, db: Session = Depends(get_db)):
    if not config.ALLOW_SELF_REGISTER:
        raise HTTPException(403, "Accounts are created by the admin. Please ask your admin for your login.")
    email = data.email.lower()
    if db.query(User).filter_by(email=email).first():
        raise HTTPException(400, "That email is already registered")
    needs_approval = data.role == c.TRADER and config.REQUIRE_TRADER_APPROVAL
    user = User(
        name=data.name.strip(), email=email, password_hash=hash_password(data.password), role=data.role,
        is_approved=not needs_approval,
    )
    db.add(user)
    db.flush()
    wallet_service.get_wallet(db, user.id)  # every user gets an empty wallet
    db.commit()
    if needs_approval:
        return {"token": None, "user": user_to_dict(user),
                "message": "Account created. An admin must approve trader accounts before you can log in."}
    return {"token": create_token(user), "user": user_to_dict(user)}


@router.post("/login")
def login(data: LoginIn, db: Session = Depends(get_db)):
    email = data.email.lower()
    if recent_failures(db, email) >= config.LOGIN_MAX_TRIES:
        raise HTTPException(429, "Too many wrong tries. Please wait a few minutes.")

    user = db.query(User).filter_by(email=email).first()
    if user is None or not verify_password(data.password, user.password_hash):
        db.add(LoginAttempt(email=email))
        db.commit()
        raise HTTPException(401, "Wrong email or password")
    if not user.is_active:
        raise HTTPException(403, "This account is disabled. Please contact the admin.")
    if not user.is_approved:
        raise HTTPException(403, "Your trader account is waiting for admin approval.")
    db.query(LoginAttempt).filter_by(email=email).delete()
    user.last_login_at = utcnow()
    db.commit()
    return {"token": create_token(user), "user": user_to_dict(user)}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return user_to_dict(user)


@router.patch("/me")
def update_profile(data: ProfileIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.name = data.name.strip()
    db.commit()
    return user_to_dict(user)


@router.post("/password")
def change_password(data: PasswordIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(data.old_password, user.password_hash):
        raise HTTPException(400, "Your current password is not correct")
    user.password_hash = hash_password(data.new_password)
    db.commit()
    return {"ok": True}


@router.post("/ws-ticket")
def ws_ticket(user: User = Depends(get_current_user)):
    """A one-time, one-minute ticket for opening the live WebSocket."""
    return {"ticket": create_ws_ticket(user)}
