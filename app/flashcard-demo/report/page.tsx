import type { Metadata } from 'next';
import TcSiteBar from '../../../src/components/ui/TcSiteBar';
import { Suspense } from 'react';
import TutorPracticeReportView from '../../../src/components/flashcard/TutorPracticeReportView';

export const metadata: Metadata = {
  title: 'Báo cáo gia sư Luyện tập | TutorCraft',
  description:
    'Tổng hợp tệp tiến độ Luyện tập của nhiều học sinh ngay trên trình duyệt, không lưu trữ ra ngoài.',
};

export default function FlashcardReportPage() {
  return (
    <div data-tc-page data-tc-h1 data-tc-zone="tutor" className="min-h-[100dvh] bg-tc-paper text-tc-ink">
      <TcSiteBar current="tutor" />
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-tc-paper px-4 text-base text-tc-ash">
          Đang mở màn Báo cáo gia sư...
        </div>
      }
    >
      <TutorPracticeReportView />
    </Suspense>
    </div>
  );
}
