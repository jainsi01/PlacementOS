import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ToastContainer } from './components/Feedback';
import { RequireRole } from './components/RoleGuard';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));

const StudentDashboardPage = lazy(() => import('./pages/StudentDashboardPage'));
const JobListingsPage = lazy(() => import('./pages/JobListingsPage'));
const ApplicationTrackerPage = lazy(() => import('./pages/ApplicationTrackerPage'));
const ResumeAnalyzerPage = lazy(() => import('./pages/ResumeAnalyzerPage'));
const InterviewRoomPage = lazy(() => import('./pages/InterviewRoomPage'));
const DsaTrackerPage = lazy(() => import('./pages/DsaTrackerPage'));
const PreparationDashboardPage = lazy(() => import('./pages/PreparationDashboardPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const StudentProfilePage = lazy(() => import('./pages/StudentProfilePage'));

const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const AdminJobManagementPage = lazy(() => import('./pages/AdminJobManagementPage'));
const AdminStudentManagementPage = lazy(() => import('./pages/AdminStudentManagementPage'));

function RouteLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-sm space-y-3 rounded-card border border-line bg-surface p-6 shadow-card animate-pulse">
        <div className="h-4 w-1/2 rounded bg-slate-200" />
        <div className="h-3 w-3/4 rounded bg-slate-100" />
        <div className="h-24 rounded bg-slate-100" />
      </div>
    </div>
  );
}

function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        {/* Public & Auth Screens */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Student Portal (9 Screens) */}
        <Route
          path="/student/dashboard"
          element={
            <RequireRole role="student">
              <StudentDashboardPage />
            </RequireRole>
          }
        />
        <Route
          path="/student/jobs"
          element={
            <RequireRole role="student">
              <JobListingsPage />
            </RequireRole>
          }
        />
        <Route
          path="/student/applications"
          element={
            <RequireRole role="student">
              <ApplicationTrackerPage />
            </RequireRole>
          }
        />
        <Route
          path="/student/resume-analyzer"
          element={
            <RequireRole role="student">
              <ResumeAnalyzerPage />
            </RequireRole>
          }
        />
        <Route
          path="/student/interview-room"
          element={
            <RequireRole role="student">
              <InterviewRoomPage />
            </RequireRole>
          }
        />
        <Route
          path="/student/dsa-tracker"
          element={
            <RequireRole role="student">
              <DsaTrackerPage />
            </RequireRole>
          }
        />
        <Route
          path="/student/preparation"
          element={
            <RequireRole role="student">
              <PreparationDashboardPage />
            </RequireRole>
          }
        />
        <Route
          path="/student/notifications"
          element={
            <RequireRole role="student">
              <NotificationsPage />
            </RequireRole>
          }
        />
        <Route
          path="/student/profile"
          element={
            <RequireRole role="student">
              <StudentProfilePage />
            </RequireRole>
          }
        />

        {/* Admin Portal (3 Screens) */}
        <Route
          path="/admin/dashboard"
          element={
            <RequireRole role="admin">
              <AdminDashboardPage />
            </RequireRole>
          }
        />
        <Route
          path="/admin/jobs"
          element={
            <RequireRole role="admin">
              <AdminJobManagementPage />
            </RequireRole>
          }
        />
        <Route
          path="/admin/students"
          element={
            <RequireRole role="admin">
              <AdminStudentManagementPage />
            </RequireRole>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
          <ToastContainer />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
