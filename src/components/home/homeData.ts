import { PLAY_CHOICES, playChoicesOn, type PlayChoiceId } from '../../config/playChoices';
import type { GameMode } from '../../engine';
import { TOOL_CARDS } from '../tools/toolsList';
import { STUDY_TOOLS, withFrom } from '../../config/studyTools';

// The home page's lists (trang bìa, 23/12/2026), read from the catalogs that already exist, never
// written out again: the games from PLAY_CHOICES (a game switched off in config/gameFlags is a
// "Sắp có" card), the free tools from the /tools list.

export const HOME_TITLE = 'Biến mỗi bài học thành một cuộc dạo chơi';
export const HOME_LEAD = 'Cho gia sư tiếng Anh: soạn bài trong vài phút, giao cho cả lớp chơi như một trò chơi, rồi xem kết quả từng em.';

/** The titles' font: Hướng 1's Bricolage Grotesque (app/layout.tsx, --font-h1-display), falling back to the body font. */
export const HOME_DISPLAY_FONT = { fontFamily: 'var(--font-h1-display), var(--font-body), system-ui, sans-serif' } as const;

/** The two ways in, and no more. */
export const HOME_TUTOR = { label: 'Mở bàn làm việc', href: '/tutor' } as const;
export const HOME_STUDENT = { label: 'Tôi là học sinh', href: '/student' } as const;

export interface HomeGame {
  id: PlayChoiceId;
  game: GameMode;
  name: string;
  icon: string;
  blurb: string;
  /** Switched on: a link to Góc học sinh to try it. Off: a "Sắp có" card, never a link. */
  on: boolean;
}

export function homeGames(): HomeGame[] {
  const open = new Set(playChoicesOn().map((c) => c.id));
  return PLAY_CHOICES.filter((c) => c.game).map((c) => ({ id: c.id, game: c.game as GameMode, name: c.name, icon: c.icon, blurb: c.blurb, on: open.has(c.id) }));
}

export const HOME_STEPS = [
  { n: '01', title: 'Soạn bài', text: 'Dán bài học hoặc gõ chủ đề, AI soạn câu hỏi theo trình độ của lớp. Bạn sửa lại bất kỳ câu nào.' },
  { n: '02', title: 'Giao mã cho lớp', text: 'Gửi mã lớp và PIN để các em đăng nhập luyện ở nhà, hoặc mở trận chung trên lớp bằng mã 6 ký tự.' },
  { n: '03', title: 'Xem kết quả', text: 'Biết em nào đã luyện, đúng bao nhiêu câu, từ nào cả lớp hay sai, và tải bảng kết quả về máy.' },
] as const;

/** Hộp đồ nghề tiếng Anh (Đạt, 23/12/2026): six tools, two rows of three. Flashcard (the page
 *  Góc học sinh opens) first; Luyện nghe & Luyện viết open their intro pages first. */
export const HOME_TOOLS_TITLE = 'Hộp đồ nghề tiếng Anh';
export const HOME_TOOLS_LEAD = 'Từ điển, ngữ pháp, phát âm, nghe, viết và flashcard. Dùng thử miễn phí 2 tháng đầu.';
export const HOME_TOOL_IDS = ['flashcard', 'dictionary', 'grammar', 'ipa', 'listening', 'writing'] as const;
export type HomeToolId = (typeof HOME_TOOL_IDS)[number];
const FLASHCARD = STUDY_TOOLS.find((t) => t.id === 'flashcard')!;
/** Flashcard's modes today: lật thẻ, học, trắc nghiệm, luyện tập (also ghép cặp and gõ từ). */
const FLASHCARD_CARD = { id: 'flashcard', title: FLASHCARD.title, blurb: 'Lật thẻ, học, trắc nghiệm và luyện tập bộ từ của bạn.', href: FLASHCARD.href, forWho: 'Mọi người' } as const;
const HOME_TOOL_HREF_OVERRIDES: Partial<Record<HomeToolId, { href: string }>> = {
  listening: { href: '/gioi-thieu/luyen-nghe' },
  writing: { href: '/gioi-thieu/luyen-viet' },
};
export function homeTools(): { id: string; title: string; blurb: string; href: string }[] {
  return HOME_TOOL_IDS.map((id) => {
    // Nút quay về (02/01/2027): every link from Trang chủ carries from=home (the intro pages pass it on).
    if (id === 'flashcard') return { ...FLASHCARD_CARD, href: withFrom(FLASHCARD_CARD.href, 'home') };
    const card = TOOL_CARDS.find((t) => t.id === id)!;
    const override = HOME_TOOL_HREF_OVERRIDES[id];
    return override ? { ...card, href: override.href } : { ...card, href: withFrom(card.href, 'home') };
  });
}

// ---- The top bar (trang bìa v2) ---------------------------------------------------------------

/** "Đăng ký": the tutor sign-in page opened on its sign-up form, back to Bàn làm việc after. */
export const HOME_SIGNUP_HREF = '/tutor/create?dang-ky=1&next=%2Ftutor';
export const HOME_GAMES_ANCHOR = 'tro-choi';

export type HomeNavItem =
  | { id: 'games'; label: string; kind: 'anchor'; href: string }
  | { id: 'tools'; label: string; kind: 'menu'; items: { id: string; label: string; href: string }[] }
  | { id: 'flashcard' | 'desk'; label: string; kind: 'link'; href: string }
  | { id: 'join'; label: string; kind: 'join' }
  | { id: 'account'; label: string; kind: 'outline'; href: string }
  | { id: 'signout'; label: string; kind: 'signout' };

/**
 * The bar's items, in order. "Bàn làm việc" always, then an outline pill next to it (never straw:
 * the hero's button is the one straw button of the first screen): "Đăng nhập / Đăng ký" for a
 * visitor (the tutor page on its sign-up form, with its "Đã có tài khoản? Đăng nhập" switch), or
 * "Đăng xuất" once signed in.
 */
export function homeNavItems(signedIn: boolean): HomeNavItem[] {
  const tools = homeTools().filter((t) => t.id !== 'flashcard');
  return [
    { id: 'games', label: 'Trò chơi', kind: 'anchor', href: `#${HOME_GAMES_ANCHOR}` },
    { id: 'tools', label: 'Công cụ', kind: 'menu', items: tools.map((t) => ({ id: t.id, label: t.title, href: t.href })) },
    { id: 'flashcard', label: 'Flashcard', kind: 'link', href: withFrom(FLASHCARD.href, 'home') },
    { id: 'join', label: 'Nhập mã trận', kind: 'join' },
    { id: 'desk', label: 'Bàn làm việc', kind: 'link', href: HOME_TUTOR.href },
    signedIn ? { id: 'signout', label: 'Đăng xuất', kind: 'signout' } : { id: 'account', label: 'Đăng nhập / Đăng ký', kind: 'outline', href: HOME_SIGNUP_HREF },
  ];
}

/** The bar turns to frosted glass once the page has scrolled past this many pixels. */
export const HOME_BAR_GLASS_FROM = 80;
export const homeBarGlass = (scrollY: number) => scrollY > HOME_BAR_GLASS_FROM;

// ---- The last bands ---------------------------------------------------------------------------

export const HOME_START_TITLE = 'Bắt đầu dùng thử';
export const HOME_START_CTA = { label: 'Đăng ký dùng thử 2 tháng', href: HOME_SIGNUP_HREF } as const;
export const HOME_START_STEPS = [
  { n: '01', title: 'Đăng ký tài khoản gia sư', text: 'Bằng email hoặc tài khoản Google.' },
  { n: '02', title: 'Tạo lớp', text: 'Mỗi lớp có mã riêng; thêm tên học sinh, mỗi em nhận một PIN.' },
  { n: '03', title: 'Soạn Bài đầu tiên', text: 'Chọn chủ đề và từ vựng, chọn trò chơi, rồi giao cho lớp.' },
] as const;

export interface HomeFaq {
  q: string;
  a: string;
  link?: { label: string; href: string };
}

/** Six questions, answered only with what the product does today. */
export function homeFaq(): HomeFaq[] {
  return [
  { q: 'Có tốn phí không?', a: '2 tháng đầu dùng thử miễn phí. Bảng giá sẽ được thông báo trước khi hết thời gian thử.' },
  { q: 'Học sinh vào bằng gì?', a: 'Mã trận 6 ký tự, hoặc mã lớp cùng tên và PIN 4 số do gia sư phát. Không cần email.' },
  { q: 'Em nhỏ có phải đưa thông tin cá nhân không?', a: 'Không cần email. Trong lớp, em chỉ dùng tên gọi do gia sư đặt. Chi tiết ở Chính sách riêng tư.', link: { label: 'Chính sách riêng tư', href: '/privacy' } },
  { q: 'Dùng trên điện thoại được không?', a: 'Có. TutorCraft chạy trên trình duyệt, không cần cài đặt, giao diện tự co theo màn hình.' },
  { q: 'Chơi được những trò nào?', a: homeGamesAnswer() },
  { q: 'Gia sư cần chuẩn bị gì?', a: 'Một tài khoản, một lớp và một Bài từ vựng. Soạn xong thì giao mã cho lớp.' },
  ];
}

/** "Chơi được những trò nào?" counted from the catalog and the flags, never written by hand. */
export function homeGamesAnswer(games: readonly Pick<HomeGame, 'on'>[] = homeGames()): string {
  const open = games.filter((g) => g.on).length;
  // All on (Cờ vua, 01/01/2027): no "0 trò sắp có".
  const soon = games.length - open;
  return `${games.length} trò: ${open} trò chơi được ngay${soon > 0 ? `, ${soon} trò sắp có` : ''}.`;
}

/** Where a game card that is switched on leads: Góc học sinh, where any student can try it. */
export const HOME_PLAY_HREF = '/student';

// ---- Pictures (trang bìa v2, 23/12/2026) -----------------------------------------------------
// Made by Đạt with Antigravity (My Design/public/media), copied to public/home/.

/** The hero, in both themes: the night sea's poster, the moving sea over it (HomeHeroVideo). */
export const HOME_HERO_POSTER = { src: '/home/hero-ocean-poster.webp', width: 1280, height: 720, alt: 'Biển đêm, những tấm thẻ từ vựng bay trên dòng nước sáng' } as const;
export const HOME_HERO_VIDEO = '/home/hero-ocean-motion.mp4';
/**
 * The one scrim of the site (Hướng 1, 22/12/2026): the dark page colour (#0B131A, tc-paper inside the
 * dark hero) at 64 % over the whole hero, flat (no gradient), as light as before so the sea stays clear.
 * Light words (#F1F5F9) over the brightest frame possible (pure white under the scrim): ≈ 5.15 : 1.
 * The least that passes 4.5 : 1 is about 61 % (tests/home-page.test.ts works it out).
 */
export const HOME_HERO_SCRIM = 0.64;

/** The games that have a painted picture (the others keep their own drawings). */
export const HOME_GAME_IMAGES: Partial<Record<GameMode, { src: string; alt: string }>> = {
  kayak_rush: { src: '/home/game-boat-race.webp', alt: 'Hai thuyền đua chèo trên vịnh, cờ đuôi nheo bay phía trên' },
  boss_raid: { src: '/home/game-boss.webp', alt: 'Cậu bé cầm kiếm và khiên đối mặt con rồng đỏ trong rừng' },
  river_fishing: { src: '/home/game-fishing.webp', alt: 'Cần câu thả phao xuống làn nước trong, cá bơi quanh cầu gỗ' },
};
export const HOME_GAME_IMAGE_SIZE = { width: 1200, height: 670 } as const;

/**
 * The game pictures carry a small mark of the drawing tool in the bottom-right corner (from 89 % of
 * the width). Each is drawn wider than its box (OVERSCAN) and pinned to the left edge, so that corner
 * always falls outside, whatever the screen. The hero's poster and video have no mark; they are
 * drawn the same way, in case a frame of the video does.
 */
export const HOME_MARK_FROM = { game: 0.89 } as const;
export const HOME_OVERSCAN = { hero: 0.12, game: 0.18 } as const;

/** How much of the picture's width shows in a box (object-fit cover, pinned left, overscanned). */
export function visibleWidthShare(boxW: number, boxH: number, imgW: number, imgH: number, overscan: number): number {
  const drawnW = Math.max(boxW * (1 + overscan), boxH * (imgW / imgH));
  return boxW / drawnW;
}
