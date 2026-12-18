import { cn } from '../utils/cn';

export function Card({ title, subtitle, action, children, className, bodyClassName }) {
  return (
    <section
      className={cn(
        'min-w-0 rounded-card border border-line bg-surface shadow-card transition-all duration-200 hover:border-primary-200/80 hover:shadow-elevated',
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

export function StatCard({ label, value, helper, icon: Icon, accent = 'pink', trend, className }) {
  const iconTone =
    accent === 'blue'
      ? 'bg-secondary-50 text-secondary-600 border-secondary-200/80'
      : 'bg-primary-50 text-primary-600 border-primary-200/80';

  return (
    <div
      className={cn(
        'group min-w-0 rounded-card border border-line bg-surface p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-elevated',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-ink-muted">{label}</p>
          <p className="mt-2 font-display text-2xl font-bold tracking-tight text-ink">{value}</p>
        </div>
        {Icon && (
          <div
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-lg border transition-transform duration-200 group-hover:scale-105',
              iconTone
            )}
          >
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
                'font-semibold',
                accent === 'blue' ? 'text-secondary-700' : 'text-primary-600'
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
