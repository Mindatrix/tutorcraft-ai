import Link from 'next/link';
import SiteFooter from '../site/SiteFooter';
import { TOOL_CARDS, TOOLS_TOP_LINKS } from './toolsList';

// Công cụ (/tools, N4): a grid of cards, one per tool. Open to everyone (no sign-in): the same dark
// background, borders and amber links as the tutor and student pages.

const go =
  'inline-flex min-h-11 items-center justify-center rounded-lg border-2 border-amber-300 px-4 text-base font-bold text-amber-200 hover:bg-amber-300/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950';

export default function ToolsHub() {
  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-slate-950 px-4 py-8 text-slate-100 md:p-10">
      <div aria-hidden className="tc-grid" />
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <nav aria-label="Đi tới" className="flex flex-wrap gap-2">
          {TOOLS_TOP_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex min-h-11 items-center rounded-lg px-3 text-base font-bold text-slate-200 underline-offset-2 hover:bg-white/10 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300" data-tools-top>
              {l.label}
            </Link>
          ))}
        </nav>
        <header className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">TutorCraft</p>
          <h1 className="text-3xl font-extrabold text-white">Công cụ</h1>
          <p className="max-w-2xl text-base text-slate-300">Mọi công cụ học tiếng Anh ở một chỗ, cho gia sư và học sinh.</p>
        </header>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TOOL_CARDS.map((t) => (
            <li key={t.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-700 bg-slate-900/70 p-5" data-tool={t.id}>
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-bold text-slate-300">{t.forWho}</p>
                <h2 className="text-xl font-extrabold text-white break-words">{t.title}</h2>
                <p className="text-base text-slate-300">{t.blurb}</p>
              </div>
              <Link href={t.href} className={`${go} mt-auto self-start`}>
                Mở {t.title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div className="mx-auto mt-10 w-full max-w-5xl">
        <SiteFooter />
      </div>
    </main>
  );
}
