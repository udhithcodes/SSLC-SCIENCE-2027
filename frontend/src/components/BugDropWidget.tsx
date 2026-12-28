import React, { useMemo } from 'react';
import { BugDrop, BugDropErrorBoundary } from '@bugdrop-js/react';
import { useAuth } from '../contexts/AuthContext';

export function useBugDropConfig() {
  const { profile } = useAuth();

  const endpoint = useMemo(() => {
    const custom = (import.meta.env.VITE_BUGDROP_ENDPOINT || '').trim().replace(/\/+$/, '');
    if (custom) return custom;
    const apiBase = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
    if (apiBase) return `${apiBase}/api/bugdrop`;
    if (typeof window !== 'undefined') return `${window.location.origin}/api/bugdrop`;
    return '/api/bugdrop';
  }, []);

  const projectKey = (import.meta.env.VITE_BUGDROP_PROJECT_KEY || '').trim() || 'sslc-science-2027';

  const defaultReporter = useMemo(
    () =>
      profile
        ? {
            name: profile.full_name || undefined,
            email: profile.email || undefined,
          }
        : undefined,
    [profile],
  );

  const metadata = useMemo((): Record<string, string | number | boolean | null> => {
    if (!profile) {
      return { authenticated: false };
    }
    return {
      role: profile.role,
      school: profile.school_name || 'unassigned',
      department: profile.department || 'unset',
      medium: profile.medium_of_study || 'unset',
      onboardingCompleted: Boolean(profile.onboarding_completed),
    };
  }, [profile]);

  return { profile, endpoint, projectKey, defaultReporter, metadata };
}

export function BugDropIntegration({ children }: { children: React.ReactNode }) {
  const { profile, endpoint, projectKey, defaultReporter, metadata } = useBugDropConfig();

  return (
    <BugDropErrorBoundary
      endpoint={endpoint}
      projectKey={projectKey}
      defaultReporter={defaultReporter}
      metadata={metadata}
    >
      <BugDrop
        key={`${profile?.id || 'guest'}-${profile?.onboarding_completed ? '1' : '0'}`}
        endpoint={endpoint}
        projectKey={projectKey}
        position="bottom-right"
        theme="light"
        accentColor="#302424"
        buttonLabel="Report issue"
        dialogTitle="Report an issue or feedback"
        dialogSubtitle="Capture a screenshot or describe what happened so our team can fix it quickly."
        successTitle="Report received!"
        successMessage="Thank you for helping improve SSLC Science 2027."
        showReference
        showSeverity={profile?.role === 'admin'}
        showBranding={false}
        captureConsoleErrors
        captureNetworkErrors
        captureBreadcrumbs
        draggable
        collapsible
        defaultReporter={defaultReporter}
        metadata={metadata}
      />
      {children}
    </BugDropErrorBoundary>
  );
}
