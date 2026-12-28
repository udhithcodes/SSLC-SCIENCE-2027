import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Atom,
  BarChart3,
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Microscope,
  Monitor,
  Search,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { getStaleCached, setCached } from '../lib/cache';
import { useAuth } from '../contexts/AuthContext';
import { ChapterDetail, Question, SubjectWithChapters } from '../types';

interface LayoutProps {
  children: React.ReactNode;
}

const SUBJECT_ICONS: Record<string, React.ReactNode> = {
  physics: <Atom className="h-4 w-4 shrink-0" />,
  chemistry: <FlaskConical className="h-4 w-4 shrink-0" />,
  biology: <Microscope className="h-4 w-4 shrink-0" />,
  'computer-science': <Monitor className="h-4 w-4 shrink-0" />,
};

export function Layout({ children }: LayoutProps) {
  const { profile, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [subjects, setSubjects] = useState<SubjectWithChapters[]>(() => {
    try {
      const cached = sessionStorage.getItem('sslc_subjects_v2_cache');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({
    physics: true,
    chemistry: true,
    biology: true,
    'computer-science': true,
  });
  const [expandedUnits, setExpandedUnits] = useState<Record<number, boolean>>({});
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);
  const [sidebarCollapsedDesktop, setSidebarCollapsedDesktop] = useState(false);
  const [chapterFilter, setChapterFilter] = useState('');
  const [globalSearch, setGlobalSearch] = useState('');
  const prefetchTimerRef = useRef<number | null>(null);
  const lastUnitInPathRef = useRef<number | null>(null);

  useEffect(() => {
    apiRequest<SubjectWithChapters[]>('/api/subjects')
      .then((data) => {
        setSubjects(data);
        try {
          sessionStorage.setItem('sslc_subjects_v2_cache', JSON.stringify(data));
        } catch {
          // ignore storage quota errors
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setSidebarOpenMobile(false);
    const m = location.pathname.match(/^\/unit\/(\d+)/);
    if (m) {
      const u = Number(m[1]);
      if (lastUnitInPathRef.current !== u) {
        lastUnitInPathRef.current = u;
        setExpandedUnits((prev) => ({ ...prev, [u]: true }));
      }
    } else {
      lastUnitInPathRef.current = null;
    }
  }, [location.pathname]);

  const filteredSubjects = useMemo(() => {
    const q = chapterFilter.trim().toLowerCase();
    if (!q) return subjects;
    return subjects
      .map((subj) => ({
        ...subj,
        chapters: subj.chapters.filter(
          (ch) =>
            ch.title.toLowerCase().includes(q) ||
            `unit ${ch.unit_number}`.includes(q) ||
            String(ch.unit_number) === q ||
            (ch.sections || []).some((sec) => sec.section_title.toLowerCase().includes(q)),
        ),
      }))
      .filter((subj) => subj.chapters.length > 0 || subj.name.toLowerCase().includes(q));
  }, [subjects, chapterFilter]);

  const toggleSubject = (slug: string) => {
    setExpandedSubjects((prev) => ({ ...prev, [slug]: !prev[slug] }));
  };

  const toggleUnit = (unitNum: number) => {
    setExpandedUnits((prev) => ({ ...prev, [unitNum]: !prev[unitNum] }));
  };

  const prefetchUnit = (unitNumber: number) => {
    if (prefetchTimerRef.current) {
      window.clearTimeout(prefetchTimerRef.current);
    }
    prefetchTimerRef.current = window.setTimeout(() => {
      const chapKey = `chapter:${unitNumber}`;
      const qKey = `chapter_qs:${unitNumber}`;
      if (!getStaleCached(chapKey)?.isFresh) {
        apiRequest<ChapterDetail>(`/api/chapters/${unitNumber}`)
          .then((d) => setCached(chapKey, d))
          .catch(() => {});
      }
      if (!getStaleCached(qKey)?.isFresh) {
        apiRequest<Question[]>(`/api/chapters/${unitNumber}/questions`)
          .then((d) => setCached(qKey, d))
          .catch(() => {});
      }
    }, 120);
  };

  const cancelPrefetch = () => {
    if (prefetchTimerRef.current) {
      window.clearTimeout(prefetchTimerRef.current);
      prefetchTimerRef.current = null;
    }
  };

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = globalSearch.trim();
    if (!trimmed) return;
    navigate(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[#302424] text-[#FCF4EE]'
        : 'text-[#302424] hover:bg-[#E7DCCB]/70'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#FCF4EE] border-r border-[#E7DCCB]">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-[#E7DCCB] px-4 py-3.5">
        <Link to="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#302424] p-1">
            <img
              src="/logo.png"
              alt="Magizh Technologies"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="font-heading text-sm font-bold leading-tight text-[#302424]">
              Magizh Technologies
            </p>
            <p className="text-[11px] font-medium text-[#AC9F92]">SSLC Science 2027</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpenMobile(false)}
          className="rounded-lg p-1 text-[#302424] hover:bg-[#E7DCCB] lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Quick Chapter Filter inside Sidebar */}
      <div className="border-b border-[#E7DCCB] px-3 py-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#AC9F92]" />
          <input
            type="text"
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            placeholder="Find unit or section..."
            className="w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] py-1.5 pl-8 pr-3 text-xs text-[#302424] placeholder-[#AC9F92] focus:border-[#B79E7E] focus:outline-none"
          />
        </div>
      </div>

      {/* Scrollable Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        <div className="space-y-1">
          <NavLink to="/dashboard" className={navLinkClass}>
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            <span>Dashboard</span>
          </NavLink>
        </div>

        {/* Subjects & 23 Units */}
        <div className="space-y-2">
          <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#AC9F92]">
            Syllabus (Units 1–23)
          </p>
          {filteredSubjects.map((subj) => {
            const isOpen = Boolean(expandedSubjects[subj.slug]) || Boolean(chapterFilter.trim());
            return (
              <div key={subj.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleSubject(subj.slug)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-[#302424] hover:bg-[#E7DCCB]/60 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    {SUBJECT_ICONS[subj.slug] || <BookOpen className="h-4 w-4" />}
                    <span>{subj.name}</span>
                  </span>
                  {isOpen ? (
                    <ChevronDown className="h-4 w-4 text-[#AC9F92]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-[#AC9F92]" />
                  )}
                </button>

                {isOpen && (
                  <div className="ml-2 space-y-0.5 border-l-2 border-[#E7DCCB] pl-2">
                    {subj.chapters.map((ch) => {
                      const hasSections = (ch.sections || []).length > 0;
                      const qFilter = chapterFilter.trim().toLowerCase();
                      const isUnitExpanded =
                        Boolean(expandedUnits[ch.unit_number]) ||
                        (Boolean(qFilter) &&
                          (ch.sections || []).some((s) => s.section_title.toLowerCase().includes(qFilter)));
                      const visibleSections = qFilter
                        ? (ch.sections || []).filter(
                            (s) =>
                              s.section_title.toLowerCase().includes(qFilter) ||
                              ch.title.toLowerCase().includes(qFilter) ||
                              `unit ${ch.unit_number}`.includes(qFilter),
                          )
                        : ch.sections || [];

                      const isActiveUnitPage = location.pathname === `/unit/${ch.unit_number}`;
                      const isUnitHighlighted =
                        isActiveUnitPage || location.pathname.startsWith(`/unit/${ch.unit_number}/section/`);

                      return (
                        <div key={ch.id} className="space-y-0.5">
                          <div
                            onMouseEnter={() => prefetchUnit(ch.unit_number)}
                            onMouseLeave={cancelPrefetch}
                            className={`flex items-center justify-between rounded-md transition-colors ${
                              isActiveUnitPage
                                ? 'bg-[#302424] font-semibold text-[#FCF4EE]'
                                : isUnitHighlighted
                                  ? 'bg-[#E7DCCB] font-semibold text-[#302424]'
                                  : 'text-[#433333] hover:bg-[#E7DCCB]/70'
                            }`}
                          >
                            <NavLink
                              to={`/unit/${ch.unit_number}`}
                              end
                              onClick={(e) => {
                                if (isActiveUnitPage) {
                                  e.preventDefault();
                                  toggleUnit(ch.unit_number);
                                } else {
                                  setExpandedUnits((prev) => ({ ...prev, [ch.unit_number]: true }));
                                }
                              }}
                              className="min-w-0 flex-1 truncate px-2.5 py-1.5 text-xs"
                            >
                              Unit {ch.unit_number} – {ch.title}
                            </NavLink>
                            {hasSections && (
                              <button
                                type="button"
                                aria-label={`Toggle Unit ${ch.unit_number} sections`}
                                aria-expanded={isUnitExpanded}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleUnit(ch.unit_number);
                                }}
                                className={`mr-1 shrink-0 rounded p-1 transition-colors ${
                                  isActiveUnitPage
                                    ? 'text-[#FCF4EE]/80 hover:bg-[#433333] hover:text-[#FCF4EE]'
                                    : 'text-[#AC9F92] hover:bg-[#E7DCCB] hover:text-[#302424]'
                                }`}
                              >
                                {isUnitExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}
                          </div>

                          {hasSections && isUnitExpanded && (
                            <div className="ml-4 space-y-0.5 border-l border-[#E7DCCB] pl-2 py-0.5">
                              {visibleSections.map((sec) => (
                                <NavLink
                                  key={sec.section_key}
                                  to={`/unit/${ch.unit_number}/section/${sec.section_key}`}
                                  onMouseEnter={() => prefetchUnit(ch.unit_number)}
                                  onMouseLeave={cancelPrefetch}
                                  className={({ isActive }) =>
                                    `flex items-center justify-between gap-1 rounded px-2 py-1 text-[11px] leading-tight transition-colors ${
                                      isActive
                                        ? 'bg-[#B79E7E]/45 font-bold text-[#302424]'
                                        : 'text-[#6B5B53] hover:bg-[#E7DCCB]/60 hover:text-[#302424]'
                                    }`
                                  }
                                >
                                  <span className="truncate">
                                    {sec.section_order}. {sec.section_title}
                                  </span>
                                  <span className="shrink-0 text-[10px] font-medium text-[#AC9F92]">
                                    {sec.total_count > 0 ? sec.total_count : sec.pending_count > 0 ? `${sec.pending_count}p` : 0}
                                  </span>
                                </NavLink>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Practice, Exams & Study Tools */}
        <div className="space-y-1 border-t border-[#E7DCCB] pt-3">
          <p className="px-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-[#AC9F92]">
            Examinations & Tools
          </p>
          <NavLink to="/practice" className={navLinkClass}>
            <ClipboardCheck className="h-4 w-4 shrink-0" />
            <span>Practice Tests</span>
          </NavLink>
          <NavLink to="/exams" className={navLinkClass}>
            <FileSpreadsheet className="h-4 w-4 shrink-0" />
            <span>Mock Examinations</span>
          </NavLink>
          <NavLink to="/search" className={navLinkClass}>
            <Search className="h-4 w-4 shrink-0" />
            <span>Search Syllabus</span>
          </NavLink>
          <NavLink to="/bookmarks" className={navLinkClass}>
            <Bookmark className="h-4 w-4 shrink-0" />
            <span>Important Questions</span>
          </NavLink>
          <NavLink to="/progress" className={navLinkClass}>
            <BarChart3 className="h-4 w-4 shrink-0" />
            <span>My Progress</span>
          </NavLink>
          <NavLink to="/profile" className={navLinkClass}>
            <User className="h-4 w-4 shrink-0" />
            <span>Profile</span>
          </NavLink>
          {profile?.role === 'admin' && (
            <NavLink to="/admin" className={navLinkClass}>
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Admin Dashboard</span>
            </NavLink>
          )}
        </div>
      </nav>

      {/* Bottom User Footer */}
      {profile && (
        <div className="border-t border-[#E7DCCB] bg-[#FCF4EE] p-3 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E7DCCB] text-xs font-bold text-[#302424]">
              {(profile.full_name || profile.email || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#302424]">
                {profile.full_name || 'Student'}
              </p>
              <p className="truncate text-[11px] text-[#AC9F92]">{profile.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB] transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F0EADA] text-[#302424]">
      {/* Fixed Desktop Sidebar */}
      {!sidebarCollapsedDesktop && (
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 lg:block">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Drawer Sidebar */}
      {sidebarOpenMobile && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#302424]/40"
            onClick={() => setSidebarOpenMobile(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw]">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex min-h-screen flex-col transition-[padding] duration-150 ${
          sidebarCollapsedDesktop ? 'lg:pl-0' : 'lg:pl-72'
        }`}
      >
        {/* Sticky Top Header (solid background avoids backdrop-blur scroll jank) */}
        <header className="sticky top-0 z-20 border-b border-[#E7DCCB] bg-[#FCF4EE]">
          <div className="flex w-full items-center justify-between gap-3 px-4 py-2.5 sm:px-6 sm:py-3">
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSidebarOpenMobile(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-2.5 py-2 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB] lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-4 w-4" />
                <span>Menu</span>
              </button>
              <button
                type="button"
                onClick={() => setSidebarCollapsedDesktop((v) => !v)}
                className="hidden shrink-0 items-center gap-1.5 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-1.5 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB] lg:inline-flex"
                title={sidebarCollapsedDesktop ? 'Open Menu' : 'Close Menu'}
              >
                {sidebarCollapsedDesktop ? (
                  <>
                    <ChevronRight className="h-3.5 w-3.5" />
                    <span>Open Menu</span>
                  </>
                ) : (
                  <>
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Close Menu</span>
                  </>
                )}
              </button>
            </div>

            <p className="flex-1 min-w-0 truncate text-center text-xs sm:text-sm font-semibold text-[#302424]">
              Tamil Nadu Class 10 Science
            </p>

            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Online
              </span>
              {profile?.role === 'admin' && (
                <Link
                  to="/admin"
                  className="hidden sm:inline-flex rounded-lg border border-[#B79E7E] bg-[#E7DCCB]/50 px-3 py-1.5 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB]"
                >
                  Admin
                </Link>
              )}
            </div>
          </div>
        </header>

        <main className="w-full flex-1 px-4 py-4 sm:px-6 sm:py-6">{children}</main>
      </div>
    </div>
  );
}
