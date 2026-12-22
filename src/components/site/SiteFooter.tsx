import Link from 'next/link';
import { PRODUCT_NAME, SITE_FOOTER_LINKS } from './siteLinks';

// N5: the site footer (Ghi công · Quyền riêng tư · Điều khoản). Added page by page, never in
// app/layout.tsx, so it never sits on a full-screen game. `tone`: the page's background.
// 22/12/2026: "light" is the themed pages (tc-* tokens, light or dark with the switch); "dark" is the
// home page's night ground (fixed night tokens), until the home page is redesigned.

export default function SiteFooter({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const dark = tone === 'dark';
  const link = `inline-flex min-h-11 items-center rounded-md px-2 text-base font-semibold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 ${
    dark ? 'text-tc-night-text focus-visible:ring-tc-straw' : 'text-tc-ink hover:text-tc-focus focus-visible:ring-tc-focus'
  }`;
  return (
    <footer className={`relative w-full border-t ${dark ? 'border-tc-night-text/10 text-tc-night-text-muted' : 'border-tc-line text-tc-ash'}`} data-site-footer>
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-4">
        <p className="text-base">© {PRODUCT_NAME}</p>
        <nav aria-label="Thông tin về trang" className="-mx-2 flex flex-wrap">
          {SITE_FOOTER_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={link}>
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
