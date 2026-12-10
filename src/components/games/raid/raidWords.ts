// Đại chiến Boss (owner, 09/12/2026): the words of each step. Short, plain Vietnamese. The Boss is
// Bông Sấm; it never "kills" anyone: it gives the lesson back, or floats away to come back later.

import { RAID_CAP, RAID_STREAK, type RaidPhase } from '../../../engine';

export const RAID_WORDS = {
  title: 'Đại chiến Boss',
  boss: 'Bông Sấm',
  /** Step 1: the arena. */
  hitCta: 'Chạm để đánh',
  hitHint: 'hoặc nhấn Space / Enter',
  hitting: 'Đang vào câu…',
  /** The tap did not reach the server: the turn is kept. */
  hitError: 'Mất kết nối, chưa đánh được. Lượt này vẫn giữ nguyên, bấm Thử lại.',
  /** A class match: the question comes on the class's clock. */
  waitNext: 'Chờ cả lớp tới câu tiếp theo…',
  /** Step 3: right, wrong, time-out. */
  hit: 'Đúng rồi, trúng Bông Sấm!',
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
  hp: 'Máu Bông Sấm',
  myDamage: 'Sát thương của em',
  classDamage: 'Cả lớp đã đánh',
  streak: 'Chuỗi đúng',
} as const;

/** Bông Sấm's look at each stage, in words (the projector, a screen reader). */
export const PHASE_TEXT: Record<RaidPhase, string> = {
  1: 'Bông Sấm còn khoẻ, đang ôm bài học',
  2: 'Bông Sấm phồng má dỗi, bắt đầu lung lay',
  3: 'Bông Sấm mệt lả, sắp trả lại bài học',
};

/** The result in gentle words: the Boss is down, or it floated away (never "em thua"). */
export const RESULT_TEXT = {
  win: { icon: '🌈', title: 'Bông Sấm đã trả lại bài học!' },
  escaped: { icon: '☁️', title: 'Bông Sấm bay đi mất rồi, hẹn đấu lại nhé!' },
  classWin: { icon: '🌈', title: 'Cả lớp đã hạ Bông Sấm!' },
  classEscaped: { icon: '☁️', title: 'Bông Sấm bay đi mất rồi, cả lớp hẹn đấu lại nhé!' },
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
  if (p.down) return `Đòn cuối ${p.lastHit}: Bông Sấm hết máu và trả lại bài học!`;
  const left = `Bông Sấm còn ${p.hp}/${p.maxHp} máu.`;
  if (p.lastTooFast) return `${RAID_WORDS.tooFastLine} ${left}`;
  if (kind === 'hit') return `${p.lastHit >= RAID_CAP ? 'Đòn mạnh' : 'Em đánh'} ${p.lastHit}. ${left}`;
  return `Không sao, em không bị trừ gì. ${left}`;
}
