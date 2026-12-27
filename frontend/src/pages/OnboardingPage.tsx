import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Edit2,
  GraduationCap,
  Languages,
  LogOut,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../lib/api';
import { invalidateCache } from '../lib/cache';
import { DepartmentRecord, Profile, SchoolRecord } from '../types';
import { BrandLoader } from '../components/BrandLoader';
import { SchoolAutocomplete } from '../components/SchoolAutocomplete';

type StepNumber = 1 | 2 | 3;

interface OnboardingDraft {
  fullName: string;
  dateOfBirth: string;
  gender: string;
  mobileNumber: string;
  cityLocation: string;
  school: SchoolRecord | null;
  schoolId: string;
  department: string;
  mediumOfStudy: 'Tamil' | 'English' | '';
}

const DRAFT_STORAGE_PREFIX = 'sslc_onboarding_draft_';

export function OnboardingPage() {
  const { profile, loading, applyProfileUpdate, signOut } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<StepNumber>(1);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [deptSearch, setDeptSearch] = useState('');
  const [deptOpen, setDeptOpen] = useState(false);

  // Form State (populated from Google auth + verified mobile + saved draft if returning mid-flow)
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [cityLocation, setCityLocation] = useState('');
  const [selectedSchool, setSelectedSchool] = useState<SchoolRecord | null>(null);
  const [schoolId, setSchoolId] = useState('');
  const [department, setDepartment] = useState('');
  const [mediumOfStudy, setMediumOfStudy] = useState<'Tamil' | 'English' | ''>('');

  // Optional inline mobile verification challenge
  const [otpSending, setOtpSending] = useState(false);
  const [otpChallengeToken, setOtpChallengeToken] = useState('');
  const [otpPreviewCode, setOtpPreviewCode] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpVerifiedMobile, setOtpVerifiedMobile] = useState('');
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpMsg, setOtpMsg] = useState('');

  // Validation & Submit
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [completedSuccess, setCompletedSuccess] = useState(false);
  const [initialized, setInitialized] = useState(false);

  // Hydrate initial values from Profile + draft
  useEffect(() => {
    if (!profile || initialized) return;
    let draft: Partial<OnboardingDraft> = {};
    try {
      const raw = sessionStorage.getItem(`${DRAFT_STORAGE_PREFIX}${profile.id}`);
      if (raw) draft = JSON.parse(raw);
    } catch {
      // ignore
    }

    setFullName(draft.fullName ?? profile.full_name ?? '');
    setDateOfBirth(draft.dateOfBirth ?? profile.date_of_birth ?? '');
    setGender(draft.gender ?? profile.gender ?? '');
    // Automatically populate mobile number if already verified (or from draft)
    if (draft.mobileNumber !== undefined) {
      setMobileNumber(draft.mobileNumber);
    } else if (profile.mobile_verified && profile.mobile_number) {
      setMobileNumber(profile.mobile_number);
    } else {
      setMobileNumber(profile.mobile_number || '');
    }
    if (profile.mobile_verified && profile.mobile_number) {
      setOtpVerifiedMobile(profile.mobile_number);
    }
    setCityLocation(draft.cityLocation ?? profile.city_location ?? '');
    if (draft.school) setSelectedSchool(draft.school);
    setSchoolId(draft.schoolId ?? profile.school_id ?? '');
    setDepartment(draft.department ?? profile.department ?? '');
    setMediumOfStudy(
      (draft.mediumOfStudy as 'Tamil' | 'English' | '') ||
        ((profile.medium_of_study as 'Tamil' | 'English' | '') ?? ''),
    );
    setInitialized(true);
  }, [profile, initialized]);

  // Persist draft across steps & accidental reloads
  useEffect(() => {
    if (!profile || !initialized || completedSuccess) return;
    try {
      const draft: OnboardingDraft = {
        fullName,
        dateOfBirth,
        gender,
        mobileNumber,
        cityLocation,
        school: selectedSchool,
        schoolId,
        department,
        mediumOfStudy,
      };
      sessionStorage.setItem(`${DRAFT_STORAGE_PREFIX}${profile.id}`, JSON.stringify(draft));
    } catch {
      // ignore
    }
  }, [
    profile,
    initialized,
    completedSuccess,
    fullName,
    dateOfBirth,
    gender,
    mobileNumber,
    cityLocation,
    selectedSchool,
    schoolId,
    department,
    mediumOfStudy,
  ]);

  // Load admin-configurable departments
  useEffect(() => {
    if (!profile) return;
    apiRequest<DepartmentRecord[]>('/api/departments')
      .then((list) => {
        setDepartments(list);
      })
      .catch(() => {});
  }, [profile]);

  const filteredDepartments = useMemo(() => {
    const q = deptSearch.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.school_level.toLowerCase().includes(q),
    );
  }, [departments, deptSearch]);

  if (loading && !profile) {
    return <BrandLoader />;
  }
  if (!loading && !profile) {
    return <Navigate to="/login" replace />;
  }
  if (!loading && profile && !profile.needs_onboarding && !completedSuccess) {
    return <Navigate to="/dashboard" replace />;
  }
  if (!profile) return null;

  const normalizedDigits = mobileNumber.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
  const isMobileCurrentlyVerified =
    (profile.mobile_verified && profile.mobile_number === normalizedDigits) ||
    (otpVerifiedMobile !== '' && otpVerifiedMobile === normalizedDigits);

  const validateStep1 = (): boolean => {
    const errs: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      errs.fullName = 'Please enter your full name (minimum 2 characters).';
    }
    if (!dateOfBirth) {
      errs.dateOfBirth = 'Date of Birth is required.';
    } else {
      const dob = new Date(dateOfBirth);
      const now = new Date();
      const age = (now.getTime() - dob.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
      if (Number.isNaN(dob.getTime()) || dob >= now || age < 8 || age > 45) {
        errs.dateOfBirth = 'Please select a valid student Date of Birth.';
      }
    }
    if (!/^[6-9]\d{9}$/.test(normalizedDigits)) {
      errs.mobileNumber = 'Please enter a valid 10-digit Indian mobile number.';
    }
    if (!profile.email) {
      errs.email = 'Email address is required.';
    }
    if (cityLocation.trim().length < 2) {
      errs.cityLocation = 'City / Location is required.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateStep2 = (): boolean => {
    const errs: Record<string, string> = {};
    if (!schoolId) {
      errs.school = 'Please select your school or request to add it.';
    }
    if (!department.trim()) {
      errs.department = 'Please select your academic department.';
    }
    if (mediumOfStudy !== 'Tamil' && mediumOfStudy !== 'English') {
      errs.mediumOfStudy = 'Please choose your Medium of Study (Tamil or English).';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNextFromStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateStep1()) {
      setFieldErrors({});
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleNextFromStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateStep2()) {
      setFieldErrors({});
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSendOtp = async () => {
    setOtpMsg('');
    if (!/^[6-9]\d{9}$/.test(normalizedDigits)) {
      setFieldErrors((prev) => ({
        ...prev,
        mobileNumber: 'Enter a valid 10-digit mobile number first to verify.',
      }));
      return;
    }
    setOtpSending(true);
    try {
      const res = await apiRequest<{
        sent: boolean;
        mobile_number: string;
        challenge_token: string;
        preview_code: string;
        message: string;
      }>('/api/onboarding/mobile/send-code', {
        method: 'POST',
        body: JSON.stringify({ mobile_number: normalizedDigits }),
      });
      setOtpChallengeToken(res.challenge_token);
      setOtpPreviewCode(res.preview_code);
      setOtpInput('');
      setOtpMsg(res.message);
    } catch (err: any) {
      setFieldErrors((prev) => ({
        ...prev,
        mobileNumber: err?.message || 'Could not start verification.',
      }));
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpChallengeToken || !otpInput.trim()) return;
    setOtpVerifying(true);
    try {
      const res = await apiRequest<{ verified: boolean; mobile_number: string; message: string }>(
        '/api/onboarding/mobile/verify-code',
        {
          method: 'POST',
          body: JSON.stringify({
            mobile_number: normalizedDigits,
            challenge_token: otpChallengeToken,
            code: otpInput.trim(),
          }),
        },
      );
      if (res.verified) {
        setOtpVerifiedMobile(res.mobile_number);
        setOtpChallengeToken('');
        setOtpPreviewCode('');
        setOtpInput('');
        setOtpMsg(res.message);
      }
    } catch (err: any) {
      setOtpMsg(err?.message || 'Invalid verification code.');
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleCompleteOnboarding = async () => {
    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }

    setSubmitError('');
    setSubmitting(true);
    try {
      const updated = await apiRequest<Profile>('/api/onboarding/complete', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName.trim(),
          date_of_birth: dateOfBirth,
          gender: gender || null,
          mobile_number: normalizedDigits,
          city_location: cityLocation.trim(),
          school_id: schoolId,
          department: department.trim(),
          medium_of_study: mediumOfStudy,
        }),
      });
      try {
        sessionStorage.removeItem(`${DRAFT_STORAGE_PREFIX}${profile.id}`);
      } catch {
        // ignore
      }
      invalidateCache('dashboard');
      applyProfileUpdate(updated);
      setCompletedSuccess(true);
      window.setTimeout(() => {
        navigate('/dashboard', { replace: true });
      }, 1500);
    } catch (err: any) {
      setSubmitError(err?.message || 'Could not complete onboarding. Please review your details.');
    } finally {
      setSubmitting(false);
    }
  };

  const maxDob = new Date(Date.now() - 8 * 365.25 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0];

  const stepsMeta = [
    { num: 1 as StepNumber, title: 'Personal Information', subtitle: 'Your basic details', icon: User },
    { num: 2 as StepNumber, title: 'Academic Information', subtitle: 'School & study stream', icon: GraduationCap },
    { num: 3 as StepNumber, title: 'Review & Complete', subtitle: 'Confirm and start', icon: CheckCircle2 },
  ];

  const progressWidth = step === 1 ? '33%' : step === 2 ? '67%' : '100%';

  return (
    <div className="min-h-screen bg-[#F0EADA] text-[#302424] flex flex-col">
      {/* Top Minimal Header */}
      <header className="border-b border-[#E7DCCB] bg-[#FCF4EE]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#302424] p-1 shadow-sm">
              <img src="/logo.png" alt="Magizh Technologies" className="h-full w-full object-contain" />
            </div>
            <div>
              <p className="font-heading text-sm font-bold leading-tight text-[#302424]">
                Magizh Technologies
              </p>
              <p className="text-[11px] font-medium text-[#433333]">
                10th Standard Science · Student Onboarding
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-block rounded-full border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-1 text-xs font-medium text-[#433333]">
              {profile.email}
            </span>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-1.5 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB] transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Onboarding Card */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-6 sm:px-6 sm:py-10">
        {completedSuccess ? (
          <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-8 sm:p-12 text-center shadow-lg animate-fade-in">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 shadow-sm">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h1 className="mt-5 font-heading text-2xl font-bold text-[#302424] sm:text-3xl">
              Welcome aboard, {fullName.split(' ')[0]}!
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#433333]">
              Your Student Profile is complete and saved. Redirecting you to your 10th Standard Science Dashboard...
            </p>
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => navigate('/dashboard', { replace: true })}
                className="inline-flex items-center gap-2 rounded-xl bg-[#302424] px-6 py-3 text-sm font-semibold text-[#FCF4EE] hover:bg-[#433333] transition-colors"
              >
                Go to Dashboard Now
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>
        ) : (
          <div className="space-y-6 animate-fade-in">
            {/* Attractive Hero Progress Stepper Banner */}
            <section className="rounded-2xl bg-[#302424] p-5 text-[#FCF4EE] shadow-md sm:p-7">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#E7DCCB]">
                    <Sparkles className="h-3 w-3 text-[#B79E7E]" />
                    First Login Setup · Step {step} of 3
                  </span>
                  <h1 className="mt-2 font-heading text-xl font-bold text-[#FFFAF5] sm:text-2xl">
                    Let&apos;s personalise your SSLC Science workspace
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-[#E7DCCB]/90">
                    Takes less than a minute. You can update any details later in Profile Settings.
                  </p>
                </div>
              </div>

              {/* Step Progress Bar */}
              <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[#B79E7E] transition-all duration-300"
                  style={{ width: progressWidth }}
                />
              </div>

              {/* Step Pills */}
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {stepsMeta.map((s) => {
                  const Icon = s.icon;
                  const isCurrent = step === s.num;
                  const isDone = step > s.num;
                  return (
                    <button
                      key={s.num}
                      type="button"
                      disabled={s.num > step}
                      onClick={() => {
                        if (s.num < step) setStep(s.num);
                      }}
                      className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all ${
                        isCurrent
                          ? 'bg-[#FFFAF5] text-[#302424] shadow-sm'
                          : isDone
                          ? 'bg-white/10 text-[#FCF4EE] hover:bg-white/15 cursor-pointer'
                          : 'bg-white/[0.04] text-[#AC9F92] cursor-default'
                      }`}
                    >
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          isCurrent
                            ? 'bg-[#302424] text-[#FCF4EE]'
                            : isDone
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-white/10 text-[#AC9F92]'
                        }`}
                      >
                        {isDone ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">
                          {s.num <= 2 ? `Step ${s.num}: ` : ''}
                          {s.title}
                        </p>
                        <p
                          className={`text-[11px] truncate ${
                            isCurrent ? 'text-[#433333]' : 'text-[#E7DCCB]/75'
                          }`}
                        >
                          {s.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Step Form Card */}
            <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-5 shadow-sm sm:p-8">
              {/* STEP 1: PERSONAL INFORMATION */}
              {step === 1 && (
                <form onSubmit={handleNextFromStep1} noValidate className="space-y-5">
                  <div className="border-b border-[#E7DCCB] pb-4">
                    <h2 className="font-heading text-lg font-bold text-[#302424]">
                      Step 1: Personal Information
                    </h2>
                    <p className="mt-0.5 text-xs text-[#433333]">
                      Verify your contact and personal details. Fields marked with{' '}
                      <span className="font-semibold text-red-600">*</span> are required.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    {/* Full Name */}
                    <div>
                      <label className="block text-xs font-semibold text-[#302424]">
                        Full Name <span className="text-red-600">*</span>
                      </label>
                      <div className="relative mt-1.5">
                        <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#AC9F92]" />
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Enter your full name"
                          className={`w-full rounded-xl border bg-[#FFFAF5] py-2.5 pl-10 pr-3.5 text-sm text-[#302424] focus:outline-none ${
                            fieldErrors.fullName
                              ? 'border-red-400'
                              : 'border-[#E7DCCB] focus:border-[#302424]'
                          }`}
                        />
                      </div>
                      {fieldErrors.fullName && (
                        <p className="mt-1 text-xs text-red-700">{fieldErrors.fullName}</p>
                      )}
                    </div>

                    {/* Email Address (Auto-populated from registration) */}
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-[#302424]">
                          Email Address <span className="text-red-600">*</span>
                        </label>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
                          <ShieldCheck className="h-3 w-3" /> Google Verified
                        </span>
                      </div>
                      <div className="relative mt-1.5">
                        <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#AC9F92]" />
                        <input
                          type="email"
                          value={profile.email}
                          readOnly
                          className="w-full cursor-not-allowed rounded-xl border border-[#E7DCCB] bg-[#F0EADA]/70 py-2.5 pl-10 pr-3.5 text-sm text-[#433333]"
                        />
                      </div>
                    </div>

                    {/* Date of Birth */}
                    <div>
                      <label className="block text-xs font-semibold text-[#302424]">
                        Date of Birth <span className="text-red-600">*</span>
                      </label>
                      <div className="relative mt-1.5">
                        <Calendar className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#AC9F92]" />
                        <input
                          type="date"
                          max={maxDob}
                          min="1985-01-01"
                          value={dateOfBirth}
                          onChange={(e) => setDateOfBirth(e.target.value)}
                          className={`w-full rounded-xl border bg-[#FFFAF5] py-2.5 pl-10 pr-3.5 text-sm text-[#302424] focus:outline-none ${
                            fieldErrors.dateOfBirth
                              ? 'border-red-400'
                              : 'border-[#E7DCCB] focus:border-[#302424]'
                          }`}
                        />
                      </div>
                      {fieldErrors.dateOfBirth && (
                        <p className="mt-1 text-xs text-red-700">{fieldErrors.dateOfBirth}</p>
                      )}
                    </div>

                    {/* Gender (Optional) */}
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-[#302424]">
                          Gender
                        </label>
                        <span className="text-[11px] text-[#AC9F92]">Optional</span>
                      </div>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3.5 py-2.5 text-sm text-[#302424] focus:border-[#302424] focus:outline-none"
                      >
                        <option value="">Select gender (optional)</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Prefer not to say">Prefer not to say</option>
                      </select>
                    </div>

                    {/* Mobile Number */}
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-[#302424]">
                          Mobile Number <span className="text-red-600">*</span>
                        </label>
                        {isMobileCurrentlyVerified ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
                            <ShieldCheck className="h-3 w-3" /> Verified
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={handleSendOtp}
                            disabled={otpSending}
                            className="text-[11px] font-semibold text-[#302424] underline decoration-[#B79E7E] hover:text-[#433333]"
                          >
                            {otpSending ? 'Sending...' : 'Verify Number'}
                          </button>
                        )}
                      </div>
                      <div className="relative mt-1.5 flex items-center">
                        <Phone className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#AC9F92]" />
                        <span className="pointer-events-none absolute left-10 text-xs font-semibold text-[#AC9F92]">
                          +91
                        </span>
                        <input
                          type="tel"
                          inputMode="numeric"
                          maxLength={14}
                          value={mobileNumber}
                          onChange={(e) => setMobileNumber(e.target.value)}
                          placeholder="98765 43210"
                          className={`w-full rounded-xl border bg-[#FFFAF5] py-2.5 pl-20 pr-3.5 text-sm text-[#302424] focus:outline-none ${
                            fieldErrors.mobileNumber
                              ? 'border-red-400'
                              : 'border-[#E7DCCB] focus:border-[#302424]'
                          }`}
                        />
                      </div>
                      {fieldErrors.mobileNumber && (
                        <p className="mt-1 text-xs text-red-700">{fieldErrors.mobileNumber}</p>
                      )}

                      {otpChallengeToken && !isMobileCurrentlyVerified && (
                        <div className="mt-2 rounded-xl border border-[#B79E7E] bg-[#FFFAF5] p-3 space-y-2 text-xs">
                          <p className="text-[#433333]">
                            Verification code:{' '}
                            <strong className="rounded bg-[#E7DCCB]/60 px-1.5 py-0.5 text-[#302424]">
                              {otpPreviewCode}
                            </strong>
                          </p>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={otpInput}
                              onChange={(e) => setOtpInput(e.target.value)}
                              placeholder="Enter 6-digit code"
                              className="flex-1 rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={handleVerifyOtp}
                              disabled={otpVerifying}
                              className="rounded-lg bg-[#302424] px-3 py-1.5 text-xs font-semibold text-[#FCF4EE]"
                            >
                              {otpVerifying ? '...' : 'Confirm'}
                            </button>
                          </div>
                        </div>
                      )}
                      {otpMsg && <p className="mt-1 text-[11px] text-emerald-800">{otpMsg}</p>}
                    </div>

                    {/* City / Location */}
                    <div>
                      <label className="block text-xs font-semibold text-[#302424]">
                        City / Location <span className="text-red-600">*</span>
                      </label>
                      <div className="relative mt-1.5">
                        <MapPin className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#AC9F92]" />
                        <input
                          type="text"
                          value={cityLocation}
                          onChange={(e) => setCityLocation(e.target.value)}
                          placeholder="e.g., Sathyamangalam, Erode"
                          className={`w-full rounded-xl border bg-[#FFFAF5] py-2.5 pl-10 pr-3.5 text-sm text-[#302424] focus:outline-none ${
                            fieldErrors.cityLocation
                              ? 'border-red-400'
                              : 'border-[#E7DCCB] focus:border-[#302424]'
                          }`}
                        />
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {['Sathyamangalam, Erode', 'Erode', 'Gobichettipalayam'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setCityLocation(preset)}
                            className="rounded-full border border-[#E7DCCB] bg-[#FFFAF5] px-2.5 py-0.5 text-[11px] text-[#433333] hover:bg-[#E7DCCB]"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      {fieldErrors.cityLocation && (
                        <p className="mt-1 text-xs text-red-700">{fieldErrors.cityLocation}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end border-t border-[#E7DCCB] pt-5">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 rounded-xl bg-[#302424] px-6 py-2.5 text-sm font-semibold text-[#FCF4EE] hover:bg-[#433333] transition-colors"
                    >
                      <span>Next: Academic Information</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 2: ACADEMIC INFORMATION */}
              {step === 2 && (
                <form onSubmit={handleNextFromStep2} noValidate className="space-y-6">
                  <div className="border-b border-[#E7DCCB] pb-4">
                    <h2 className="font-heading text-lg font-bold text-[#302424]">
                      Step 2: Academic Information
                    </h2>
                    <p className="mt-0.5 text-xs text-[#433333]">
                      Choose your Tamil Nadu State Board school, stream/department, and medium of study.
                    </p>
                  </div>

                  {/* School Searchable Autocomplete */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#302424]">
                      School Name <span className="text-red-600">*</span>
                    </label>
                    <SchoolAutocomplete
                      selectedSchool={selectedSchool}
                      selectedSchoolId={schoolId}
                      onSelect={(school) => {
                        setSelectedSchool(school);
                        setSchoolId(school.id);
                        setFieldErrors((prev) => ({ ...prev, school: '' }));
                      }}
                      error={fieldErrors.school}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    {/* Department (Searchable / Configurable Dropdown) */}
                    <div className="relative">
                      <label className="block text-xs font-semibold text-[#302424]">
                        Department / Academic Stream <span className="text-red-600">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setDeptOpen((v) => !v)}
                        className={`mt-1.5 flex w-full items-center justify-between rounded-xl border bg-[#FFFAF5] px-3.5 py-2.5 text-left text-sm transition-colors ${
                          fieldErrors.department
                            ? 'border-red-400'
                            : 'border-[#E7DCCB] hover:border-[#B79E7E]'
                        }`}
                      >
                        <span className={department ? 'font-medium text-[#302424]' : 'text-[#AC9F92]'}>
                          {department || 'Select department'}
                        </span>
                        <BookOpen className="h-4 w-4 text-[#AC9F92]" />
                      </button>

                      {deptOpen && (
                        <div className="absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] shadow-lg">
                          <div className="border-b border-[#E7DCCB] bg-[#FCF4EE] p-2">
                            <input
                              type="text"
                              value={deptSearch}
                              onChange={(e) => setDeptSearch(e.target.value)}
                              placeholder="Filter departments..."
                              className="w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-2.5 py-1.5 text-xs text-[#302424] focus:outline-none"
                            />
                          </div>
                          <div className="max-h-56 overflow-y-auto divide-y divide-[#E7DCCB]/50">
                            {filteredDepartments.map((dept) => (
                              <button
                                key={dept.id}
                                type="button"
                                onClick={() => {
                                  setDepartment(dept.name);
                                  setDeptSearch('');
                                  setDeptOpen(false);
                                  setFieldErrors((prev) => ({ ...prev, department: '' }));
                                }}
                                className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left hover:bg-[#FCF4EE] ${
                                  department === dept.name ? 'bg-[#E7DCCB]/50' : ''
                                }`}
                              >
                                <div>
                                  <p className="text-sm font-semibold text-[#302424]">{dept.name}</p>
                                  <p className="text-[11px] text-[#AC9F92]">{dept.school_level}</p>
                                </div>
                                {department === dept.name && (
                                  <CheckCircle2 className="h-4 w-4 text-[#302424]" />
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {fieldErrors.department && (
                        <p className="mt-1 text-xs text-red-700">{fieldErrors.department}</p>
                      )}
                    </div>

                    {/* Medium of Study */}
                    <div>
                      <label className="block text-xs font-semibold text-[#302424]">
                        Medium of Study <span className="text-red-600">*</span>
                      </label>
                      <div className="relative mt-1.5">
                        <Languages className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#AC9F92]" />
                        <select
                          value={mediumOfStudy}
                          onChange={(e) => {
                            setMediumOfStudy(e.target.value as 'Tamil' | 'English' | '');
                            setFieldErrors((prev) => ({ ...prev, mediumOfStudy: '' }));
                          }}
                          className={`w-full rounded-xl border bg-[#FFFAF5] py-2.5 pl-10 pr-3.5 text-sm text-[#302424] focus:outline-none ${
                            fieldErrors.mediumOfStudy
                              ? 'border-red-400'
                              : 'border-[#E7DCCB] focus:border-[#302424]'
                          }`}
                        >
                          <option value="">Select medium of study</option>
                          <option value="Tamil">Tamil</option>
                          <option value="English">English</option>
                        </select>
                      </div>
                      {fieldErrors.mediumOfStudy && (
                        <p className="mt-1 text-xs text-red-700">{fieldErrors.mediumOfStudy}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#E7DCCB] pt-5">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-4 py-2.5 text-sm font-semibold text-[#302424] hover:bg-[#E7DCCB] transition-colors"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Back</span>
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 rounded-xl bg-[#302424] px-6 py-2.5 text-sm font-semibold text-[#FCF4EE] hover:bg-[#433333] transition-colors"
                    >
                      <span>Review Details</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 3: FINAL REVIEW SCREEN */}
              {step === 3 && (
                <div className="space-y-6">
                  <div className="border-b border-[#E7DCCB] pb-4">
                    <h2 className="font-heading text-lg font-bold text-[#302424]">
                      Review Your Profile Details
                    </h2>
                    <p className="mt-0.5 text-xs text-[#433333]">
                      Please double-check your personal and academic information before completing setup.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {/* Personal Summary */}
                    <div className="rounded-2xl border border-[#E7DCCB] bg-[#FFFAF5] p-5 space-y-3">
                      <div className="flex items-center justify-between border-b border-[#E7DCCB] pb-2.5">
                        <h3 className="flex items-center gap-2 font-heading text-sm font-bold text-[#302424]">
                          <User className="h-4 w-4 text-[#B79E7E]" />
                          Personal Information
                        </h3>
                        <button
                          type="button"
                          onClick={() => setStep(1)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-2.5 py-1 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB]"
                        >
                          <Edit2 className="h-3 w-3" /> Edit
                        </button>
                      </div>
                      <dl className="space-y-2 text-xs">
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#AC9F92]">Full Name</dt>
                          <dd className="font-semibold text-[#302424] text-right">{fullName}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#AC9F92]">Date of Birth</dt>
                          <dd className="font-semibold text-[#302424] text-right">{dateOfBirth}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#AC9F92]">Gender</dt>
                          <dd className="font-semibold text-[#302424] text-right">
                            {gender || 'Not specified'}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#AC9F92]">Mobile Number</dt>
                          <dd className="font-semibold text-[#302424] text-right">
                            +91 {normalizedDigits}{' '}
                            {isMobileCurrentlyVerified && (
                              <span className="ml-1 text-emerald-700">(Verified)</span>
                            )}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#AC9F92]">Email</dt>
                          <dd className="font-semibold text-[#302424] text-right truncate">
                            {profile.email}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#AC9F92]">City / Location</dt>
                          <dd className="font-semibold text-[#302424] text-right">{cityLocation}</dd>
                        </div>
                      </dl>
                    </div>

                    {/* Academic Summary */}
                    <div className="rounded-2xl border border-[#E7DCCB] bg-[#FFFAF5] p-5 space-y-3">
                      <div className="flex items-center justify-between border-b border-[#E7DCCB] pb-2.5">
                        <h3 className="flex items-center gap-2 font-heading text-sm font-bold text-[#302424]">
                          <GraduationCap className="h-4 w-4 text-[#B79E7E]" />
                          Academic Information
                        </h3>
                        <button
                          type="button"
                          onClick={() => setStep(2)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-2.5 py-1 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB]"
                        >
                          <Edit2 className="h-3 w-3" /> Edit
                        </button>
                      </div>
                      <dl className="space-y-2.5 text-xs">
                        <div>
                          <dt className="text-[#AC9F92]">School</dt>
                          <dd className="mt-0.5 font-semibold text-[#302424]">
                            {selectedSchool?.school_name || 'Selected School'}
                          </dd>
                          {selectedSchool?.location && (
                            <dd className="text-[11px] text-[#433333]">{selectedSchool.location}</dd>
                          )}
                          {selectedSchool && !selectedSchool.is_recommended && (
                            <dd className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                              Pending Admin Verification
                            </dd>
                          )}
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#AC9F92]">Department</dt>
                          <dd className="font-semibold text-[#302424] text-right">{department}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#AC9F92]">Medium of Study</dt>
                          <dd className="font-semibold text-[#302424] text-right">
                            {mediumOfStudy} Medium
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  {submitError && (
                    <div className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-900">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between border-t border-[#E7DCCB] pt-5">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      disabled={submitting}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-4 py-2.5 text-sm font-semibold text-[#302424] hover:bg-[#E7DCCB] transition-colors"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Back</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCompleteOnboarding}
                      disabled={submitting}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#302424] px-7 py-3 text-sm font-semibold text-[#FCF4EE] shadow-md hover:bg-[#433333] disabled:opacity-60 transition-colors"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{submitting ? 'Saving Profile...' : 'Complete Profile'}</span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
