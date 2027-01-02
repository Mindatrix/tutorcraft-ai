import type { KitTheme } from '../kit/fight/kitMusic';
import type { Sfx } from '../../../client/sfx';

// Cờ vua: âm thanh, tất cả tạo bằng mã (Web Audio, không file âm thanh), chơi bằng bộ tổng hợp của
// kit. Giai điệu riêng của TutorCraft: tiếng "sáo" (sóng sine) trên thang ngũ cung Việt (C D F G A),
// chậm và thoáng như buổi chiều ở sân đình; tiếng "đàn bầu" giả bằng sóng tam giác trầm, ngân dài.
// Nút tắt tiếng dùng chung khoá `tc:muted` của cả ứng dụng (mặc định theo khoá này).

export const CHESS_MUTED_KEY = 'tc:muted';

/** Đọc khoá tắt tiếng (giá trị JSON true/false); hỏng hoặc chưa có thì false. */
export function readChessMuted(getItem: (key: string) => string | null): boolean {
  try {
    const raw = getItem(CHESS_MUTED_KEY);
    return raw ? JSON.parse(raw) === true : false;
  } catch {
    return false;
  }
}

export const CHESS_THEME: KitTheme = {
  bpm: 78,
  lead: [
    84, null, 86, null, 89, null, null, 86, 84, null, 81, null, 79, null, null, null,
    81, null, 84, 86, 89, null, 91, null, 89, null, 86, null, 84, null, null, null,
  ],
  bass: [53, null, null, null, null, null, null, null, 48, null, null, null, null, null, null, null],
  leadWave: 'sine',
  bassWave: 'triangle',
  level: 0.22,
};

/** Các tiếng báo, dùng tiếng tạo bằng mã có sẵn của ứng dụng. */
export const CHESS_SFX: Record<'right' | 'wrong' | 'capture' | 'check' | 'win' | 'lose' | 'tick' | 'move', Sfx> = {
  right: 'correct',
  wrong: 'wrong',
  capture: 'hit',
  check: 'critical',
  win: 'victory',
  lose: 'defeat',
  tick: 'tick',
  move: 'go',
};
