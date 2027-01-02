import type { Metadata } from 'next';
import {
  FeatureIntroPage,
  type FeatureIntroConfig,
} from '../../../src/components/intro/FeatureIntroPage';

const TITLE = 'Luyện viết tiếng Anh từ Beginner đến C1 | TutorCraft';
const DESCRIPTION =
  '32 đề viết Beginner đến C1 gồm đề ngắn 1 đoạn và đề dài đầy đủ, đếm từ trực tiếp, tự kiểm 4 tiêu chí, kiểm tra cơ bản trên máy không dùng AI, kèm chế độ Gia sư chấm và tổng hợp lỗi.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    locale: 'vi_VN',
    type: 'website',
    siteName: 'TutorCraft',
  },
};

const WRITING_INTRO: FeatureIntroConfig = {
  kicker: 'Giới thiệu · Luyện viết',
  title: 'Luyện viết tiếng Anh có hướng dẫn và nhận xét rõ ràng',
  lead: 'Chọn trong 32 đề viết từ Beginner đến C1, viết ngay trên trình duyệt với bộ đếm từ trực tiếp, tự rà theo 4 tiêu chí và nhận góp ý từ gia sư.',
  primaryLabel: 'Vào luyện viết',
  primaryHref: '/writing-demo?from=home',
  highlightsTitle: 'Tóm tắt nhanh',
  highlights: [
    { label: 'Ngân hàng đề', value: '32 đề (Beginner – C1)' },
    { label: 'Độ dài bài', value: 'Đề ngắn (1 đoạn) & Đề dài' },
    { label: 'Kiểm tra cơ bản', value: 'Trên máy, không dùng AI' },
    { label: 'Lưu bài viết', value: 'Tự động lưu trên máy' },
  ],
  insideKicker: 'Bên trong có gì',
  insideHeading: 'Gọn gàng cho từng buổi tập viết',
  insideLead:
    'Mọi công cụ học sinh cần để hoàn thành một bài viết đều nằm trên cùng một màn hình, không gây rối mắt.',
  insideItems: [
    {
      title: '32 đề viết từ Beginner đến C1',
      text: 'Gồm cả đề ngắn (1 đoạn văn) để luyện nhanh và đề dài (bài đầy đủ) để rèn bố cục, dễ lọc theo cấp độ, dạng bài và chủ đề.',
    },
    {
      title: 'Đếm từ thời gian thực và tự động lưu',
      text: 'Số từ cập nhật ngay khi gõ để học sinh canh đúng độ dài yêu cầu; bản nháp được tự động lưu trên máy để không mất công viết.',
    },
    {
      title: 'Bảng tự kiểm 4 tiêu chí',
      text: 'Trước khi nộp, học sinh tự đối chiếu bài viết theo 4 tiêu chí rõ ràng để rà lại ý, liên kết, ngữ pháp và chính tả.',
    },
    {
      title: 'Gợi ý kiểm tra cơ bản, không dùng AI',
      text: 'Máy chỉ ra các lỗi hình thức cơ bản ngay trên thiết bị, hoàn toàn minh bạch và không gửi bài viết ra dịch vụ AI bên ngoài.',
    },
  ],
  tutorHeading: 'Gia sư chấm bài và theo dõi lỗi chung',
  tutorLead:
    'Chuyển sang chế độ gia sư ngay trong trang để chấm bài, phân loại lỗi và sao lưu dữ liệu giảng dạy.',
  tutorSteps: [
    {
      n: '01',
      title: 'Chế độ Gia sư chấm',
      text: 'Chấm điểm từng tiêu chí, gắn nhãn lỗi trực tiếp trên bài nộp và ghi nhận xét ngắn gọn để học sinh sửa lại.',
    },
    {
      n: '02',
      title: 'Tổng hợp lỗi cho gia sư',
      text: 'Thống kê các nhóm lỗi học sinh hay gặp nhất và những đề khó để gia sư chuẩn bị trọng tâm cho buổi học sau.',
    },
    {
      n: '03',
      title: 'Xuất và nhập tệp JSON',
      text: 'Tải toàn bộ bài viết cùng nhận xét về máy dưới dạng tệp JSON, hoặc nhập lại trên máy khác khi cần tiếp tục chấm.',
    },
  ],
  closingHeading: 'Bắt đầu bài viết đầu tiên ngay hôm nay',
  closingText:
    'Mở thẳng khu Luyện viết trên trình duyệt, không cần cài đặt thêm công cụ nào.',
};

export default function WritingIntroPage() {
  return <FeatureIntroPage config={WRITING_INTRO} />;
}
