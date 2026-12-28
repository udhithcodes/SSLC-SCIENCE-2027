from datetime import date, datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class AuthConfigStatusOut(BaseModel):
    supabase_configured: bool
    google_oauth_enabled: bool
    google_client_id: str = ""
    dev_auth_enabled: bool
    environment: str


class GoogleLoginIn(BaseModel):
    credential: Optional[str] = Field(default=None, min_length=10)
    access_token: Optional[str] = Field(default=None, min_length=10)


class DevLoginIn(BaseModel):
    email: str = Field(..., min_length=3)
    full_name: str = Field(default="Student User")
    role: str = Field(default="student", pattern="^(student|admin)$")


class ProfileOut(BaseModel):
    id: str
    email: str
    full_name: str
    avatar_url: Optional[str] = None
    role: str
    is_active: bool
    date_of_birth: Optional[date] = None
    gender: Optional[str] = None
    mobile_number: Optional[str] = None
    mobile_verified: bool = False
    city_location: Optional[str] = None
    school_id: Optional[str] = None
    school_name: Optional[str] = None
    school_location: Optional[str] = None
    school_board: Optional[str] = None
    school_verification_status: Optional[str] = None
    department: Optional[str] = None
    medium_of_study: Optional[str] = None
    onboarding_completed: bool = False
    needs_onboarding: bool = False
    last_active_at: datetime
    created_at: datetime
    updated_at: Optional[datetime] = None


class ProfileUpdateIn(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=255)
    date_of_birth: Optional[date] = None
    gender: Optional[str] = Field(default=None, max_length=32)
    mobile_number: Optional[str] = Field(default=None, max_length=20)
    city_location: Optional[str] = Field(default=None, max_length=255)
    school_id: Optional[str] = None
    department: Optional[str] = Field(default=None, max_length=120)
    medium_of_study: Optional[str] = Field(default=None, max_length=32)
    mobile_verification_token: Optional[str] = None
    mobile_verification_code: Optional[str] = None


class SchoolOut(BaseModel):
    id: str
    school_name: str
    location: str
    district: str
    education_board: str
    classes_offered: str
    offers_class_10: bool
    management_type: str
    verification_status: str
    recommendation_status: str
    is_recommended: bool = False
    review_note: str = ""
    created_at: datetime
    updated_at: datetime


class SchoolRequestIn(BaseModel):
    school_name: str = Field(..., min_length=3, max_length=255)
    location: str = Field(..., min_length=2, max_length=255)
    district: str = Field(default="Erode", min_length=2, max_length=120)
    education_board: str = Field(default="Tamil Nadu State Board", max_length=100)
    classes_offered: str = Field(default="Classes 6 to 10 (SSLC)", max_length=120)
    management_type: str = Field(default="Private", pattern="^(Government|Private)$")


class SchoolRequestOut(BaseModel):
    school: SchoolOut
    created: bool
    message: str


class AdminSchoolCreateIn(BaseModel):
    school_name: str = Field(..., min_length=3, max_length=255)
    location: str = Field(..., min_length=2, max_length=255)
    district: str = Field(default="Erode", min_length=2, max_length=120)
    education_board: str = Field(default="Tamil Nadu State Board", max_length=100)
    classes_offered: str = Field(default="Classes 6 to 12 (SSLC)", max_length=120)
    offers_class_10: bool = True
    management_type: str = Field(default="Private", pattern="^(Government|Private)$")
    verification_status: str = Field(default="verified", pattern="^(verified|pending|rejected)$")
    recommendation_status: str = Field(default="recommended", pattern="^(recommended|standard|excluded)$")
    review_note: str = ""


class AdminSchoolUpdateIn(BaseModel):
    school_name: Optional[str] = Field(default=None, min_length=3, max_length=255)
    location: Optional[str] = Field(default=None, min_length=2, max_length=255)
    district: Optional[str] = Field(default=None, min_length=2, max_length=120)
    education_board: Optional[str] = Field(default=None, max_length=100)
    classes_offered: Optional[str] = Field(default=None, max_length=120)
    offers_class_10: Optional[bool] = None
    management_type: Optional[str] = Field(default=None, pattern="^(Government|Private)$")
    verification_status: Optional[str] = Field(default=None, pattern="^(verified|pending|rejected)$")
    recommendation_status: Optional[str] = Field(default=None, pattern="^(recommended|standard|excluded)$")
    review_note: Optional[str] = None


class DepartmentOut(BaseModel):
    id: str
    name: str
    school_level: str
    description: str
    display_order: int
    is_active: bool


class AdminDepartmentCreateIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    school_level: str = Field(default="SSLC / Class 10 & Higher Secondary", max_length=80)
    description: str = ""
    display_order: int = Field(default=10, ge=1, le=999)
    is_active: bool = True


class AdminDepartmentUpdateIn(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    school_level: Optional[str] = Field(default=None, max_length=80)
    description: Optional[str] = None
    display_order: Optional[int] = Field(default=None, ge=1, le=999)
    is_active: Optional[bool] = None


class OnboardingCompleteIn(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=255)
    date_of_birth: date
    gender: Optional[str] = Field(default=None, max_length=32)
    mobile_number: str = Field(..., min_length=10, max_length=20)
    city_location: str = Field(..., min_length=2, max_length=255)
    school_id: str = Field(..., min_length=1)
    department: str = Field(..., min_length=1, max_length=120)
    medium_of_study: str = Field(..., max_length=32)
    mobile_verification_token: Optional[str] = None
    mobile_verification_code: Optional[str] = None


class MobileOtpSendIn(BaseModel):
    mobile_number: str = Field(..., min_length=10, max_length=20)


class MobileOtpSendOut(BaseModel):
    sent: bool
    mobile_number: str
    challenge_token: str
    preview_code: str
    message: str


class MobileOtpVerifyIn(BaseModel):
    mobile_number: str = Field(..., min_length=10, max_length=20)
    challenge_token: str = Field(..., min_length=10)
    code: str = Field(..., min_length=4, max_length=8)


class MobileOtpVerifyOut(BaseModel):
    verified: bool
    mobile_number: str
    message: str


class AuthTokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    profile: ProfileOut


class SectionSummaryOut(BaseModel):
    section_key: str
    section_title: str
    section_order: int
    book_back_count: int = 0
    additional_count: int = 0
    total_count: int = 0
    pending_count: int = 0


class ChapterBriefOut(BaseModel):
    id: str
    subject_id: str
    unit_number: int
    title: str
    slug: str
    description: str
    display_order: int
    total_questions: int = 0
    book_back_count: int = 0
    additional_count: int = 0
    counts_by_marks: Dict[str, int] = Field(default_factory=dict)
    completed_count: int = 0
    sections: List[SectionSummaryOut] = Field(default_factory=list)


class SubjectWithChaptersOut(BaseModel):
    id: str
    name: str
    slug: str
    description: str
    display_order: int
    chapters: List[ChapterBriefOut] = Field(default_factory=list)


class ChapterDetailOut(ChapterBriefOut):
    subject_name: str
    subject_slug: str
    total_sections: int = 0
    notes_json: Dict[str, Any] = Field(default_factory=dict)


class AnswerOut(BaseModel):
    answer_text: str = ""
    correct_option: str = ""
    explanation: str = ""
    match_answers_json: List[Dict[str, Any]] = Field(default_factory=list)
    diagrams_json: List[Dict[str, Any]] = Field(default_factory=list)


class QuestionOut(BaseModel):
    id: str
    subject_id: str
    subject_name: str = ""
    chapter_id: str
    unit_number: int = 0
    chapter_title: str = ""
    question_number: int
    original_number: str
    marks: int
    question_type: str
    source_type: str = "BOOK BACK"
    source_group: str
    source_section: str
    section_key: str = "general"
    section_title: str = "General Questions"
    section_order: int = 1
    question_text: str
    options_json: List[Dict[str, Any]] = Field(default_factory=list)
    match_pairs_json: Dict[str, Any] = Field(default_factory=dict)
    diagrams_json: List[Dict[str, Any]] = Field(default_factory=list)
    status: str
    mark_confidence: str
    needs_mark_verification: bool
    in_unit_test: bool
    review_note: str = ""
    pdf_filename: str = ""
    pdf_page: Optional[int] = None
    answer: Optional[AnswerOut] = None
    is_bookmarked: bool = False
    is_completed: bool = False


class SearchResultsOut(BaseModel):
    query: str
    chapters: List[ChapterDetailOut] = Field(default_factory=list)
    questions: List[QuestionOut] = Field(default_factory=list)


class ProgressToggleIn(BaseModel):
    is_completed: bool


class BookmarkNoteIn(BaseModel):
    notes: str = ""


class SubjectProgressOut(BaseModel):
    subject_id: str
    subject_name: str
    subject_slug: str
    total_questions: int
    completed_questions: int
    remaining_questions: int
    percentage: float
    chapters_count: int


class ChapterProgressOut(BaseModel):
    chapter_id: str
    unit_number: int
    title: str
    subject_id: str
    subject_name: str
    total_questions: int
    completed_questions: int
    remaining_questions: int
    percentage: float
    last_studied_at: Optional[datetime] = None


class ProgressSummaryOut(BaseModel):
    total_questions: int
    completed_questions: int
    remaining_questions: int
    overall_percentage: float
    subject_progress: List[SubjectProgressOut] = Field(default_factory=list)
    chapter_progress: List[ChapterProgressOut] = Field(default_factory=list)


class ExamCreateIn(BaseModel):
    title: Optional[str] = None
    mode: str = Field(..., pattern="^(practice|exam)$")
    scope_type: str = Field(..., pattern="^(chapter|subject|syllabus)$")
    subject_id: Optional[str] = None
    chapter_id: Optional[str] = None
    mark_categories: List[int] = Field(default_factory=lambda: [1, 2, 4, 7])
    question_count: int = Field(default=15, ge=1, le=75)
    duration_minutes: int = Field(default=30, ge=1, le=240)
    use_board_blueprint: bool = False


class ExamQuestionPublicOut(BaseModel):
    """Strictly omits answers, correct_option, and explanations during active exam."""
    question_id: str
    question_order: int
    marks: int
    question_type: str
    source_group: str
    source_section: str
    unit_number: int
    chapter_title: str
    subject_name: str
    question_text: str
    options_json: List[Dict[str, Any]] = Field(default_factory=list)
    match_pairs_public: Dict[str, Any] = Field(default_factory=dict)
    diagrams_json: List[Dict[str, Any]] = Field(default_factory=list)


class ExamAttemptPublicOut(BaseModel):
    attempt_id: str
    exam_id: str
    title: str
    mode: str
    scope_type: str
    status: str
    total_questions: int
    total_marks: int
    duration_seconds: int
    remaining_seconds: int
    started_at: datetime
    expires_at: datetime
    current_question_index: int
    answers: Dict[str, Any] = Field(default_factory=dict)
    marked_for_review: List[str] = Field(default_factory=list)
    questions: List[ExamQuestionPublicOut] = Field(default_factory=list)


class ExamAnswerSaveIn(BaseModel):
    question_id: str
    selected_option: Optional[str] = None
    text_answer: Optional[str] = None
    marked_for_review: Optional[bool] = None
    current_question_index: Optional[int] = None


class ExamQuestionReviewOut(BaseModel):
    question_id: str
    question_order: int
    marks: int
    question_type: str
    unit_number: int
    chapter_title: str
    subject_name: str
    question_text: str
    options_json: List[Dict[str, Any]] = Field(default_factory=list)
    match_pairs_json: Dict[str, Any] = Field(default_factory=dict)
    diagrams_json: List[Dict[str, Any]] = Field(default_factory=list)
    user_selected_option: str = ""
    user_text_answer: str = ""
    is_auto_gradable: bool = False
    is_correct: Optional[bool] = None
    correct_option: str = ""
    answer_text: str = ""
    explanation: str = ""


class ExamResultOut(BaseModel):
    result_id: str
    attempt_id: str
    exam_id: str
    title: str
    mode: str
    scope_type: str
    status: str
    total_questions: int
    attempted_count: int
    correct_count: int
    incorrect_count: int
    auto_graded_score: float
    max_auto_score: float
    total_marks: int
    percentage: float
    breakdown: Dict[str, Any] = Field(default_factory=dict)
    submitted_at: Optional[datetime] = None
    created_at: datetime
    review_items: List[ExamQuestionReviewOut] = Field(default_factory=list)


class ExamHistoryItemOut(BaseModel):
    result_id: str
    attempt_id: str
    exam_id: str
    title: str
    mode: str
    scope_type: str
    total_questions: int
    attempted_count: int
    correct_count: int
    incorrect_count: int
    auto_graded_score: float
    max_auto_score: float
    total_marks: int
    percentage: float
    created_at: datetime


class DashboardOut(BaseModel):
    profile: ProfileOut
    total_subjects: int
    total_chapters: int
    total_available_questions: int
    completed_questions: int
    overall_progress_percentage: float
    subject_progress: List[SubjectProgressOut] = Field(default_factory=list)
    recently_studied_chapters: List[ChapterProgressOut] = Field(default_factory=list)
    bookmarked_questions: List[QuestionOut] = Field(default_factory=list)
    recent_results: List[ExamHistoryItemOut] = Field(default_factory=list)
    active_attempt: Optional[ExamAttemptPublicOut] = None


class AdminAnalyticsOut(BaseModel):
    total_registered_students: int
    active_students: int
    total_questions: int
    total_chapters: int
    published_questions: int
    pending_questions: int
    needs_mark_verification_count: int
    total_examinations: int
    average_student_score: float


class AdminQuestionUpdateIn(BaseModel):
    subject_id: Optional[str] = None
    chapter_id: Optional[str] = None
    marks: Optional[int] = Field(default=None, ge=1, le=7)
    question_type: Optional[str] = None
    source_type: Optional[str] = Field(default=None, pattern="^(BOOK BACK|ADDITIONAL QUESTIONS)$")
    source_group: Optional[str] = None
    source_section: Optional[str] = None
    section_key: Optional[str] = None
    section_title: Optional[str] = None
    section_order: Optional[int] = None
    pdf_filename: Optional[str] = None
    pdf_page: Optional[int] = None
    question_text: Optional[str] = None
    options_json: Optional[List[Dict[str, Any]]] = None
    status: Optional[str] = Field(default=None, pattern="^(published|pending|archived)$")
    mark_confidence: Optional[str] = None
    needs_mark_verification: Optional[bool] = None
    review_note: Optional[str] = None
    answer_text: Optional[str] = None
    correct_option: Optional[str] = None
    explanation: Optional[str] = None


class AdminQuestionCreateIn(BaseModel):
    subject_id: str
    chapter_id: str
    marks: int = Field(..., ge=1, le=7)
    question_type: str = "short_answer"
    source_type: str = Field(default="BOOK BACK", pattern="^(BOOK BACK|ADDITIONAL QUESTIONS)$")
    source_group: str = "Textbook Evaluation"
    source_section: str = "Manual Entry"
    section_key: str = "general"
    section_title: str = "General Questions"
    section_order: int = 1
    pdf_filename: str = ""
    pdf_page: Optional[int] = None
    original_number: str = "1"
    question_text: str
    options_json: List[Dict[str, Any]] = Field(default_factory=list)
    answer_text: str = ""
    correct_option: str = ""
    explanation: str = ""
    status: str = Field(default="pending", pattern="^(published|pending|archived)$")
    needs_mark_verification: bool = False
    review_note: str = ""


class AdminSectionCountRowOut(BaseModel):
    section_key: str
    section_title: str
    section_order: int
    book_back_count: int
    additional_count: int
    published_count: int
    pending_count: int
    missing_answer_count: int
    total_count: int


class AdminUnitCountSummaryOut(BaseModel):
    chapter_id: str
    unit_number: int
    unit_title: str
    subject_name: str
    book_back_count: int
    additional_count: int
    published_count: int
    pending_count: int
    missing_answer_count: int
    total_count: int
    sections: List[AdminSectionCountRowOut] = Field(default_factory=list)


class AdminDuplicateItemOut(BaseModel):
    id: str
    unit_number: int
    chapter_title: str
    source_type: str
    section_title: str
    marks: int
    status: str
    question_text: str
    pdf_page: Optional[int] = None


class AdminDuplicateGroupOut(BaseModel):
    normalized_key: str
    count: int
    same_unit: bool
    items: List[AdminDuplicateItemOut] = Field(default_factory=list)


class AdminChapterCreateIn(BaseModel):
    subject_id: str
    unit_number: int = Field(..., ge=1)
    title: str = Field(..., min_length=2, max_length=255)
    description: str = ""


class AdminChapterUpdateIn(BaseModel):
    subject_id: Optional[str] = None
    unit_number: Optional[int] = Field(default=None, ge=1)
    title: Optional[str] = Field(default=None, min_length=2, max_length=255)
    description: Optional[str] = None


class AdminStudentUpdateIn(BaseModel):
    is_active: Optional[bool] = None
    role: Optional[str] = Field(default=None, pattern="^(student|admin)$")
    full_name: Optional[str] = None


class AdminStudentProgressRowOut(BaseModel):
    id: str
    email: str
    full_name: str
    avatar_url: Optional[str] = None
    role: str
    is_active: bool
    date_of_birth: Optional[date] = None
    gender: Optional[str] = None
    mobile_number: Optional[str] = None
    mobile_verified: bool = False
    city_location: Optional[str] = None
    school_id: Optional[str] = None
    school_name: Optional[str] = None
    department: Optional[str] = None
    medium_of_study: Optional[str] = None
    onboarding_completed: bool = False
    last_active_at: datetime
    created_at: datetime
    completed_questions: int
    bookmarks_count: int
    exams_taken: int
    average_score: float


class PdfUploadOut(BaseModel):
    id: str
    filename: str
    subject_id: Optional[str] = None
    chapter_id: Optional[str] = None
    status: str
    extracted_count: int
    pending_count: int
    error_message: str = ""
    created_at: datetime


class BugDropSubmitOut(BaseModel):
    id: str
    status: str = "created"


class BugReportOut(BaseModel):
    id: str
    reference_code: str
    project_key: str
    reporter_user_id: Optional[str] = None
    reporter_name: str
    reporter_email: str
    title: str
    description: str
    category: str
    severity: str
    status: str
    page_url: str
    environment_json: Dict[str, Any] = Field(default_factory=dict)
    console_errors_json: List[Dict[str, Any]] = Field(default_factory=list)
    network_errors_json: List[Dict[str, Any]] = Field(default_factory=list)
    breadcrumbs_json: List[Dict[str, Any]] = Field(default_factory=list)
    screenshots_json: List[Dict[str, Any]] = Field(default_factory=list)
    metadata_json: Dict[str, Any] = Field(default_factory=dict)
    admin_note: str = ""
    created_at: datetime
    updated_at: datetime


class AdminBugReportUpdateIn(BaseModel):
    status: Optional[str] = Field(default=None, pattern="^(open|in_progress|resolved|closed)$")
    admin_note: Optional[str] = None
