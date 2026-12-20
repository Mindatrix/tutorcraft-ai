import type { Metadata } from 'next';
import { Suspense } from 'react';
import DuelRoomView from '../../../src/components/flashcard/home-practice/DuelRoomView';

export const metadata: Metadata = {
  title: 'Đấu với bạn (1-1) | TutorCraft',
  description:
    'Học sinh ghép phòng đấu 1-1 với bạn cùng lớp hoặc Bạn Máy qua các trò chơi từ vựng.',
};

export default function DuelRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-white px-4 text-sm text-[#515154]">
          Đang mở màn Đấu với bạn...
        </div>
      }
    >
      <DuelRoomView />
    </Suspense>
  );
}
