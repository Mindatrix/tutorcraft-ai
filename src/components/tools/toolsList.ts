// Công cụ (N4, 21/12/2026): every tool on one page, for tutors and students. Each card goes to a
// route that exists in app/ (checked by tests/tools-hub.test.ts); "Ngữ pháp" is the dictionary
// page's grammar tab.

export interface ToolCard {
  id: string;
  title: string;
  /** One short line. */
  blurb: string;
  href: string;
  /** Who it is mainly for (shown as a small label). */
  forWho: 'Mọi người' | 'Học sinh';
}

export const TOOLS_PATH = '/tools';

export const TOOL_CARDS: readonly ToolCard[] = [
  { id: 'listening', title: 'Luyện nghe', blurb: 'Nghe 7 cấp độ (Beginner – C2): trắc nghiệm, nghe chép từng câu, 3 tốc độ đọc.', href: '/listening-demo', forWho: 'Mọi người' },
  { id: 'writing', title: 'Luyện viết', blurb: '32 đề viết Beginner – C1, đếm từ và bảng tự kiểm 4 tiêu chí.', href: '/writing-demo', forWho: 'Mọi người' },
  { id: 'dictionary', title: 'Từ điển', blurb: 'Tra Anh – Việt có phiên âm IPA, loại từ, ví dụ và nghe phát âm.', href: '/dictionary-demo', forWho: 'Mọi người' },
  // Ngữ pháp is a tab of the dictionary page (DictionaryHome: ?tab=ngu-phap), not a route of its own.
  { id: 'grammar', title: 'Ngữ pháp', blurb: 'Chọn kỳ thi rồi ôn từng chủ điểm ngữ pháp.', href: '/dictionary-demo?tab=ngu-phap', forWho: 'Mọi người' },
  { id: 'ipa', title: 'IPA', blurb: 'Bảng 44 âm IPA: mẹo đặt miệng, từ ví dụ giọng US/UK, tự ghi âm so sánh.', href: '/ipa-demo', forWho: 'Mọi người' },
  { id: 'assigned', title: 'Bài được giao', blurb: 'Bài gia sư đã giao cho học sinh (đăng nhập bằng mã lớp).', href: '/student/me', forWho: 'Học sinh' },
];

/** The row of links at the top of /tools. */
export const TOOLS_TOP_LINKS: readonly { label: string; href: string }[] = [
  { label: 'Trang chủ', href: '/' },
  { label: 'Bàn làm việc', href: '/tutor' },
];
