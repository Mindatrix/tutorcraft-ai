'use client';

import './globals.css';
import { PageProblem } from '../src/components/site/PageProblem';
import { tcButtonClasses } from '../src/components/ui/TcButton';

// Nút quay về (02/01/2027): the root layout itself broke. This replaces the whole document, so it
// brings its own <html>, <body> and styles; a plain <a> (the app around it is gone). No details shown.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="vi">
      <body>
        <title>Trang bị lỗi | TutorCraft</title>
        <PageProblem title="Trang bị lỗi" lead="Có trục trặc khi mở trang này. Em thử lại, hoặc về trang chủ.">
          <button type="button" onClick={() => retry()} className={tcButtonClasses({ variant: 'primary', size: 'student' })} data-error-retry>
            Thử lại
          </button>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the router is gone with the root layout */}
          <a href="/" className={tcButtonClasses({ variant: 'link', size: 'student' })} data-error-home>
            Về trang chủ
          </a>
        </PageProblem>
      </body>
    </html>
  );
}
