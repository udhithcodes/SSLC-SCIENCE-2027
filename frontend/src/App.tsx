import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { BugDropIntegration } from './components/BugDropWidget';
import { Layout } from './components/Layout';
import { BrandLoader } from './components/BrandLoader';
import { ListPageSkeleton, TopProgressBar } from './components/Skeletons';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ChapterPage } from './pages/ChapterPage';
import { SearchPage } from './pages/SearchPage';
import { BookmarksPage } from './pages/BookmarksPage';
import { ProgressPage } from './pages/ProgressPage';
import { ExamSetupPage } from './pages/ExamSetupPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { ProfilePage } from './pages/ProfilePage';

// Heavy/secondary routes stay lazy-loaded
const ExamRunnerPage = lazy(() => import('./pages/ExamRunnerPage').then((m) => ({ default: m.ExamRunnerPage })));
const ExamResultPage = lazy(() => import('./pages/ExamResultPage').then((m) => ({ default: m.ExamResultPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));

function PageLoader() {
  return (
    <>
      <TopProgressBar active />
      <ListPageSkeleton />
    </>
  );
}

function ProtectedRoute({
  children,
  requireAdmin = false,
}: {
  children: React.ReactNode;
  requireAdmin?: boolean;
}) {
  const { profile, loading } = useAuth();
  if (loading) {
    return <BrandLoader />;
  }
  if (!profile) {
    return <Navigate to="/login" replace />;
  }
  if (profile.needs_onboarding && !requireAdmin) {
    return <Navigate to="/onboarding" replace />;
  }
  if (requireAdmin && profile.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }
  return (
    <Layout>
      <Suspense fallback={<PageLoader />}>{children}</Suspense>
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BugDropIntegration>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/onboarding" element={<OnboardingPage />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/unit/:unitNumber"
              element={
                <ProtectedRoute>
                  <ChapterPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/unit/:unitNumber/section/:sectionKey"
              element={
                <ProtectedRoute>
                  <ChapterPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/search"
              element={
                <ProtectedRoute>
                  <SearchPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/bookmarks"
              element={
                <ProtectedRoute>
                  <BookmarksPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/progress"
              element={
                <ProtectedRoute>
                  <ProgressPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/practice"
              element={
                <ProtectedRoute>
                  <ExamSetupPage defaultMode="practice" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/exams"
              element={
                <ProtectedRoute>
                  <ExamSetupPage defaultMode="exam" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/exam/:attemptId"
              element={
                <ProtectedRoute>
                  <ExamRunnerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/exam/:attemptId/result"
              element={
                <ProtectedRoute>
                  <ExamResultPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </BugDropIntegration>
    </AuthProvider>
  );
}
