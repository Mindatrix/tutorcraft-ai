import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { TC_FOCUS_RING, TC_H1_PRESS, TC_H1_RADIUS, tcJoin } from './tcClasses';

// A 44 × 44 button that shows only an icon, so a label for screen readers is required.

export interface TcIconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children'> {
  /** Required: what the button does, read out in place of the icon. */
  'aria-label': string;
  /** The icon (decorative; hidden from screen readers). */
  icon: ReactNode;
  /** "secondary" has a border; "ghost" has none until hovered. */
  variant?: 'secondary' | 'ghost';
}

export function tcIconButtonClasses(variant: 'secondary' | 'ghost' = 'secondary', disabled = false, className?: string): string {
  return tcJoin(
    'inline-flex h-11 w-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-tc-button text-tc-ink',
    TC_FOCUS_RING,
    variant === 'secondary' ? 'border border-tc-line-strong bg-tc-card hover:bg-tc-paper' : 'border border-transparent bg-transparent hover:bg-tc-paper',
    disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
    // Hướng 1 (data-tc-h1 pages only): softer corners, the air colour on hover, a 2px press.
    TC_H1_RADIUS,
    !disabled && `tc-h1:hover:bg-tc-air ${TC_H1_PRESS}`,
    className,
  );
}

export function TcIconButton({ icon, variant = 'secondary', className, type = 'button', disabled, ...rest }: TcIconButtonProps) {
  return (
    <button {...rest} type={type} disabled={disabled} className={tcIconButtonClasses(variant, Boolean(disabled), className)}>
      <span aria-hidden="true" className="inline-flex">
        {icon}
      </span>
    </button>
  );
}
