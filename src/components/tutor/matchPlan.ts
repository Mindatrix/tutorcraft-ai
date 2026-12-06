import { matchLength, matchSlots, type BossNews, type MatchClock, type MatchMinutes } from '../../engine';

// What the tutor is told before opening a match: how many questions each student gets for a length,
// and whether the battle's material is shorter than that (earlier questions then come back in
// another form: the options reordered, or two choices; see pickForSlot / reviewForm).

/** Questions one student is asked over the whole match (chốt counted ×3), lowest–highest. */
export function questionsFor(minutes: MatchMinutes, battleQuestions: number, extended = false): { low: number; high: number } {
  const l = matchLength(minutes)!;
  let low = Infinity;
  let high = 0;
  // Large battles (60+ questions) get 8 or 9 per stage where the stage has room, seeded per match.
  for (let seed = 1; seed <= 40; seed++) {
    const n = matchSlots({ seed, questionCount: battleQuestions, stageMs: l.stageMs, coreStages: l.coreStages }, extended, 2).reduce((s, x) => s + x.questions, 0);
    low = Math.min(low, n);
    high = Math.max(high, n);
  }
  return { low, high };
}

export const countText = (r: { low: number; high: number }) => (r.low === r.high ? `${r.low}` : `${r.low}–${r.high}`);

/** 3:05 / 12:40 */
export function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function clockLine(c: MatchClock): string {
  if (c.status === 'lobby') return `Chưa bắt đầu · ${mmss(c.totalMs)}`;
  if (c.status === 'ended') return 'Đã kết thúc';
  return `Chặng ${c.stage}/${c.stageCount}${c.optional ? ' (thêm giờ)' : ''} · chặng còn ${mmss(c.stageRemainingMs)} · cả trận còn ${mmss(c.totalRemainingMs)}`;
}

export const STATUS_TEXT = { lobby: 'Phòng chờ', running: 'Đang chơi', paused: 'Tạm dừng', ended: 'Đã kết thúc' } as const;

/** The projector's short line for a Boss event: who downed a boss is named, who ran out of HP is not. */
export function bossNewsText(kind: BossNews['events'][number], name?: string): string {
  return kind === 'respawn' ? `👹 Boss mới xuất hiện!${name ? ` (${name} vừa hạ Boss)` : ''}` : '💚 Một bạn hết máu, đã hồi lại — combo về 0';
}
