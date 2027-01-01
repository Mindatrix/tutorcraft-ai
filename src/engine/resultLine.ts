// The "Đúng x / n câu" line of the result screen (10/12/2026). `n` used to be the battle's question
// count (20) whatever was played: a class match has its own total (the schedule's), and a game can
// stop early (the rope over the line, the Boss down, the class's time up, a late join). The line now
// says what was really played, and why it is fewer when it is.

export type EarlyStop = 'tug' | 'raid' | null;

const WHY: Record<Exclude<EarlyStop, null> | 'other', string> = {
  tug: 'dây qua vạch trước câu cuối',
  raid: 'Hổ Ba Mươi hết máu trước câu cuối',
  other: 'trận dừng trước câu cuối',
};

/**
 * `answered`: questions the server counted (timeouts included); `total`: the questions of this
 * play (a class match: its schedule's total). Fewer answered than the total: "x / answered câu đã làm".
 */
export function correctLine(p: { correct: number; answered: number; total: number; early?: EarlyStop }): string {
  const total = Math.max(0, Math.floor(p.total));
  const answered = Math.max(0, Math.floor(p.answered));
  if (answered === 0 || answered >= total) return `Đúng ${p.correct} / ${Math.max(total, answered)} câu`;
  return `Đúng ${p.correct} / ${answered} câu đã làm (${WHY[p.early ?? 'other']}, bài có ${total} câu)`;
}
