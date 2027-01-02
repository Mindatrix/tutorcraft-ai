import type { Metadata } from 'next';
import Link from 'next/link';
import audio from '../../content/audio_catalog.json';
import DictionaryCreditsSection from '../../src/components/credits/DictionaryCreditsSection';
import SiteFooter from '../../src/components/site/SiteFooter';
import { TcSiteBar } from '../../src/components/ui/TcSiteBar';
import { LEGAL_UPDATED, soundLicenceSettled } from '../../src/components/site/siteLinks';

export const metadata: Metadata = {
  title: 'Ghi công & Giấy phép dữ liệu · TutorCraft',
  description:
    'Nguồn gốc và giấy phép của dữ liệu từ điển Anh–Việt, nhạc, âm thanh và công nghệ dùng trong TutorCraft.',
};

interface Sound {
  id: string;
  kind: string;
  author: string;
  license: string;
  source: string;
  ai?: boolean;
}

/** Gom một dòng cho mỗi trang nguồn (giữ nguyên credit nhạc/âm thanh của game). */
function soundCredits() {
  const by = new Map<
    string,
    {
      names: string[];
      author: string;
      license: string;
      source: string;
      ai: boolean;
      kind: string;
    }
  >();
  for (const s of audio as Sound[]) {
    // N5: only a licence that is settled (a sound whose licence is still to be checked is left out).
    if (!soundLicenceSettled(s.license)) continue;
    const key = s.source || `${s.author}|${s.id}`;
    const e = by.get(key) ?? {
      names: [],
      author: s.author,
      license: s.license,
      source: s.source,
      ai: !!s.ai,
      kind: s.kind,
    };
    e.names.push(s.id);
    by.set(key, e);
  }
  return [...by.values()].sort(
    (a, b) =>
      (a.kind === 'music' ? 0 : 1) - (b.kind === 'music' ? 0 : 1) ||
      a.author.localeCompare(b.author),
  );
}

const TECH = [
  ['Next.js, React', 'MIT', 'https://nextjs.org'],
  ['Supabase', 'Apache-2.0', 'https://supabase.com'],
] as const;

/** N5 (Đạt, 21/12/2026): the fonts of app/layout.tsx (next/font/google). */
const FONTS = [
  ['Geist', 'https://fonts.google.com/specimen/Geist'],
  ['Geist Mono', 'https://fonts.google.com/specimen/Geist+Mono'],
  ['Be Vietnam Pro', 'https://fonts.google.com/specimen/Be+Vietnam+Pro'],
  ['Baloo 2', 'https://fonts.google.com/specimen/Baloo+2'],
] as const;
const FONT_LICENSE = 'SIL Open Font License 1.1';

export default function CreditsPage() {
  return (
    <div data-tc-page className="flex min-h-screen flex-col overflow-x-hidden bg-tc-paper text-tc-ink">
    <TcSiteBar />
    <main className="flex-1 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-3xl space-y-10">
        <div>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center text-base font-medium text-tc-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
          >
            ← Về trang chủ
          </Link>
          <p className="mt-2 text-base text-tc-ash">Cập nhật: {LEGAL_UPDATED}</p>
        </div>

        {/* Phần chính: Nguồn & giấy phép dữ liệu Từ điển */}
        <DictionaryCreditsSection />

        {/* Giữ nguyên phần ghi công Nhạc, âm thanh & Công nghệ sẵn có */}
        <section
          aria-labelledby="audio-credits-heading"
          className="border-t border-tc-line pt-8"
        >
          <h2
            id="audio-credits-heading"
            className="text-xl font-bold text-tc-ink"
          >
            Nhạc và âm thanh trong trò chơi
          </h2>
          <p className="mt-2 text-base text-tc-ash">
            Tất cả đều theo giấy phép CC0 hoặc phạm vi công cộng (public domain).
            Âm thanh ghi “AI” do nhà cung cấp tạo bằng AI/tổng hợp và công bố CC0.
          </p>
          <ul className="mt-4 divide-y divide-tc-line border-y border-tc-line">
            {soundCredits().map((c) => (
              <li
                key={c.source + c.names[0]}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between"
              >
                <span className="min-w-0 break-words">
                  {c.source ? (
                    <a
                      href={c.source}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center font-semibold text-tc-ink hover:text-tc-focus hover:underline"
                    >
                      {c.names.length > 3
                        ? `${c.names.slice(0, 3).join(', ')} và ${c.names.length - 3} âm khác`
                        : c.names.join(', ')}
                    </a>
                  ) : (
                    <span className="font-semibold text-tc-ink">
                      {c.names.join(', ')}
                    </span>
                  )}
                  {c.kind === 'music' && (
                    <span className="ml-2 text-base font-medium text-tc-sea-text">
                      nhạc
                    </span>
                  )}
                  {c.ai && (
                    <span className="ml-2 text-base font-medium text-tc-ink">
                      AI
                    </span>
                  )}
                </span>
                <span className="text-base text-tc-ash">
                  {c.author && !/không ghi|chưa ghi/i.test(c.author)
                    ? c.author
                    : 'Không rõ tác giả'}{' '}
                  · {c.license.replace(/\s*\(.*\)$/, '')}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="tech-credits-heading">
          <h2
            id="tech-credits-heading"
            className="text-xl font-bold text-tc-ink"
          >
            Công nghệ
          </h2>
          <ul className="mt-4 divide-y divide-tc-line border-y border-tc-line">
            {TECH.map(([name, lic, url]) => (
              <li
                key={name}
                className="flex items-baseline justify-between gap-3 py-3"
              >
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center font-semibold text-tc-ink hover:text-tc-focus hover:underline"
                >
                  {name}
                </a>
                <span className="text-base text-tc-ash">{lic}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="font-credits-heading">
          <h2 id="font-credits-heading" className="text-xl font-bold text-tc-ink">
            Phông chữ
          </h2>
          <ul className="mt-4 divide-y divide-tc-line border-y border-tc-line">
            {FONTS.map(([name, url]) => (
              <li key={name} className="flex flex-wrap items-baseline justify-between gap-x-3 py-3">
                <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-tc-ink hover:text-tc-focus hover:underline">
                  {name}
                </a>
                <span className="text-base text-tc-ash">{FONT_LICENSE}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
    <SiteFooter tone="light" />
    </div>
  );
}
