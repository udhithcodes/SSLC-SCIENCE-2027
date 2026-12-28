import React, { useEffect, useState } from 'react';
import {
  Bug,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  FileUp,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  AdminAnalytics,
  AdminDuplicateGroup,
  AdminStudentRow,
  AdminUnitCountSummary,
  BugReportRecord,
  DepartmentRecord,
  PdfUploadRecord,
  Question,
  SchoolRecord,
  SubjectWithChapters,
} from '../types';

type AdminTab = 'questions' | 'counts' | 'duplicates' | 'pdf' | 'chapters' | 'schools' | 'bugs' | 'students';

export function AdminPage() {
  const [tab, setTab] = useState<AdminTab>('questions');
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [subjects, setSubjects] = useState<SubjectWithChapters[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [uploads, setUploads] = useState<PdfUploadRecord[]>([]);
  const [students, setStudents] = useState<AdminStudentRow[]>([]);
  const [results, setResults] = useState<any[]>([]);

  // Question filters
  const [statusFilter, setStatusFilter] = useState('');
  const [verifyFilter, setVerifyFilter] = useState('');
  const [sourceTypeFilter, setSourceTypeFilter] = useState('');
  const [missingAnsFilter, setMissingAnsFilter] = useState(false);
  const [chapterFilter, setChapterFilter] = useState('');
  const [searchQ, setSearchQ] = useState('');

  // Counts & Duplicates tabs
  const [unitCounts, setUnitCounts] = useState<AdminUnitCountSummary[]>([]);
  const [expandedCountUnits, setExpandedCountUnits] = useState<Record<number, boolean>>({ 1: true });
  const [duplicates, setDuplicates] = useState<AdminDuplicateGroup[]>([]);
  const [dupUnitFilter, setDupUnitFilter] = useState('');

  // Edit Question Modal
  const [editingQ, setEditingQ] = useState<Question | null>(null);
  const [editChapterId, setEditChapterId] = useState('');
  const [editSourceType, setEditSourceType] = useState<'BOOK BACK' | 'ADDITIONAL QUESTIONS'>('BOOK BACK');
  const [editSectionTitle, setEditSectionTitle] = useState('');
  const [editQText, setEditQText] = useState('');
  const [editAText, setEditAText] = useState('');
  const [editCorrectOpt, setEditCorrectOpt] = useState('');
  const [editMarks, setEditMarks] = useState(2);
  const [editPdfPage, setEditPdfPage] = useState('');
  const [editStatus, setEditStatus] = useState<'published' | 'pending' | 'archived'>('published');

  // Add Question Modal
  const [addingQ, setAddingQ] = useState(false);
  const [addChapterId, setAddChapterId] = useState('');
  const [addSourceType, setAddSourceType] = useState<'BOOK BACK' | 'ADDITIONAL QUESTIONS'>('BOOK BACK');
  const [addSectionTitle, setAddSectionTitle] = useState('Choose the Correct Answer');
  const [addMarks, setAddMarks] = useState(1);
  const [addQType, setAddQType] = useState('mcq');
  const [addPdfFilename, setAddPdfFilename] = useState('');
  const [addPdfPage, setAddPdfPage] = useState('');
  const [addQText, setAddQText] = useState('');
  const [addAText, setAddAText] = useState('');
  const [addCorrectOpt, setAddCorrectOpt] = useState('');
  const [addStatus, setAddStatus] = useState<'published' | 'pending'>('published');

  // PDF Upload Form
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfChapterId, setPdfChapterId] = useState('');
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');

  // New Chapter Form
  const [newUnitNum, setNewUnitNum] = useState(24);
  const [newChapTitle, setNewChapTitle] = useState('');
  const [newChapSubjectId, setNewChapSubjectId] = useState('');

  // Schools & Departments Management
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [schoolStatusFilter, setSchoolStatusFilter] = useState('');
  const [schoolSearch, setSchoolSearch] = useState('');
  const [schoolMsg, setSchoolMsg] = useState('');
  const [schoolErr, setSchoolErr] = useState('');
  const [newSchoolName, setNewSchoolName] = useState('');
  const [newSchoolLoc, setNewSchoolLoc] = useState('Sathyamangalam, Erode, Tamil Nadu');
  const [newSchoolDistrict, setNewSchoolDistrict] = useState('Erode');
  const [newSchoolBoard, setNewSchoolBoard] = useState('Tamil Nadu State Board');
  const [newSchoolClasses, setNewSchoolClasses] = useState('Classes 6 to 12 (SSLC)');
  const [newSchoolOffers10, setNewSchoolOffers10] = useState(true);
  const [newSchoolMgmt, setNewSchoolMgmt] = useState<'Government' | 'Private'>('Private');

  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptLevel, setNewDeptLevel] = useState('SSLC / Class 10 & Higher Secondary');

  // BugDrop Bug Reports
  const [bugReports, setBugReports] = useState<BugReportRecord[]>([]);
  const [bugStatusFilter, setBugStatusFilter] = useState('');
  const [previewShot, setPreviewShot] = useState<string | null>(null);

  const loadOverview = async () => {
    const [an, subj] = await Promise.all([
      apiRequest<AdminAnalytics>('/api/admin/analytics'),
      apiRequest<SubjectWithChapters[]>('/api/subjects'),
    ]);
    setAnalytics(an);
    setSubjects(subj);
    if (!pdfChapterId && subj[0]?.chapters[0]) setPdfChapterId(subj[0].chapters[0].id);
    if (!newChapSubjectId && subj[0]) setNewChapSubjectId(subj[0].id);
  };

  const loadQuestions = async () => {
    const params = new URLSearchParams();
    if (statusFilter) params.set('status', statusFilter);
    if (verifyFilter === 'true') params.set('needs_mark_verification', 'true');
    if (sourceTypeFilter) params.set('source_type', sourceTypeFilter);
    if (missingAnsFilter) params.set('missing_answer', 'true');
    if (chapterFilter) params.set('chapter_id', chapterFilter);
    if (searchQ.trim()) params.set('q', searchQ.trim());
    params.set('limit', '150');
    const data = await apiRequest<Question[]>(`/api/admin/questions?${params.toString()}`);
    setQuestions(data);
  };

  const loadUnitCounts = async () => {
    const data = await apiRequest<AdminUnitCountSummary[]>('/api/admin/question-counts');
    setUnitCounts(data);
  };

  const loadDuplicates = async () => {
    const params = new URLSearchParams();
    if (dupUnitFilter) params.set('chapter_id', dupUnitFilter);
    const data = await apiRequest<AdminDuplicateGroup[]>(`/api/admin/duplicates?${params.toString()}`);
    setDuplicates(data);
  };

  const loadSchoolsAndDepartments = async () => {
    const params = new URLSearchParams();
    if (schoolStatusFilter) params.set('verification_status', schoolStatusFilter);
    if (schoolSearch.trim()) params.set('q', schoolSearch.trim());
    const [scList, dpList] = await Promise.all([
      apiRequest<SchoolRecord[]>(`/api/admin/schools?${params.toString()}`),
      apiRequest<DepartmentRecord[]>('/api/admin/departments'),
    ]);
    setSchools(scList);
    setDepartments(dpList);
  };

  const loadBugReports = async () => {
    const params = new URLSearchParams();
    if (bugStatusFilter) params.set('status', bugStatusFilter);
    const list = await apiRequest<BugReportRecord[]>(`/api/admin/bug-reports?${params.toString()}`);
    setBugReports(list);
  };

  useEffect(() => {
    loadOverview().catch(() => {});
  }, []);

  useEffect(() => {
    if (tab === 'questions') loadQuestions().catch(() => {});
    if (tab === 'counts') loadUnitCounts().catch(() => {});
    if (tab === 'duplicates') loadDuplicates().catch(() => {});
    if (tab === 'pdf') apiRequest<PdfUploadRecord[]>('/api/admin/pdf-uploads').then(setUploads).catch(() => {});
    if (tab === 'schools') loadSchoolsAndDepartments().catch(() => {});
    if (tab === 'bugs') loadBugReports().catch(() => {});
    if (tab === 'students') {
      Promise.all([
        apiRequest<AdminStudentRow[]>('/api/admin/students'),
        apiRequest<any[]>('/api/admin/results'),
      ])
        .then(([st, rs]) => {
          setStudents(st);
          setResults(rs);
        })
        .catch(() => {});
    }
  }, [tab, statusFilter, verifyFilter, sourceTypeFilter, missingAnsFilter, chapterFilter, dupUnitFilter]);

  const openEdit = (q: Question) => {
    setEditingQ(q);
    setEditChapterId(q.chapter_id);
    setEditSourceType((q.source_type as 'BOOK BACK' | 'ADDITIONAL QUESTIONS') || 'BOOK BACK');
    setEditSectionTitle(q.section_title || q.source_section || 'General Questions');
    setEditQText(q.question_text);
    setEditAText(q.answer?.answer_text || '');
    setEditCorrectOpt(q.answer?.correct_option || '');
    setEditMarks(q.marks);
    setEditPdfPage(q.pdf_page ? String(q.pdf_page) : '');
    setEditStatus(q.status);
  };

  const saveEdit = async () => {
    if (!editingQ) return;
    const ch = subjects.flatMap((s) => s.chapters).find((c) => c.id === editChapterId);
    await apiRequest(`/api/admin/questions/${editingQ.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        chapter_id: editChapterId || editingQ.chapter_id,
        subject_id: ch?.subject_id || editingQ.subject_id,
        source_type: editSourceType,
        section_title: editSectionTitle.trim() || 'General Questions',
        question_text: editQText,
        answer_text: editAText,
        correct_option: editCorrectOpt.trim(),
        marks: editMarks,
        pdf_page: editPdfPage ? Number(editPdfPage) : undefined,
        status: editStatus,
        needs_mark_verification: false,
      }),
    });
    setEditingQ(null);
    await Promise.all([loadQuestions(), loadOverview()]);
  };

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const allChs = subjects.flatMap((s) => s.chapters);
    const ch = allChs.find((c) => c.id === addChapterId) || allChs[0];
    if (!ch || !addQText.trim()) return;
    await apiRequest('/api/admin/questions', {
      method: 'POST',
      body: JSON.stringify({
        subject_id: ch.subject_id,
        chapter_id: ch.id,
        source_type: addSourceType,
        section_title: addSectionTitle.trim() || 'General Questions',
        marks: addMarks,
        question_type: addQType,
        pdf_filename: addPdfFilename.trim(),
        pdf_page: addPdfPage ? Number(addPdfPage) : null,
        question_text: addQText.trim(),
        answer_text: addAText.trim(),
        correct_option: addCorrectOpt.trim(),
        status: addStatus,
      }),
    });
    setAddingQ(false);
    setAddQText('');
    setAddAText('');
    setAddCorrectOpt('');
    await Promise.all([loadQuestions(), loadOverview()]);
  };

  const approveQuestion = async (id: string) => {
    await apiRequest(`/api/admin/questions/${id}/approve`, { method: 'POST' });
    await Promise.all([loadQuestions(), loadOverview()]);
  };

  const deleteQuestion = async (id: string) => {
    await apiRequest(`/api/admin/questions/${id}`, { method: 'DELETE' });
    await Promise.all([loadQuestions(), loadOverview()]);
  };

  const handleUploadPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfFile) return;
    setUploadingPdf(true);
    setUploadMsg('');
    try {
      const fd = new FormData();
      fd.append('file', pdfFile);
      if (pdfChapterId) fd.append('chapter_id', pdfChapterId);
      const res = await apiRequest<PdfUploadRecord>('/api/admin/pdf-uploads/upload', {
        method: 'POST',
        body: fd,
      });
      setUploadMsg(
        res.error_message || `Extracted ${res.extracted_count} questions into Pending Review.`,
      );
      setPdfFile(null);
      const list = await apiRequest<PdfUploadRecord[]>('/api/admin/pdf-uploads');
      setUploads(list);
      await loadOverview();
    } catch (err: any) {
      setUploadMsg(err?.message || 'Upload failed.');
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleCreateChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChapTitle.trim() || !newChapSubjectId) return;
    await apiRequest('/api/admin/chapters', {
      method: 'POST',
      body: JSON.stringify({
        subject_id: newChapSubjectId,
        unit_number: newUnitNum,
        title: newChapTitle.trim(),
      }),
    });
    setNewChapTitle('');
    await loadOverview();
  };

  const handleDeleteChapter = async (chapterId: string) => {
    await apiRequest(`/api/admin/chapters/${chapterId}`, { method: 'DELETE' });
    await loadOverview();
  };

  const toggleStudentActive = async (st: AdminStudentRow) => {
    await apiRequest(`/api/admin/students/${st.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: !st.is_active }),
    });
    const list = await apiRequest<AdminStudentRow[]>('/api/admin/students');
    setStudents(list);
  };

  const handleExportCsv = async () => {
    const csvText = await apiRequest<string>('/api/admin/results/export.csv');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sslc_science_exam_results.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setSchoolErr('');
    setSchoolMsg('');
    if (!newSchoolName.trim()) return;
    const isStateBoard =
      newSchoolBoard.toLowerCase().includes('tamil nadu') ||
      newSchoolBoard.toLowerCase().includes('state board') ||
      newSchoolBoard.toLowerCase().includes('matriculation');
    const canRecommend = isStateBoard && newSchoolOffers10;
    try {
      await apiRequest('/api/admin/schools', {
        method: 'POST',
        body: JSON.stringify({
          school_name: newSchoolName.trim(),
          location: newSchoolLoc.trim(),
          district: newSchoolDistrict.trim() || 'Erode',
          education_board: newSchoolBoard,
          classes_offered: newSchoolClasses,
          offers_class_10: newSchoolOffers10,
          management_type: newSchoolMgmt,
          verification_status: canRecommend ? 'verified' : 'rejected',
          recommendation_status: canRecommend ? 'recommended' : 'excluded',
        }),
      });
      setNewSchoolName('');
      setSchoolMsg(
        canRecommend
          ? 'School added as verified & recommended TN State Board SSLC school.'
          : 'Non-State Board / non-Class-10 school added as Excluded from recommendations.',
      );
      await loadSchoolsAndDepartments();
    } catch (err: any) {
      setSchoolErr(err?.message || 'Could not create school.');
    }
  };

  const handleUpdateSchoolStatus = async (
    school: SchoolRecord,
    verification_status: 'verified' | 'pending' | 'rejected',
    recommendation_status: 'recommended' | 'standard' | 'excluded',
  ) => {
    setSchoolErr('');
    setSchoolMsg('');
    try {
      await apiRequest(`/api/admin/schools/${school.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ verification_status, recommendation_status }),
      });
      setSchoolMsg(`Updated ${school.school_name}.`);
      await loadSchoolsAndDepartments();
    } catch (err: any) {
      setSchoolErr(err?.message || 'Could not update school.');
    }
  };

  const handleDeleteSchool = async (id: string) => {
    await apiRequest(`/api/admin/schools/${id}`, { method: 'DELETE' });
    await loadSchoolsAndDepartments();
  };

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim()) return;
    await apiRequest('/api/admin/departments', {
      method: 'POST',
      body: JSON.stringify({
        name: newDeptName.trim(),
        school_level: newDeptLevel.trim() || 'SSLC / Class 10',
        display_order: departments.length + 1,
        is_active: true,
      }),
    });
    setNewDeptName('');
    await loadSchoolsAndDepartments();
  };

  const handleToggleDepartment = async (dept: DepartmentRecord) => {
    await apiRequest(`/api/admin/departments/${dept.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: !dept.is_active }),
    });
    await loadSchoolsAndDepartments();
  };

  const handleDeleteDepartment = async (id: string) => {
    await apiRequest(`/api/admin/departments/${id}`, { method: 'DELETE' });
    await loadSchoolsAndDepartments();
  };

  const handleUpdateBugStatus = async (
    reportId: string,
    statusVal: 'open' | 'in_progress' | 'resolved' | 'closed',
  ) => {
    await apiRequest(`/api/admin/bug-reports/${reportId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: statusVal }),
    });
    await loadBugReports();
  };

  const handleDeleteBugReport = async (reportId: string) => {
    await apiRequest(`/api/admin/bug-reports/${reportId}`, { method: 'DELETE' });
    await loadBugReports();
  };

  const allChapters = subjects.flatMap((s) => s.chapters);

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
        <h1 className="flex items-center gap-2 font-heading text-2xl font-bold text-[#302424]">
          <ShieldCheck className="h-6 w-6 text-[#B79E7E]" />
          Admin Dashboard
        </h1>
        <p className="mt-1 text-sm text-[#433333]">
          Manage syllabus PDFs, review and publish questions, configure chapters, and monitor student performance.
        </p>

        {/* 8 Analytics Cards */}
        {analytics && (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Total Registered Students', val: analytics.total_registered_students },
              { label: 'Active Students (7d)', val: analytics.active_students },
              { label: 'Total Questions', val: analytics.total_questions },
              { label: 'Total Chapters', val: analytics.total_chapters },
              { label: 'Published Questions', val: analytics.published_questions },
              { label: 'Pending Questions', val: analytics.pending_questions },
              { label: 'Total Examinations', val: analytics.total_examinations },
              { label: 'Average Student Score', val: `${analytics.average_student_score}%` },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-3.5"
              >
                <p className="text-[11px] font-medium text-[#AC9F92]">{card.label}</p>
                <p className="mt-1 font-heading text-xl font-bold text-[#302424]">{card.val}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'questions', label: 'Review & Manage Questions' },
          { id: 'counts', label: 'Unit & Section Counts' },
          { id: 'duplicates', label: 'Duplicate Check' },
          { id: 'pdf', label: 'PDF Uploads & Extraction' },
          { id: 'chapters', label: 'Manage Chapters' },
          { id: 'schools', label: 'Schools & Departments' },
          { id: 'bugs', label: 'BugDrop Reports' },
          { id: 'students', label: 'Students & Exam Results' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as AdminTab)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'bg-[#302424] text-[#FCF4EE]'
                : 'border border-[#E7DCCB] bg-[#FCF4EE] text-[#302424] hover:bg-[#E7DCCB]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Questions */}
      {tab === 'questions' && (
        <section className="space-y-4 rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#433333]">
              Showing {questions.length} questions matching filter (review missing answers, source type, unit &amp; marks).
            </p>
            <button
              type="button"
              onClick={() => {
                if (!addChapterId && allChapters[0]) setAddChapterId(allChapters[0].id);
                setAddingQ(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333]"
            >
              <Plus className="h-3.5 w-3.5" /> Add Question
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending Review</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>

            <select
              value={sourceTypeFilter}
              onChange={(e) => setSourceTypeFilter(e.target.value)}
              className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
            >
              <option value="">All Sources</option>
              <option value="BOOK BACK">BOOK BACK</option>
              <option value="ADDITIONAL QUESTIONS">ADDITIONAL QUESTIONS</option>
            </select>

            <select
              value={verifyFilter}
              onChange={(e) => setVerifyFilter(e.target.value)}
              className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
            >
              <option value="">All Mark Confidences</option>
              <option value="true">Needs Mark Verification</option>
            </select>

            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
            >
              <option value="">All Units</option>
              {allChapters.map((c) => (
                <option key={c.id} value={c.id}>
                  Unit {c.unit_number} – {c.title}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs font-medium text-[#302424] cursor-pointer">
              <input
                type="checkbox"
                checked={missingAnsFilter}
                onChange={(e) => setMissingAnsFilter(e.target.checked)}
              />
              <span>Missing Answer Only</span>
            </label>

            <div className="flex gap-2">
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Filter question / section..."
                className="flex-1 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => loadQuestions()}
                className="rounded-xl bg-[#302424] px-3 py-2 text-xs font-semibold text-[#FCF4EE]"
              >
                Go
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {questions.map((q) => (
              <div
                key={q.id}
                className="flex flex-col gap-3 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-[#302424] px-2 py-0.5 text-[11px] font-semibold text-[#FCF4EE]">
                      Unit {q.unit_number}
                    </span>
                    <span className="rounded border border-[#B79E7E] bg-[#F0EADA] px-2 py-0.5 text-[10px] font-bold text-[#302424]">
                      {q.source_type || q.source_group}
                    </span>
                    {q.section_title && (
                      <span className="rounded border border-[#E7DCCB] bg-[#FCF4EE] px-2 py-0.5 text-[11px] text-[#433333]">
                        {q.section_title}
                      </span>
                    )}
                    <span className="rounded bg-[#E7DCCB] px-2 py-0.5 text-[11px] font-semibold text-[#302424]">
                      {q.marks}M
                    </span>
                    {q.pdf_page && (
                      <span className="rounded bg-[#FCF4EE] px-2 py-0.5 text-[11px] text-[#AC9F92]">
                        p.{q.pdf_page}
                      </span>
                    )}
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        q.status === 'published'
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {q.status}
                    </span>
                    {q.needs_mark_verification && (
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800">
                        Verify Marks
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-[#302424]">{q.question_text}</p>
                  {q.answer?.answer_text && (
                    <p className="mt-1 line-clamp-2 text-xs text-[#433333]">
                      Ans: {q.answer.answer_text}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(q)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-2.5 py-1.5 text-xs font-medium text-[#302424] hover:bg-[#E7DCCB]"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  {q.status !== 'published' && (
                    <button
                      type="button"
                      onClick={() => approveQuestion(q.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#302424] px-2.5 py-1.5 text-xs font-medium text-[#FCF4EE]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteQuestion(q.id)}
                    className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-800 hover:bg-red-100"
                    title="Delete question"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 1B: Unit & Section Question Counts */}
      {tab === 'counts' && (
        <section className="space-y-4 rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
          <h2 className="font-heading text-base font-bold text-[#302424]">
            Question Counts Across All 23 Units &amp; Sections
          </h2>
          <div className="space-y-2.5">
            {unitCounts.map((uc) => {
              const isOpen = Boolean(expandedCountUnits[uc.unit_number]);
              return (
                <div key={uc.chapter_id} className="overflow-hidden rounded-xl border border-[#E7DCCB] bg-[#FFFAF5]">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCountUnits((p) => ({ ...p, [uc.unit_number]: !p[uc.unit_number] }))
                    }
                    className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-[#F0EADA]/50"
                  >
                    <div>
                      <span className="font-heading text-sm font-bold text-[#302424]">
                        Unit {uc.unit_number} – {uc.unit_title}
                      </span>
                      <span className="ml-2 text-xs text-[#AC9F92]">({uc.subject_name})</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded bg-[#F0EADA] px-2 py-0.5 font-semibold text-[#302424]">
                        Book Back: {uc.book_back_count}
                      </span>
                      <span className="rounded border border-[#B79E7E] px-2 py-0.5 font-semibold text-[#302424]">
                        Additional: {uc.additional_count}
                      </span>
                      <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900">
                        Published: {uc.published_count}
                      </span>
                      <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                        Missing Ans / Pending: {uc.missing_answer_count}
                      </span>
                    </div>
                  </button>
                  {isOpen && (
                    <div className="overflow-x-auto border-t border-[#E7DCCB]">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#E7DCCB]/50 text-[#302424]">
                          <tr>
                            <th className="px-4 py-2">Section</th>
                            <th className="px-3 py-2">Book Back</th>
                            <th className="px-3 py-2">Additional</th>
                            <th className="px-3 py-2">Published</th>
                            <th className="px-3 py-2">Missing Ans</th>
                            <th className="px-3 py-2">Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {uc.sections.map((s) => (
                            <tr key={s.section_key} className="border-t border-[#E7DCCB]/50">
                              <td className="px-4 py-2 font-medium text-[#302424]">
                                {s.section_order}. {s.section_title}
                              </td>
                              <td className="px-3 py-2">{s.book_back_count}</td>
                              <td className="px-3 py-2">{s.additional_count}</td>
                              <td className="px-3 py-2 text-emerald-900 font-semibold">{s.published_count}</td>
                              <td className="px-3 py-2 text-amber-900">{s.missing_answer_count}</td>
                              <td className="px-3 py-2 font-bold">{s.total_count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 1C: Duplicate Questions Detector */}
      {tab === 'duplicates' && (
        <section className="space-y-4 rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-base font-bold text-[#302424]">
                Duplicate Question Detector ({duplicates.length} groups)
              </h2>
              <p className="text-xs text-[#433333]">
                Identifies repeated questions across Book Back, Additional Questions, or Units.
              </p>
            </div>
            <select
              value={dupUnitFilter}
              onChange={(e) => setDupUnitFilter(e.target.value)}
              className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
            >
              <option value="">All Units</option>
              {allChapters.map((c) => (
                <option key={c.id} value={c.id}>
                  Unit {c.unit_number} – {c.title}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-3">
            {duplicates.map((grp, gidx) => (
              <div key={gidx} className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#302424]">
                    Duplicate Group #{gidx + 1} · {grp.count} matches
                  </span>
                  {grp.same_unit && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                      Same Unit
                    </span>
                  )}
                </div>
                {grp.items.map((it) => (
                  <div
                    key={it.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-[#302424]">Unit {it.unit_number}</span> ·{' '}
                      <span className="font-semibold">{it.source_type}</span> · {it.section_title} ({it.marks}M)
                      <p className="mt-0.5 truncate text-[#433333]">{it.question_text}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteQuestion(it.id).then(loadDuplicates)}
                      className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 2: PDF Uploads */}
      {tab === 'pdf' && (
        <section className="space-y-5 rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
          <form onSubmit={handleUploadPdf} className="space-y-4 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4">
            <h2 className="flex items-center gap-2 font-heading text-base font-bold text-[#302424]">
              <FileUp className="h-4 w-4" /> Upload Science PDF for Extraction
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="file"
                accept=".pdf"
                onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                className="text-xs text-[#302424]"
              />
              <select
                value={pdfChapterId}
                onChange={(e) => setPdfChapterId(e.target.value)}
                className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] px-3 py-2 text-xs"
              >
                {allChapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    Unit {c.unit_number} – {c.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={!pdfFile || uploadingPdf}
              className="rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE] disabled:opacity-50"
            >
              {uploadingPdf ? 'Extracting...' : 'Upload & Extract into Pending Review'}
            </button>
            {uploadMsg && <p className="text-xs font-medium text-[#302424]">{uploadMsg}</p>}
          </form>

          <div className="overflow-x-auto rounded-xl border border-[#E7DCCB] bg-[#FFFAF5]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E7DCCB]/60 uppercase text-[#302424]">
                <tr>
                  <th className="px-4 py-3">Filename</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Extracted</th>
                  <th className="px-4 py-3">Pending</th>
                </tr>
              </thead>
              <tbody>
                {uploads.map((u) => (
                  <tr key={u.id} className="border-t border-[#E7DCCB]/60">
                    <td className="px-4 py-3 font-medium text-[#302424]">{u.filename}</td>
                    <td className="px-4 py-3 uppercase">{u.status}</td>
                    <td className="px-4 py-3">{u.extracted_count}</td>
                    <td className="px-4 py-3">{u.pending_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: Chapters */}
      {tab === 'chapters' && (
        <section className="space-y-5 rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
          <form onSubmit={handleCreateChapter} className="flex flex-wrap items-end gap-3 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4">
            <div>
              <label className="block text-[11px] font-semibold">Subject</label>
              <select
                value={newChapSubjectId}
                onChange={(e) => setNewChapSubjectId(e.target.value)}
                className="mt-1 rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-3 py-2 text-xs"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold">Unit #</label>
              <input
                type="number"
                value={newUnitNum}
                onChange={(e) => setNewUnitNum(Number(e.target.value))}
                className="mt-1 w-20 rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-3 py-2 text-xs"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-semibold">Chapter Title</label>
              <input
                type="text"
                value={newChapTitle}
                onChange={(e) => setNewChapTitle(e.target.value)}
                placeholder="New chapter title..."
                className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE]"
            >
              <Plus className="h-3.5 w-3.5" /> Add Chapter
            </button>
          </form>

          <div className="space-y-2">
            {allChapters.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-4 py-3 text-xs"
              >
                <div>
                  <span className="font-bold text-[#302424]">Unit {c.unit_number}</span> – {c.title}{' '}
                  <span className="text-[#AC9F92]">({c.total_questions} Qs)</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteChapter(c.id)}
                  className="text-red-800 hover:underline"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 4: Schools & Configurable Departments */}
      {tab === 'schools' && (
        <section className="space-y-6 rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
          {/* Add / Verify Schools */}
          <div className="space-y-4">
            <h2 className="flex items-center gap-2 font-heading text-base font-bold text-[#302424]">
              <Building2 className="h-4 w-4 text-[#B79E7E]" />
              Verify &amp; Manage Schools ({schools.length})
            </h2>

            <form
              onSubmit={handleCreateSchool}
              className="grid grid-cols-1 gap-3 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4 sm:grid-cols-3"
            >
              <div>
                <label className="block text-[11px] font-semibold">School Name *</label>
                <input
                  type="text"
                  required
                  value={newSchoolName}
                  onChange={(e) => setNewSchoolName(e.target.value)}
                  placeholder="Enter verified school name"
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold">Location *</label>
                <input
                  type="text"
                  required
                  value={newSchoolLoc}
                  onChange={(e) => setNewSchoolLoc(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold">District</label>
                <input
                  type="text"
                  value={newSchoolDistrict}
                  onChange={(e) => setNewSchoolDistrict(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold">Education Board</label>
                <select
                  value={newSchoolBoard}
                  onChange={(e) => setNewSchoolBoard(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-3 py-2 text-xs"
                >
                  <option value="Tamil Nadu State Board">Tamil Nadu State Board</option>
                  <option value="CBSE">CBSE (Excluded from SSLC recommendations)</option>
                  <option value="ICSE">ICSE (Excluded from SSLC recommendations)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold">Classes Offered &amp; Type</label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    value={newSchoolClasses}
                    onChange={(e) => setNewSchoolClasses(e.target.value)}
                    className="flex-1 rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-2.5 py-2 text-xs"
                  />
                  <select
                    value={newSchoolMgmt}
                    onChange={(e) => setNewSchoolMgmt(e.target.value as 'Government' | 'Private')}
                    className="rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-2 py-2 text-xs"
                  >
                    <option value="Private">Private</option>
                    <option value="Government">Government</option>
                  </select>
                </div>
              </div>
              <div className="flex items-end justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-medium text-[#302424] pb-2">
                  <input
                    type="checkbox"
                    checked={newSchoolOffers10}
                    onChange={(e) => setNewSchoolOffers10(e.target.checked)}
                  />
                  Offers Class 10 SSLC
                </label>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add School
                </button>
              </div>
            </form>

            {schoolErr && <p className="text-xs font-medium text-red-700">{schoolErr}</p>}
            {schoolMsg && <p className="text-xs font-medium text-emerald-800">{schoolMsg}</p>}

            <div className="flex flex-wrap gap-2">
              <select
                value={schoolStatusFilter}
                onChange={(e) => {
                  setSchoolStatusFilter(e.target.value);
                  setTimeout(() => loadSchoolsAndDepartments(), 0);
                }}
                className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
              >
                <option value="">All Verification Statuses</option>
                <option value="pending">Pending Student Requests</option>
                <option value="verified">Verified</option>
                <option value="rejected">Rejected / Excluded</option>
              </select>
              <input
                type="text"
                value={schoolSearch}
                onChange={(e) => setSchoolSearch(e.target.value)}
                placeholder="Search schools by name, location, board..."
                className="flex-1 min-w-[200px] rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => loadSchoolsAndDepartments()}
                className="rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE]"
              >
                Filter
              </button>
            </div>

            <div className="space-y-2">
              {schools.map((sc) => (
                <div
                  key={sc.id}
                  className="flex flex-col gap-3 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-[#302424]">{sc.school_name}</span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          sc.verification_status === 'verified'
                            ? 'bg-emerald-100 text-emerald-900'
                            : sc.verification_status === 'pending'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-red-100 text-red-900'
                        }`}
                      >
                        {sc.verification_status}
                      </span>
                      {sc.is_recommended && (
                        <span className="rounded bg-[#302424] px-2 py-0.5 text-[10px] font-bold text-[#FCF4EE]">
                          Recommended
                        </span>
                      )}
                      {sc.recommendation_status === 'excluded' && (
                        <span className="rounded bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-800">
                          Excluded
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#433333]">
                      {sc.location} · {sc.management_type} · {sc.education_board} · {sc.classes_offered}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {!sc.is_recommended && (
                      <button
                        type="button"
                        onClick={() => handleUpdateSchoolStatus(sc, 'verified', 'recommended')}
                        className="rounded-lg bg-[#302424] px-2.5 py-1.5 text-[11px] font-semibold text-[#FCF4EE]"
                      >
                        Verify &amp; Recommend
                      </button>
                    )}
                    {sc.verification_status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateSchoolStatus(sc, 'rejected', 'excluded')}
                        className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900"
                      >
                        Exclude
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteSchool(sc.id)}
                      className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-800 hover:bg-red-100"
                      title="Delete school"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Configurable Departments */}
          <div className="space-y-4 border-t border-[#E7DCCB] pt-5">
            <h3 className="font-heading text-base font-bold text-[#302424]">
              Configure Academic Departments ({departments.length})
            </h3>
            <form
              onSubmit={handleCreateDepartment}
              className="flex flex-wrap items-end gap-3 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4"
            >
              <div className="min-w-[180px] flex-1">
                <label className="block text-[11px] font-semibold">Department Name</label>
                <input
                  type="text"
                  required
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder="e.g., Bio-Maths"
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-3 py-2 text-xs"
                />
              </div>
              <div className="min-w-[200px] flex-1">
                <label className="block text-[11px] font-semibold">School Level / Track</label>
                <input
                  type="text"
                  value={newDeptLevel}
                  onChange={(e) => setNewDeptLevel(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE]"
              >
                <Plus className="h-3.5 w-3.5" /> Add Department
              </button>
            </form>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {departments.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#302424]">{d.name}</p>
                    <p className="text-[11px] text-[#AC9F92]">{d.school_level}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleDepartment(d)}
                      className={`rounded px-2 py-1 text-[10px] font-bold ${
                        d.is_active
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-gray-200 text-gray-700'
                      }`}
                    >
                      {d.is_active ? 'Active' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDepartment(d.id)}
                      className="text-red-700 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* TAB 5: BugDrop Reports */}
      {tab === 'bugs' && (
        <section className="space-y-4 rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-heading text-base font-bold text-[#302424]">
                <Bug className="h-4 w-4 text-[#B79E7E]" />
                BugDrop Reports ({bugReports.length})
              </h2>
              <p className="text-xs text-[#433333]">
                User feedback, annotated screenshots, console errors, network errors, and breadcrumbs captured via BugDrop.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={bugStatusFilter}
                onChange={(e) => {
                  setBugStatusFilter(e.target.value);
                  setTimeout(() => loadBugReports(), 0);
                }}
                className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
              >
                <option value="">All Statuses</option>
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
              <button
                type="button"
                onClick={() => loadBugReports()}
                className="rounded-xl bg-[#302424] px-3.5 py-2 text-xs font-semibold text-[#FCF4EE]"
              >
                Refresh
              </button>
            </div>
          </div>

          {bugReports.length === 0 ? (
            <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-8 text-center text-xs text-[#AC9F92]">
              No BugDrop reports match this filter yet. Click &ldquo;Report issue&rdquo; in the bottom-right corner anytime to test!
            </div>
          ) : (
            <div className="space-y-3">
              {bugReports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-[#302424] px-2 py-0.5 text-[10px] font-bold text-[#FCF4EE]">
                          {rep.reference_code}
                        </span>
                        <span className="rounded bg-[#E7DCCB] px-2 py-0.5 text-[10px] font-bold uppercase text-[#302424]">
                          {rep.category}
                        </span>
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                          {rep.severity}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            rep.status === 'resolved' || rep.status === 'closed'
                              ? 'bg-emerald-100 text-emerald-900'
                              : rep.status === 'in_progress'
                              ? 'bg-blue-100 text-blue-900'
                              : 'bg-red-100 text-red-900'
                          }`}
                        >
                          {rep.status.replace('_', ' ')}
                        </span>
                      </div>
                      <h3 className="font-heading text-sm font-bold text-[#302424]">{rep.title}</h3>
                      {rep.description && (
                        <p className="whitespace-pre-wrap text-xs text-[#433333]">{rep.description}</p>
                      )}
                      <p className="text-[11px] text-[#AC9F92]">
                        Reporter: {rep.reporter_name || 'Guest'} {rep.reporter_email ? `(${rep.reporter_email})` : ''} · Page: {rep.page_url || 'N/A'} ·{' '}
                        {new Date(rep.created_at).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        value={rep.status}
                        onChange={(e) =>
                          handleUpdateBugStatus(
                            rep.id,
                            e.target.value as 'open' | 'in_progress' | 'resolved' | 'closed',
                          )
                        }
                        className="rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-2.5 py-1.5 text-xs font-semibold text-[#302424]"
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleDeleteBugReport(rep.id)}
                        className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-800 hover:bg-red-100"
                        title="Delete report"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Attached Annotated Screenshots */}
                  {rep.screenshots_json.length > 0 && (
                    <div className="flex flex-wrap gap-2.5 pt-1">
                      {rep.screenshots_json.map((shot, i) =>
                        shot.data_url ? (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setPreviewShot(shot.data_url || null)}
                            className="overflow-hidden rounded-lg border border-[#E7DCCB] bg-white hover:border-[#302424]"
                          >
                            <img
                              src={shot.data_url}
                              alt={shot.filename || `Screenshot ${i + 1}`}
                              className="h-24 w-40 object-cover"
                            />
                          </button>
                        ) : null,
                      )}
                    </div>
                  )}

                  {/* Diagnostic Summary */}
                  {(rep.console_errors_json.length > 0 ||
                    rep.network_errors_json.length > 0 ||
                    rep.breadcrumbs_json.length > 0) && (
                    <details className="rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] p-2.5 text-[11px] text-[#433333]">
                      <summary className="cursor-pointer font-semibold text-[#302424]">
                        Diagnostics ({rep.console_errors_json.length} console errors ·{' '}
                        {rep.network_errors_json.length} network errors ·{' '}
                        {rep.breadcrumbs_json.length} breadcrumbs)
                      </summary>
                      <div className="mt-2 space-y-2 max-h-48 overflow-y-auto">
                        {rep.console_errors_json.length > 0 && (
                          <div>
                            <p className="font-bold text-red-800">Console Errors:</p>
                            {rep.console_errors_json.map((ce, idx) => (
                              <p key={idx} className="font-mono text-[10px]">
                                [{ce.level}] {ce.message}
                              </p>
                            ))}
                          </div>
                        )}
                        {rep.network_errors_json.length > 0 && (
                          <div>
                            <p className="font-bold text-amber-800">Failed Network Requests:</p>
                            {rep.network_errors_json.map((ne, idx) => (
                              <p key={idx} className="font-mono text-[10px]">
                                {ne.method} {ne.url} → {ne.status}
                              </p>
                            ))}
                          </div>
                        )}
                        {rep.breadcrumbs_json.length > 0 && (
                          <div>
                            <p className="font-bold text-[#302424]">Recent Breadcrumbs:</p>
                            {rep.breadcrumbs_json.slice(-8).map((bc, idx) => (
                              <p key={idx} className="font-mono text-[10px]">
                                [{bc.type}] {bc.message}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    </details>
                  )}
                </div>
              ))}
            </div>
          )}

          {previewShot && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
              onClick={() => setPreviewShot(null)}
            >
              <img
                src={previewShot}
                alt="Bug report screenshot preview"
                className="max-h-[90vh] max-w-[92vw] rounded-xl border border-[#E7DCCB] object-contain"
              />
            </div>
          )}
        </section>
      )}

      {/* TAB 6: Students & Results */}
      {tab === 'students' && (
        <section className="space-y-6 rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold text-[#302424]">
              Student Accounts & Progress ({students.length})
            </h2>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE]"
            >
              <Download className="h-3.5 w-3.5" /> Export Results CSV
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E7DCCB] bg-[#FFFAF5]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E7DCCB]/60 uppercase text-[#302424]">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">School &amp; Medium</th>
                  <th className="px-4 py-3">City / Mobile</th>
                  <th className="px-4 py-3">Onboarding</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Completed Qs</th>
                  <th className="px-4 py-3">Exams Taken</th>
                  <th className="px-4 py-3">Avg Score</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {students.map((st) => (
                  <tr key={st.id} className="border-t border-[#E7DCCB]/60">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#302424]">{st.full_name}</p>
                      <p className="text-[#AC9F92]">{st.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#302424]">{st.school_name || '—'}</p>
                      <p className="text-[11px] text-[#AC9F92]">
                        {[st.department, st.medium_of_study ? `${st.medium_of_study} Medium` : '']
                          .filter(Boolean)
                          .join(' · ') || 'Not set'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[#302424]">{st.city_location || '—'}</p>
                      <p className="text-[11px] text-[#AC9F92]">{st.mobile_number || '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          st.onboarding_completed
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {st.onboarding_completed ? 'Complete' : 'Pending'}
                      </span>
                    </td>
                    <td className="px-4 py-3 capitalize">{st.role}</td>
                    <td className="px-4 py-3">{st.completed_questions}</td>
                    <td className="px-4 py-3">{st.exams_taken}</td>
                    <td className="px-4 py-3 font-semibold">{st.average_score}%</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleStudentActive(st)}
                        className={`rounded-md px-2.5 py-1 font-semibold ${
                          st.is_active
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-red-100 text-red-900'
                        }`}
                      >
                        {st.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className="font-heading text-base font-bold text-[#302424]">
            Recent Examination History ({results.length})
          </h3>
          <div className="overflow-x-auto rounded-xl border border-[#E7DCCB] bg-[#FFFAF5]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E7DCCB]/60 uppercase text-[#302424]">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Exam</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3">Score</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.result_id} className="border-t border-[#E7DCCB]/60">
                    <td className="px-4 py-3">{r.student_name || r.student_email}</td>
                    <td className="px-4 py-3 font-medium">{r.exam_title}</td>
                    <td className="px-4 py-3 capitalize">{r.mode}</td>
                    <td className="px-4 py-3 font-bold">{r.percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Edit Modal */}
      {editingQ && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#302424]/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6 space-y-4">
            <h3 className="font-heading text-lg font-bold text-[#302424]">Edit Question</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold">Unit / Chapter</label>
                <select
                  value={editChapterId}
                  onChange={(e) => setEditChapterId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                >
                  {allChapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      Unit {c.unit_number} – {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold">Source Type</label>
                <select
                  value={editSourceType}
                  onChange={(e) => setEditSourceType(e.target.value as 'BOOK BACK' | 'ADDITIONAL QUESTIONS')}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                >
                  <option value="BOOK BACK">BOOK BACK</option>
                  <option value="ADDITIONAL QUESTIONS">ADDITIONAL QUESTIONS</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold">Section Name</label>
                <input
                  type="text"
                  value={editSectionTitle}
                  onChange={(e) => setEditSectionTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">PDF Page</label>
                <input
                  type="number"
                  value={editPdfPage}
                  onChange={(e) => setEditPdfPage(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Marks</label>
                <select
                  value={editMarks}
                  onChange={(e) => setEditMarks(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                >
                  {[1, 2, 3, 4, 5, 7].map((m) => (
                    <option key={m} value={m}>
                      {m}-Mark
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as any)}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                >
                  <option value="published">Published</option>
                  <option value="pending">Pending</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold">Question Text</label>
              <textarea
                rows={3}
                value={editQText}
                onChange={(e) => setEditQText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] p-2.5 text-xs"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold">MCQ Option (a/b/c/d)</label>
                <input
                  type="text"
                  value={editCorrectOpt}
                  onChange={(e) => setEditCorrectOpt(e.target.value)}
                  placeholder="e.g., c"
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] p-2 text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold">Answer Text</label>
                <textarea
                  rows={4}
                  value={editAText}
                  onChange={(e) => setEditAText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] p-2.5 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingQ(null)}
                className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveEdit}
                className="rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE]"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Question Modal */}
      {addingQ && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#302424]/50 p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateQuestion}
            className="w-full max-w-2xl rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6 space-y-4"
          >
            <h3 className="font-heading text-lg font-bold text-[#302424]">Add Question</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold">Unit / Chapter *</label>
                <select
                  value={addChapterId}
                  onChange={(e) => setAddChapterId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                >
                  {allChapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      Unit {c.unit_number} – {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold">Source Type *</label>
                <select
                  value={addSourceType}
                  onChange={(e) => setAddSourceType(e.target.value as 'BOOK BACK' | 'ADDITIONAL QUESTIONS')}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                >
                  <option value="BOOK BACK">BOOK BACK</option>
                  <option value="ADDITIONAL QUESTIONS">ADDITIONAL QUESTIONS</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold">Section Name *</label>
                <input
                  type="text"
                  required
                  value={addSectionTitle}
                  onChange={(e) => setAddSectionTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Marks *</label>
                <select
                  value={addMarks}
                  onChange={(e) => setAddMarks(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                >
                  {[1, 2, 3, 4, 5, 7].map((m) => (
                    <option key={m} value={m}>
                      {m}-Mark
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold">Question Type</label>
                <select
                  value={addQType}
                  onChange={(e) => setAddQType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                >
                  <option value="mcq">MCQ</option>
                  <option value="fill_blank">Fill in the Blanks</option>
                  <option value="true_false">True or False</option>
                  <option value="match">Match the Following</option>
                  <option value="assertion_reason">Assertion &amp; Reasoning</option>
                  <option value="one_sentence">Answer in a Sentence</option>
                  <option value="short_answer">Short Answer / Briefly</option>
                  <option value="numerical">Numerical Problems</option>
                  <option value="hots">HOTS</option>
                  <option value="long_answer">Long Answer / Detail</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold">Status</label>
                <select
                  value={addStatus}
                  onChange={(e) => setAddStatus(e.target.value as 'published' | 'pending')}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                >
                  <option value="published">Published</option>
                  <option value="pending">Pending Review</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold">Source PDF Filename</label>
                <input
                  type="text"
                  value={addPdfFilename}
                  onChange={(e) => setAddPdfFilename(e.target.value)}
                  placeholder="Optional PDF reference"
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">PDF Page</label>
                <input
                  type="number"
                  value={addPdfPage}
                  onChange={(e) => setAddPdfPage(e.target.value)}
                  placeholder="e.g., 12"
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold">Question Text *</label>
              <textarea
                rows={3}
                required
                value={addQText}
                onChange={(e) => setAddQText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] p-2.5 text-xs"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold">MCQ Option</label>
                <input
                  type="text"
                  value={addCorrectOpt}
                  onChange={(e) => setAddCorrectOpt(e.target.value)}
                  placeholder="e.g., a"
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] p-2 text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold">Answer Text</label>
                <textarea
                  rows={3}
                  value={addAText}
                  onChange={(e) => setAddAText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] p-2.5 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddingQ(false)}
                className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE]"
              >
                Create Question
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
