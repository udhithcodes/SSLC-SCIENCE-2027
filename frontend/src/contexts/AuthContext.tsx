import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiRequest,
  getStoredDevToken,
  setAuthTokenGetter,
  setStoredDevToken,
} from '../lib/api';
import { clearAppCache } from '../lib/cache';
import { isSupabaseClientConfigured, supabase } from '../lib/supabase';
import { AuthConfigStatus, Profile } from '../types';

const PROFILE_CACHE_KEY = 'sslc_profile_cache';

function readCachedProfile(): Profile | null {
  try {
    if (!getStoredDevToken()) return null;
    const raw = sessionStorage.getItem(PROFILE_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Profile) : null;
  } catch {
    return null;
  }
}

function writeCachedProfile(p: Profile | null) {
  try {
    if (p) {
      sessionStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(p));
    } else {
      sessionStorage.removeItem(PROFILE_CACHE_KEY);
    }
  } catch {
    // ignore
  }
}

interface AuthContextValue {
  profile: Profile | null;
  loading: boolean;
  authConfig: AuthConfigStatus | null;
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleCredential: (credential: string) => Promise<void>;
  signInWithGoogleAccessToken: (accessToken: string) => Promise<void>;
  signInDev: (email: string, fullName: string, role: 'student' | 'admin') => Promise<void>;
  refreshProfile: () => Promise<void>;
  applyProfileUpdate: (updated: Profile) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(() => readCachedProfile());
  const [loading, setLoading] = useState(() => {
    // If we already have a cached profile for an active token, render immediately without blocking
    if (readCachedProfile()) return false;
    return Boolean(getStoredDevToken() || isSupabaseClientConfigured);
  });
  const [authConfig, setAuthConfig] = useState<AuthConfigStatus | null>(null);

  useEffect(() => {
    setAuthTokenGetter(async () => {
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          return data.session.access_token;
        }
      }
      return getStoredDevToken();
    });
  }, []);

  const fetchMe = useCallback(async () => {
    try {
      const me = await apiRequest<Profile>('/api/auth/me');
      setProfile(me);
      writeCachedProfile(me);
    } catch {
      setStoredDevToken(null);
      writeCachedProfile(null);
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      apiRequest<AuthConfigStatus>('/api/auth/config-status')
        .then((cfg) => {
          if (mounted) setAuthConfig(cfg);
        })
        .catch(() => {});

      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          await fetchMe();
        } else if (getStoredDevToken()) {
          await fetchMe();
        }
      } else if (getStoredDevToken()) {
        await fetchMe();
      }
      if (mounted) setLoading(false);
    };
    init();

    const sub = supabase?.auth.onAuthStateChange(async (_event, session) => {
      if (session?.access_token) {
        await fetchMe();
      } else if (!getStoredDevToken()) {
        writeCachedProfile(null);
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      sub?.data.subscription.unsubscribe();
    };
  }, [fetchMe]);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase || !isSupabaseClientConfigured) {
      throw new Error(
        'Google OAuth is not configured yet. Set your OAuth credentials in frontend/.env and backend/.env.',
      );
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
      },
    });
    if (error) throw error;
  }, []);

  const signInWithGoogleCredential = useCallback(async (credential: string) => {
    const res = await apiRequest<{ access_token: string; profile: Profile }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    });
    clearAppCache();
    setStoredDevToken(res.access_token);
    writeCachedProfile(res.profile);
    setProfile(res.profile);
  }, []);

  const signInWithGoogleAccessToken = useCallback(async (accessToken: string) => {
    const res = await apiRequest<{ access_token: string; profile: Profile }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ access_token: accessToken }),
    });
    clearAppCache();
    setStoredDevToken(res.access_token);
    writeCachedProfile(res.profile);
    setProfile(res.profile);
  }, []);

  const signInDev = useCallback(async (email: string, fullName: string, role: 'student' | 'admin') => {
    const res = await apiRequest<{ access_token: string; profile: Profile }>('/api/auth/dev-login', {
      method: 'POST',
      body: JSON.stringify({ email, full_name: fullName, role }),
    });
    clearAppCache();
    setStoredDevToken(res.access_token);
    writeCachedProfile(res.profile);
    setProfile(res.profile);
  }, []);

  const refreshProfile = useCallback(async () => {
    await fetchMe();
  }, [fetchMe]);

  const applyProfileUpdate = useCallback((updated: Profile) => {
    setProfile(updated);
    writeCachedProfile(updated);
  }, []);

  const signOut = useCallback(async () => {
    setStoredDevToken(null);
    clearAppCache();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        authConfig,
        signInWithGoogle,
        signInWithGoogleCredential,
        signInWithGoogleAccessToken,
        signInDev,
        refreshProfile,
        applyProfileUpdate,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
