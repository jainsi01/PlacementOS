import { cn } from '../utils/cn';

const TONE_MAP = {
  pink: 'bg-primary-50 text-primary-700 border-primary-200',
  blue: 'bg-secondary-50 text-secondary-700 border-secondary-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function Badge({ children, tone = 'pink', dot = false, className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors duration-150',
        TONE_MAP[tone] || TONE_MAP.pink,
        className
      )}
    >
      {dot && (
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full',
            tone === 'blue'
              ? 'bg-secondary-500'
              : tone === 'emerald'
              ? 'bg-emerald-500'
              : tone === 'amber'
              ? 'bg-amber-500'
              : tone === 'slate'
              ? 'bg-slate-500'
              : 'bg-primary-500'
          )}
        />
      )}
      {children}
    </span>
  );
}
