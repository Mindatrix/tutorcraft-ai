// The self-study tools a student can open from the home page and Góc học sinh (owner, 05/12/2026).
// The pages already exist (merged into feat/gop); `from` tells each page where its back button goes.

export type StudyFrom = 'home' | 'student';

export interface StudyTool {
  id: 'flashcard' | 'dictionary' | 'ipa';
  href: string;
  title: string;
  /** Short name for a row of buttons. */
  short: string;
  blurb: string;
  icon: string;
}

export const STUDY_TOOLS: StudyTool[] = [
  { id: 'flashcard', href: '/flashcard-demo', title: 'Flashcard', short: 'Flashcard', blurb: 'Tạo bộ thẻ, lật thẻ, ôn lại từ đã học.', icon: '🗂️' },
  { id: 'dictionary', href: '/dictionary-demo', title: 'Từ điển Anh – Việt', short: 'Từ điển', blurb: 'Tra từ, nghe phát âm, xem ví dụ.', icon: '📖' },
  { id: 'ipa', href: '/ipa-demo', title: 'Bảng âm IPA', short: 'Bảng IPA', blurb: '44 âm tiếng Anh, nghe và tự ghi âm so sánh.', icon: '🔊' },
];

/** A tool's link that remembers where the student came from (its back button returns there). */
export function studyHref(tool: StudyTool, from: StudyFrom): string {
  return `${tool.href}?from=${from}`;
}

/** Where each starting page is, for the back button. */
export const STUDY_BACK: Record<StudyFrom, { href: string; label: string }> = {
  home: { href: '/', label: 'Trang chủ' },
  student: { href: '/student', label: 'Góc học sinh' },
};
