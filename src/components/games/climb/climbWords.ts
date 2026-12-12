// Leo núi (owner, 07/12/2026): the words of each step. Kept here, not in config/gameTerms (that table
// renames "Boss" and "HP" in the engine's text, and the climb has no boss). Short, plain Vietnamese.

export const CLIMB_WORDS = {
  title: 'Leo núi',
  /** Step 1: the mountain. */
  climbCta: 'Chạm để leo',
  climbHint: 'hoặc nhấn Space / Enter',
  climbing: 'Đang leo…',
  /** The tap did not reach the server: the turn is kept. */
  climbError: 'Mất kết nối, chưa leo được. Lượt này vẫn giữ nguyên, bấm Thử lại.',
  /** Step 3: right (1 or 2 steps), wrong, time-out. */
  hit: 'Đúng rồi, leo thêm 1 bậc!',
  hit2: 'Đúng rồi, leo thêm 2 bậc!',
  miss: 'Chưa đúng, đứng yên nghỉ chút',
  timeout: 'Hết giờ, nghỉ chân một nhịp',
  summit: 'Em lên đỉnh rồi!',
  continueCta: 'Chạm để tiếp tục',
  /** "Thoát". */
  leaveTitle: 'Dừng leo núi?',
  leaveSolo: 'Em dừng ở bậc này. Em có thể vào lại để leo tiếp khi phiên còn hiệu lực.',
  leaveClass: 'Em dừng ở bậc này, cả lớp vẫn leo tiếp. Em có thể vào lại để leo cùng lớp khi trận còn chạy.',
  /** Leo núi cả lớp: the question comes when the class gets there (no tap). */
  waitNext: 'Chờ cả lớp tới câu tiếp theo…',
  classMean: 'Cả lớp · trung bình',
  classShort: 'Lớp',
  leaders: 'Đội dẫn đầu',
  myTeam: 'đội em',
  me: 'Em',
  height: 'Độ cao',
  best: 'Kỷ lục của em',
  bestShort: 'Kỷ lục',
  noBest: 'chưa có',
  step: 'Bậc',
  rest: 'Nghỉ chút',
  /** Rest stations, from the bottom (the mountain has up to three). */
  stations: ['Lán gỗ', 'Suối mát', 'Đồi mây'],
} as const;

/** The reveal's line under right / wrong: where the climber is now. */
export function climbLine(kind: 'hit' | 'miss' | 'timeout', steps: number, height: number, streak: number): string {
  if (kind !== 'hit') return `Em vẫn ở bậc ${steps}/${height}, không bị rơi. Chuỗi đúng về 0.`;
  if (steps >= height) return `Bậc ${steps}/${height}: cờ đỉnh đây rồi!`;
  const left = height - steps;
  if (streak >= 3) return `Bậc ${steps}/${height}, còn ${left} bậc. Đúng liền ${streak} câu!`;
  if (streak === 2) return `Bậc ${steps}/${height}. Đúng thêm 1 câu là leo 2 bậc!`;
  return `Bậc ${steps}/${height}, còn ${left} bậc tới đỉnh.`;
}
