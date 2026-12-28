export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  role: 'student' | 'admin';
  is_active: boolean;
  date_of_birth?: string | null;
  gender?: string | null;
  mobile_number?: string | null;
  mobile_verified: boolean;
  city_location?: string | null;
  school_id?: string | null;
  school_name?: string | null;
  school_location?: string | null;
  school_board?: string | null;
  school_verification_status?: string | null;
  department?: string | null;
  medium_of_study?: string | null;
  onboarding_completed: boolean;
  needs_onboarding: boolean;
  last_active_at: string;
  created_at: string;
  updated_at?: string | null;
}

export interface SchoolRecord {
  id: string;
  school_name: string;
  location: string;
  district: string;
  education_board: string;
  classes_offered: string;
  offers_class_10: boolean;
  management_type: 'Government' | 'Private';
  verification_status: 'verified' | 'pending' | 'rejected';
  recommendation_status: 'recommended' | 'standard' | 'excluded';
  is_recommended: boolean;
  review_note: string;
  created_at: string;
  updated_at: string;
}

export interface DepartmentRecord {
  id: string;
  name: string;
  school_level: string;
  description: string;
  display_order: number;
  is_active: boolean;
}

export interface AuthConfigStatus {
  supabase_configured: boolean;
  google_oauth_enabled: boolean;
  google_client_id?: string;
  dev_auth_enabled: boolean;
  environment: string;
}

export interface SectionSummary {
  section_key: string;
  section_title: string;
  section_order: number;
  book_back_count: number;
  additional_count: number;
  total_count: number;
  pending_count: number;
}

export interface ChapterBrief {
  id: string;
  subject_id: string;
  unit_number: number;
  title: string;
  slug: string;
  description: string;
  display_order: number;
  total_questions: number;
  book_back_count?: number;
  additional_count?: number;
  counts_by_marks: Record<string, number>;
  completed_count: number;
  sections?: SectionSummary[];
}

export interface SubjectWithChapters {
  id: string;
  name: string;
  slug: string;
  description: string;
  display_order: number;
  chapters: ChapterBrief[];
}

export interface ChapterDetail extends ChapterBrief {
  subject_name: string;
  subject_slug: string;
  total_sections?: number;
  notes_json: {
    points_to_remember?: Array<{ term: string; definition: string }>;
    formulae?: Array<{ name: string; formula: string }>;
    mind_map_page?: number | null;
    mind_map_image?: string | null;
  };
}

export interface QuestionOption {
  label: string;
  text: string;
}

export interface DiagramRef {
  image_url?: string;
  caption?: string;
  page?: number;
}

export interface MatchPairs {
  left?: Array<{ label: string; text: string }>;
  right?: Array<{ label: string; text: string }>;
  answers?: Array<{ left: string; right: string }>;
}

export interface Answer {
  answer_text: string;
  correct_option: string;
  explanation: string;
  match_answers_json: Array<{ left: string; right: string }>;
  diagrams_json: DiagramRef[];
}

export interface Question {
  id: string;
  subject_id: string;
  subject_name: string;
  chapter_id: string;
  unit_number: number;
  chapter_title: string;
  question_number: number;
  original_number: string;
  marks: 1 | 2 | 3 | 4 | 5 | 7;
  question_type: string;
  source_type?: 'BOOK BACK' | 'ADDITIONAL QUESTIONS' | string;
  source_group: string;
  section_key?: string;
  section_title?: string;
  section_order?: number;
  pdf_filename?: string;
  source_section: string;
  question_text: string;
  options_json: QuestionOption[];
  match_pairs_json: MatchPairs;
  diagrams_json: DiagramRef[];
  status: 'published' | 'pending' | 'archived';
  mark_confidence: string;
  needs_mark_verification: boolean;
  in_unit_test: boolean;
  review_note: string;
  pdf_page?: number | null;
  answer?: Answer | null;
  is_bookmarked: boolean;
  is_completed: boolean;
}

export interface SearchResults {
  query: string;
  chapters: ChapterDetail[];
  questions: Question[];
}

export interface SubjectProgress {
  subject_id: string;
  subject_name: string;
  subject_slug: string;
  total_questions: number;
  completed_questions: number;
  remaining_questions: number;
  percentage: number;
  chapters_count: number;
}

export interface ChapterProgress {
  chapter_id: string;
  unit_number: number;
  title: string;
  subject_id: string;
  subject_name: string;
  total_questions: number;
  completed_questions: number;
  remaining_questions: number;
  percentage: number;
  last_studied_at?: string | null;
}

export interface ProgressSummary {
  total_questions: number;
  completed_questions: number;
  remaining_questions: number;
  overall_percentage: number;
  subject_progress: SubjectProgress[];
  chapter_progress: ChapterProgress[];
}

export interface ExamQuestionPublic {
  question_id: string;
  question_order: number;
  marks: 1 | 2 | 3 | 4 | 5 | 7;
  question_type: string;
  source_type?: 'BOOK BACK' | 'ADDITIONAL QUESTIONS' | string;
  source_group: string;
  section_key?: string;
  section_title?: string;
  section_order?: number;
  pdf_filename?: string;
  source_section: string;
  unit_number: number;
  chapter_title: string;
  subject_name: string;
  question_text: string;
  options_json: QuestionOption[];
  match_pairs_public: {
    left?: Array<{ label: string; text: string }>;
    right?: Array<{ label: string; text: string }>;
  };
  diagrams_json: DiagramRef[];
}

export interface ExamAttemptPublic {
  attempt_id: string;
  exam_id: string;
  title: string;
  mode: 'practice' | 'exam';
  scope_type: 'chapter' | 'subject' | 'syllabus';
  status: 'in_progress' | 'submitted' | 'timed_out';
  total_questions: number;
  total_marks: number;
  duration_seconds: number;
  remaining_seconds: number;
  started_at: string;
  expires_at: string;
  current_question_index: number;
  answers: Record<string, { selected_option?: string; text_answer?: string }>;
  marked_for_review: string[];
  questions: ExamQuestionPublic[];
}

export interface ExamQuestionReview {
  question_id: string;
  question_order: number;
  marks: number;
  question_type: string;
  unit_number: number;
  chapter_title: string;
  subject_name: string;
  question_text: string;
  options_json: QuestionOption[];
  match_pairs_json: MatchPairs;
  diagrams_json: DiagramRef[];
  user_selected_option: string;
  user_text_answer: string;
  is_auto_gradable: boolean;
  is_correct?: boolean | null;
  correct_option: string;
  answer_text: string;
  explanation: string;
}

export interface ExamResult {
  result_id: string;
  attempt_id: string;
  exam_id: string;
  title: string;
  mode: string;
  scope_type: string;
  status: string;
  total_questions: number;
  attempted_count: number;
  correct_count: number;
  incorrect_count: number;
  auto_graded_score: number;
  max_auto_score: number;
  total_marks: number;
  percentage: number;
  breakdown: {
    by_marks?: Record<
      string,
      {
        marks: number;
        total: number;
        attempted: number;
        auto_gradable: number;
        correct: number;
        incorrect: number;
      }
    >;
  };
  submitted_at?: string | null;
  created_at: string;
  review_items: ExamQuestionReview[];
}

export interface ExamHistoryItem {
  result_id: string;
  attempt_id: string;
  exam_id: string;
  title: string;
  mode: string;
  scope_type: string;
  total_questions: number;
  attempted_count: number;
  correct_count: number;
  incorrect_count: number;
  auto_graded_score: number;
  max_auto_score: number;
  total_marks: number;
  percentage: number;
  created_at: string;
}

export interface DashboardData {
  profile: Profile;
  total_subjects: number;
  total_chapters: number;
  total_available_questions: number;
  completed_questions: number;
  overall_progress_percentage: number;
  subject_progress: SubjectProgress[];
  recently_studied_chapters: ChapterProgress[];
  bookmarked_questions: Question[];
  recent_results: ExamHistoryItem[];
  active_attempt?: ExamAttemptPublic | null;
}

export interface AdminAnalytics {
  total_registered_students: number;
  active_students: number;
  total_questions: number;
  total_chapters: number;
  published_questions: number;
  pending_questions: number;
  needs_mark_verification_count: number;
  total_examinations: number;
  average_student_score: number;
}

export interface AdminStudentRow {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  role: 'student' | 'admin';
  is_active: boolean;
  date_of_birth?: string | null;
  gender?: string | null;
  mobile_number?: string | null;
  mobile_verified: boolean;
  city_location?: string | null;
  school_id?: string | null;
  school_name?: string | null;
  department?: string | null;
  medium_of_study?: string | null;
  onboarding_completed: boolean;
  last_active_at: string;
  created_at: string;
  completed_questions: number;
  bookmarks_count: number;
  exams_taken: number;
  average_score: number;
}

export interface PdfUploadRecord {
  id: string;
  filename: string;
  subject_id?: string | null;
  chapter_id?: string | null;
  status: string;
  extracted_count: number;
  pending_count: number;
  error_message: string;
  created_at: string;
}

export interface BugReportRecord {
  id: string;
  reference_code: string;
  project_key: string;
  reporter_user_id?: string | null;
  reporter_name: string;
  reporter_email: string;
  title: string;
  description: string;
  category: 'bug' | 'ui' | 'performance' | 'feature' | 'other';
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  page_url: string;
  environment_json: Record<string, any>;
  console_errors_json: Array<{ level?: string; message?: string; stack?: string; timestamp?: string }>;
  network_errors_json: Array<{ method?: string; url?: string; status?: number; durationMs?: number; timestamp?: string }>;
  breadcrumbs_json: Array<{ type?: string; message?: string; timestamp?: string }>;
  screenshots_json: Array<{ filename?: string; mime_type?: string; size_bytes?: number; data_url?: string }>;
  metadata_json: Record<string, any>;
  admin_note: string;
  created_at: string;
  updated_at: string;
}

export interface AdminSectionCountRow {
  section_key: string;
  section_title: string;
  section_order: number;
  book_back_count: number;
  additional_count: number;
  published_count: number;
  pending_count: number;
  missing_answer_count: number;
  total_count: number;
}

export interface AdminUnitCountSummary {
  chapter_id: string;
  unit_number: number;
  unit_title: string;
  subject_name: string;
  book_back_count: number;
  additional_count: number;
  published_count: number;
  pending_count: number;
  missing_answer_count: number;
  total_count: number;
  sections: AdminSectionCountRow[];
}

export interface AdminDuplicateItem {
  id: string;
  unit_number: number;
  chapter_title: string;
  source_type: string;
  section_title: string;
  marks: number;
  status: string;
  question_text: string;
  pdf_page?: number | null;
}

export interface AdminDuplicateGroup {
  normalized_key: string;
  count: number;
  same_unit: boolean;
  items: AdminDuplicateItem[];
}
