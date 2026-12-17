import { cn } from '../utils/cn';

export function Card({ title, subtitle, action, children, className, bodyClassName }) {
  return (
    <section
      className={cn(
        'rounded-card border border-line bg-surface shadow-card transition-colors',
        className
      )}
    >
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            {title && <h3 className="text-sm font-semibold text-ink">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={cn('p-5', bodyClassName)}>{children}</div>
    </section>
  );
}

export function StatCard({ label, value, helper, icon: Icon, accent = 'blue', trend }) {
  const iconTone =
    accent === 'pink'
      ? 'bg-secondary-50 text-secondary-600 border-secondary-100'
      : 'bg-primary-50 text-primary-600 border-primary-100';

  return (
    <div className="rounded-card border border-line bg-surface p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-ink-muted">{label}</p>
          <p className="mt-2 font-display text-2xl font-bold tracking-tight text-ink">{value}</p>
        </div>
        {Icon && (
          <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg border', iconTone)}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
      {(helper || trend) && (
        <div className="mt-3 flex items-center justify-between gap-2 text-xs">
          {helper && <span className="text-ink-muted">{helper}</span>}
          {trend && (
            <span
              className={cn(
                'font-medium',
                accent === 'pink' ? 'text-secondary-600' : 'text-primary-600'
              )}
            >
              {trend}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
