import type { Metadata } from 'next';
import TcSiteBar from '../../../src/components/ui/TcSiteBar';
import { Suspense } from 'react';
import QuickPracticeView from '../../../src/components/flashcard/home-practice/QuickPracticeView';

export const metadata: Metadata = {
  title: 'Luyện nhanh | TutorCraft',
  description:
    'Chế độ Luyện nhanh trắc nghiệm trên dữ liệu mẫu, lưu tiến độ tạm trong trình duyệt.',
};

export default function QuickPracticePage() {
  return (
    <div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-[100dvh] bg-tc-paper text-tc-ink">
      <TcSiteBar current="student" />
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-tc-paper px-4 text-base text-tc-ash">
          Đang mở bài Luyện nhanh...
        </div>
      }
    >
      <QuickPracticeView />
    </Suspense>
    </div>
  );
}
