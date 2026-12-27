import React, { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AlertCircle, BookOpen, CheckCircle2, ClipboardCheck, Layers, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseClientConfigured } from '../lib/supabase';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: { client_id: string; callback: (resp: { credential: string }) => void }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export function LoginPage() {
  const { profile, loading, authConfig, signInWithGoogle, signInWithGoogleCredential, signInDev } = useAuth();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const gsiInitializedRef = useRef(false);

  const [devEmail, setDevEmail] = useState('student@sslc2027.local');
  const [devName, setDevName] = useState('Aarav Kumar');
  const [devRole, setDevRole] = useState<'student' | 'admin'>('student');

  const googleClientId =
    (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim() ||
    (authConfig?.google_client_id || '').trim();

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;

    const initGsi = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      if (!gsiInitializedRef.current) {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async (resp: { credential: string }) => {
            setError('');
            setSubmitting(true);
            try {
              await signInWithGoogleCredential(resp.credential);
            } catch (err: any) {
              setError(err?.message || 'Google sign-in failed.');
            } finally {
              setSubmitting(false);
            }
          },
        });
        gsiInitializedRef.current = true;
      }
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        width: 320,
        text: 'continue_with',
        shape: 'pill',
      });
    };

    if (window.google?.accounts?.id) {
      initGsi();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGsi;
    document.head.appendChild(script);
  }, [googleClientId, signInWithGoogleCredential]);

  if (!loading && profile) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleGoogleLogin = async () => {
    setError('');
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      setError(err?.message || 'Google sign-in failed. Please try again.');
      setSubmitting(false);
    }
  };

  const handleDevLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await signInDev(devEmail, devName, devRole);
    } catch (err: any) {
      setError(err?.message || 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const supabaseReady = isSupabaseClientConfigured && (authConfig?.supabase_configured ?? true);
  const googleReady = Boolean(googleClientId) || supabaseReady;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F0EADA] px-4 py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] shadow-lg md:grid-cols-2">
        {/* Left Panel: Brand & Features */}
        <div className="flex flex-col justify-between bg-[#302424] p-8 text-[#FCF4EE]">
          <div>
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#433333] p-1.5">
                <img
                  src="/logo.png"
                  alt="Magizh Technologies Logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <h1 className="font-heading text-xl font-bold tracking-tight">
                  Magizh Technologies
                </h1>
                <p className="text-xs text-[#E7DCCB]">
                  SSLC Science 2027 · 10th Std Learning & Exam Portal
                </p>
              </div>
            </div>

            <p className="mb-2 font-heading text-2xl font-bold leading-snug text-[#FFFAF5]">
              Master all 23 Science Units with structured Q&As & Mock Exams.
            </p>
            <p className="mb-8 text-sm leading-relaxed text-[#E7DCCB]/90">
              Built strictly from the official 10th Standard Science syllabus and Don Science Guide—organised by 1, 2, 4, and 7 marks for focused board exam preparation.
            </p>

            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-lg bg-[#433333] p-2 text-[#B79E7E]">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#FFFAF5]">
                    All 23 Units Organised by Marks
                  </h3>
                  <p className="text-xs text-[#E7DCCB]/80">
                    Study Physics, Chemistry, Biology, and Computer Science in 1, 2, 4, and 7-mark tabs.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-lg bg-[#433333] p-2 text-[#B79E7E]">
                  <ClipboardCheck className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#FFFAF5]">
                    Timed Practice & Mock Examinations
                  </h3>
                  <p className="text-xs text-[#E7DCCB]/80">
                    Randomized chapter, subject, or 75-mark full syllabus tests with instant scoring.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-lg bg-[#433333] p-2 text-[#B79E7E]">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#FFFAF5]">
                    Progress & Important Bookmarks
                  </h3>
                  <p className="text-xs text-[#E7DCCB]/80">
                    Track completed questions per chapter and bookmark high-priority exam answers.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-8 text-xs text-[#AC9F92]">
            Magizh Technologies · Tamil Nadu SSLC State Board (English Medium)
          </p>
        </div>

        {/* Right Panel: Welcome & Sign-In */}
        <div className="flex flex-col justify-center p-8 sm:p-10">
          <div className="mb-6">
            <h2 className="font-heading text-2xl font-bold text-[#302424]">Welcome back</h2>
            <p className="mt-1 text-sm text-[#433333]">
              Sign in to continue your 10th Standard Science preparation.
            </p>
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{error}</span>
            </div>
          )}

          {/* Google OAuth Button */}
          {googleClientId ? (
            <div ref={googleBtnRef} className="flex w-full justify-center" />
          ) : (
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={submitting || !supabaseReady}
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#302424] px-4 py-3 text-sm font-semibold text-[#FCF4EE] shadow-sm transition-colors hover:bg-[#433333] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#FCF4EE"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>
          )}

          {!googleReady && (
            <div className="mt-4 rounded-xl border border-[#B79E7E] bg-[#FFFAF5] p-3.5 text-xs text-[#433333]">
              <p className="font-semibold text-[#302424]">Neon & Google OAuth Setup Notice</p>
              <p className="mt-1 leading-relaxed">
                Database is powered by <strong>Neon PostgreSQL</strong>. To enable Google OAuth, configure{' '}
                <code className="rounded bg-[#E7DCCB]/60 px-1">VITE_GOOGLE_CLIENT_ID</code> (or Neon Auth) in{' '}
                <code className="rounded bg-[#E7DCCB]/60 px-1">frontend/.env</code> and{' '}
                <code className="rounded bg-[#E7DCCB]/60 px-1">GOOGLE_CLIENT_ID</code> on the backend.
              </p>
            </div>
          )}

          {/* Local Dev Login (only shown when backend has ALLOW_DEV_AUTH=true) */}
          {authConfig?.dev_auth_enabled && (
            <form onSubmit={handleDevLogin} className="mt-6 border-t border-[#E7DCCB] pt-5 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#B79E7E]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Local Development Sign-In</span>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#433333]">Email</label>
                <input
                  type="email"
                  required
                  value={devEmail}
                  onChange={(e) => setDevEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-sm text-[#302424] focus:border-[#B79E7E] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#433333]">Name</label>
                  <input
                    type="text"
                    required
                    value={devName}
                    onChange={(e) => setDevName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-sm text-[#302424] focus:border-[#B79E7E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#433333]">Role</label>
                  <select
                    value={devRole}
                    onChange={(e) => setDevRole(e.target.value as 'student' | 'admin')}
                    className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-sm text-[#302424] focus:border-[#B79E7E] focus:outline-none"
                  >
                    <option value="student">Student</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl border border-[#302424] bg-[#FFFAF5] px-4 py-2.5 text-sm font-semibold text-[#302424] hover:bg-[#E7DCCB] transition-colors"
              >
                {submitting ? 'Signing in...' : `Sign in as ${devRole === 'admin' ? 'Admin' : 'Student'}`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
