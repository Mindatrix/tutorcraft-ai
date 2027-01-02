import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { TC_FOCUS_RING, TC_H1_PRESS, TC_H1_RADIUS, tcJoin } from './tcClasses';

// Button on the design tokens. Straw is only ever a background here; text on it is on-straw ink
// (the same dark in both themes).

export type TcButtonVariant = 'primary' | 'secondary' | 'link';
export type TcButtonSize = 'default' | 'student';

interface TcButtonOwnProps {
  variant?: TcButtonVariant;
  /** "default" is 44px high, "student" 48px. */
  size?: TcButtonSize;
  /** Shows a spinner and the loading label; the button cannot be pressed meanwhile. */
  loading?: boolean;
  /** Read out and shown while loading. */
  loadingLabel?: string;
  className?: string;
  children?: ReactNode;
}

export type TcButtonProps =
  | (TcButtonOwnProps & Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof TcButtonOwnProps> & { href?: undefined })
  | (TcButtonOwnProps & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof TcButtonOwnProps> & { href: string; disabled?: boolean });

export const TC_BUTTON_VARIANT: Record<TcButtonVariant, string> = {
  primary: 'bg-tc-straw text-tc-on-straw border border-tc-straw hover:brightness-95',
  secondary: 'bg-tc-card text-tc-ink border border-tc-line-strong hover:bg-tc-paper',
  link: 'bg-transparent text-tc-focus border border-transparent hover:underline underline-offset-4',
};

/**
 * Hướng 1, on a page with data-tc-h1 only: the main button takes the zone's accent (tutor green or
 * student yellow) with a 3px bottom edge; the secondary one stays an outline. One main button per block.
 */
export const TC_BUTTON_H1: Record<TcButtonVariant, string> = {
  primary: `tc-h1:bg-tc-accent tc-h1:text-tc-on-accent tc-h1:border-tc-accent tc-h1:border-b-[3px] tc-h1:border-b-tc-accent-edge tc-h1:hover:brightness-105 ${TC_H1_PRESS}`,
  secondary: `tc-h1:hover:bg-tc-air ${TC_H1_PRESS}`,
  link: '',
};

/** Locked (disabled, not loading): dashed strong line, ash text. Put the reason in a line below. */
export const TC_BUTTON_LOCKED = 'bg-transparent text-tc-ash border border-dashed border-tc-line-strong';

export const TC_BUTTON_SIZE: Record<TcButtonSize, string> = {
  default: 'h-tc-button min-h-tc-button px-4',
  student: 'h-tc-button-student min-h-tc-button-student px-5',
};

export function tcButtonClasses({
  variant = 'primary',
  size = 'default',
  disabled = false,
  className,
}: { variant?: TcButtonVariant; size?: TcButtonSize; disabled?: boolean; className?: string } = {}): string {
  return tcJoin(
    'inline-flex max-w-full items-center justify-center gap-2 rounded-tc-button font-tc-body text-base font-tc-semibold',
    'transition-colors',
    TC_FOCUS_RING,
    // A locked button is drawn plainly locked (dashed line, ash text), never just faded.
    disabled ? TC_BUTTON_LOCKED : TC_BUTTON_VARIANT[variant],
    !disabled && TC_BUTTON_H1[variant],
    variant !== 'link' && TC_H1_RADIUS,
    TC_BUTTON_SIZE[size],
    disabled ? 'cursor-not-allowed' : 'cursor-pointer',
    className,
  );
}

function Spinner() {
  return (
    <svg aria-hidden="true" className="h-5 w-5 animate-spin motion-reduce:animate-none" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function TcButton(props: TcButtonProps) {
  const { variant, size, loading = false, loadingLabel = 'Đang xử lý…', className, children, ...rest } = props;
  const blocked = Boolean(rest.disabled) || loading;
  // While loading it keeps its own look (with the spinner); only a real lock is drawn locked.
  const classes = tcButtonClasses({ variant, size, disabled: Boolean(rest.disabled) && !loading, className });
  const content = loading ? (
    <>
      <Spinner />
      <span>{loadingLabel}</span>
    </>
  ) : (
    children
  );

  if (typeof rest.href === 'string') {
    const { href, disabled: _disabled, ...anchor } = rest as AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; disabled?: boolean };
    void _disabled;
    if (blocked) {
      // A link cannot be disabled: show it as text that is not a link.
      return (
        <span className={classes} aria-disabled="true" aria-busy={loading || undefined} role="link">
          {content}
        </span>
      );
    }
    return (
      <a href={href} className={classes} {...anchor}>
        {content}
      </a>
    );
  }

  const { type = 'button', ...button } = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button {...button} type={type} className={classes} disabled={blocked} aria-busy={loading || undefined}>
      {content}
    </button>
  );
}
