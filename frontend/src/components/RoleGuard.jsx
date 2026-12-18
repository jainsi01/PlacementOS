import { Link, Navigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from './Button';

function GuardLoader() {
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

export function AccessDeniedView({ requiredRole }) {
  const { user } = useAuth();
  const homePath = user?.role === 'admin' ? '/admin/dashboard' : '/student/dashboard';

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-md rounded-card border border-line bg-surface p-7 text-center shadow-elevated">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-secondary-50 text-secondary-600">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <h2 className="font-display text-lg font-bold text-ink">Access Restricted</h2>
        <p className="mt-2 text-xs leading-relaxed text-ink-muted">
          {requiredRole
            ? `This workspace requires ${requiredRole} permissions.`
            : 'You do not have permission to view this resource.'}
        </p>
        <div className="mt-5 flex justify-center">
          <Link to={homePath}>
            <Button size="sm">Return to My Portal</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

export function RequireRole({ role, children }) {
  const { isAuthenticated, authReady, user } = useAuth();

  if (!authReady) {
    return <GuardLoader />;
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  if (role && user?.role !== role) {
    return <AccessDeniedView requiredRole={role} />;
  }
  return children;
}

export function RequirePermission({ permission, fallback = null, children }) {
  const { can } = useAuth();
  if (!can(permission)) {
    return fallback;
  }
  return children;
}
