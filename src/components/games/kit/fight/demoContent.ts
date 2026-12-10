import { FLAT_LOOKS } from '../hero/flatLook';
import type { KitConfig } from '../../../../engine/gameKit';
import type { KitTheme } from './kitMusic';
import type { KitHeroChoice, KitLevel } from './LobbyScreen';
import type { KitQuestion } from './QuestionPanel';

// Game kit, the test page's content (10/12/2026): words, characters, opponents, rules and a tune, all
// written for TutorCraft. The four characters are the flat camp figures for now (step 2 brings our
// own four); the opponents are computer players.

export interface DemoQuestion extends KitQuestion {
  right: number;
}

const meaning = (word: string, ipa: string, options: string[], right: number): DemoQuestion => ({ kind: 'Nghĩa của từ', word, ipa, prompt: 'Chọn nghĩa đúng', options, right });
const blank = (word: string, options: string[], right: number): DemoQuestion => ({ kind: 'Điền vào chỗ trống', word, prompt: 'Chọn từ điền vào chỗ trống', options, right });

export const DEMO_QUESTIONS: DemoQuestion[] = [
  meaning('river', '/ˈrɪv.ər/', ['dòng sông', 'ngọn núi', 'cánh đồng', 'bầu trời'], 0),
  meaning('brave', '/breɪv/', ['lười biếng', 'dũng cảm', 'buồn ngủ', 'nhút nhát'], 1),
  meaning('whisper', '/ˈwɪs.pər/', ['hét lên', 'chạy nhanh', 'thì thầm', 'nhảy múa'], 2),
  blank('She ___ to school every day.', ['go', 'going', 'gone', 'goes'], 3),
  meaning('harvest', '/ˈhɑː.vɪst/', ['mùa gặt', 'mùa đông', 'cơn bão', 'khu chợ'], 0),
  meaning('borrow', '/ˈbɒr.əʊ/', ['bán', 'mượn', 'mua', 'tặng'], 1),
  meaning('journey', '/ˈdʒɜː.ni/', ['bữa tiệc', 'lá thư', 'chuyến đi', 'câu chuyện'], 2),
  blank('My dog ___ fish.', ['liking', 'liked', 'like', 'likes'], 3),
  meaning('gentle', '/ˈdʒen.təl/', ['nhẹ nhàng', 'ồn ào', 'nặng nề', 'vội vàng'], 0),
  meaning('shelter', '/ˈʃel.tər/', ['con đường', 'nơi trú ẩn', 'cây cầu', 'ngọn đèn'], 1),
  meaning('honest', '/ˈɒn.ɪst/', ['giàu có', 'mệt mỏi', 'trung thực', 'tò mò'], 2),
  meaning('sunrise', '/ˈsʌn.raɪz/', ['hoàng hôn', 'nửa đêm', 'buổi trưa', 'bình minh'], 3),
];

export const DEMO_HEROES: KitHeroChoice[] = [
  { id: 'char_ranger_boy', name: 'An', look: FLAT_LOOKS.char_ranger_boy },
  { id: 'char_braids_girl', name: 'Bông', look: FLAT_LOOKS.char_braids_girl },
  { id: 'animal_cat_bow', name: 'Miu', look: FLAT_LOOKS.animal_cat_bow },
  { id: 'robot_yellow', name: 'Bíp', look: FLAT_LOOKS.robot_yellow },
];

/** Per level: the clock, what a wrong answer costs, and the computer opponent. */
export const DEMO_LEVELS: (KitLevel & { cfg: KitConfig; foe: { name: string; look: (typeof FLAT_LOOKS)[string] } })[] = [
  { id: 1, label: 'Dễ', note: '6 giây/câu', cfg: { total: 10, seconds: 6, wrongCost: 8 }, foe: { name: 'Sóc Nâu (máy)', look: FLAT_LOOKS.animal_puppy_a } },
  { id: 2, label: 'Vừa', note: '5 giây/câu', cfg: { total: 10, seconds: 5, wrongCost: 10 }, foe: { name: 'Mây Xám (máy)', look: FLAT_LOOKS.robot_guardian_blue } },
  { id: 3, label: 'Khó', note: '4 giây/câu', cfg: { total: 10, seconds: 4, wrongCost: 14 }, foe: { name: 'Gió Lam (máy)', look: FLAT_LOOKS.char_dark_soldier } },
];

export const DEMO_RULES = [
  'Mỗi câu có vài giây (xem cấp độ). Chọn 1 trong 4 đáp án: bấm, hoặc phím 1–4.',
  'Đúng: nhân vật của em ra đòn, thanh của đối thủ giảm.',
  'Đúng liền 3, 5, 8, 15 câu: đòn mạnh hơn, quanh nhân vật có ngọc và vòng sáng.',
  'Sai hoặc hết giờ: mất chuỗi, đối thủ đánh lại một đòn nhẹ.',
  'Hạ đối thủ trước câu cuối là K.O.; hết câu thì bên còn nhiều thanh hơn thắng.',
];

/** The test page's tune: a bouncy loop on the pentatonic scale (TutorCraft's own). */
export const DEMO_THEME: KitTheme = {
  bpm: 112,
  lead: [72, null, 76, 79, 81, 79, 76, null, 74, null, 76, 72, 74, null, null, null, 72, null, 76, 79, 84, 81, 79, null, 76, 74, 72, 74, 76, null, null, null],
  bass: [48, null, 55, null, 45, null, 52, null, 41, null, 48, null, 43, null, 50, null],
  level: 0.45,
};

/** Sample rows for the small board (the computer players), next to the student's own best. */
export const DEMO_BOARD_BOTS: { name: string; stars: 1 | 2 | 3; ms: number }[] = [
  { name: 'Sóc Nâu (máy)', stars: 2, ms: 48_000 },
  { name: 'Mây Xám (máy)', stars: 2, ms: 41_000 },
  { name: 'Gió Lam (máy)', stars: 3, ms: 37_000 },
];
