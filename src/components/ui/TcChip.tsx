import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { TC_FOCUS_RING, TC_H1_PRESS, tcJoin } from './tcClasses';

// A chip that can be picked: picked is straw behind on-straw ink (never straw text), with a check
// mark so the state does not rest on colour alone. At least 44px high to tap.

export interface TcChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  selected?: boolean;
  children: ReactNode;
}

export function tcChipClasses(selected = false, className?: string): string {
  return tcJoin(
    'inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-tc-chip border px-3 font-tc-body text-base',
    TC_FOCUS_RING,
    selected ? 'border-tc-straw bg-tc-straw text-tc-on-straw font-tc-semibold' : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper',
    // Hướng 1 (data-tc-h1 pages only): a pill; selected takes the zone's accent.
    'tc-h1:rounded-full tc-h1:px-4',
    selected ? 'tc-h1:border-tc-accent tc-h1:bg-tc-accent tc-h1:text-tc-on-accent' : 'tc-h1:hover:bg-tc-air',
    TC_H1_PRESS,
    'cursor-pointer disabled:cursor-not-allowed disabled:opacity-60',
    className,
  );
}

export function TcChip({ selected = false, className, type = 'button', children, ...rest }: TcChipProps) {
  return (
    <button {...rest} type={type} aria-pressed={selected} className={tcChipClasses(selected, className)}>
      {selected && (
        <svg aria-hidden="true" className="h-4 w-4 shrink-0" viewBox="0 0 16 16" fill="none">
          <path d="M3 8.5l3 3 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      <span className="min-w-0 truncate">{children}</span>
    </button>
  );
}
