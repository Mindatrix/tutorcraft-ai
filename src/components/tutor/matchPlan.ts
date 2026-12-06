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

const REPEAT_FORM = 'câu đã hỏi sẽ quay lại ở dạng khác (đổi thứ tự đáp án, hoặc chỉ còn 2 lựa chọn)';

/**
 * A 30-minute match on a battle under 60 questions (owner, 06/12/2026, round 1b): warn the tutor
 * when opening it and when "Thêm giờ" is pressed; never blocked. null from 60 questions on.
 */
export function thirtyMinuteNote(battleQuestions: number, when: 'open' | 'extend'): string | null {
  const n = battleQuestions;
  if (n >= 60) return null;
  const want = questionsFor(30, n);
  const ext = questionsFor(30, n, true);
  const full = questionsFor(30, 60);
  if (when === 'extend') {
    return ext.low > n
      ? `Đã thêm giờ: mỗi em ${countText(ext)} câu, đấu trường chỉ có ${n} câu (dưới 60), nên ${REPEAT_FORM}.`
      : `Đã thêm giờ: mỗi em ${countText(ext)} câu, đấu trường có ${n} câu (dưới 60), vừa đủ câu mới.`;
  }
  const head = `Đấu trường có ${n} câu, dưới 60 câu: trận 30 phút hỏi mỗi em ${countText(want)} câu`;
  if (want.low > n) return `${head}, nên ${REPEAT_FORM}. Bấm “Thêm giờ” (${countText(ext)} câu) thì lặp nhiều hơn.`;
  if (ext.low > n) return `${head} (đủ 60 câu thì ${countText(full)}). Nếu bấm “Thêm giờ”, mỗi em ${countText(ext)} câu: ${REPEAT_FORM}.`;
  return `${head} (đủ 60 câu thì ${countText(full)}). Nếu bấm “Thêm giờ”, mỗi em ${countText(ext)} câu, vừa đủ câu mới.`;
}
