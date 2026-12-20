'use client';

import Link from 'next/link';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ShieldQuestion } from 'lucide-react';
import HelpPanel from './HelpPanel';
import SiteFooter from '../site/SiteFooter';
import { TUTOR_NAV, tutorNavCurrent, type TutorPage } from './tutorNav';

// The frame of the tutor pages outside the Game Studio steps: same night background, a header
// with the tutor menu (tutorNav.ts, N2: Bàn làm việc, Bài, Lớp, Kết quả, Chơi trên lớp), the sign-out link and, top
// right, the shield that opens "Trợ giúp tài khoản & bảo mật" (HelpPanel) over the current page.

export default function TutorShell({ title, kicker, email, signOut, current, children, wide = false }: { title: string; kicker: string; email: string; signOut: () => void; current: TutorPage; children: ReactNode; wide?: boolean }) {
  const [help, setHelp] = useState(false);
  const shield = useRef<HTMLButtonElement>(null);
  const closeHelp = useCallback(() => {
    setHelp(false);
    shield.current?.focus();
  }, []);
  const on = tutorNavCurrent(current);
  const nav = (href: string, label: string, on: boolean) => (
    <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${on ? 'bg-amber-300 text-slate-950' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
      {label}
    </Link>
  );
  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-slate-950 text-slate-100 px-4 py-5 md:p-8 font-sans">
      <div aria-hidden className="tc-aurora" style={{ opacity: 0.35 }} />
      <div aria-hidden className="tc-grid" />
      <div className={`${wide ? 'max-w-6xl' : 'max-w-4xl'} mx-auto space-y-5`}>
        <header className="relative border-l-4 border-amber-300 bg-slate-900/80 p-5 space-y-3">
          <button
            ref={shield}
            type="button"
            onClick={() => setHelp(true)}
            aria-label="Trợ giúp tài khoản & bảo mật"
            aria-haspopup="dialog"
            aria-expanded={help}
            title="Trợ giúp tài khoản & bảo mật"
            className="absolute right-3 top-3 grid min-h-11 min-w-11 place-items-center rounded-lg border border-slate-600 text-amber-300 hover:border-amber-300 hover:bg-white/5"
          >
            <ShieldQuestion size={22} aria-hidden />
          </button>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 pr-12">
              <span className="text-amber-300 text-xs font-bold uppercase tracking-[0.18em]">{kicker}</span>
              <h1 className="text-2xl md:text-3xl font-extrabold text-white mt-2 break-words">{title}</h1>
              <p className="text-xs text-slate-400 mt-1 break-all">
                Đăng nhập: {email} · <button type="button" onClick={signOut} className="underline hover:text-white">Đăng xuất</button>
              </p>
            </div>
            <nav aria-label="Trang gia sư" className="flex flex-wrap gap-1 md:pr-12">
              {TUTOR_NAV.map((item) => nav(item.href, item.label, item.id === on))}
            </nav>
          </div>
        </header>
        {children}
        <SiteFooter />
      </div>
      {help && <HelpPanel onClose={closeHelp} />}
    </div>
  );
}
