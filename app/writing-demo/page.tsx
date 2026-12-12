import type { Metadata } from 'next';
import WritingDemoView from '../../src/components/writing/WritingDemoView';

export const metadata: Metadata = {
  title: 'Luyện viết tiếng Anh | TutorCraft',
  description:
    'Ngân hàng 32 đề viết Beginner–C1, lọc theo cấp/loại/chủ đề, đếm từ thời gian thực, bảng tự kiểm 4 tiêu chí, kiểm tra cơ bản trên máy và nhận xét gia sư.',
};

export default function WritingDemoPage() {
  return <WritingDemoView />;
}
