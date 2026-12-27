import re
from typing import Any, Dict, List
from sqlalchemy import func, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from ..core.database import Base
from ..models.tables import Department, School


def normalize_school_name(name: str) -> str:
    """Return lowercase whitespace-collapsed key to prevent duplicate school entries."""
    cleaned = re.sub(r"[^a-z0-9]+", " ", (name or "").lower()).strip()
    return re.sub(r"\s+", " ", cleaned)


def is_eligible_for_tn_sslc_recommendation(
    education_board: str,
    offers_class_10: bool,
    verification_status: str,
) -> bool:
    """Strict eligibility guard: TN State Board only, offers Class 10 SSLC, excludes CBSE/ICSE, verified only."""
    board_norm = (education_board or "").strip().lower()
    if any(excluded in board_norm for excluded in ("cbse", "icse", "ib", "igcse", "cambridge")):
        return False
    is_tn_state = "tamil nadu" in board_norm or "state board" in board_norm or "matriculation" in board_norm
    return is_tn_state and bool(offers_class_10) and verification_status == "verified"


# Verified Sathyamangalam, Erode District (Tamil Nadu) schools offering Class 10 SSLC under Tamil Nadu State Board
RECOMMENDED_SATHYAMANGALAM_SCHOOLS: List[Dict[str, Any]] = [
    {
        "school_name": "Government Boys Higher Secondary School",
        "location": "Sathyamangalam, Erode, Tamil Nadu",
        "district": "Erode",
        "education_board": "Tamil Nadu State Board",
        "classes_offered": "Classes 6 to 12 (SSLC)",
        "offers_class_10": True,
        "management_type": "Government",
        "verification_status": "verified",
        "recommendation_status": "recommended",
        "review_note": "Verified TN State Board government school offering Class 10 SSLC.",
    },
    {
        "school_name": "Little Flower Matriculation Higher Secondary School",
        "location": "Sathyamangalam, Erode, Tamil Nadu",
        "district": "Erode",
        "education_board": "Tamil Nadu State Board",
        "classes_offered": "Pre-KG to Class 12 (SSLC)",
        "offers_class_10": True,
        "management_type": "Private",
        "verification_status": "verified",
        "recommendation_status": "recommended",
        "review_note": "Verified TN Matriculation / State Board school offering Class 10 SSLC.",
    },
    {
        "school_name": "St. John De Britto Girls High School",
        "location": "Sathyamangalam, Erode, Tamil Nadu",
        "district": "Erode",
        "education_board": "Tamil Nadu State Board",
        "classes_offered": "Classes 6 to 10 (SSLC)",
        "offers_class_10": True,
        "management_type": "Private",
        "verification_status": "verified",
        "recommendation_status": "recommended",
        "review_note": "Verified TN State Board girls high school offering Class 10 SSLC.",
    },
    {
        "school_name": "Sri Ragavendra Higher Secondary School",
        "location": "Karattur Road, Sathyamangalam, Erode, Tamil Nadu",
        "district": "Erode",
        "education_board": "Tamil Nadu State Board",
        "classes_offered": "Classes 6 to 12 (SSLC)",
        "offers_class_10": True,
        "management_type": "Private",
        "verification_status": "verified",
        "recommendation_status": "recommended",
        "review_note": "Verified TN State Board school offering Class 10 SSLC.",
    },
    {
        "school_name": "St. Joseph's Matriculation Higher Secondary School",
        "location": "Sathyamangalam, Erode, Tamil Nadu",
        "district": "Erode",
        "education_board": "Tamil Nadu State Board",
        "classes_offered": "Pre-KG to Class 12 (SSLC)",
        "offers_class_10": True,
        "management_type": "Private",
        "verification_status": "verified",
        "recommendation_status": "recommended",
        "review_note": "Verified TN Matriculation / State Board school offering Class 10 SSLC.",
    },
    {
        "school_name": "Saru Matriculation Higher Secondary School",
        "location": "Sathyamangalam, Erode, Tamil Nadu",
        "district": "Erode",
        "education_board": "Tamil Nadu State Board",
        "classes_offered": "Pre-KG to Class 12 (SSLC)",
        "offers_class_10": True,
        "management_type": "Private",
        "verification_status": "verified",
        "recommendation_status": "recommended",
        "review_note": "Verified TN Matriculation / State Board school offering Class 10 SSLC.",
    },
    {
        "school_name": "St. James Matric Hr Sec School",
        "location": "Sathyamangalam, Erode, Tamil Nadu",
        "district": "Erode",
        "education_board": "Tamil Nadu State Board",
        "classes_offered": "Pre-KG to Class 12 (SSLC)",
        "offers_class_10": True,
        "management_type": "Private",
        "verification_status": "verified",
        "recommendation_status": "recommended",
        "review_note": "Verified TN Matriculation / State Board school offering Class 10 SSLC.",
    },
    {
        "school_name": "The NEST School",
        "location": "Bannari Road, Sathyamangalam, Erode, Tamil Nadu",
        "district": "Erode",
        "education_board": "Tamil Nadu State Board",
        "classes_offered": "Pre-KG to Class 12 (SSLC)",
        "offers_class_10": True,
        "management_type": "Private",
        "verification_status": "verified",
        "recommendation_status": "recommended",
        "review_note": "Verified TN Matriculation / State Board school (distinct from Chennai IB branch) offering Class 10 SSLC.",
    },
    {
        "school_name": "SR Nachimuthu Gounder Matriculation School",
        "location": "Sathyamangalam, Erode, Tamil Nadu",
        "district": "Erode",
        "education_board": "Tamil Nadu State Board",
        "classes_offered": "Pre-KG to Class 10 (SSLC)",
        "offers_class_10": True,
        "management_type": "Private",
        "verification_status": "verified",
        "recommendation_status": "recommended",
        "review_note": "Verified TN Matriculation / State Board school offering Class 10 SSLC.",
    },
    {
        "school_name": "Government Girls Model Higher Secondary School",
        "location": "Arasur, Sathyamangalam, Erode, Tamil Nadu",
        "district": "Erode",
        "education_board": "Tamil Nadu State Board",
        "classes_offered": "Classes 6 to 12 (SSLC)",
        "offers_class_10": True,
        "management_type": "Government",
        "verification_status": "verified",
        "recommendation_status": "recommended",
        "review_note": "Verified TN State Board government girls model school offering Class 10 SSLC.",
    },
    {
        "school_name": "Government Model Higher Secondary School",
        "location": "Sadhumugai, Sathyamangalam, Erode, Tamil Nadu",
        "district": "Erode",
        "education_board": "Tamil Nadu State Board",
        "classes_offered": "Classes 6 to 12 (SSLC)",
        "offers_class_10": True,
        "management_type": "Government",
        "verification_status": "verified",
        "recommendation_status": "recommended",
        "review_note": "Verified TN State Board government model school offering Class 10 SSLC.",
    },
    {
        "school_name": "Bannari Amman Vidya Niketan",
        "location": "Alathukombai, Sathyamangalam, Erode, Tamil Nadu",
        "district": "Erode",
        "education_board": "Tamil Nadu State Board",
        "classes_offered": "Pre-KG to Class 12 (SSLC)",
        "offers_class_10": True,
        "management_type": "Private",
        "verification_status": "verified",
        "recommendation_status": "recommended",
        "review_note": "Verified TN Matriculation / State Board school (distinct from BAPS CBSE) offering Class 10 SSLC.",
    },
]

DEFAULT_DEPARTMENTS: List[Dict[str, Any]] = [
    {"name": "Science", "school_level": "SSLC / Secondary & Bio-Math Stream", "description": "General Science, Physics, Chemistry & Biology track", "display_order": 1},
    {"name": "Computer Science", "school_level": "SSLC / Computer Science Stream", "description": "Science with Computer Science & Visual Communication", "display_order": 2},
    {"name": "Commerce", "school_level": "Secondary / Commerce Track", "description": "Commerce & Accountancy stream orientation", "display_order": 3},
    {"name": "Arts", "school_level": "Secondary / Humanities Track", "description": "Arts, History & Humanities orientation", "display_order": 4},
    {"name": "Other", "school_level": "General SSLC", "description": "Other / General 10th Standard track", "display_order": 5},
]


def ensure_onboarding_schema(engine: Engine) -> None:
    """Idempotently add schools/departments tables and new profile columns across Postgres & SQLite."""
    # Create newly introduced tables if they do not exist yet
    Base.metadata.create_all(bind=engine, tables=[School.__table__, Department.__table__])

    insp = inspect(engine)
    existing_cols = {c["name"] for c in insp.get_columns("profiles")}
    is_pg = engine.dialect.name == "postgresql"

    ddl_columns = [
        ("date_of_birth", "DATE"),
        ("gender", "VARCHAR(32)"),
        ("mobile_number", "VARCHAR(20)"),
        ("mobile_verified", "BOOLEAN NOT NULL DEFAULT FALSE" if is_pg else "BOOLEAN NOT NULL DEFAULT 0"),
        ("city_location", "VARCHAR(255)"),
        ("school_id", "UUID REFERENCES public.schools(id) ON DELETE SET NULL" if is_pg else "CHAR(32)"),
        ("department", "VARCHAR(120)"),
        ("medium_of_study", "VARCHAR(32)"),
        ("onboarding_completed", "BOOLEAN NOT NULL DEFAULT FALSE" if is_pg else "BOOLEAN NOT NULL DEFAULT 0"),
    ]

    with engine.begin() as conn:
        for col_name, col_type in ddl_columns:
            if col_name not in existing_cols:
                conn.execute(text(f"ALTER TABLE profiles ADD COLUMN {col_name} {col_type}"))


def seed_onboarding_data(db: Session) -> Dict[str, int]:
    """Idempotently seed verified Sathyamangalam TN State Board SSLC schools and configurable departments."""
    existing_schools = {s.normalized_name for s in db.query(School).all()}
    added_schools = 0
    for item in RECOMMENDED_SATHYAMANGALAM_SCHOOLS:
        norm = normalize_school_name(item["school_name"])
        if norm in existing_schools:
            continue
        eligible = is_eligible_for_tn_sslc_recommendation(
            item["education_board"], item["offers_class_10"], item["verification_status"]
        )
        db.add(
            School(
                school_name=item["school_name"],
                normalized_name=norm,
                location=item["location"],
                district=item["district"],
                education_board=item["education_board"],
                classes_offered=item["classes_offered"],
                offers_class_10=item["offers_class_10"],
                management_type=item["management_type"],
                verification_status=item["verification_status"],
                recommendation_status="recommended" if eligible else "excluded",
                review_note=item["review_note"],
            )
        )
        existing_schools.add(norm)
        added_schools += 1

    existing_depts = {d.name.strip().lower() for d in db.query(Department).all()}
    added_depts = 0
    for dept in DEFAULT_DEPARTMENTS:
        if dept["name"].strip().lower() in existing_depts:
            continue
        db.add(
            Department(
                name=dept["name"],
                school_level=dept["school_level"],
                description=dept["description"],
                display_order=dept["display_order"],
                is_active=True,
            )
        )
        existing_depts.add(dept["name"].strip().lower())
        added_depts += 1

    db.commit()
    return {
        "schools_total": db.query(func.count(School.id)).scalar() or 0,
        "schools_added": added_schools,
        "departments_added": added_depts,
    }
