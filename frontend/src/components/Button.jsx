import { Loader2 } from 'lucide-react';
import { cn } from '../utils/cn';

const VARIANT_CLASSES = {
  primary:
    'bg-primary-600 text-white hover:bg-primary-700 active:bg-primary-800 border border-transparent shadow-card hover:shadow-pinkGlow',
  secondary:
    'bg-secondary-50 text-secondary-700 hover:bg-secondary-100 border border-secondary-200 hover:border-secondary-300',
  outline:
    'bg-surface text-ink-secondary hover:bg-primary-50/80 hover:text-primary-700 border border-line hover:border-primary-300 shadow-card',
  ghost:
    'bg-transparent text-ink-secondary hover:bg-primary-50/70 hover:text-primary-700 border border-transparent',
  danger:
    'bg-rose-600 text-white hover:bg-rose-700 active:bg-rose-800 border border-transparent shadow-card',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-control',
  md: 'h-9.5 py-2 px-4 text-sm gap-2 rounded-control',
  lg: 'h-11 px-5 text-sm gap-2 rounded-control',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon: Icon,
  className,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-medium transition-all duration-200 ease-out hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.985] disabled:translate-y-0 disabled:scale-100 disabled:shadow-none disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" />
      ) : (
        Icon && <Icon className="h-4 w-4 shrink-0" />
      )}
      {children}
    </button>
  );
}
