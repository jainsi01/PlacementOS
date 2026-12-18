import { cn } from '../utils/cn';

export function BrandLogo({ size = 'md', showTagline = false, className }) {
  const iconSize = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none group', className)}>
      <div
        className={cn(
          'relative flex items-center justify-center rounded-lg bg-primary-600 text-white shadow-pinkGlow overflow-hidden transition-transform duration-200 group-hover:scale-105',
          iconSize
        )}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
          <path
            d="M4 17L10 11L14 15L20 7"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="20" cy="7" r="2.3" fill="#E3F0FF" stroke="#4A90E2" strokeWidth="1" />
        </svg>
      </div>
      <div className="leading-tight">
        <span className={cn('font-display font-bold tracking-tight text-ink', textSize)}>
          Placement<span className="text-primary-600">OS</span>
        </span>
        {showTagline && (
          <p className="text-[11px] font-medium text-ink-muted">University Career Suite</p>
        )}
      </div>
    </div>
  );
}
