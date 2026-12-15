import type { Metadata } from 'next';
import { Suspense } from 'react';
import HomePracticeReportView from '../../../src/components/flashcard/home-practice/HomePracticeReportView';

export const metadata: Metadata = {
  title: 'Báo cáo luyện ở nhà (Gia sư) | TutorCraft',
  description:
    'Bản xem trước màn Báo cáo luyện ở nhà cho gia sư trên dữ liệu mẫu (chưa nối máy chủ).',
};

export default function HomePracticeReportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-white px-4 text-sm text-[#515154]">
          Đang mở Báo cáo luyện ở nhà...
        </div>
      }
    >
      <HomePracticeReportView />
    </Suspense>
  );
}
