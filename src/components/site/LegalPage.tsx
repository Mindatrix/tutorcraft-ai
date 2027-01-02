import Link from 'next/link';
import type { ReactNode } from 'react';
import SiteFooter from './SiteFooter';
import { TcSiteBar } from '../ui/TcSiteBar';
import { LEGAL_UPDATED } from './siteLinks';

// N5: the frame of /privacy and /terms (light, easy to read): back to the home page, one h1, the
// date, short sections, the site footer. Text 16 px or more; links 44 px high.

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold text-tc-ink">{title}</h2>
      <div className="space-y-3 text-base leading-relaxed text-tc-ink">{children}</div>
    </section>
  );
}

export default function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div data-tc-page className="flex min-h-screen flex-col overflow-x-hidden bg-tc-paper text-tc-ink">
      <TcSiteBar />
      <main className="flex-1 px-4 py-8 sm:py-12">
        <article className="mx-auto max-w-3xl space-y-8">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center text-base font-medium text-tc-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
          >
            ← Về trang chủ
          </Link>
          <header className="space-y-2">
            <h1 className="text-3xl font-bold leading-tight break-words sm:text-4xl">{title}</h1>
            <p className="text-base text-tc-ash">Cập nhật: {LEGAL_UPDATED}</p>
            <p className="text-base leading-relaxed text-tc-ink">{intro}</p>
          </header>
          {children}
        </article>
      </main>
      <SiteFooter tone="light" />
    </div>
  );
}
