from datetime import datetime, timedelta, timezone
from typing import Optional
import uuid

import httpx
import jwt
from jwt import PyJWKClient
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import Settings, get_settings
from .database import get_db
from ..models.tables import Profile, utcnow

bearer_scheme = HTTPBearer(auto_error=False)
_jwks_client_cache: dict[str, PyJWKClient] = {}


def _get_jwks_client(supabase_url: str) -> PyJWKClient:
    base = supabase_url.rstrip("/")
    jwks_url = f"{base}/auth/v1/.well-known/jwks.json"
    if jwks_url not in _jwks_client_cache:
        _jwks_client_cache[jwks_url] = PyJWKClient(jwks_url)
    return _jwks_client_cache[jwks_url]


def create_app_token(user_id: str, email: str, role: str, full_name: str, settings: Settings) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "email": email,
        "role": "authenticated",
        "app_role": role,
        "user_metadata": {"full_name": full_name},
        "iss": "sslc-science-app",
        "aud": "authenticated",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=7)).timestamp()),
    }
    return jwt.encode(payload, settings.dev_jwt_secret, algorithm="HS256")


def create_dev_token(user_id: str, email: str, role: str, full_name: str, settings: Settings) -> str:
    return create_app_token(user_id, email, role, full_name, settings)


def decode_supabase_or_dev_jwt(token: str, settings: Settings) -> dict:
    # 1. App-issued JWT path (Google OAuth via Neon or local dev)
    try:
        claims_peek = jwt.decode(token, options={"verify_signature": False})
        if claims_peek.get("iss") in ("sslc-science-app", "sslc-science-local-dev"):
            if claims_peek.get("iss") == "sslc-science-local-dev" and not settings.dev_auth_enabled:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Dev auth disabled")
            return jwt.decode(
                token,
                settings.dev_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
            )
    except HTTPException:
        raise
    except jwt.PyJWTError:
        pass

    # 2. Supabase JWT verification via HS256 secret or JWKS
    try:
        header = jwt.get_unverified_header(token)
        alg = header.get("alg", "HS256")
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token header") from exc

    if alg.startswith("HS"):
        if not settings.supabase_jwt_secret:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="JWT secret is not configured on backend",
            )
        try:
            return jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256", "HS384", "HS512"],
                audience="authenticated",
            )
        except jwt.PyJWTError as exc:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from exc

    if settings.supabase_url:
        try:
            jwks_client = _get_jwks_client(settings.supabase_url)
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            return jwt.decode(
                token,
                signing_key.key,
                algorithms=["RS256", "ES256"],
                audience="authenticated",
            )
        except Exception as exc:
            # Fallback to Supabase Auth /user endpoint if JWKS unavailable
            if settings.supabase_anon_key:
                try:
                    resp = httpx.get(
                        f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
                        headers={
                            "Authorization": f"Bearer {token}",
                            "apikey": settings.supabase_anon_key,
                        },
                        timeout=5.0,
                    )
                    if resp.status_code == 200:
                        data = resp.json()
                        return {
                            "sub": data["id"],
                            "email": data.get("email", ""),
                            "user_metadata": data.get("user_metadata", {}),
                        }
                except Exception:
                    pass
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Could not verify Supabase JWT") from exc

    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication provider not configured")


def _sync_profile(db: Session, claims: dict, settings: Settings) -> Profile:
    user_id = claims.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing user subject in token")
    try:
        user_id = str(uuid.UUID(str(user_id)))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid user UUID") from exc

    email = (claims.get("email") or "").strip().lower()
    meta = claims.get("user_metadata") or {}
    full_name = meta.get("full_name") or meta.get("name") or (email.split("@")[0] if email else "Student")
    avatar_url = meta.get("avatar_url") or meta.get("picture") or None

    profile = db.get(Profile, user_id)
    if profile is None and email:
        profile = db.query(Profile).filter(Profile.email == email).first()

    if profile is None:
        role = "admin" if email in settings.admin_email_set or claims.get("app_role") == "admin" else "student"
        profile = Profile(
            id=user_id,
            email=email or f"{user_id}@student.local",
            full_name=full_name,
            avatar_url=avatar_url,
            role=role,
            is_active=True,
            last_active_at=utcnow(),
        )
        db.add(profile)
        db.commit()
        db.refresh(profile)
    else:
        changed = False
        if email and email in settings.admin_email_set and profile.role != "admin":
            profile.role = "admin"
            changed = True
        if full_name and not profile.full_name:
            profile.full_name = full_name
            changed = True
        if avatar_url and profile.avatar_url != avatar_url:
            profile.avatar_url = avatar_url
            changed = True
        now = utcnow()
        # Update last_active_at at most once every 15 minutes to avoid DB write contention under high load
        if profile.last_active_at is None or (now - profile.last_active_at.replace(tzinfo=timezone.utc if profile.last_active_at.tzinfo is None else profile.last_active_at.tzinfo)).total_seconds() > 900:
            profile.last_active_at = now
            changed = True
        if changed:
            db.commit()
            db.refresh(profile)

    if not profile.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your account has been deactivated by an administrator.")
    return profile


def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Profile:
    if creds is None or not creds.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    claims = decode_supabase_or_dev_jwt(creds.credentials, settings)
    return _sync_profile(db, claims, settings)


def get_optional_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Optional[Profile]:
    if creds is None or not creds.credentials:
        return None
    try:
        claims = decode_supabase_or_dev_jwt(creds.credentials, settings)
        return _sync_profile(db, claims, settings)
    except HTTPException:
        return None


def require_admin(user: Profile = Depends(get_current_user)) -> Profile:
    if user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Administrator privileges required")
    return user
