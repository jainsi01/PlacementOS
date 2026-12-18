import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { cn } from '../utils/cn';

export function LoadingSkeleton({ rows = 4, className }) {
  return (
    <div className={cn('space-y-3 animate-pulse', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 rounded-control bg-primary-100/50" />
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-line-soft bg-surface px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-primary-50 text-primary-600">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <h4 className="text-sm font-semibold text-ink">{title}</h4>
      {description && <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function AlertBanner({ variant = 'info', title, message, action, className }) {
  const styles = {
    info: 'border-secondary-200 bg-secondary-50/80 text-secondary-800',
    success: 'border-emerald-200 bg-emerald-50/80 text-emerald-900',
    warning: 'border-primary-200 bg-primary-50/80 text-primary-800',
    error: 'border-rose-200 bg-rose-50 text-rose-900',
  };

  const Icon = variant === 'success' ? CheckCircle2 : variant === 'info' ? Info : AlertCircle;

  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 rounded-card border px-4 py-3', styles[variant], className)}>
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="text-xs leading-relaxed">
          {title && <p className="font-semibold">{title}</p>}
          {message && <p className="opacity-90">{message}</p>}
        </div>
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

export function ToastContainer() {
  const { toasts, removeToast } = useToast();
  if (!toasts.length) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
      {toasts.map((toast) => {
        const isError = toast.variant === 'error';
        const isInfo = toast.variant === 'info';
        return (
          <div
            key={toast.id}
            className={cn(
              'flex items-start gap-3 rounded-card border bg-surface p-3.5 shadow-elevated animate-toast-in',
              isError ? 'border-rose-200' : isInfo ? 'border-secondary-200' : 'border-primary-200'
            )}
          >
            {isError ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            ) : isInfo ? (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-secondary-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
            )}
            <div className="flex-1 text-xs">
              {toast.title && <p className="font-semibold text-ink">{toast.title}</p>}
              {toast.message && <p className="mt-0.5 text-ink-muted">{toast.message}</p>}
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-ink-subtle hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
