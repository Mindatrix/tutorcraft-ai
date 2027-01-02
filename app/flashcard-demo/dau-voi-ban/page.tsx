import type { Metadata } from 'next';
import TcSiteBar from '../../../src/components/ui/TcSiteBar';
import { Suspense } from 'react';
import DuelRoomView from '../../../src/components/flashcard/home-practice/DuelRoomView';

export const metadata: Metadata = {
  title: 'Đấu với bạn (1-1) | TutorCraft',
  description:
    'Học sinh ghép phòng đấu 1-1 với bạn cùng lớp hoặc Bạn Máy qua các trò chơi từ vựng.',
};

export default function DuelRoomPage() {
  return (
    <div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-[100dvh] bg-tc-paper text-tc-ink">
      <TcSiteBar current="student" />
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-tc-paper px-4 text-base text-tc-ash">
          Đang mở màn Đấu với bạn...
        </div>
      }
    >
      <DuelRoomView />
    </Suspense>
    </div>
  );
}
