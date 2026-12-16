import type { Metadata } from 'next';
import { Suspense } from 'react';
import ClassRoomsView from '../../../src/components/flashcard/home-practice/ClassRoomsView';

export const metadata: Metadata = {
  title: 'Phòng của lớp (Gia sư) | TutorCraft',
  description:
    'Danh sách phòng Đấu với bạn 1-1 đang mở và vừa xong của lớp (dữ liệu mẫu).',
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
