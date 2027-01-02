import Link from 'next/link';
import SiteFooter from '../site/SiteFooter';
import { TOOL_CARDS, TOOLS_TOP_LINKS } from './toolsList';
import { withFrom } from '../../config/studyTools';
import { TcSiteBar } from '../ui/TcSiteBar';
import { tcButtonClasses } from '../ui/TcButton';
import { tcCardClasses } from '../ui/TcCard';

// Công cụ (/tools, N4): a grid of cards, one per tool. Open to everyone (no sign-in). On the theme
// tokens (22/12/2026): the site bar on top, paper page, card per tool, "Mở …" as outline buttons.

const go = tcButtonClasses({ variant: 'secondary' });

export default function ToolsHub() {
  return (
    <main data-tc-page className="min-h-screen bg-tc-paper text-tc-ink">
      <TcSiteBar />
      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 md:p-10">
        <nav aria-label="Đi tới" className="flex flex-wrap gap-2">
          {TOOLS_TOP_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex min-h-11 items-center rounded-tc-button px-3 text-base font-semibold text-tc-ink underline-offset-2 hover:bg-tc-card hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus" data-tools-top>
              {l.label}
            </Link>
          ))}
        </nav>
        <header className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-tc-ash">TutorCraft</p>
          <h1 className="text-3xl font-extrabold text-tc-ink">Công cụ</h1>
          <p className="max-w-2xl text-base text-tc-ash">Mọi công cụ học tiếng Anh ở một chỗ, cho gia sư và học sinh.</p>
        </header>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TOOL_CARDS.map((t) => (
            <li key={t.id} className={tcCardClasses('default', 'flex min-w-0 flex-col gap-3')} data-tool={t.id}>
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-tc-ash">{t.forWho}</p>
                <h2 className="text-xl font-extrabold text-tc-ink break-words">{t.title}</h2>
                <p className="text-base text-tc-ash">{t.blurb}</p>
              </div>
              {/* Nút quay về (02/01/2027): from=tools, but not on "Bài được giao" (a student's page). */}
              <Link href={t.id === 'assigned' ? t.href : withFrom(t.href, 'tools')} className={`${go} mt-auto self-start`}>
                Mở {t.title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div className="mx-auto mt-4 w-full max-w-5xl">
        <SiteFooter tone="light" />
      </div>
    </main>
  );
}
