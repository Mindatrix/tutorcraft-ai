import type { Metadata } from 'next';
import { Suspense } from 'react';
import QuickPracticeView from '../../../src/components/flashcard/home-practice/QuickPracticeView';

export const metadata: Metadata = {
  title: 'Luyện nhanh | TutorCraft',
  description:
    'Chế độ Luyện nhanh trắc nghiệm trên dữ liệu mẫu, lưu tiến độ tạm trong trình duyệt.',
};

export default function QuickPracticePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-white px-4 text-sm text-[#515154]">
          Đang mở bài Luyện nhanh...
        </div>
      }
    >
      <QuickPracticeView />
    </Suspense>
  );
}
