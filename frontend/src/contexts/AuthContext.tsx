import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  apiRequest,
  getStoredDevToken,
  setAuthTokenGetter,
  setStoredDevToken,
} from '../lib/api';
import { isSupabaseClientConfigured, supabase } from '../lib/supabase';
import { AuthConfigStatus, Profile } from '../types';

interface AuthContextValue {
  profile: Profile | null;
  loading: boolean;
  authConfig: AuthConfigStatus | null;
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleCredential: (credential: string) => Promise<void>;
  signInDev: (email: string, fullName: string, role: 'student' | 'admin') => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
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

  const fetchMe = async () => {
    try {
      const me = await apiRequest<Profile>('/api/auth/me');
      setProfile(me);
    } catch {
      setProfile(null);
    }
  };

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const cfg = await apiRequest<AuthConfigStatus>('/api/auth/config-status');
        if (mounted) setAuthConfig(cfg);
      } catch {
        // backend might be starting
      }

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
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      sub?.data.subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = async () => {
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
  };

  const signInWithGoogleCredential = async (credential: string) => {
    const res = await apiRequest<{ access_token: string; profile: Profile }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    });
    setStoredDevToken(res.access_token);
    setProfile(res.profile);
  };

  const signInDev = async (email: string, fullName: string, role: 'student' | 'admin') => {
    const res = await apiRequest<{ access_token: string; profile: Profile }>('/api/auth/dev-login', {
      method: 'POST',
      body: JSON.stringify({ email, full_name: fullName, role }),
    });
    setStoredDevToken(res.access_token);
    setProfile(res.profile);
  };

  const refreshProfile = async () => {
    await fetchMe();
  };

  const signOut = async () => {
    setStoredDevToken(null);
    if (supabase) {
      await supabase.auth.signOut();
    }
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        authConfig,
        signInWithGoogle,
        signInWithGoogleCredential,
        signInDev,
        refreshProfile,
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
