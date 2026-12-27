from datetime import datetime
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
    last_active_at: datetime
    created_at: datetime


class ProfileUpdateIn(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=255)


class AuthTokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    profile: ProfileOut


class ChapterBriefOut(BaseModel):
    id: str
    subject_id: str
    unit_number: int
    title: str
    slug: str
    description: str
    display_order: int
    total_questions: int = 0
    counts_by_marks: Dict[str, int] = Field(default_factory=dict)
    completed_count: int = 0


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
    source_group: str
    source_section: str
    question_text: str
    options_json: List[Dict[str, Any]] = Field(default_factory=list)
    match_pairs_json: Dict[str, Any] = Field(default_factory=dict)
    diagrams_json: List[Dict[str, Any]] = Field(default_factory=list)
    status: str
    mark_confidence: str
    needs_mark_verification: bool
    in_unit_test: bool
    review_note: str = ""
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
    source_group: Optional[str] = None
    source_section: Optional[str] = None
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
    source_group: str = "Admin Added"
    source_section: str = "Manual Entry"
    original_number: str = "1"
    question_text: str
    options_json: List[Dict[str, Any]] = Field(default_factory=list)
    answer_text: str = ""
    correct_option: str = ""
    explanation: str = ""
    status: str = Field(default="pending", pattern="^(published|pending|archived)$")
    needs_mark_verification: bool = False
    review_note: str = ""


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
