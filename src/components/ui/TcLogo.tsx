import Link from 'next/link';
import { tcJoin, TC_FOCUS_RING } from './tcClasses';

// The TutorCraft mark (DESIGN bản 2, C3 "T giấy và bút"): a rounded square of ink (paper in the
// dark theme); the T's bar is a strip of paper, its stem a straw pencil with a dark tip and a
// lighter ferrule. Plain SVG next to the word "TutorCraft"; it links to Bàn làm việc.

export const LOGO_HREF = '/tutor';

export function TcLogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" focusable="false" className="shrink-0">
      {/* The tile: ink in light, paper in dark (it follows --tc-ink). */}
      <rect x="0" y="0" width="28" height="28" rx="6" fill="var(--tc-ink)" />
      {/* T bar: a sheet of paper, one corner folded. */}
      <path d="M5 6.5h18v4.2H5z" fill="var(--tc-paper)" />
      <path d="M20.2 6.5H23v2.8z" fill="var(--tc-line-strong)" />
      {/* T stem: the pencil (straw), ferrule, wood and graphite tip pointing down. */}
      <rect x="11.6" y="10.7" width="4.8" height="9.3" fill="var(--tc-straw)" />
      <rect x="11.6" y="10.7" width="4.8" height="1.6" fill="var(--tc-line-strong)" />
      <path d="M11.6 20h4.8L14 24.2z" fill="#E9C9A0" />
      <path d="M13.2 22.8h1.6L14 24.2z" fill="var(--tc-on-straw)" />
    </svg>
  );
}

export function TcLogo({ href = LOGO_HREF, className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      aria-label="TutorCraft"
      className={tcJoin(
        'inline-flex min-h-11 items-center gap-2 rounded-tc-button font-tc-body text-lg font-tc-semibold text-tc-ink',
        TC_FOCUS_RING,
        className,
      )}
    >
      <TcLogoMark />
      <span aria-hidden="true">TutorCraft</span>
    </Link>
  );
}
