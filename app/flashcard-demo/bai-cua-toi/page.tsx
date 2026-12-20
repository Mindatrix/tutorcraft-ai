import type { Metadata } from 'next';
import { Suspense } from 'react';
import HomePracticeView from '../../../src/components/flashcard/home-practice/HomePracticeView';

export const metadata: Metadata = {
  title: 'Bài của tôi & Đề xuất cho bạn | TutorCraft',
  description:
    'Học sinh xem các bài đã được giao, luyện nhanh từ vựng và ôn lại những từ hay sai.',
};

export default function HomePracticePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-white px-4 text-sm text-[#515154]">
          Đang mở màn Bài của tôi...
        </div>
      }
    >
      <HomePracticeView />
    </Suspense>
  );
}
