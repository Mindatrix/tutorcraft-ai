import type { Metadata } from 'next';
import { Suspense } from 'react';
import TutorPracticeReportView from '../../../src/components/flashcard/TutorPracticeReportView';

export const metadata: Metadata = {
  title: 'Báo cáo gia sư Luyện tập | TutorCraft',
  description:
    'Tổng hợp tệp tiến độ Luyện tập của nhiều học sinh ngay trên trình duyệt, không lưu trữ ra ngoài.',
};

export default function FlashcardReportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-white px-4 text-sm text-[#515154]">
          Đang mở màn Báo cáo gia sư...
        </div>
      }
    >
      <TutorPracticeReportView />
    </Suspense>
  );
}
