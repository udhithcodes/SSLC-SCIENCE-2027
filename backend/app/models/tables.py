import uuid
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship
from ..core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


JsonType = JSON().with_variant(JSONB(), "postgresql")


class School(Base):
    __tablename__ = "schools"
    __table_args__ = (
        CheckConstraint("management_type IN ('Government', 'Private')", name="ck_schools_management"),
        CheckConstraint("verification_status IN ('verified', 'pending', 'rejected')", name="ck_schools_verification"),
        CheckConstraint("recommendation_status IN ('recommended', 'standard', 'excluded')", name="ck_schools_recommendation"),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    school_name: Mapped[str] = mapped_column(String(255), nullable=False)
    normalized_name: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    location: Mapped[str] = mapped_column(String(255), nullable=False)
    district: Mapped[str] = mapped_column(String(120), default="Erode", nullable=False)
    education_board: Mapped[str] = mapped_column(String(100), default="Tamil Nadu State Board", nullable=False)
    classes_offered: Mapped[str] = mapped_column(String(120), default="Classes 6 to 12 (SSLC)", nullable=False)
    offers_class_10: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    management_type: Mapped[str] = mapped_column(String(32), default="Private", nullable=False)
    verification_status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False, index=True)
    recommendation_status: Mapped[str] = mapped_column(String(24), default="standard", nullable=False, index=True)
    requested_by_user_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("profiles.id", ondelete="SET NULL", use_alter=True, name="fk_schools_requested_by"), nullable=True
    )
    review_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Department(Base):
    __tablename__ = "departments"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    school_level: Mapped[str] = mapped_column(String(80), default="SSLC / Class 10 & Higher Secondary", nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Profile(Base):
    __tablename__ = "profiles"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    avatar_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    role: Mapped[str] = mapped_column(String(20), default="student", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    date_of_birth: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    gender: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    mobile_number: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    mobile_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    city_location: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    school_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("schools.id", ondelete="SET NULL"), nullable=True, index=True
    )
    department: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    medium_of_study: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_active_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    school: Mapped[Optional["School"]] = relationship("School", foreign_keys=[school_id], lazy="joined")

    @property
    def school_name(self) -> Optional[str]:
        return self.school.school_name if self.school else None

    @property
    def school_location(self) -> Optional[str]:
        return self.school.location if self.school else None

    @property
    def school_board(self) -> Optional[str]:
        return self.school.education_board if self.school else None

    @property
    def school_verification_status(self) -> Optional[str]:
        return self.school.verification_status if self.school else None

    @property
    def needs_onboarding(self) -> bool:
        return self.role == "student" and not bool(self.onboarding_completed)


class Subject(Base):
    __tablename__ = "subjects"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    chapters: Mapped[List["Chapter"]] = relationship("Chapter", back_populates="subject", cascade="all, delete-orphan")


class Chapter(Base):
    __tablename__ = "chapters"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    subject_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False)
    unit_number: Mapped[int] = mapped_column(Integer, unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    slug: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    notes_json: Mapped[Dict[str, Any]] = mapped_column(JsonType, default=dict, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    subject: Mapped["Subject"] = relationship("Subject", back_populates="chapters")
    questions: Mapped[List["Question"]] = relationship("Question", back_populates="chapter", cascade="all, delete-orphan")


class PdfUpload(Base):
    __tablename__ = "pdf_uploads"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    uploaded_by: Mapped[Optional[str]] = mapped_column(Uuid(as_uuid=False), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True)
    filename: Mapped[str] = mapped_column(String(512), nullable=False)
    storage_path: Mapped[str] = mapped_column(Text, default="", nullable=False)
    subject_id: Mapped[Optional[str]] = mapped_column(Uuid(as_uuid=False), ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True)
    chapter_id: Mapped[Optional[str]] = mapped_column(Uuid(as_uuid=False), ForeignKey("chapters.id", ondelete="SET NULL"), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="uploaded", nullable=False)
    extracted_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    pending_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error_message: Mapped[str] = mapped_column(Text, default="", nullable=False)
    raw_extract_json: Mapped[List[Dict[str, Any]]] = mapped_column(JsonType, default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Question(Base):
    __tablename__ = "questions"
    __table_args__ = (
        CheckConstraint("marks IN (1, 2, 3, 4, 5, 7)", name="ck_questions_marks"),
        CheckConstraint("status IN ('published', 'pending', 'archived')", name="ck_questions_status"),
        CheckConstraint("source_type IN ('BOOK BACK', 'ADDITIONAL QUESTIONS')", name="ck_questions_source_type"),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    subject_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    chapter_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("chapters.id", ondelete="CASCADE"), nullable=False, index=True)
    pdf_upload_id: Mapped[Optional[str]] = mapped_column(Uuid(as_uuid=False), ForeignKey("pdf_uploads.id", ondelete="SET NULL"), nullable=True)
    question_number: Mapped[int] = mapped_column(Integer, nullable=False)
    original_number: Mapped[str] = mapped_column(String(32), default="", nullable=False)
    marks: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    question_type: Mapped[str] = mapped_column(String(40), default="short_answer", nullable=False)
    source_type: Mapped[str] = mapped_column(String(32), default="BOOK BACK", nullable=False, index=True)
    source_group: Mapped[str] = mapped_column(String(80), default="Textbook Evaluation", nullable=False)
    source_section: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    section_key: Mapped[str] = mapped_column(String(80), default="general", nullable=False, index=True)
    section_title: Mapped[str] = mapped_column(String(180), default="General Questions", nullable=False)
    section_order: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    options_json: Mapped[List[Dict[str, Any]]] = mapped_column(JsonType, default=list, nullable=False)
    match_pairs_json: Mapped[Dict[str, Any]] = mapped_column(JsonType, default=dict, nullable=False)
    diagrams_json: Mapped[List[Dict[str, Any]]] = mapped_column(JsonType, default=list, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="published", nullable=False, index=True)
    mark_confidence: Mapped[str] = mapped_column(String(32), default="section_standard", nullable=False)
    needs_mark_verification: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    in_unit_test: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    review_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    pdf_filename: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    pdf_page: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    chapter: Mapped["Chapter"] = relationship("Chapter", back_populates="questions")
    answer: Mapped[Optional["Answer"]] = relationship("Answer", back_populates="question", uselist=False, cascade="all, delete-orphan")


class Answer(Base):
    __tablename__ = "answers"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    question_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("questions.id", ondelete="CASCADE"), unique=True, nullable=False)
    answer_text: Mapped[str] = mapped_column(Text, default="", nullable=False)
    correct_option: Mapped[str] = mapped_column(String(16), default="", nullable=False)
    explanation: Mapped[str] = mapped_column(Text, default="", nullable=False)
    match_answers_json: Mapped[List[Dict[str, Any]]] = mapped_column(JsonType, default=list, nullable=False)
    diagrams_json: Mapped[List[Dict[str, Any]]] = mapped_column(JsonType, default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    question: Mapped["Question"] = relationship("Question", back_populates="answer")


class Bookmark(Base):
    __tablename__ = "bookmarks"
    __table_args__ = (UniqueConstraint("user_id", "question_id", name="uq_bookmark_user_question"),)

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class StudentProgress(Base):
    __tablename__ = "student_progress"
    __table_args__ = (UniqueConstraint("user_id", "question_id", name="uq_progress_user_question"),)

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    chapter_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("chapters.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False)
    is_completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_studied_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Exam(Base):
    __tablename__ = "exams"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    mode: Mapped[str] = mapped_column(String(24), nullable=False)  # 'practice' | 'exam'
    scope_type: Mapped[str] = mapped_column(String(24), nullable=False)  # 'chapter' | 'subject' | 'syllabus'
    subject_id: Mapped[Optional[str]] = mapped_column(Uuid(as_uuid=False), ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True)
    chapter_id: Mapped[Optional[str]] = mapped_column(Uuid(as_uuid=False), ForeignKey("chapters.id", ondelete="SET NULL"), nullable=True)
    mark_categories_json: Mapped[List[int]] = mapped_column(JsonType, default=lambda: [1, 2, 4, 7], nullable=False)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    total_marks: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    exam_questions: Mapped[List["ExamQuestion"]] = relationship("ExamQuestion", back_populates="exam", cascade="all, delete-orphan")


class ExamQuestion(Base):
    __tablename__ = "exam_questions"
    __table_args__ = (
        UniqueConstraint("exam_id", "question_order", name="uq_exam_question_order"),
        UniqueConstraint("exam_id", "question_id", name="uq_exam_question_id"),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    exam_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("exams.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False)
    question_order: Mapped[int] = mapped_column(Integer, nullable=False)
    marks: Mapped[int] = mapped_column(Integer, nullable=False)

    exam: Mapped["Exam"] = relationship("Exam", back_populates="exam_questions")
    question: Mapped["Question"] = relationship("Question")


class ExamAttempt(Base):
    __tablename__ = "exam_attempts"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    exam_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("exams.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(24), default="in_progress", nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    answers_json: Mapped[Dict[str, Any]] = mapped_column(JsonType, default=dict, nullable=False)
    marked_for_review_json: Mapped[List[str]] = mapped_column(JsonType, default=list, nullable=False)
    current_question_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class StudentResult(Base):
    __tablename__ = "student_results"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    attempt_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("exam_attempts.id", ondelete="CASCADE"), unique=True, nullable=False)
    exam_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("exams.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    attempted_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    correct_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    incorrect_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    auto_graded_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    max_auto_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    total_marks: Mapped[int] = mapped_column(Integer, nullable=False)
    percentage: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    breakdown_json: Mapped[Dict[str, Any]] = mapped_column(JsonType, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class BugReport(Base):
    __tablename__ = "bug_reports"
    __table_args__ = (
        CheckConstraint("category IN ('bug', 'ui', 'performance', 'feature', 'other')", name="ck_bug_reports_category"),
        CheckConstraint("severity IN ('low', 'medium', 'high', 'critical')", name="ck_bug_reports_severity"),
        CheckConstraint("status IN ('open', 'in_progress', 'resolved', 'closed')", name="ck_bug_reports_status"),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    reference_code: Mapped[str] = mapped_column(String(24), unique=True, nullable=False, index=True)
    project_key: Mapped[str] = mapped_column(String(120), default="sslc-science-2027", nullable=False, index=True)
    reporter_user_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    reporter_name: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    reporter_email: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    category: Mapped[str] = mapped_column(String(32), default="bug", nullable=False)
    severity: Mapped[str] = mapped_column(String(24), default="medium", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="open", nullable=False, index=True)
    page_url: Mapped[str] = mapped_column(Text, default="", nullable=False)
    environment_json: Mapped[Dict[str, Any]] = mapped_column(JsonType, default=dict, nullable=False)
    console_errors_json: Mapped[List[Dict[str, Any]]] = mapped_column(JsonType, default=list, nullable=False)
    network_errors_json: Mapped[List[Dict[str, Any]]] = mapped_column(JsonType, default=list, nullable=False)
    breadcrumbs_json: Mapped[List[Dict[str, Any]]] = mapped_column(JsonType, default=list, nullable=False)
    screenshots_json: Mapped[List[Dict[str, Any]]] = mapped_column(JsonType, default=list, nullable=False)
    metadata_json: Mapped[Dict[str, Any]] = mapped_column(JsonType, default=dict, nullable=False)
    admin_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
