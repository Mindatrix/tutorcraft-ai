import type { HTMLAttributes, ReactNode } from 'react';
import { tcJoin } from './tcClasses';

// A plain card: 1px line border on the card colour. No shadow, no gradient, no thick side stripe.

export interface TcCardProps extends HTMLAttributes<HTMLElement> {
  /** "section" or "article" when the card is a landmark of its own; a div otherwise. */
  as?: 'div' | 'section' | 'article';
  /** Inner spacing; "none" when the content brings its own. */
  padding?: 'none' | 'default';
  children?: ReactNode;
}

export function tcCardClasses(padding: 'none' | 'default' = 'default', className?: string): string {
  return tcJoin(
    'min-w-0 max-w-full rounded-tc-card border border-tc-line bg-tc-card text-tc-ink',
    padding === 'default' && 'p-4 sm:p-5',
    // Hướng 1 (data-tc-h1 pages only): the border at ≥ 3:1 (#64748B) in both themes.
    'tc-h1:border-tc-line-strong',
    className,
  );
}

export function TcCard({ as: Tag = 'div', padding = 'default', className, children, ...rest }: TcCardProps) {
  return (
    <Tag {...rest} className={tcCardClasses(padding, className)}>
      {children}
    </Tag>
  );
}
