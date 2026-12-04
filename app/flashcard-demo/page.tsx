import type { Metadata } from 'next';
import LibraryView from '../../src/components/flashcard/LibraryView';

export const metadata: Metadata = {
  title: 'Thư viện Flashcard | TutorCraft',
  description:
    'Biến mỗi bài học thành một cuộc dạo chơi — Quản lý thư mục, tìm kiếm, sắp xếp và tiếp tục bản nháp bộ thẻ Flashcard.',
};

export default function FlashcardDemoPage() {
  return <LibraryView />;
}
