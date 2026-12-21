'use client';

import Link from 'next/link';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ShieldQuestion } from 'lucide-react';
import HelpPanel from './HelpPanel';
import SiteFooter from '../site/SiteFooter';
import { TUTOR_NAV, tutorNavCurrent, type TutorPage } from './tutorNav';
import { SHELL, type TutorShellTone } from './tutorShellTone';
import { TcLogo } from '../ui/TcLogo';
import { TcThemeToggle } from '../ui/TcThemeToggle';

// The frame of the tutor pages: the logo (to Bàn làm việc), the tutor menu (tutorNav.ts), the
// sign-out link and, top right, the light/dark switch and the shield that opens "Trợ giúp tài
// khoản & bảo mật" (HelpPanel) over the current page. Every colour is a theme token (DESIGN bản 2,
// 22/12/2026): the frame is light or dark with the switch, never a fixed dark. email/signOut are
// left out on pages that do not sign in through TutorGate. `tone` is accepted for older callers.

export default function TutorShell({ title, kicker, email, signOut, current, children, wide = false }: { title: string; kicker: string; email?: string; signOut?: () => void; current: TutorPage; children: ReactNode; wide?: boolean; tone?: TutorShellTone }) {
  const [help, setHelp] = useState(false);
  const shield = useRef<HTMLButtonElement>(null);
  const closeHelp = useCallback(() => {
    setHelp(false);
    shield.current?.focus();
  }, []);
  const on = tutorNavCurrent(current);
  const nav = (href: string, label: string, on: boolean) => (
    <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`inline-flex min-h-11 items-center rounded-tc-button px-3 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus ${on ? 'bg-tc-straw text-tc-on-straw' : 'text-tc-ink hover:bg-tc-paper'}`}>
      {label}
    </Link>
  );
  return (
    <div className={SHELL.page} data-tutor-shell>
      <div className={`${wide ? 'max-w-6xl' : 'max-w-4xl'} mx-auto space-y-5`}>
        <header className={SHELL.header}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TcLogo />
            <div className="flex items-center gap-2">
              <TcThemeToggle />
              <button
                ref={shield}
                type="button"
                onClick={() => setHelp(true)}
                aria-label="Trợ giúp tài khoản & bảo mật"
                aria-haspopup="dialog"
                aria-expanded={help}
                title="Trợ giúp tài khoản & bảo mật"
                className={SHELL.shield}
              >
                <ShieldQuestion size={22} aria-hidden />
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <span className={SHELL.kicker}>{kicker}</span>
              <h1 className={SHELL.title}>{title}</h1>
              {signOut && (
                <p className={SHELL.account}>
                  Đăng nhập: {email} · <button type="button" onClick={signOut} className={SHELL.signOut}>Đăng xuất</button>
                </p>
              )}
            </div>
            <nav aria-label="Trang gia sư" className="flex flex-wrap gap-1">
              {TUTOR_NAV.map((item) => nav(item.href, item.label, item.id === on))}
            </nav>
          </div>
        </header>
        {children}
        <SiteFooter tone="light" />
      </div>
      {help && <HelpPanel onClose={closeHelp} />}
    </div>
  );
}
