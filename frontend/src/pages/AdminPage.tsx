import React, { useEffect, useState } from 'react';
import {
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
  AdminStudentRow,
  PdfUploadRecord,
  Question,
  SubjectWithChapters,
} from '../types';

type AdminTab = 'questions' | 'pdf' | 'chapters' | 'students';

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
  const [chapterFilter, setChapterFilter] = useState('');
  const [searchQ, setSearchQ] = useState('');

  // Edit Question Modal
  const [editingQ, setEditingQ] = useState<Question | null>(null);
  const [editQText, setEditQText] = useState('');
  const [editAText, setEditAText] = useState('');
  const [editMarks, setEditMarks] = useState(2);
  const [editStatus, setEditStatus] = useState<'published' | 'pending' | 'archived'>('published');

  // PDF Upload Form
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfChapterId, setPdfChapterId] = useState('');
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');

  // New Chapter Form
  const [newUnitNum, setNewUnitNum] = useState(24);
  const [newChapTitle, setNewChapTitle] = useState('');
  const [newChapSubjectId, setNewChapSubjectId] = useState('');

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
    if (chapterFilter) params.set('chapter_id', chapterFilter);
    if (searchQ.trim()) params.set('q', searchQ.trim());
    params.set('limit', '150');
    const data = await apiRequest<Question[]>(`/api/admin/questions?${params.toString()}`);
    setQuestions(data);
  };

  useEffect(() => {
    loadOverview().catch(() => {});
  }, []);

  useEffect(() => {
    if (tab === 'questions') loadQuestions().catch(() => {});
    if (tab === 'pdf') apiRequest<PdfUploadRecord[]>('/api/admin/pdf-uploads').then(setUploads).catch(() => {});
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
  }, [tab, statusFilter, verifyFilter, chapterFilter]);

  const openEdit = (q: Question) => {
    setEditingQ(q);
    setEditQText(q.question_text);
    setEditAText(q.answer?.answer_text || '');
    setEditMarks(q.marks);
    setEditStatus(q.status);
  };

  const saveEdit = async () => {
    if (!editingQ) return;
    await apiRequest(`/api/admin/questions/${editingQ.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        question_text: editQText,
        answer_text: editAText,
        marks: editMarks,
        status: editStatus,
        needs_mark_verification: false,
      }),
    });
    setEditingQ(null);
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
          { id: 'pdf', label: 'PDF Uploads & Extraction' },
          { id: 'chapters', label: 'Manage Chapters' },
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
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
              <option value="">All Chapters</option>
              {allChapters.map((c) => (
                <option key={c.id} value={c.id}>
                  Unit {c.unit_number} – {c.title}
                </option>
              ))}
            </select>

            <div className="flex gap-2">
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Filter question text..."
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
                    <span className="rounded bg-[#E7DCCB] px-2 py-0.5 text-[11px] font-semibold text-[#302424]">
                      {q.marks}M
                    </span>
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

      {/* TAB 4: Students & Results */}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#302424]/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6 space-y-4">
            <h3 className="font-heading text-lg font-bold text-[#302424]">Edit Question</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold">Marks</label>
                <select
                  value={editMarks}
                  onChange={(e) => setEditMarks(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs"
                >
                  {[1, 2, 4, 7].map((m) => (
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
            <div>
              <label className="block text-xs font-semibold">Answer Text</label>
              <textarea
                rows={5}
                value={editAText}
                onChange={(e) => setEditAText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] p-2.5 text-xs"
              />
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
    </div>
  );
}
