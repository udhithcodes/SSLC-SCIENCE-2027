from datetime import date, datetime, timedelta, timezone
import hashlib
import hmac
import re
import secrets
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
import jwt
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..core.config import Settings, get_settings
from ..core.database import get_db
from ..core.security import get_current_user
from ..models.tables import Department, Profile, School, utcnow
from ..schemas.schemas import (
    DepartmentOut,
    MobileOtpSendIn,
    MobileOtpSendOut,
    MobileOtpVerifyIn,
    MobileOtpVerifyOut,
    OnboardingCompleteIn,
    ProfileOut,
    SchoolOut,
    SchoolRequestIn,
    SchoolRequestOut,
)
from ..services.onboarding_seed import (
    is_eligible_for_tn_sslc_recommendation,
    normalize_school_name,
)

router = APIRouter(prefix="/api", tags=["onboarding"])

ALLOWED_GENDERS = {"Male", "Female", "Prefer not to say"}
ALLOWED_MEDIUMS = {"Tamil", "English"}


def serialize_school(s: School) -> SchoolOut:
    eligible = is_eligible_for_tn_sslc_recommendation(
        s.education_board, s.offers_class_10, s.verification_status
    )
    is_rec = eligible and s.recommendation_status == "recommended"
    return SchoolOut(
        id=s.id,
        school_name=s.school_name,
        location=s.location,
        district=s.district,
        education_board=s.education_board,
        classes_offered=s.classes_offered,
        offers_class_10=s.offers_class_10,
        management_type=s.management_type,
        verification_status=s.verification_status,
        recommendation_status=s.recommendation_status,
        is_recommended=is_rec,
        review_note=s.review_note,
        created_at=s.created_at,
        updated_at=s.updated_at,
    )


def normalize_mobile_number(raw: str) -> str:
    """Normalize mobile number to 10-digit Indian format (+91 optional) and validate."""
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if not re.fullmatch(r"[6-9]\d{9}", digits):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please enter a valid 10-digit Indian mobile number.",
        )
    return digits


def validate_date_of_birth(dob: date) -> date:
    today = date.today()
    if dob >= today:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Date of Birth must be in the past.",
        )
    age_years = (today - dob).days / 365.25
    if age_years < 8 or age_years > 45:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please enter a valid Date of Birth for a student.",
        )
    return dob


def validate_gender(raw: Optional[str]) -> Optional[str]:
    cleaned = (raw or "").strip()
    if not cleaned:
        return None
    if cleaned not in ALLOWED_GENDERS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Gender must be Male, Female, or Prefer not to say.",
        )
    return cleaned


def validate_medium(raw: str) -> str:
    cleaned = (raw or "").strip()
    if cleaned not in ALLOWED_MEDIUMS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Medium of Study must be Tamil or English.",
        )
    return cleaned


def verify_mobile_challenge_token(
    user_id: str,
    normalized_mobile: str,
    token: str,
    code: str,
    settings: Settings,
) -> bool:
    try:
        claims = jwt.decode(
            token,
            settings.dev_jwt_secret,
            algorithms=["HS256"],
            audience="mobile-otp",
        )
    except jwt.PyJWTError:
        return False

    if claims.get("sub") != user_id or claims.get("mobile") != normalized_mobile:
        return False
    expected_hash = hmac.new(
        settings.dev_jwt_secret.encode("utf-8"),
        f"{user_id}:{normalized_mobile}:{code.strip()}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(str(claims.get("code_hmac") or ""), expected_hash)


def resolve_valid_school_for_student(db: Session, school_id: str) -> School:
    school = db.get(School, school_id)
    if not school:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected school was not found.",
        )
    if school.verification_status == "rejected" or school.recommendation_status == "excluded":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected school is not eligible for 10th Standard Tamil Nadu State Board.",
        )
    return school


@router.get("/schools", response_model=List[SchoolOut])
def list_schools(
    q: Optional[str] = Query(default=None),
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Return eligible verified TN State Board SSLC schools (initially Sathyamangalam recommended list).
    Unverified/pending schools are never exposed as confirmed recommendations; students can only see
    their own pending school request so they can track/select it while awaiting admin verification.
    """
    query = db.query(School).filter(School.recommendation_status != "excluded")

    term = (q or "").strip()
    if term:
        pattern = f"%{term}%"
        query = query.filter(
            or_(
                School.school_name.ilike(pattern),
                School.location.ilike(pattern),
                School.district.ilike(pattern),
            )
        )
        rows = query.order_by(School.verification_status.desc(), School.school_name.asc()).all()
    else:
        rows = (
            query.filter(
                or_(
                    School.verification_status == "verified",
                    School.requested_by_user_id == user.id,
                )
            )
            .order_by(School.verification_status.desc(), School.school_name.asc())
            .all()
        )

    result: List[SchoolOut] = []
    for s in rows:
        if s.verification_status == "verified":
            if is_eligible_for_tn_sslc_recommendation(s.education_board, s.offers_class_10, s.verification_status):
                result.append(serialize_school(s))
        elif s.verification_status == "pending" and s.requested_by_user_id == user.id:
            result.append(serialize_school(s))

    # Keep recommended schools at the top
    result.sort(key=lambda item: (not item.is_recommended, item.school_name.lower()))
    return result


@router.post("/schools/request", response_model=SchoolRequestOut, status_code=status.HTTP_201_CREATED)
def request_new_school(
    payload: SchoolRequestIn,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Allow students who cannot find their school to submit a request for admin verification."""
    clean_name = re.sub(r"\s+", " ", payload.school_name.strip())
    norm = normalize_school_name(clean_name)
    if not norm:
        raise HTTPException(status_code=422, detail="Please enter a valid school name.")

    existing = db.query(School).filter(School.normalized_name == norm).first()
    if existing:
        if existing.verification_status == "rejected" or existing.recommendation_status == "excluded":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{existing.school_name} was reviewed and is excluded (only Tamil Nadu State Board Class 10 SSLC schools are eligible).",
            )
        if existing.requested_by_user_id is None and existing.verification_status == "pending":
            existing.requested_by_user_id = user.id
            db.commit()
            db.refresh(existing)
        return SchoolRequestOut(
            school=serialize_school(existing),
            created=False,
            message=(
                "This school is already verified in our directory."
                if existing.verification_status == "verified"
                else "A verification request for this school is already pending administrator review."
            ),
        )

    school = School(
        school_name=clean_name,
        normalized_name=norm,
        location=payload.location.strip(),
        district=payload.district.strip(),
        education_board=payload.education_board.strip() or "Tamil Nadu State Board",
        classes_offered=payload.classes_offered.strip() or "Classes 6 to 10 (SSLC)",
        offers_class_10=True,
        management_type=payload.management_type,
        verification_status="pending",
        recommendation_status="standard",
        requested_by_user_id=user.id,
        review_note="Student requested addition during onboarding; awaiting admin verification.",
    )
    db.add(school)
    db.commit()
    db.refresh(school)
    return SchoolRequestOut(
        school=serialize_school(school),
        created=True,
        message="School request saved for administrator verification. It will appear under recommendations once verified.",
    )


@router.get("/departments", response_model=List[DepartmentOut])
def list_departments(
    _user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    depts = (
        db.query(Department)
        .filter(Department.is_active == True)  # noqa: E712
        .order_by(Department.display_order.asc(), Department.name.asc())
        .all()
    )
    return [DepartmentOut.model_validate(d, from_attributes=True) for d in depts]


@router.post("/onboarding/mobile/send-code", response_model=MobileOtpSendOut)
def send_mobile_verification_code(
    payload: MobileOtpSendIn,
    user: Profile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    mobile = normalize_mobile_number(payload.mobile_number)
    code = f"{secrets.randbelow(900000) + 100000}"
    now = datetime.now(timezone.utc)
    code_hmac = hmac.new(
        settings.dev_jwt_secret.encode("utf-8"),
        f"{user.id}:{mobile}:{code}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    challenge_token = jwt.encode(
        {
            "sub": user.id,
            "mobile": mobile,
            "code_hmac": code_hmac,
            "aud": "mobile-otp",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=10)).timestamp()),
        },
        settings.dev_jwt_secret,
        algorithm="HS256",
    )
    return MobileOtpSendOut(
        sent=True,
        mobile_number=mobile,
        challenge_token=challenge_token,
        preview_code=code,
        message="6-digit verification code generated. Enter it below to verify your mobile number.",
    )


@router.post("/onboarding/mobile/verify-code", response_model=MobileOtpVerifyOut)
def verify_mobile_code(
    payload: MobileOtpVerifyIn,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    mobile = normalize_mobile_number(payload.mobile_number)
    ok = verify_mobile_challenge_token(user.id, mobile, payload.challenge_token, payload.code, settings)
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired verification code.",
        )
    user.mobile_number = mobile
    user.mobile_verified = True
    user.updated_at = utcnow()
    db.commit()
    return MobileOtpVerifyOut(
        verified=True,
        mobile_number=mobile,
        message="Mobile number verified successfully.",
    )


@router.post("/onboarding/complete", response_model=ProfileOut)
def complete_onboarding(
    payload: OnboardingCompleteIn,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    clean_name = re.sub(r"\s+", " ", payload.full_name.strip())
    if len(clean_name) < 2:
        raise HTTPException(status_code=422, detail="Full Name is required.")

    dob = validate_date_of_birth(payload.date_of_birth)
    gender = validate_gender(payload.gender)
    mobile = normalize_mobile_number(payload.mobile_number)
    city = payload.city_location.strip()
    if len(city) < 2:
        raise HTTPException(status_code=422, detail="City / Location is required.")

    school = resolve_valid_school_for_student(db, payload.school_id)
    department = payload.department.strip()
    if not department:
        raise HTTPException(status_code=422, detail="Department is required.")
    medium = validate_medium(payload.medium_of_study)

    # Check if student verified mobile inline during onboarding
    is_mobile_verified = bool(user.mobile_verified and user.mobile_number == mobile)
    if payload.mobile_verification_token and payload.mobile_verification_code:
        if verify_mobile_challenge_token(
            user.id, mobile, payload.mobile_verification_token, payload.mobile_verification_code, settings
        ):
            is_mobile_verified = True
        else:
            raise HTTPException(status_code=400, detail="Invalid mobile verification code.")

    user.full_name = clean_name
    user.date_of_birth = dob
    user.gender = gender
    user.mobile_number = mobile
    user.mobile_verified = is_mobile_verified
    user.city_location = city
    user.school_id = school.id
    user.department = department
    user.medium_of_study = medium
    user.onboarding_completed = True
    user.updated_at = utcnow()
    user.last_active_at = utcnow()
    db.commit()
    db.refresh(user)
    return ProfileOut.model_validate(user, from_attributes=True)
