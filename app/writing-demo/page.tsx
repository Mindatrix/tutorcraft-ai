import type { Metadata } from 'next';
import WritingDemoView from '../../src/components/writing/WritingDemoView';

export const metadata: Metadata = {
  title: 'Luyện viết tiếng Anh | TutorCraft',
  description:
    'Ngân hàng đề viết Beginner–B2, đếm từ thời gian thực, bảng tự kiểm 4 tiêu chí, kiểm tra cơ bản trên máy và nhận xét gia sư.',
};

export default function WritingDemoPage() {
  return <WritingDemoView />;
}
