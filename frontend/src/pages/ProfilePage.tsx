import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  GraduationCap,
  Languages,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  User,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { getStaleCached, invalidateCache, setCached } from '../lib/cache';
import { useAuth } from '../contexts/AuthContext';
import { DepartmentRecord, ExamHistoryItem, Profile, SchoolRecord } from '../types';
import { SchoolAutocomplete } from '../components/SchoolAutocomplete';

export function ProfilePage() {
  const { profile, applyProfileUpdate, signOut } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [dateOfBirth, setDateOfBirth] = useState(profile?.date_of_birth || '');
  const [gender, setGender] = useState(profile?.gender || '');
  const [mobileNumber, setMobileNumber] = useState(profile?.mobile_number || '');
  const [cityLocation, setCityLocation] = useState(profile?.city_location || '');
  const [selectedSchool, setSelectedSchool] = useState<SchoolRecord | null>(null);
  const [schoolId, setSchoolId] = useState(profile?.school_id || '');
  const [department, setDepartment] = useState(profile?.department || '');
  const [mediumOfStudy, setMediumOfStudy] = useState(profile?.medium_of_study || '');
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);

  // Mobile OTP verification if changed
  const [otpSending, setOtpSending] = useState(false);
  const [otpChallengeToken, setOtpChallengeToken] = useState('');
  const [otpPreviewCode, setOtpPreviewCode] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpMsg, setOtpMsg] = useState('');

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [history, setHistory] = useState<ExamHistoryItem[]>(
    () => getStaleCached<ExamHistoryItem[]>('exam_history')?.data ?? [],
  );

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name || '');
    setDateOfBirth(profile.date_of_birth || '');
    setGender(profile.gender || '');
    setMobileNumber(profile.mobile_number || '');
    setCityLocation(profile.city_location || '');
    setSchoolId(profile.school_id || '');
    setDepartment(profile.department || '');
    setMediumOfStudy(profile.medium_of_study || '');
  }, [profile]);

  useEffect(() => {
    apiRequest<DepartmentRecord[]>('/api/departments')
      .then(setDepartments)
      .catch(() => {});

    const cached = getStaleCached<ExamHistoryItem[]>('exam_history');
    if (cached?.data) setHistory(cached.data);
    if (!cached?.isFresh) {
      apiRequest<ExamHistoryItem[]>('/api/exams/history')
        .then((h) => {
          setCached('exam_history', h);
          setHistory(h);
        })
        .catch(() => {});
    }
  }, []);

  if (!profile) return null;

  const normalizedDigits = mobileNumber.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
  const isMobileVerified = Boolean(
    profile.mobile_verified && profile.mobile_number === normalizedDigits,
  );

  const handleSendOtp = async () => {
    setErrorMsg('');
    setOtpMsg('');
    if (!/^[6-9]\d{9}$/.test(normalizedDigits)) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number to verify.');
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
      setErrorMsg(err?.message || 'Could not send verification code.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpChallengeToken || !otpInput.trim()) return;
    setOtpVerifying(true);
    setErrorMsg('');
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
        applyProfileUpdate({
          ...profile,
          mobile_number: res.mobile_number,
          mobile_verified: true,
        });
        setOtpChallengeToken('');
        setOtpPreviewCode('');
        setOtpInput('');
        setOtpMsg(res.message);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Invalid verification code.');
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setErrorMsg('');

    try {
      const payload: Record<string, unknown> = {
        full_name: fullName.trim(),
        gender: gender || '',
      };
      if (dateOfBirth) payload.date_of_birth = dateOfBirth;
      if (normalizedDigits) payload.mobile_number = normalizedDigits;
      if (cityLocation.trim()) payload.city_location = cityLocation.trim();
      if (schoolId) payload.school_id = schoolId;
      if (department) payload.department = department;
      if (mediumOfStudy) payload.medium_of_study = mediumOfStudy;

      const updated = await apiRequest<Profile>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      applyProfileUpdate(updated);
      invalidateCache('dashboard');
      setMessage('Profile settings updated successfully.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const maxDob = new Date(Date.now() - 8 * 365.25 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#302424] text-[#FCF4EE]">
              <User className="h-7 w-7" />
            </div>
            <div>
              <h1 className="font-heading text-2xl font-bold text-[#302424]">
                {profile.full_name || 'Student'}
              </h1>
              <p className="text-sm text-[#433333]">{profile.email}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="inline-block rounded-md bg-[#E7DCCB] px-2 py-0.5 text-xs font-semibold capitalize text-[#302424]">
                  {profile.role}
                </span>
                {profile.school_name && (
                  <span className="inline-block rounded-md bg-[#FFFAF5] border border-[#E7DCCB] px-2 py-0.5 text-xs font-medium text-[#433333]">
                    {profile.school_name}
                  </span>
                )}
                {profile.medium_of_study && (
                  <span className="inline-block rounded-md bg-[#FFFAF5] border border-[#E7DCCB] px-2 py-0.5 text-xs font-medium text-[#433333]">
                    {profile.medium_of_study} Medium
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-2 rounded-xl border border-[#302424] bg-[#FFFAF5] px-4 py-2 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB]"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>

        {/* Full Personal & Academic Profile Settings Form */}
        <form onSubmit={handleSave} className="mt-6 space-y-6 border-t border-[#E7DCCB] pt-6">
          {/* Personal Settings */}
          <div className="space-y-4">
            <h2 className="flex items-center gap-2 font-heading text-base font-bold text-[#302424]">
              <User className="h-4 w-4 text-[#B79E7E]" />
              Personal Information
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3.5 py-2.5 text-sm text-[#302424] focus:border-[#302424] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                    Email Address
                  </label>
                  <span className="text-[11px] font-medium text-emerald-700">Verified</span>
                </div>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#AC9F92]" />
                  <input
                    type="email"
                    value={profile.email}
                    readOnly
                    className="w-full cursor-not-allowed rounded-xl border border-[#E7DCCB] bg-[#F0EADA]/70 py-2.5 pl-9 pr-3 text-sm text-[#433333]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                  Date of Birth
                </label>
                <div className="relative mt-1.5">
                  <Calendar className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#AC9F92]" />
                  <input
                    type="date"
                    max={maxDob}
                    min="1985-01-01"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] py-2.5 pl-9 pr-3 text-sm text-[#302424] focus:border-[#302424] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                  Gender (Optional)
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3.5 py-2.5 text-sm text-[#302424] focus:border-[#302424] focus:outline-none"
                >
                  <option value="">Not specified</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                    Mobile Number
                  </label>
                  {isMobileVerified ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <ShieldCheck className="h-3 w-3" /> Verified
                    </span>
                  ) : normalizedDigits ? (
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={otpSending}
                      className="text-[11px] font-semibold text-[#302424] underline hover:text-[#433333]"
                    >
                      {otpSending ? 'Sending...' : 'Verify Mobile'}
                    </button>
                  ) : null}
                </div>
                <div className="relative mt-1.5">
                  <Phone className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#AC9F92]" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={14}
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] py-2.5 pl-9 pr-3 text-sm text-[#302424] focus:border-[#302424] focus:outline-none"
                  />
                </div>
                {otpChallengeToken && !isMobileVerified && (
                  <div className="mt-2 rounded-xl border border-[#B79E7E] bg-[#FFFAF5] p-2.5 space-y-2 text-xs">
                    <p className="text-[#433333]">
                      Code: <strong>{otpPreviewCode}</strong>
                    </p>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value)}
                        placeholder="6-digit code"
                        className="flex-1 rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleVerifyOtp}
                        disabled={otpVerifying}
                        className="rounded-lg bg-[#302424] px-2.5 py-1 text-xs font-semibold text-[#FCF4EE]"
                      >
                        Verify
                      </button>
                    </div>
                  </div>
                )}
                {otpMsg && <p className="mt-1 text-[11px] text-emerald-800">{otpMsg}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                  City / Location
                </label>
                <div className="relative mt-1.5">
                  <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#AC9F92]" />
                  <input
                    type="text"
                    value={cityLocation}
                    onChange={(e) => setCityLocation(e.target.value)}
                    placeholder="e.g., Sathyamangalam, Erode"
                    className="w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] py-2.5 pl-9 pr-3 text-sm text-[#302424] focus:border-[#302424] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Academic Settings */}
          <div className="space-y-4 border-t border-[#E7DCCB] pt-5">
            <h2 className="flex items-center gap-2 font-heading text-base font-bold text-[#302424]">
              <GraduationCap className="h-4 w-4 text-[#B79E7E]" />
              Academic Information
            </h2>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                  School
                </label>
                <SchoolAutocomplete
                  selectedSchool={selectedSchool}
                  selectedSchoolId={schoolId}
                  selectedSchoolNameFallback={profile.school_name}
                  onSelect={(s) => {
                    setSelectedSchool(s);
                    setSchoolId(s.id);
                  }}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                    Department
                  </label>
                  <div className="relative mt-1.5">
                    <BookOpen className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#AC9F92]" />
                    <select
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] py-2.5 pl-9 pr-3 text-sm text-[#302424] focus:border-[#302424] focus:outline-none"
                    >
                      <option value="">Select department</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                      {department && !departments.some((d) => d.name === department) && (
                        <option value={department}>{department}</option>
                      )}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                    Medium of Study
                  </label>
                  <div className="relative mt-1.5">
                    <Languages className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#AC9F92]" />
                    <select
                      value={mediumOfStudy}
                      onChange={(e) => setMediumOfStudy(e.target.value)}
                      className="w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] py-2.5 pl-9 pr-3 text-sm text-[#302424] focus:border-[#302424] focus:outline-none"
                    >
                      <option value="">Select medium</option>
                      <option value="Tamil">Tamil</option>
                      <option value="English">English</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
              <span>{errorMsg}</span>
            </div>
          )}

          {message && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>{message}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#302424] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333] disabled:opacity-60 transition-colors"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving Changes...' : 'Save Profile Settings'}</span>
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
        <h2 className="font-heading text-lg font-bold text-[#302424]">
          Examination History ({history.length})
        </h2>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-[#AC9F92]">No tests completed yet.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {history.map((item) => (
              <Link
                key={item.result_id}
                to={`/exam/${item.attempt_id}/result`}
                className="flex items-center justify-between rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-4 py-3 hover:bg-[#E7DCCB]/40"
              >
                <div>
                  <p className="text-sm font-semibold text-[#302424]">{item.title}</p>
                  <p className="text-xs capitalize text-[#AC9F92]">
                    {item.mode} · {item.attempted_count}/{item.total_questions} attempted
                  </p>
                </div>
                <span className="rounded-lg bg-[#302424] px-2.5 py-1 text-xs font-bold text-[#FCF4EE]">
                  {item.percentage}%
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
