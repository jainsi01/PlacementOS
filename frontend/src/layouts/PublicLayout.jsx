import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { Button } from '../components/Button';
import { useAuth } from '../context/AuthContext';

export function PublicLayout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();
  const isLanding = location.pathname === '/';

  const dashboardPath = user?.role === 'admin' ? '/admin/dashboard' : '/student/dashboard';

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="shrink-0">
            <BrandLogo />
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-ink-secondary md:flex">
            {isLanding ? (
              <>
                <a href="#features" className="hover:text-primary-600 transition-colors">
                  Features
                </a>
                <a href="#how-it-works" className="hover:text-primary-600 transition-colors">
                  How It Works
                </a>
                <a href="#testimonials" className="hover:text-primary-600 transition-colors">
                  Outcomes
                </a>
              </>
            ) : (
              <Link to="/" className="hover:text-primary-600 transition-colors">
                Overview
              </Link>
            )}
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            {isAuthenticated ? (
              <Link to={dashboardPath}>
                <Button size="sm">Go to Workspace</Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Sign In
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="sm">Student Registration</Button>
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="inline-flex rounded-control p-2 text-ink-secondary hover:bg-slate-100 md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-line bg-surface px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium text-ink-secondary">
              {isLanding ? (
                <>
                  <a href="#features" onClick={() => setMobileOpen(false)} className="py-1">
                    Features
                  </a>
                  <a href="#how-it-works" onClick={() => setMobileOpen(false)} className="py-1">
                    How It Works
                  </a>
                  <a href="#testimonials" onClick={() => setMobileOpen(false)} className="py-1">
                    Outcomes
                  </a>
                </>
              ) : (
                <Link to="/" onClick={() => setMobileOpen(false)} className="py-1">
                  Overview
                </Link>
              )}
              <div className="mt-2 flex flex-col gap-2 border-t border-line pt-3">
                {isAuthenticated ? (
                  <Link to={dashboardPath} onClick={() => setMobileOpen(false)}>
                    <Button className="w-full">Go to Workspace</Button>
                  </Link>
                ) : (
                  <>
                    <Link to="/login" onClick={() => setMobileOpen(false)}>
                      <Button variant="outline" className="w-full">
                        Sign In
                      </Button>
                    </Link>
                    <Link to="/register" onClick={() => setMobileOpen(false)}>
                      <Button className="w-full">Student Registration</Button>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="space-y-1.5">
            <BrandLogo size="sm" />
            <p className="text-xs text-ink-muted">
              Structured university placement operations and AI-assisted career preparation.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-ink-muted">
            <Link to="/login" className="hover:text-primary-600">
              Student & Admin Sign In
            </Link>
            <Link to="/register" className="hover:text-primary-600">
              Student Onboarding
            </Link>
            <span>2026 PlacementOS Platform</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
