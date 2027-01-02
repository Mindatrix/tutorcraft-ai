import type { Metadata } from 'next';
import Link from 'next/link';
import { PageProblem } from '../src/components/site/PageProblem';
import { tcButtonClasses } from '../src/components/ui/TcButton';

export const metadata: Metadata = { title: 'Không tìm thấy trang | TutorCraft' };

// Nút quay về (02/01/2027): an address that matches no page. A guest on a closed page still goes to
// the sign-in page first (proxy.ts): this one only shows past that gate.
export default function NotFound() {
  return (
    <PageProblem title="Không tìm thấy trang này" lead="Địa chỉ có thể đã gõ sai hoặc trang đã được chuyển đi.">
      <Link href="/" className={tcButtonClasses({ variant: 'primary', size: 'student' })} data-not-found-home>
        Về trang chủ
      </Link>
      <Link href="/student" className={tcButtonClasses({ variant: 'link', size: 'student' })} data-not-found-student>
        Góc học sinh
      </Link>
    </PageProblem>
  );
}
