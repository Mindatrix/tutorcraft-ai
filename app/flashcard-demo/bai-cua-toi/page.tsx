import type { Metadata } from 'next';
import TcSiteBar from '../../../src/components/ui/TcSiteBar';
import { Suspense } from 'react';
import HomePracticeView from '../../../src/components/flashcard/home-practice/HomePracticeView';

export const metadata: Metadata = {
  title: 'Bài của tôi & Đề xuất cho bạn | TutorCraft',
  description:
    'Học sinh xem các bài đã được giao, luyện nhanh từ vựng và ôn lại những từ hay sai.',
};

export default function HomePracticePage() {
  return (
    <div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-[100dvh] bg-tc-paper text-tc-ink">
      <TcSiteBar current="student" />
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-tc-paper px-4 text-base text-tc-ash">
          Đang mở màn Bài của tôi...
        </div>
      }
    >
      <HomePracticeView />
    </Suspense>
    </div>
  );
}
