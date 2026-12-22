import { useId, type InputHTMLAttributes } from 'react';
import { TC_FOCUS_RING, TC_H1_RADIUS, tcJoin } from './tcClasses';

// A text box with its label, an optional hint and an error. The error is written out with an
// icon, not shown by colour alone. Text is 16px so phones do not zoom in.

export interface TcTextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
}

export function tcTextInputClasses(hasError = false): string {
  return tcJoin(
    'block h-tc-input min-h-tc-input w-full min-w-0 max-w-full rounded-tc-input border bg-tc-card px-3',
    'font-tc-body text-base text-tc-ink placeholder:text-tc-ash',
    TC_FOCUS_RING,
    hasError ? 'border-2 border-tc-danger' : 'border-tc-line-strong',
    'disabled:cursor-not-allowed disabled:opacity-60',
    // Hướng 1 (data-tc-h1 pages only): softer corners; the 1px border (#64748B, ≥ 3:1) and the 16px
    // text stay; the border thickens to 2px while typing, so focus shows even without the ring.
    TC_H1_RADIUS,
    !hasError && 'tc-h1:focus:border-2 tc-h1:focus:border-tc-focus tc-h1:focus:px-[11px]',
  );
}

function ErrorIcon() {
  return (
    <svg aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="8.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 5.5v5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="10" cy="14.25" r="1.1" fill="currentColor" />
    </svg>
  );
}

export function TcTextInput({ label, hint, error, className, id, type = 'text', ...rest }: TcTextInputProps) {
  const autoId = useId();
  const inputId = id ?? `tc-input-${autoId}`;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={tcJoin('flex w-full min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className="font-tc-body text-base font-tc-semibold text-tc-ink">
        {label}
      </label>
      <input
        {...rest}
        id={inputId}
        type={type}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={tcTextInputClasses(Boolean(error))}
      />
      {hint && (
        <p id={hintId} className="font-tc-body text-base text-tc-ash">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="flex items-start gap-1.5 font-tc-body text-base font-tc-semibold text-tc-danger">
          <ErrorIcon />
          <span>
            <span className="sr-only">Lỗi: </span>
            {error}
          </span>
        </p>
      )}
    </div>
  );
}
