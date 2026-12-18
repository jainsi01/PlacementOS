import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '../utils/cn';

export function Dropdown({ label, value, options = [], onChange, icon: Icon, className }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const selected = options.find((opt) => opt.value === value);

  return (
    <div ref={ref} className={cn('relative inline-block text-left', className)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-9.5 items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 py-2 text-xs font-medium text-ink-secondary shadow-card transition-all duration-150 hover:border-primary-300 hover:bg-primary-50/50"
      >
        <span className="inline-flex items-center gap-1.5">
          {Icon && <Icon className="h-3.5 w-3.5 text-ink-muted" />}
          {label ? `${label}: ` : ''}
          <span className="text-ink font-semibold">{selected?.label || value}</span>
        </span>
        <ChevronDown className={cn('h-3.5 w-3.5 text-ink-muted transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-1.5 min-w-[180px] rounded-control border border-line bg-surface p-1 shadow-elevated animate-dropdown-in">
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs transition-colors',
                  active ? 'bg-primary-50 font-semibold text-primary-700' : 'text-ink-secondary hover:bg-primary-50/40'
                )}
              >
                <span>{opt.label}</span>
                {active && <Check className="h-3.5 w-3.5 text-primary-600" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
