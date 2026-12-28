import * as React from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, hint, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;

    return (
      <div className="space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-[var(--text-primary)]"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            'clay-inset h-9 w-full rounded-xl px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 transition',
            error && 'border-[var(--danger)]',
            className,
          )}
          aria-invalid={error ? 'true' : undefined}
          {...props}
        />
        {error ? (
          <p className="text-xs text-[var(--danger)]" role="alert">
            {error}
          </p>
        ) : hint ? (
          <p className="text-xs text-[var(--text-secondary)]">{hint}</p>
        ) : null}
      </div>
    );
  },
);
Input.displayName = 'Input';
