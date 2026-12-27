import uuid
import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from sqlalchemy.orm import Session

from ..core.config import Settings, get_settings
from ..core.database import get_db
from ..core.security import create_app_token, create_dev_token, get_current_user
from ..models.tables import Profile, utcnow
from .onboarding import (
    normalize_mobile_number,
    resolve_valid_school_for_student,
    validate_date_of_birth,
    validate_gender,
    validate_medium,
    verify_mobile_challenge_token,
)
from ..schemas.schemas import (
    AuthConfigStatusOut,
    AuthTokenOut,
    DevLoginIn,
    GoogleLoginIn,
    ProfileOut,
    ProfileUpdateIn,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.get("/config-status", response_model=AuthConfigStatusOut)
def auth_config_status(settings: Settings = Depends(get_settings)):
    return AuthConfigStatusOut(
        supabase_configured=settings.supabase_configured,
        google_oauth_enabled=settings.google_oauth_configured,
        google_client_id=settings.google_client_id.strip(),
        dev_auth_enabled=settings.dev_auth_enabled,
        environment=settings.environment,
    )


@router.post("/google", response_model=AuthTokenOut)
def google_login(
    payload: GoogleLoginIn,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    client_id = settings.google_client_id.strip()
    if not client_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="GOOGLE_CLIENT_ID is not configured on the backend.",
        )

    idinfo: dict = {}
    if payload.credential:
        try:
            idinfo = google_id_token.verify_oauth2_token(
                payload.credential,
                google_requests.Request(),
                client_id,
            )
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid Google credential token.",
            ) from exc
    elif payload.access_token:
        try:
            # Verify token audience matches our GOOGLE_CLIENT_ID
            ti_resp = httpx.get(
                "https://oauth2.googleapis.com/tokeninfo",
                params={"access_token": payload.access_token},
                timeout=8.0,
            )
            if ti_resp.status_code != 200:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid Google access token.",
                )
            ti_data = ti_resp.json()
            if ti_data.get("aud") != client_id and ti_data.get("azp") != client_id:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Google token client mismatch.",
                )

            info_resp = httpx.get(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": f"Bearer {payload.access_token}"},
                timeout=8.0,
            )
            if info_resp.status_code != 200:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid Google access token.",
                )
            idinfo = info_resp.json()
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Could not verify Google sign-in.",
            ) from exc
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Either Google credential or access_token is required.",
        )

    email = (idinfo.get("email") or "").strip().lower()
    if not email or not idinfo.get("email_verified", False):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Verified Google email required.")

    full_name = idinfo.get("name") or email.split("@")[0]
    avatar_url = idinfo.get("picture") or None

    profile = db.query(Profile).filter(Profile.email == email).first()
    if profile is None:
        role = "admin" if email in settings.admin_email_set else "student"
        profile = Profile(
            id=str(uuid.uuid4()),
            email=email,
            full_name=full_name,
            avatar_url=avatar_url,
            role=role,
            is_active=True,
            last_active_at=utcnow(),
        )
        db.add(profile)
    else:
        if email in settings.admin_email_set and profile.role != "admin":
            profile.role = "admin"
        if full_name and (not profile.full_name or not profile.onboarding_completed):
            profile.full_name = full_name
        if avatar_url:
            profile.avatar_url = avatar_url
        profile.last_active_at = utcnow()

    db.commit()
    db.refresh(profile)

    if not profile.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated.")

    token = create_app_token(profile.id, profile.email, profile.role, profile.full_name, settings)
    return AuthTokenOut(access_token=token, profile=ProfileOut.model_validate(profile, from_attributes=True))


@router.post("/dev-login", response_model=AuthTokenOut)
def dev_login(
    payload: DevLoginIn,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    if not settings.dev_auth_enabled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Local development sign-in is disabled in production mode.",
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
    settings: Settings = Depends(get_settings),
):
    if payload.full_name is not None:
        clean_name = payload.full_name.strip()
        if len(clean_name) < 2:
            raise HTTPException(status_code=422, detail="Full Name must be at least 2 characters.")
        user.full_name = clean_name
    if payload.date_of_birth is not None:
        user.date_of_birth = validate_date_of_birth(payload.date_of_birth)
    if payload.gender is not None:
        user.gender = validate_gender(payload.gender)
    if payload.mobile_number is not None:
        mobile = normalize_mobile_number(payload.mobile_number)
        if payload.mobile_verification_token and payload.mobile_verification_code:
            if not verify_mobile_challenge_token(
                user.id, mobile, payload.mobile_verification_token, payload.mobile_verification_code, settings
            ):
                raise HTTPException(status_code=400, detail="Invalid or expired mobile verification code.")
            user.mobile_number = mobile
            user.mobile_verified = True
        elif mobile != user.mobile_number:
            user.mobile_number = mobile
            user.mobile_verified = False
    if payload.city_location is not None:
        city = payload.city_location.strip()
        if len(city) < 2:
            raise HTTPException(status_code=422, detail="City / Location is required.")
        user.city_location = city
    if payload.school_id is not None:
        school = resolve_valid_school_for_student(db, payload.school_id)
        user.school_id = school.id
    if payload.department is not None:
        dept = payload.department.strip()
        if not dept:
            raise HTTPException(status_code=422, detail="Department cannot be empty.")
        user.department = dept
    if payload.medium_of_study is not None:
        user.medium_of_study = validate_medium(payload.medium_of_study)

    user.updated_at = utcnow()
    db.commit()
    db.refresh(user)
    return ProfileOut.model_validate(user, from_attributes=True)
