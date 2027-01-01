import type { Metadata } from 'next';
import TcSiteBar from '../../../src/components/ui/TcSiteBar';
import { Suspense } from 'react';
import ClassRoomsView from '../../../src/components/flashcard/home-practice/ClassRoomsView';

export const metadata: Metadata = {
  title: 'Phòng của lớp (Gia sư) | TutorCraft',
  description:
    'Gia sư theo dõi các phòng đấu 1-1 đang mở và vừa hoàn thành của học sinh trong lớp.',
};

export default function ClassRoomsPage() {
  return (
    <div data-tc-page data-tc-h1 data-tc-zone="tutor" className="min-h-[100dvh] bg-tc-paper text-tc-ink">
      <TcSiteBar current="tutor" />
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-tc-paper px-4 text-base text-tc-ash">
          Đang mở danh sách phòng của lớp...
        </div>
      }
    >
      <ClassRoomsView />
    </Suspense>
    </div>
  );
}
