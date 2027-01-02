'use client';

import Link from 'next/link';
import { PageProblem } from '../src/components/site/PageProblem';
import { tcButtonClasses } from '../src/components/ui/TcButton';

// Nút quay về (02/01/2027): a page that broke while rendering. No technical details on screen.
// This Next.js (16.5) hands the boundary `retry` (re-fetch and re-render), see its error.md.
export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <PageProblem title="Trang bị lỗi" lead="Có trục trặc khi mở trang này. Em thử lại, hoặc về trang chủ.">
      <button type="button" onClick={() => retry()} className={tcButtonClasses({ variant: 'primary', size: 'student' })} data-error-retry>
        Thử lại
      </button>
      <Link href="/" className={tcButtonClasses({ variant: 'link', size: 'student' })} data-error-home>
        Về trang chủ
      </Link>
    </PageProblem>
  );
}
