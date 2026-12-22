import { PLAY_CHOICES, playChoicesOn, type PlayChoiceId } from '../../config/playChoices';
import type { GameMode } from '../../engine';
import { TOOL_CARDS } from '../tools/toolsList';

// The home page's lists (trang bìa, 23/12/2026), read from the catalogs that already exist, never
// written out again: the games from PLAY_CHOICES (a game switched off in config/gameFlags is a
// "Sắp có" card), the free tools from the /tools list.

export const HOME_TITLE = 'Biến mỗi bài học thành một cuộc dạo chơi';
export const HOME_LEAD = 'Cho gia sư tiếng Anh: soạn bài trong vài phút, giao cho cả lớp chơi như một trò chơi, rồi xem kết quả từng em.';

/** The two ways in, and no more. */
export const HOME_TUTOR = { label: 'Mở bàn làm việc', href: '/tutor' } as const;
export const HOME_STUDENT = { label: 'Tôi là học sinh', href: '/student' } as const;

export interface HomeGame {
  id: PlayChoiceId;
  game: GameMode;
  name: string;
  icon: string;
  blurb: string;
  /** Switched on: a card to read. Off: a "Sắp có" card. Never a link either way (no page about a game yet). */
  on: boolean;
}

export function homeGames(): HomeGame[] {
  const open = new Set(playChoicesOn().map((c) => c.id));
  return PLAY_CHOICES.filter((c) => c.game).map((c) => ({ id: c.id, game: c.game as GameMode, name: c.name, icon: c.icon, blurb: c.blurb, on: open.has(c.id) }));
}

export const HOME_STEPS = [
  { n: '01', title: 'Soạn bài', text: 'Dán bài học hoặc gõ chủ đề, AI soạn câu hỏi theo trình độ của lớp. Bạn sửa lại bất kỳ câu nào.' },
  { n: '02', title: 'Giao cho lớp', text: 'Chọn trò chơi, giao bài cho lớp để luyện ở nhà, hoặc mở trận chơi chung ngay trên lớp.' },
  { n: '03', title: 'Xem kết quả', text: 'Biết em nào đã luyện, đúng bao nhiêu câu, và tải bảng kết quả của lớp về máy.' },
] as const;

/** The five free tools on the home page (Luyện nghe & Luyện viết open their intro pages first). */
export const HOME_TOOL_IDS = ['dictionary', 'grammar', 'ipa', 'listening', 'writing'] as const;
const HOME_TOOL_HREF_OVERRIDES: Partial<Record<(typeof HOME_TOOL_IDS)[number], { href: string }>> = {
  listening: { href: '/gioi-thieu/luyen-nghe' },
  writing: { href: '/gioi-thieu/luyen-viet' },
};
export function homeTools() {
  return HOME_TOOL_IDS.map((id) => {
    const card = TOOL_CARDS.find((t) => t.id === id)!;
    const override = HOME_TOOL_HREF_OVERRIDES[id];
    return override ? { ...card, href: override.href } : card;
  });
}
