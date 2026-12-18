import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  ClipboardCheck,
  Code2,
  FileSearch,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  ShieldCheck,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { Badge } from '../components/Badge';
import { useAuth } from '../context/AuthContext';
import {
  listMyNotificationsApi,
  NOTIFICATIONS_UPDATED_EVENT,
} from '../services/notificationService';
import { cn } from '../utils/cn';

const STUDENT_NAV = [
  { to: '/student/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/student/jobs', label: 'Job Listings', icon: Briefcase },
  { to: '/student/applications', label: 'Application Tracker', icon: ClipboardCheck },
  { to: '/student/resume-analyzer', label: 'Resume Analyzer', icon: FileSearch },
  { to: '/student/interview-room', label: 'AI Interview Room', icon: MessageSquare },
  { to: '/student/dsa-tracker', label: 'DSA Tracker', icon: Code2 },
  { to: '/student/preparation', label: 'Preparation Hub', icon: BookOpen },
  { to: '/student/notifications', label: 'Notifications', icon: Bell, showUnread: true },
  { to: '/student/profile', label: 'My Profile', icon: UserCircle2 },
];

const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'Admin Dashboard', icon: LayoutDashboard },
  { to: '/admin/jobs', label: 'Jobs & Companies', icon: Building2 },
  { to: '/admin/students', label: 'Student Directory', icon: Users },
];

export function AppLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const isAdmin = user?.role === 'admin';
  const navItems = isAdmin ? ADMIN_NAV : STUDENT_NAV;

  useEffect(() => {
    if (!user || isAdmin) return undefined;
    let active = true;

    const handleSyncEvent = (event) => {
      if (typeof event?.detail?.unreadCount === 'number') {
        setUnreadCount(event.detail.unreadCount);
      }
    };

    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSyncEvent);

    listMyNotificationsApi({ limit: 1 })
      .then((res) => {
        if (active && typeof res?.unreadCount === 'number') {
          setUnreadCount(res.unreadCount);
        }
      })
      .catch(() => {
        // Keep current badge count if background fetch fails
      });

    return () => {
      active = false;
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSyncEvent);
    };
  }, [user, isAdmin]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-surface border-r border-line">
      <div className="flex h-16 items-center justify-between border-b border-line px-5">
        <Link to={isAdmin ? '/admin/dashboard' : '/student/dashboard'}>
          <BrandLogo size="sm" showTagline />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
          className="rounded p-1 text-ink-muted hover:bg-slate-100 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-4 pt-4 pb-2">
        <div className="flex items-center justify-between rounded-control border border-line bg-subtle-aura px-3 py-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink">
            <ShieldCheck className={cn('h-4 w-4', isAdmin ? 'text-secondary-600' : 'text-primary-600')} />
            <span>{isAdmin ? 'Admin Portal' : 'Student Portal'}</span>
          </div>
          <span className="text-[11px] font-medium text-ink-muted">Verified RBAC</span>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between rounded-control px-3 py-2 text-sm font-medium transition-all duration-150',
                  isActive
                    ? 'bg-primary-50 text-primary-700 border border-primary-200 shadow-card'
                    : 'text-ink-secondary hover:bg-primary-50/50 hover:text-primary-700 border border-transparent'
                )
              }
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.showUnread && unreadCount > 0 && (
                <span className="ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-primary-600 px-1.5 text-[11px] font-semibold text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-line p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-ink">{user?.fullName}</p>
            <p className="truncate text-[11px] text-ink-muted">
              {isAdmin ? user?.designation : `${user?.rollNumber} • ${user?.branch}`}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="rounded-control p-2 text-ink-muted hover:bg-secondary-50 hover:text-secondary-600 transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-canvas flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-ink/40 backdrop-blur-[1px] animate-backdrop-in"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] animate-modal-in">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 w-full flex-1 flex-col overflow-x-clip">
        <header className="sticky top-0 z-30 flex h-16 w-full min-w-0 items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="rounded-control p-2 text-ink-secondary transition-colors hover:bg-primary-50 hover:text-primary-700 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden min-w-0 sm:flex items-center gap-2 text-xs text-ink-muted">
              <span className="truncate">
                {isAdmin ? 'Placement Cell Administration' : 'Batch 2026 Placement Season'}
              </span>
              {!isAdmin && (
                <Badge tone={user?.verificationStatus === 'verified' ? 'emerald' : 'pink'} dot>
                  {user?.verificationStatus === 'verified' ? 'Verified Profile' : 'Verification Pending'}
                </Badge>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {!isAdmin && (
              <Link
                to="/student/notifications"
                className="relative rounded-control border border-line bg-surface p-2 text-ink-secondary hover:border-primary-200 hover:text-primary-600 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary-600 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
            )}
            <Link
              to={isAdmin ? '/admin/dashboard' : '/student/profile'}
              className="flex items-center gap-2.5 rounded-control border border-line bg-surface px-3 py-1.5 hover:border-primary-200 transition-colors"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-50 text-xs font-semibold text-primary-700">
                {(user?.fullName || 'U')
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')}
              </div>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-semibold text-ink leading-none">{user?.fullName}</p>
                <p className="mt-0.5 text-[11px] text-ink-muted leading-none">
                  {isAdmin ? 'T&P Admin' : `CGPA ${user?.cgpa?.toFixed(2)}`}
                </p>
              </div>
            </Link>
          </div>
        </header>

        <main
          key={location.pathname}
          className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 animate-page-enter"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
