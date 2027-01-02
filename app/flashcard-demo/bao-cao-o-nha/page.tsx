import type { Metadata } from 'next';
import { Suspense } from 'react';
import HomePracticeReportView from '../../../src/components/flashcard/home-practice/HomePracticeReportView';

export const metadata: Metadata = {
  title: 'Báo cáo luyện ở nhà (Gia sư) | TutorCraft',
  description:
    'Gia sư theo dõi tiến độ luyện ở nhà, tỷ lệ đúng và danh sách từ yếu của từng lớp.',
};

export default function HomePracticeReportPage() {
  return (
    <Suspense
      fallback={
        <div data-tc-h1 data-tc-zone="tutor" className="flex min-h-[100dvh] items-center justify-center bg-tc-paper px-4 text-base text-tc-ash">
          Đang mở Báo cáo luyện ở nhà...
        </div>
      }
    >
      <HomePracticeReportView />
    </Suspense>
  );
}
