import type { Metadata } from 'next';
import ExamFormatsPage from '../../../src/components/grammar/ExamFormatsPage';

export const metadata: Metadata = {
  title: 'Dạng bài theo kỳ thi | TutorCraft',
  description:
    'Tra cứu nhanh cấu trúc đề, thời gian làm bài, thang điểm và lệ phí tham khảo của các kỳ thi tiếng Anh.',
};

export default function DangBaiKyThiPage() {
  return <ExamFormatsPage />;
}
