import Link from 'next/link';
import { TcLogo } from './TcLogo';
import { TcThemeToggle } from './TcThemeToggle';
import { tcJoin } from './tcClasses';

// The head of the shared public pages (Đạt, 22/12/2026): /tools, the student pages, the sign-in pages
// and the legal pages. The logo on the left; on the right the two ways in (tutors, students) and the
// light/dark switch. The tutor pages keep their own frame (TutorShell).

export const SITE_BAR_LINKS = [
  { id: 'tutor', label: 'Bàn làm việc', href: '/tutor' },
  { id: 'student', label: 'Góc học sinh', href: '/student' },
] as const;
export type SiteBarPlace = (typeof SITE_BAR_LINKS)[number]['id'];

export function TcSiteBar({ current }: { current?: SiteBarPlace }) {
  return (
    <header data-tc-site-bar className="w-full border-b border-tc-line bg-tc-card">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
        <TcLogo href="/" />
        <div className="flex flex-wrap items-center gap-1">
          <nav aria-label="Lối vào" className="flex flex-wrap items-center gap-1">
            {SITE_BAR_LINKS.map((l) => (
              <Link
                key={l.id}
                href={l.href}
                aria-current={l.id === current ? 'page' : undefined}
                className={tcJoin(
                  'inline-flex min-h-11 items-center rounded-tc-button px-3 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus',
                  l.id === current ? 'bg-tc-straw text-tc-on-straw' : 'text-tc-ink hover:bg-tc-paper',
                )}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <TcThemeToggle />
        </div>
      </div>
    </header>
  );
}

export default TcSiteBar;
