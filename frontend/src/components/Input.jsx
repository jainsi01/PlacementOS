import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../utils/cn';

const BASE_INPUT_CLASS =
  'w-full rounded-control border bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-ink-subtle transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-primary-500/20';

export function Input({
  label,
  error,
  hint,
  icon: Icon,
  type = 'text',
  className,
  wrapperClassName,
  id,
  required,
  ...props
}) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const inputType = isPassword ? (showPassword ? 'text' : 'password') : type;
  const inputId = id || props.name;

  return (
    <div className={cn('space-y-1.5', wrapperClassName)}>
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium text-ink-secondary">
          {label}
          {required && <span className="ml-0.5 text-primary-600">*</span>}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
        )}
        <input
          id={inputId}
          type={inputType}
          className={cn(
            BASE_INPUT_CLASS,
            Icon ? 'pl-9' : '',
            isPassword ? 'pr-10' : '',
            error
              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-line focus:border-primary-500',
            props.disabled ? 'bg-canvasSecondary/70 text-ink-muted cursor-not-allowed' : '',
            className
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-muted transition-colors hover:text-primary-600"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
      {error && <p className="text-xs font-medium text-rose-600 animate-dropdown-in">{error}</p>}
      {!error && hint && <p className="text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

export function Select({ label, error, options = [], className, wrapperClassName, id, required, ...props }) {
  const selectId = id || props.name;
  return (
    <div className={cn('space-y-1.5', wrapperClassName)}>
      {label && (
        <label htmlFor={selectId} className="block text-xs font-medium text-ink-secondary">
          {label}
          {required && <span className="ml-0.5 text-primary-600">*</span>}
        </label>
      )}
      <select
        id={selectId}
        className={cn(
          BASE_INPUT_CLASS,
          error
            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
            : 'border-line focus:border-primary-500',
          className
        )}
        {...props}
      >
        {options.map((opt) =>
          typeof opt === 'string' ? (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ) : (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          )
        )}
      </select>
      {error && <p className="text-xs font-medium text-rose-600 animate-dropdown-in">{error}</p>}
    </div>
  );
}

export function Textarea({ label, error, hint, className, wrapperClassName, id, required, rows = 4, ...props }) {
  const areaId = id || props.name;
  return (
    <div className={cn('space-y-1.5', wrapperClassName)}>
      {label && (
        <label htmlFor={areaId} className="block text-xs font-medium text-ink-secondary">
          {label}
          {required && <span className="ml-0.5 text-primary-600">*</span>}
        </label>
      )}
      <textarea
        id={areaId}
        rows={rows}
        className={cn(
          BASE_INPUT_CLASS,
          'resize-y',
          error
            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
            : 'border-line focus:border-primary-500',
          className
        )}
        {...props}
      />
      {error && <p className="text-xs font-medium text-rose-600 animate-dropdown-in">{error}</p>}
      {!error && hint && <p className="text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}
