// Leo núi (owner, 07/12/2026): the words of each step. Kept here, not in config/gameTerms (that table
// renames "Boss" and "HP" in the engine's text, and the climb has no boss). Short, plain Vietnamese.

export const CLIMB_WORDS = {
  title: 'Leo núi',
  /** The next question did not reach the phone: the turn is kept. */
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
  /** The reveal's last button (the match is over). */
  resultCta: 'Xem kết quả',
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

/** The end's big word (like the fight's K.O.): the summit, or the questions are over below it. */
export const CLIMB_END = { summit: 'LÊN ĐỈNH!', done: 'DỪNG CHÂN' } as const;
export type ClimbEnd = keyof typeof CLIMB_END;

/** The result card's words. */
export const CLIMB_RESULT = {
  summit: 'Em lên đỉnh rồi!',
  again: 'Leo lại',
  details: 'Xem chi tiết',
} as const;

/** The result card's title below the top. */
export const climbResultTitle = (steps: number, height: number) => `Em leo được ${steps}/${height} bậc`;

/** The streak line under the question (G06: the marks 3, 5, 8, 15). */
export function climbNextMark(streak: number): string {
  if (streak < 2) return 'Đúng 3 câu liền: mỗi câu leo 2 bậc';
  if (streak === 2) return 'Đúng thêm 1 câu là leo 2 bậc mỗi câu';
  const next = [5, 8, 15].find((m) => m > streak);
  return next ? `Chuỗi ${streak}: leo 2 bậc mỗi câu, mốc tiếp theo ${next}` : `Chuỗi ${streak}: leo 2 bậc mỗi câu`;
}

/** The lobby's rules (the kit's LobbyScreen), in short lines. */
export function climbRules(o: { classMatch: boolean; height: number; level: string; best: number | null }): string[] {
  const lines = [
    'Mỗi câu đúng leo 1 bậc. Đúng liền từ câu thứ 3, mỗi câu leo 2 bậc.',
    'Sai hay hết giờ chỉ đứng yên nghỉ, không bị rơi. Chuỗi đúng về 0.',
    `Đỉnh núi cao ${o.height} bậc: đúng hết cả bài là lên đỉnh.`,
    'Chuỗi 3, 5, 8, 15 câu đúng liền có hiệu ứng riêng.',
  ];
  if (o.classMatch) lines.push('Cả lớp leo chung một ngọn núi theo đội. Đội có số bậc trung bình mỗi bạn cao nhất thắng.');
  else lines.push(o.best !== null ? `Kỷ lục của em ở núi này: ${o.best}/${o.height} bậc.` : 'Lên càng cao càng tốt để lập kỷ lục đầu tiên!');
  lines.push(`Cấp độ: ${o.level} (gia sư đã chọn).`);
  return lines;
}
