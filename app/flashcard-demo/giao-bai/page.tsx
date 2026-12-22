import type { Metadata } from 'next';
import { Suspense } from 'react';
import AssignLessonView from '../../../src/components/flashcard/home-practice/AssignLessonView';

export const metadata: Metadata = {
  title: 'Giao bài cho lớp (Gia sư) | TutorCraft',
  description:
    'Gia sư chọn bộ thẻ, trò chơi và giao bài luyện từ vựng về nhà cho từng lớp.',
};

export default function AssignLessonPage() {
  return (
    <Suspense
      fallback={
        <div data-tc-h1 data-tc-zone="tutor" className="flex min-h-[100dvh] items-center justify-center bg-tc-paper px-4 text-base text-tc-ash">
          Đang mở màn Giao bài cho lớp...
        </div>
      }
    >
      <AssignLessonView />
    </Suspense>
  );
}
