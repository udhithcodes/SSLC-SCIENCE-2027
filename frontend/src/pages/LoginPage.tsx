import React, { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ClipboardCheck, Layers, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseClientConfigured } from '../lib/supabase';

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2?: {
          initTokenClient: (cfg: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string; error_description?: string }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => {
            requestAccessToken: (opts?: { prompt?: string }) => void;
          };
        };
      };
    };
  }
}

export function LoginPage() {
  const {
    profile,
    loading,
    authConfig,
    signInWithGoogle,
    signInWithGoogleAccessToken,
    signInDev,
  } = useAuth();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [gsiReady, setGsiReady] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  const tokenClientRef = useRef<{ requestAccessToken: (opts?: { prompt?: string }) => void } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (prefersReducedMotion) {
      video.pause();
      try {
        video.currentTime = 0;
      } catch {
        // ignore if metadata not loaded yet
      }
    } else {
      video.play().catch(() => {});
    }
  }, [prefersReducedMotion]);

  const [devEmail, setDevEmail] = useState('student@sslc2027.local');
  const [devName, setDevName] = useState('Aarav Kumar');
  const [devRole, setDevRole] = useState<'student' | 'admin'>('student');

  const googleClientId =
    (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim() ||
    (authConfig?.google_client_id || '').trim();

  useEffect(() => {
    if (!googleClientId) return;

    const setupClient = () => {
      if (!window.google?.accounts?.oauth2) return;
      tokenClientRef.current = window.google.accounts.oauth2.initTokenClient({
        client_id: googleClientId,
        scope: 'openid email profile',
        callback: async (resp) => {
          if (resp.error || !resp.access_token) {
            setError(resp.error_description || resp.error || 'Google sign-in was cancelled.');
            setSubmitting(false);
            return;
          }
          try {
            await signInWithGoogleAccessToken(resp.access_token);
          } catch (err: any) {
            setError(err?.message || 'Google sign-in failed.');
          } finally {
            setSubmitting(false);
          }
        },
        error_callback: (err) => {
          if (err?.type === 'popup_closed') {
            setSubmitting(false);
            return;
          }
          setError(err?.message || 'Google sign-in popup was closed or blocked.');
          setSubmitting(false);
        },
      });
      setGsiReady(true);
    };

    if (window.google?.accounts?.oauth2) {
      setupClient();
      return;
    }

    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', setupClient);
      return () => existing.removeEventListener('load', setupClient);
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = setupClient;
    document.head.appendChild(script);
  }, [googleClientId, signInWithGoogleAccessToken]);

  if (!loading && profile) {
    return <Navigate to={profile.needs_onboarding ? '/onboarding' : '/dashboard'} replace />;
  }

  const handleGoogleButtonClick = async () => {
    setError('');
    if (googleClientId) {
      if (!tokenClientRef.current) {
        setError('Google Sign-In is still initializing. Please try again in a second.');
        return;
      }
      setSubmitting(true);
      tokenClientRef.current.requestAccessToken({ prompt: 'select_account' });
      return;
    }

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
    <div className="flex min-h-screen items-center justify-center overflow-x-hidden bg-[#F0EADA] px-4 py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] shadow-[0_24px_60px_-12px_rgba(48,36,36,0.45)] md:grid-cols-2">
        {/* Left Panel: Brand & Features (3D elevated bevel & cast shadow) */}
        <div
          className="relative z-10 flex flex-col justify-between bg-[#302424] p-8 text-[#FCF4EE] shadow-[0_14px_30px_-8px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,250,245,0.14),inset_1px_0_0_rgba(255,250,245,0.08)] md:shadow-[16px_0_36px_-8px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,250,245,0.14),inset_1px_0_0_rgba(255,250,245,0.08),inset_-2px_-4px_12px_rgba(0,0,0,0.35)]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 18% 12%, rgba(183, 158, 126, 0.14) 0%, transparent 55%)',
          }}
        >
          <div>
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#433333] p-1.5 shadow-[0_8px_16px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,250,245,0.18)]">
                <img
                  src="/logo.png"
                  alt="Magizh Technologies Logo"
                  className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
                />
              </div>
              <div>
                <h1 className="font-heading text-xl font-bold tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]">
                  Magizh Technologies
                </h1>
                <p className="text-xs text-[#E7DCCB]">
                  SSLC Science 2027 · 10th Std Learning & Exam Portal
                </p>
              </div>
            </div>

            <p className="mb-2 font-heading text-2xl font-bold leading-snug text-[#FFFAF5] drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]">
              Master all 23 Science Units with structured Q&As & Mock Exams.
            </p>
            <p className="mb-7 text-sm leading-relaxed text-[#E7DCCB]/90">
              Built strictly from the official 10th Standard Science syllabus and Don Science Guide—organised by 1, 2, 4, and 7 marks for focused board exam preparation.
            </p>

            <div className="space-y-3">
              <div className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 shadow-[0_6px_16px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,250,245,0.08)] transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_22px_rgba(0,0,0,0.38)]">
                <div className="mt-0.5 rounded-lg border border-white/10 bg-[#433333] p-2 text-[#B79E7E] shadow-[0_4px_10px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,250,245,0.16)]">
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

              <div className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 shadow-[0_6px_16px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,250,245,0.08)] transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_22px_rgba(0,0,0,0.38)]">
                <div className="mt-0.5 rounded-lg border border-white/10 bg-[#433333] p-2 text-[#B79E7E] shadow-[0_4px_10px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,250,245,0.16)]">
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

              <div className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 shadow-[0_6px_16px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,250,245,0.08)] transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_22px_rgba(0,0,0,0.38)]">
                <div className="mt-0.5 rounded-lg border border-white/10 bg-[#433333] p-2 text-[#B79E7E] shadow-[0_4px_10px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,250,245,0.16)]">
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

          <div className="relative z-10 mt-6 border-t border-[#E7DCCB]/20 pt-5">
            <p className="text-xs text-[#AC9F92]">
              Magizh Technologies · Tamil Nadu SSLC State Board
            </p>
          </div>
        </div>

        {/* Right Panel: Welcome & Sign-In */}
        <div className="relative flex flex-col justify-center overflow-hidden p-8 sm:p-10">
          <video
            ref={videoRef}
            autoPlay={!prefersReducedMotion}
            loop
            muted
            playsInline
            preload="auto"
            aria-hidden="true"
            onLoadedData={(e) => {
              if (prefersReducedMotion) {
                e.currentTarget.pause();
                e.currentTarget.currentTime = 0;
              }
            }}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            style={{
              objectPosition: 'center 35%',
              willChange: 'transform',
              transform: 'translateZ(0)',
            }}
          >
            <source src="/videos/login-bg-loop-web.mp4" type="video/mp4" />
          </video>

          {/* Dark overlay above the video */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1]"
            style={{ backgroundColor: 'rgba(5, 10, 25, 0.45)' }}
          />

          <div className="relative z-10">
            <div className="mb-6">
              <h2
                className="font-heading text-2xl font-bold text-white"
                style={{ textShadow: '0 2px 12px rgba(0, 0, 0, 0.45)' }}
              >
                Welcome back
              </h2>
              <p className="mt-1 text-sm text-white/90">
                Sign in to continue your 10th Standard Science preparation.
              </p>
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50/95 p-3.5 text-sm text-red-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <span>{error}</span>
              </div>
            )}

            {/* Native Solid White Google OAuth Button */}
            <button
              type="button"
              onClick={handleGoogleButtonClick}
              disabled={submitting || !googleReady || (Boolean(googleClientId) && !gsiReady)}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-white/80 bg-white px-4 py-3 text-sm font-semibold text-[#111827] shadow-md transition-colors hover:bg-gray-100 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.49 14.97 0 12 0 7.31 0 3.25 2.69 1.28 6.62l3.68 2.86C5.83 6.89 8.66 5 12 5Z"
                />
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.72 2.89c2.17-2 3.7-4.94 3.7-8.71Z"
                />
                <path
                  fill="#FBBC05"
                  d="M4.96 14.52A7.18 7.18 0 0 1 4.58 12c0-.88.15-1.73.38-2.52L1.28 6.62A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l3.68-2.86Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.72-2.89c-1.08.72-2.45 1.16-4.21 1.16-3.34 0-6.17-1.89-7.04-4.84L1.28 17.38C3.25 21.31 7.31 24 12 24Z"
                />
              </svg>
              <span>
                {submitting ? 'Signing in with Google...' : 'Continue with Google'}
              </span>
            </button>

            <p className="mt-4 text-center text-xs" style={{ color: 'rgba(255,255,255,.7)' }}>
              Your progress and examination records are securely isolated to your account.
            </p>

            {!googleReady && (
              <div className="mt-4 rounded-xl border border-[#B79E7E] bg-[#FDF6F0]/95 p-3.5 text-xs text-[#433333]">
                <p className="font-semibold text-[#302424]">Neon & Google OAuth Setup Notice</p>
                <p className="mt-1 leading-relaxed">
                  Database is powered by <strong>Neon PostgreSQL</strong>. To enable Google OAuth, configure{' '}
                  <code className="rounded bg-[#E7DCCB]/60 px-1">VITE_GOOGLE_CLIENT_ID</code> in{' '}
                  <code className="rounded bg-[#E7DCCB]/60 px-1">frontend/.env</code> and{' '}
                  <code className="rounded bg-[#E7DCCB]/60 px-1">GOOGLE_CLIENT_ID</code> on the backend.
                </p>
              </div>
            )}

            {/* Local Dev Login (only shown when backend has ALLOW_DEV_AUTH=true) */}
            {authConfig?.dev_auth_enabled && (
              <form onSubmit={handleDevLogin} className="mt-6 border-t border-white/20 pt-5 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E7DCCB]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Local Development Sign-In</span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#FCF4EE]">Email</label>
                  <input
                    type="email"
                    required
                    value={devEmail}
                    onChange={(e) => setDevEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FDF6F0] px-3 py-2 text-sm text-[#302424] focus:border-[#B79E7E] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-[#FCF4EE]">Name</label>
                    <input
                      type="text"
                      required
                      value={devName}
                      onChange={(e) => setDevName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FDF6F0] px-3 py-2 text-sm text-[#302424] focus:border-[#B79E7E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#FCF4EE]">Role</label>
                    <select
                      value={devRole}
                      onChange={(e) => setDevRole(e.target.value as 'student' | 'admin')}
                      className="mt-1 w-full rounded-lg border border-[#E7DCCB] bg-[#FDF6F0] px-3 py-2 text-sm text-[#302424] focus:border-[#B79E7E] focus:outline-none"
                    >
                      <option value="student">Student</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl border border-[#E7DCCB] bg-[#FDF6F0] px-4 py-2.5 text-sm font-semibold text-[#302424] hover:bg-[#F5E9DD] transition-colors"
                >
                  {submitting ? 'Signing in...' : `Sign in as ${devRole === 'admin' ? 'Admin' : 'Student'}`}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
