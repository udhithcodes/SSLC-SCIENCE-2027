import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..core.config import Settings, get_settings
from ..core.database import get_db
from ..core.security import create_dev_token, get_current_user
from ..models.tables import Profile, utcnow
from ..schemas.schemas import (
    AuthConfigStatusOut,
    AuthTokenOut,
    DevLoginIn,
    ProfileOut,
    ProfileUpdateIn,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.get("/config-status", response_model=AuthConfigStatusOut)
def auth_config_status(settings: Settings = Depends(get_settings)):
    return AuthConfigStatusOut(
        supabase_configured=settings.supabase_configured,
        google_oauth_enabled=settings.supabase_configured,
        dev_auth_enabled=settings.dev_auth_enabled,
        environment=settings.environment,
    )


@router.post("/dev-login", response_model=AuthTokenOut)
def dev_login(
    payload: DevLoginIn,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    if not settings.dev_auth_enabled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Local development sign-in is disabled when Supabase Auth is active.",
        )
    email = payload.email.strip().lower()
    profile = db.query(Profile).filter(Profile.email == email).first()
    if profile is None:
        role = "admin" if payload.role == "admin" or email in settings.admin_email_set else "student"
        profile = Profile(
            id=str(uuid.uuid4()),
            email=email,
            full_name=payload.full_name.strip() or email.split("@")[0],
            role=role,
            is_active=True,
            last_active_at=utcnow(),
        )
        db.add(profile)
        db.commit()
        db.refresh(profile)
    else:
        if payload.role == "admin" and profile.role != "admin":
            profile.role = "admin"
        profile.last_active_at = utcnow()
        db.commit()
        db.refresh(profile)

    if not profile.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated.")

    token = create_dev_token(profile.id, profile.email, profile.role, profile.full_name, settings)
    return AuthTokenOut(access_token=token, profile=ProfileOut.model_validate(profile, from_attributes=True))


@router.get("/me", response_model=ProfileOut)
def get_me(user: Profile = Depends(get_current_user)):
    return ProfileOut.model_validate(user, from_attributes=True)


@router.patch("/profile", response_model=ProfileOut)
def update_profile(
    payload: ProfileUpdateIn,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
        user.updated_at = utcnow()
        db.commit()
        db.refresh(user)
    return ProfileOut.model_validate(user, from_attributes=True)
