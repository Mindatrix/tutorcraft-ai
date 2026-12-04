'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

// The frame of the tutor pages outside the Game Studio steps: same night background, a header
// with the two places a tutor goes (make a battle, my battles) and the sign-out link.

export default function TutorShell({ title, kicker, email, signOut, current, children, wide = false }: { title: string; kicker: string; email: string; signOut: () => void; current: 'create' | 'battles' | 'match'; children: ReactNode; wide?: boolean }) {
  const nav = (href: string, label: string, on: boolean) => (
    <Link href={href} aria-current={on ? 'page' : undefined} className={`inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-bold ${on ? 'bg-amber-300 text-slate-950' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
      {label}
    </Link>
  );
  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-slate-950 text-slate-100 px-4 py-5 md:p-8 font-sans">
      <div aria-hidden className="tc-aurora" style={{ opacity: 0.35 }} />
      <div aria-hidden className="tc-grid" />
      <div className={`${wide ? 'max-w-6xl' : 'max-w-4xl'} mx-auto space-y-5`}>
        <header className="border-l-4 border-amber-300 bg-slate-900/80 p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="text-amber-300 text-xs font-bold uppercase tracking-[0.18em]">{kicker}</span>
              <h1 className="text-2xl md:text-3xl font-extrabold text-white mt-2 break-words">{title}</h1>
              <p className="text-xs text-slate-400 mt-1 break-all">
                Đăng nhập: {email} · <button type="button" onClick={signOut} className="underline hover:text-white">Đăng xuất</button>
              </p>
            </div>
            <nav aria-label="Trang gia sư" className="flex flex-wrap gap-1">
              {nav('/tutor/battles', 'Đấu trường của tôi', current === 'battles')}
              {nav('/tutor/create', 'Tạo đấu trường', current === 'create')}
            </nav>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
