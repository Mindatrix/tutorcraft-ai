import type { Metadata } from 'next';
import {
  FeatureIntroPage,
  type FeatureIntroConfig,
} from '../../../src/components/intro/FeatureIntroPage';

const TITLE = 'Luyện nghe tiếng Anh 7 cấp độ Beginner đến C2 | TutorCraft';
const DESCRIPTION =
  '70 bài nghe tiếng Anh chia đều 7 cấp độ Beginner đến C2, có Trắc nghiệm và Nghe chép, 3 tốc độ đọc, bấm từ để tra nghĩa sau khi chấm, kèm công cụ cho gia sư tạo bài và sao lưu.';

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

const LISTENING_INTRO: FeatureIntroConfig = {
  kicker: 'Giới thiệu · Luyện nghe',
  title: 'Luyện nghe tiếng Anh theo 7 cấp độ từ Beginner đến C2',
  lead: '70 bài nghe chia đều 7 cấp độ, kết hợp Trắc nghiệm và Nghe chép cùng 3 tốc độ đọc, giúp học sinh nghe hiểu chắc từng câu.',
  primaryLabel: 'Vào luyện nghe',
  primaryHref: '/listening-demo?from=home',
  highlightsTitle: 'Tóm tắt nhanh',
  highlights: [
    { label: 'Kho bài nghe', value: '70 bài (7 cấp × 10 bài)' },
    { label: 'Chế độ luyện', value: 'Trắc nghiệm & Nghe chép' },
    { label: 'Tốc độ đọc', value: '3 mức tốc độ' },
    { label: 'Tra nghĩa từ', value: 'Bấm từ ngay sau khi chấm' },
  ],
  insideKicker: 'Bên trong có gì',
  insideHeading: 'Luyện nghe từ cơ bản đến nâng cao',
  insideLead:
    'Học sinh chọn đúng trình độ, điều chỉnh tốc độ nghe phù hợp và xem nghĩa từ mới ngay sau khi hoàn thành bài.',
  insideItems: [
    {
      title: '7 cấp độ Beginner đến C2, mỗi cấp 10 bài',
      text: 'Tổng cộng 70 bài nghe được sắp theo 7 cấp độ rõ ràng, thuận tiện để học sinh tự luyện hằng ngày hoặc gia sư giao theo trình độ lớp.',
    },
    {
      title: 'Trắc nghiệm và Nghe chép trong từng bài',
      text: 'Luyện nắm ý chính bằng câu hỏi trắc nghiệm, sau đó chuyển sang chế độ nghe chép từng câu để bắt chính xác từng từ.',
    },
    {
      title: '3 tốc độ đọc linh hoạt',
      text: 'Nghe chậm lại ở những đoạn khó để nhận rõ âm nối, rồi tăng dần tốc độ để quen nhịp nói tự nhiên.',
    },
    {
      title: 'Bấm từ để tra nghĩa sau khi chấm',
      text: 'Khi đã chấm bài xong, học sinh có thể bấm trực tiếp vào bất kỳ từ nào trong lời thoại để tra nghĩa ngay tại chỗ.',
    },
  ],
  tutorHeading: 'Gia sư tự thêm bài nghe và sao lưu dữ liệu',
  tutorLead:
    'Bên cạnh 70 bài sẵn có, gia sư có thể mở rộng kho bài nghe riêng cho lớp học của mình.',
  tutorSteps: [
    {
      n: '01',
      title: 'Tạo bài nghe mới',
      text: 'Soạn lời thoại, câu hỏi trắc nghiệm và thêm bài nghe riêng bám sát chủ đề buổi học hiện tại.',
    },
    {
      n: '02',
      title: 'Quản lý phần phát âm thanh',
      text: 'Chọn giọng đọc hoặc gắn nguồn âm thanh cho các bài nghe tự tạo để học sinh luyện thuận tiện hơn.',
    },
    {
      n: '03',
      title: 'Sao lưu và khôi phục',
      text: 'Xuất tệp sao lưu các bài nghe đã soạn và khôi phục nhanh khi đổi trình duyệt hoặc sang máy mới.',
    },
  ],
  closingHeading: 'Nghe thử một bài ngay trên trình duyệt',
  closingText:
    'Chọn cấp độ phù hợp trong 70 bài nghe sẵn có và bắt đầu luyện ngay.',
};

export default function ListeningIntroPage() {
  return <FeatureIntroPage config={LISTENING_INTRO} />;
}
