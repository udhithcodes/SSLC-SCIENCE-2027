import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  ChevronDown,
  Clock,
  MapPin,
  PlusCircle,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { SchoolRecord } from '../types';

interface SchoolAutocompleteProps {
  selectedSchool: SchoolRecord | null;
  selectedSchoolId?: string | null;
  selectedSchoolNameFallback?: string | null;
  onSelect: (school: SchoolRecord) => void;
  error?: string;
}

export function SchoolAutocomplete({
  selectedSchool,
  selectedSchoolId,
  selectedSchoolNameFallback,
  onSelect,
  error,
}: SchoolAutocompleteProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);

  // "Can't find your school?" request state
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqName, setReqName] = useState('');
  const [reqLocation, setReqLocation] = useState('Sathyamangalam, Erode, Tamil Nadu');
  const [reqDistrict, setReqDistrict] = useState('Erode');
  const [reqManagement, setReqManagement] = useState<'Government' | 'Private'>('Private');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqMessage, setReqMessage] = useState('');
  const [reqError, setReqError] = useState('');

  // Load initial recommended schools + any previously linked school
  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<SchoolRecord[]>('/api/schools')
      .then((list) => {
        if (!active) return;
        setSchools(list);
        setFetchError('');
      })
      .catch((err) => {
        if (active) setFetchError(err?.message || 'Could not load schools list.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Debounced server search when user types (keeps server results in sync)
  useEffect(() => {
    const trimmed = query.trim();
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      const path = trimmed ? `/api/schools?q=${encodeURIComponent(trimmed)}` : '/api/schools';
      apiRequest<SchoolRecord[]>(path)
        .then((list) => {
          setSchools((prev) => {
            const merged = new Map<string, SchoolRecord>();
            for (const s of list) merged.set(s.id, s);
            for (const s of prev) {
              if (!merged.has(s.id) && !trimmed) merged.set(s.id, s);
            }
            return Array.from(merged.values());
          });
        })
        .catch(() => {});
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query, isOpen]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const currentSelected = useMemo(() => {
    if (selectedSchool) return selectedSchool;
    if (selectedSchoolId) {
      return schools.find((s) => s.id === selectedSchoolId) || null;
    }
    return null;
  }, [selectedSchool, selectedSchoolId, schools]);

  // Partial, case-insensitive local filter + deduplication by ID
  const filteredSchools = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? schools.filter(
          (s) =>
            s.school_name.toLowerCase().includes(q) ||
            s.location.toLowerCase().includes(q) ||
            s.district.toLowerCase().includes(q),
        )
      : schools;

    return [...list].sort((a, b) => {
      if (a.is_recommended !== b.is_recommended) return a.is_recommended ? -1 : 1;
      return a.school_name.localeCompare(b.school_name);
    });
  }, [schools, query]);

  const handleSelectSchool = (school: SchoolRecord) => {
    onSelect(school);
    setQuery('');
    setIsOpen(false);
    setShowRequestForm(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setIsOpen(true);
      return;
    }
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, filteredSchools.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      if (activeIndex >= 0 && filteredSchools[activeIndex]) {
        e.preventDefault();
        handleSelectSchool(filteredSchools[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const openRequestPanel = () => {
    setReqName(query.trim());
    setReqError('');
    setReqMessage('');
    setShowRequestForm(true);
    setIsOpen(false);
  };

  const submitSchoolRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqError('');
    setReqMessage('');
    if (reqName.trim().length < 3) {
      setReqError('Please enter your complete school name (at least 3 characters).');
      return;
    }
    if (reqLocation.trim().length < 2) {
      setReqError('Please enter your school city / location.');
      return;
    }

    setReqSubmitting(true);
    try {
      const res = await apiRequest<{ school: SchoolRecord; created: boolean; message: string }>(
        '/api/schools/request',
        {
          method: 'POST',
          body: JSON.stringify({
            school_name: reqName.trim(),
            location: reqLocation.trim(),
            district: reqDistrict.trim() || 'Erode',
            education_board: 'Tamil Nadu State Board',
            classes_offered: 'Classes 6 to 10 (SSLC)',
            management_type: reqManagement,
          }),
        },
      );
      setSchools((prev) => {
        if (prev.some((s) => s.id === res.school.id)) return prev;
        return [res.school, ...prev];
      });
      onSelect(res.school);
      setReqMessage(res.message);
      setQuery('');
      setShowRequestForm(false);
    } catch (err: any) {
      setReqError(err?.message || 'Could not submit school request.');
    } finally {
      setReqSubmitting(false);
    }
  };

  const displayName = currentSelected?.school_name || selectedSchoolNameFallback || '';

  return (
    <div ref={containerRef} className="relative space-y-2">
      {/* Combobox Trigger / Search Input */}
      <div
        className={`relative flex items-center rounded-xl border bg-[#FFFAF5] transition-all ${
          isOpen
            ? 'border-[#302424] ring-2 ring-[#B79E7E]/30'
            : error
            ? 'border-red-400'
            : 'border-[#E7DCCB] hover:border-[#B79E7E]'
        }`}
      >
        <Search className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-[#AC9F92]" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          value={isOpen ? query : query || displayName}
          onFocus={() => {
            setIsOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search Sathyamangalam recommended schools or type your school..."
          className="w-full bg-transparent py-2.5 pl-2.5 pr-16 text-sm text-[#302424] placeholder-[#AC9F92] focus:outline-none"
        />

        <div className="absolute right-2 flex items-center gap-1">
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="rounded-lg p-1 text-[#AC9F92] hover:bg-[#E7DCCB]/50 hover:text-[#302424]"
              aria-label="Clear school search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setIsOpen((prev) => !prev);
              if (!isOpen) {
                setQuery('');
                inputRef.current?.focus();
              }
            }}
            className="rounded-lg p-1 text-[#433333] hover:bg-[#E7DCCB]/50"
            aria-label="Toggle school list"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {/* Selected School Pill Preview when closed */}
      {!isOpen && currentSelected && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] px-3.5 py-2.5 text-xs">
          <div className="flex items-start gap-2 min-w-0">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <div className="min-w-0">
              <p className="font-semibold text-[#302424] truncate">{currentSelected.school_name}</p>
              <p className="text-[11px] text-[#433333] flex items-center gap-1 mt-0.5">
                <MapPin className="h-3 w-3 shrink-0 text-[#B79E7E]" />
                <span className="truncate">{currentSelected.location}</span>
                <span>· {currentSelected.education_board}</span>
              </p>
            </div>
          </div>
          {currentSelected.is_recommended ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
              <ShieldCheck className="h-3 w-3" /> Recommended
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
              <Clock className="h-3 w-3" /> Pending Verification
            </span>
          )}
        </div>
      )}

      {reqMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <Clock className="h-4 w-4 shrink-0" />
          <span>{reqMessage}</span>
        </div>
      )}

      {error && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-red-700">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}

      {/* Dropdown Panel */}
      {isOpen && (
        <div className="absolute left-0 right-0 z-40 mt-1 overflow-hidden rounded-2xl border border-[#E7DCCB] bg-[#FFFAF5] shadow-xl">
          <div className="flex items-center justify-between border-b border-[#E7DCCB] bg-[#FCF4EE] px-3.5 py-2">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#433333]">
              <Sparkles className="h-3.5 w-3.5 text-[#B79E7E]" />
              {query.trim()
                ? `Matching Schools (${filteredSchools.length})`
                : 'Recommended Schools · Sathyamangalam, Erode'}
            </span>
            <span className="text-[11px] text-[#AC9F92]">TN State Board · Class 10 (SSLC)</span>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-[#E7DCCB]/50">
            {loading ? (
              <div className="px-4 py-6 text-center text-xs text-[#AC9F92]">
                Loading verified Sathyamangalam schools...
              </div>
            ) : fetchError ? (
              <div className="px-4 py-4 text-center text-xs text-red-700">{fetchError}</div>
            ) : filteredSchools.length === 0 ? (
              <div className="px-4 py-5 text-center space-y-2">
                <p className="text-xs font-semibold text-[#302424]">
                  No matching Tamil Nadu State Board SSLC school found for "{query}".
                </p>
                <p className="text-[11px] text-[#AC9F92]">
                  Only verified Class 10 Tamil Nadu State Board schools are recommended.
                </p>
                <button
                  type="button"
                  onClick={openRequestPanel}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#302424] px-3.5 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333]"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  Request to Add "{query.trim() || 'Your School'}"
                </button>
              </div>
            ) : (
              filteredSchools.map((school, idx) => {
                const isSelected = currentSelected?.id === school.id || selectedSchoolId === school.id;
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={school.id}
                    type="button"
                    onClick={() => handleSelectSchool(school)}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#E7DCCB]/60'
                        : isActive
                        ? 'bg-[#FCF4EE]'
                        : 'hover:bg-[#FCF4EE]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#302424]">
                          {school.school_name}
                        </span>
                        {school.is_recommended ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                            <ShieldCheck className="h-3 w-3" /> Recommended
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            <Clock className="h-3 w-3" /> Pending Review
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#433333]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-[#B79E7E]" />
                          {school.location}
                        </span>
                        <span className="text-[#AC9F92]">•</span>
                        <span>{school.management_type}</span>
                        <span className="text-[#AC9F92]">•</span>
                        <span className="text-[11px] text-[#433333]">{school.classes_offered}</span>
                      </div>
                    </div>
                    {isSelected && (
                      <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#302424] text-[#FCF4EE]">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Persistent "Can't find your school?" footer */}
          <div className="flex items-center justify-between border-t border-[#E7DCCB] bg-[#FCF4EE] px-4 py-2.5">
            <span className="text-xs text-[#433333]">Can&apos;t find your school?</span>
            <button
              type="button"
              onClick={openRequestPanel}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#302424] px-3 py-1.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333] transition-colors"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Request New School
            </button>
          </div>
        </div>
      )}

      {/* Quick link outside dropdown too */}
      {!isOpen && !showRequestForm && (
        <div className="flex items-center justify-between pt-0.5 text-xs">
          <span className="text-[#AC9F92]">
            Showing verified TN State Board schools in Sathyamangalam first.
          </span>
          <button
            type="button"
            onClick={openRequestPanel}
            className="font-semibold text-[#302424] underline decoration-[#B79E7E] underline-offset-2 hover:text-[#433333]"
          >
            Can&apos;t find your school?
          </button>
        </div>
      )}

      {/* Inline Request New School Form */}
      {showRequestForm && (
        <div className="mt-2 rounded-2xl border border-[#B79E7E] bg-[#FCF4EE] p-4 space-y-3 shadow-sm animate-fade-in">
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-2 font-heading text-sm font-bold text-[#302424]">
              <Building2 className="h-4 w-4 text-[#B79E7E]" />
              Request to Add Your School
            </h4>
            <button
              type="button"
              onClick={() => setShowRequestForm(false)}
              className="rounded-lg p-1 text-[#433333] hover:bg-[#E7DCCB]"
              aria-label="Close school request form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[#433333]">
            Submit your school name and location for administrator verification. Once its{' '}
            <strong>Tamil Nadu State Board</strong> affiliation and <strong>Class 10 (SSLC)</strong>{' '}
            availability are confirmed, it will be added to the recommended list.
          </p>

          <form onSubmit={submitSchoolRequest} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#302424]">
                School Name <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={reqName}
                onChange={(e) => setReqName(e.target.value)}
                placeholder="e.g., Government High School, Bhavani Sagar"
                className="mt-1 w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-sm text-[#302424] focus:border-[#302424] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#302424]">
                  City / Location <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={reqLocation}
                  onChange={(e) => setReqLocation(e.target.value)}
                  placeholder="Town, District, Tamil Nadu"
                  className="mt-1 w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-sm text-[#302424] focus:border-[#302424] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#302424]">
                  District & Management
                </label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={reqDistrict}
                    onChange={(e) => setReqDistrict(e.target.value)}
                    placeholder="District"
                    className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-sm text-[#302424] focus:border-[#302424] focus:outline-none"
                  />
                  <select
                    value={reqManagement}
                    onChange={(e) => setReqManagement(e.target.value as 'Government' | 'Private')}
                    className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-2.5 py-2 text-sm text-[#302424] focus:border-[#302424] focus:outline-none"
                  >
                    <option value="Private">Private</option>
                    <option value="Government">Government</option>
                  </select>
                </div>
              </div>
            </div>

            {reqError && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-red-700">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {reqError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRequestForm(false)}
                className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3.5 py-2 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reqSubmitting}
                className="rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333] disabled:opacity-50"
              >
                {reqSubmitting ? 'Saving Request...' : 'Submit School Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
