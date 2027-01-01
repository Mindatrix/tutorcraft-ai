// Đại chiến Boss (owner, 09/12/2026): the words of each step. Short, plain Vietnamese. The Boss is
// Bông Sấm; it never "kills" anyone: it gives the lesson back, or runs off into the mountains to come back later.

import { RAID_BASE, RAID_CAP, RAID_ROUNDS, RAID_STREAK, type RaidPhase } from '../../../engine';

export const RAID_WORDS = {
  title: 'Đại chiến Boss',
  boss: 'Hổ Ba Mươi',
  /** Step 1: the arena. */
  hitCta: 'Chạm để đánh',
  hitHint: 'hoặc nhấn Space / Enter',
  hitting: 'Đang vào câu…',
  /** The tap did not reach the server: the turn is kept. */
  hitError: 'Mất kết nối, chưa đánh được. Lượt này vẫn giữ nguyên, bấm Thử lại.',
  /** A class match: the question comes on the class's clock. */
  waitNext: 'Chờ cả lớp tới câu tiếp theo…',
  /** Step 3: right, wrong, time-out. */
  hit: 'Đúng rồi, trúng Hổ Ba Mươi!',
  /** Right, but faster than a person can read: no hit (10/12/2026). */
  tooFast: 'Đúng rồi, nhưng nhanh quá',
  tooFastLine: 'Em chọn nhanh hơn thời gian đọc câu nên đòn này không tính. Đọc kỹ rồi hãy chọn nhé.',
  miss: 'Chưa đúng, lần này chưa trúng',
  timeout: 'Hết giờ, lần này chưa trúng',
  continueCta: 'Chạm để tiếp tục',
  /** "Thoát". */
  leaveTitle: 'Dừng đánh Boss?',
  leaveSolo: 'Trận dừng ở đây. Em có thể vào lại để đánh tiếp khi phiên còn hiệu lực.',
  leaveClass: 'Em dừng lại, cả lớp vẫn đánh tiếp. Em có thể vào lại khi trận còn chạy.',
  hp: 'Máu Hổ Ba Mươi',
  myDamage: 'Sát thương của em',
  classDamage: 'Cả lớp đã đánh',
  streak: 'Chuỗi đúng',
} as const;

/** Bông Sấm's look at each stage, in words (the projector, a screen reader). */
export const PHASE_TEXT: Record<RaidPhase, string> = {
  1: 'Hổ Ba Mươi còn khoẻ, đang giữ bài học',
  2: 'Hổ Ba Mươi nổi giận, lửa bừng quanh mình',
  3: 'Hổ Ba Mươi mệt lả, sắp trả lại bài học',
};

/** The result in gentle words: the Boss is down, or it floated away (never "em thua"). */
export const RESULT_TEXT = {
  win: { icon: '🐯', title: 'Hổ Ba Mươi đã trả lại bài học!' },
  escaped: { icon: '🐯', title: 'Hổ Ba Mươi bỏ chạy vào núi mất rồi, hẹn đấu lại nhé!' },
  classWin: { icon: '🐯', title: 'Cả lớp đã hạ Hổ Ba Mươi!' },
  classEscaped: { icon: '🐯', title: 'Hổ Ba Mươi bỏ chạy vào núi mất rồi, cả lớp hẹn đấu lại nhé!' },
  classDone: { icon: '⚡', title: 'Em đã đánh xong phần của mình!' },
} as const;

/** The next hit, in words: how far the strong hit is (streak = right answers in a row now). */
export function nextHitText(streak: number): string {
  if (streak + 1 >= RAID_STREAK) return `Câu tới đúng là đòn mạnh ${RAID_CAP}!`;
  const left = RAID_STREAK - streak - 1;
  return `Đúng thêm ${left + 1} câu liền để ra đòn mạnh`;
}

/** The reveal's line alone: what this answer did to the Boss. */
export function raidRevealLine(kind: 'hit' | 'miss' | 'timeout', p: { lastHit: number; hp: number; maxHp: number; down: boolean; streak: number; lastTooFast?: boolean }): string {
  if (p.down) return `Đòn cuối ${p.lastHit}: Hổ Ba Mươi hết máu và trả lại bài học!`;
  const left = `Hổ Ba Mươi còn ${p.hp}/${p.maxHp} máu.`;
  if (p.lastTooFast) return `${RAID_WORDS.tooFastLine} ${left}`;
  if (kind === 'hit') return `${p.lastHit >= RAID_CAP ? 'Đòn mạnh' : 'Em đánh'} ${p.lastHit}. ${left}`;
  return `Không sao, em không bị trừ gì. ${left}`;
}

// ---------------------------------------------------------------------------- the game kit (11/12/2026)

/** The round chip, and the short screen between two rounds (the Boss's HP is split in RAID_ROUNDS). */
export const ROUND_WORDS = {
  chip: (round: number) => `Hiệp ${round}/${RAID_ROUNDS}`,
  /** Read aloud by a screen reader. */
  chipSpoken: (round: number) => `Hiệp ${round} trên ${RAID_ROUNDS}`,
  banner: {
    1: { title: 'HIỆP 1', line: 'Hổ Ba Mươi đang giữ bài học' },
    2: { title: 'HIỆP 2', line: 'Hổ Ba Mươi nổi giận, lửa bừng quanh mình!' },
    3: { title: 'HIỆP CUỐI', line: 'Hổ Ba Mươi mệt lả, đánh nốt nào!' },
  } as Record<RaidPhase, { title: string; line: string }>,
  /** Under the banner: the streak goes on into the next round. */
  keep: (streak: number) => (streak > 0 ? `Chuỗi ${streak} vẫn giữ nguyên` : 'Chuỗi đúng giữ qua các hiệp'),
};

/** The lobby's rules (4–5 short lines), alone and with the class. */
export function raidRules(o: { classMatch: boolean; hp: number }): string[] {
  if (o.classMatch)
    return [
      `Cả lớp chung sức đánh Hổ Ba Mươi, chia làm ${RAID_ROUNDS} hiệp.`,
      `Mỗi câu đúng đánh ${RAID_BASE}, đúng ${RAID_STREAK} câu liền trở lên mỗi đòn đánh ${RAID_CAP}.`,
      'Câu hỏi đến theo giờ chung của lớp, em không cần bấm gì.',
      'Sai hoặc hết giờ không bị trừ gì, chỉ mất chuỗi đúng.',
      'Hạ Hổ Ba Mươi trước khi hết giờ là cả lớp thắng.',
    ];
  return [
    `Hổ Ba Mươi có ${o.hp} máu, chia làm ${RAID_ROUNDS} hiệp. Hạ hết máu trước khi hết câu là thắng.`,
    `Mỗi câu đúng đánh ${RAID_BASE}, đúng ${RAID_STREAK} câu liền trở lên mỗi đòn đánh ${RAID_CAP}.`,
    'Chuỗi đúng giữ qua các hiệp: đúng liên tục để đạt chuỗi 8 rồi chuỗi 15.',
    'Sai hoặc hết giờ không bị trừ gì, chỉ mất chuỗi đúng.',
    'Đọc kỹ rồi hãy chọn: chọn nhanh hơn thời gian đọc câu thì đòn không tính.',
  ];
}

/** The kit's result card: gentle words (never "em thua"). */
export const KIT_RESULT = {
  won: 'Em đã hạ Hổ Ba Mươi!',
  escaped: 'Hổ Ba Mươi bỏ chạy vào núi rồi',
  details: 'Xem chi tiết',
  again: 'Chơi tiếp',
} as const;
