import type { Metadata } from 'next';
import ReviewView from '../../../src/components/ipa/ReviewView';

export const metadata: Metadata = {
  title: 'Rà nội dung IPA & Luyện nghe | TutorCraft',
  description:
    'Trang kiểm duyệt 96 mục nội dung nháp IPA và Luyện nghe: nghe thử US/UK, đánh dấu Đạt/Cần sửa, dấu vân nội dung và xuất JSON/Markdown.',
};

export default function IpaReviewPage() {
  return <ReviewView />;
}
