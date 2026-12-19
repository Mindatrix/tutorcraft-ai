import type { Metadata } from 'next';
import { Suspense } from 'react';
import DuelRoomView from '../../../src/components/flashcard/home-practice/DuelRoomView';

export const metadata: Metadata = {
  title: 'Đấu với bạn (1-1) | TutorCraft',
  description:
    'Bản xem trước giao diện Đấu với bạn 1-1 (Kéo co / Đua thuyền) trên dữ liệu mẫu.',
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
