import type { Metadata } from 'next';
import { Suspense } from 'react';
import ClassRoomsView from '../../../src/components/flashcard/home-practice/ClassRoomsView';

export const metadata: Metadata = {
  title: 'Phòng của lớp (Gia sư) | TutorCraft',
  description:
    'Gia sư theo dõi các phòng đấu 1-1 đang mở và vừa hoàn thành của học sinh trong lớp.',
};

export default function ClassRoomsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-white px-4 text-sm text-[#515154]">
          Đang mở danh sách phòng của lớp...
        </div>
      }
    >
      <ClassRoomsView />
    </Suspense>
  );
}
