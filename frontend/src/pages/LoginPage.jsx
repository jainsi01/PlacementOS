import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import { PublicLayout } from '../layouts/PublicLayout';
import { Input } from '../components/Input';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { AlertBanner } from '../components/Feedback';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function LoginPage() {
  const [roleTab, setRoleTab] = useState('student');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const { login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const validate = () => {
    const nextErrors = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = 'Enter a valid university email address.';
    }
    if (!password || password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!validate()) return;

    setLoading(true);
    try {
      const signedIn = await login({ email, password, roleHint: roleTab });
      addToast({
        title: 'Signed in successfully',
        message: `Welcome back, ${signedIn.fullName}.`,
      });
      navigate(signedIn.role === 'admin' ? '/admin/dashboard' : '/student/dashboard');
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = (e) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;
    setResetSent(true);
    addToast({
      title: 'Recovery instructions sent',
      message: `If an account exists for ${resetEmail}, reset instructions have been dispatched.`,
      variant: 'info',
    });
  };

  return (
    <PublicLayout>
      <div className="bg-hero-aura min-h-[calc(100vh-4rem)]">
        <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:py-16">
          <div className="rounded-card border border-line bg-surface p-6 shadow-elevated sm:p-8 animate-stagger-1">
          <div className="mb-6">
            <h1 className="font-display text-2xl font-bold text-ink">Sign in to PlacementOS</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Access your placement drives, preparation tools, and analytics.
            </p>
          </div>

          {/* Role Toggle */}
          <div className="mb-5 grid grid-cols-2 rounded-control border border-line bg-canvas p-1">
            <button
              type="button"
              onClick={() => setRoleTab('student')}
              className={`flex items-center justify-center gap-1.5 rounded py-2 text-xs font-semibold transition-colors ${
                roleTab === 'student' ? 'bg-surface text-primary-700 shadow-card' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              Student
            </button>
            <button
              type="button"
              onClick={() => setRoleTab('admin')}
              className={`flex items-center justify-center gap-1.5 rounded py-2 text-xs font-semibold transition-colors ${
                roleTab === 'admin' ? 'bg-surface text-secondary-700 shadow-card' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Placement Admin
            </button>
          </div>

          {submitError && <AlertBanner variant="error" message={submitError} className="mb-4" />}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Institutional Email"
              name="email"
              type="email"
              placeholder={roleTab === 'admin' ? 'tnp.director@university.edu' : 'ananya.sharma@university.edu'}
              icon={Mail}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
              required
            />

            <Input
              label="Password"
              name="password"
              type="password"
              placeholder="Enter your password"
              icon={Lock}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              required
            />

            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-muted">Protected by JWT session security</span>
              <button
                type="button"
                onClick={() => {
                  setResetSent(false);
                  setResetEmail(email);
                  setForgotOpen(true);
                }}
                className="font-medium text-primary-600 hover:text-primary-700"
              >
                Forgot password?
              </button>
            </div>

            <Button type="submit" loading={loading} className="w-full" size="lg">
              Sign In as {roleTab === 'admin' ? 'Placement Admin' : 'Student'}
            </Button>
          </form>

          <p className="mt-6 text-center text-xs text-ink-muted">
            New student joining the 2026 cohort?{' '}
            <Link to="/register" className="font-semibold text-primary-600 hover:text-primary-700">
              Complete registration
            </Link>
          </p>
        </div>
        </div>
      </div>

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset Account Password"
        subtitle="Enter your registered university email to receive a reset link."
        size="sm"
      >
        {resetSent ? (
          <AlertBanner
            variant="success"
            title="Check your inbox"
            message={`Password reset instructions were sent to ${resetEmail}.`}
          />
        ) : (
          <form onSubmit={handleResetSubmit} className="space-y-4">
            <Input
              label="University Email"
              type="email"
              required
              placeholder="name@university.edu"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setForgotOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Send Reset Link</Button>
            </div>
          </form>
        )}
      </Modal>
    </PublicLayout>
  );
}
