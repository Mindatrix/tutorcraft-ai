// Kéo co (owner, 09/12/2026): the words of each step. Short, plain Vietnamese; no "Boss" or "HP".

export const TUG_WORDS = {
  title: 'Kéo co',
  /** Step 1: the field. */
  pullCta: 'Chạm để kéo',
  pullHint: 'hoặc nhấn Space / Enter',
  pulling: 'Đang vào câu…',
  /** The tap did not reach the server: the turn is kept. */
  pullError: 'Mất kết nối, chưa kéo được. Lượt này vẫn giữ nguyên, bấm Thử lại.',
  /** A class match: the question comes on the class's clock. */
  waitNext: 'Chờ cả lớp tới câu tiếp theo…',
  /** Step 3: right, wrong, time-out. */
  hit: 'Đúng rồi, kéo dây về phía em!',
  miss: 'Chưa đúng, em giữ chặt dây',
  timeout: 'Hết giờ, em giữ chặt dây',
  continueCta: 'Chạm để tiếp tục',
  /** "Thoát". */
  leaveTitle: 'Dừng kéo co?',
  leaveSolo: 'Ván kéo co dừng ở đây. Em có thể vào lại để kéo tiếp khi phiên còn hiệu lực.',
  leaveClass: 'Em dừng lại, đội em vẫn kéo tiếp. Em có thể vào lại để kéo cùng đội khi trận còn chạy.',
  me: 'Em',
  bot: 'Máy',
  myPulls: 'Em đã kéo',
  botPulls: 'Máy đã kéo',
  rope: 'Dây',
  line: 'Vạch thắng',
  myTeam: 'đội em',
} as const;

/** Where the rope is, in words: `lean` steps toward "us" (> 0) or "them" (< 0), out of `line`. */
export function ropeText(lean: number, line: number, us: string, them: string): string {
  const n = Math.round(Math.abs(lean) * 10) / 10;
  const steps = String(n).replace('.', ',');
  if (n === 0) return 'Dây đang ở giữa';
  const left = Math.max(0, Math.round((line - Math.abs(lean)) * 10) / 10);
  const to = lean > 0 ? us : them;
  return left <= 0 ? `Dây đã qua vạch bên ${to}` : `Dây nghiêng về ${to} ${steps} nấc; ${to} còn ${String(left).replace('.', ',')} nấc nữa là qua vạch`;
}

/** The reveal's line alone against the computer, after this answer. */
export function tugRevealLine(kind: 'hit' | 'miss' | 'timeout', p: { me: number; bot: number; rope: number; line: number; lastPull: string; winner: string | null }): string {
  if (p.winner === 'me') return 'Dây qua vạch bên em: em thắng!';
  if (p.winner === 'bot') return 'Máy kéo dây qua vạch bên máy.';
  const botPulled = p.lastPull === 'bot' || p.lastPull === 'both';
  const where = ropeText(p.rope, p.line, 'em', 'máy');
  if (kind === 'hit') return botPulled ? `Máy cũng trả lời đúng nên dây đứng yên. ${where}.` : `${where}.`;
  return botPulled ? `Máy trả lời đúng, kéo dây về phía máy. ${where}.` : `Máy cũng chưa đúng, dây không đổi. ${where}.`;
}

// ---- Kéo co on the game kit (owner, 11/12/2026, step 3B): the lobby, the streak, the end, the result.

/** The lobby's rules (4–5 short lines), alone against the computer or as a class. */
export function tugRules(p: { classMatch: boolean; line: number; foe: string; level: string }): string[] {
  if (p.classMatch)
    return [
      'Cả lớp chia hai đội, mỗi đội kéo một đầu dây.',
      'Mỗi câu đúng kéo dây về phía đội em một nấc. Sai hoặc hết giờ không bị kéo ngược.',
      'Đội kéo bằng số câu đúng trung bình mỗi bạn, nên đội đông không được lợi.',
      'Câu hỏi đến theo giờ chung của lớp, em chỉ cần trả lời.',
      'Dây qua vạch bên đội nào thì đội đó thắng ngay.',
    ];
  return [
    'Mỗi câu đúng kéo dây về phía em một nấc. Sai hoặc hết giờ không bị kéo ngược.',
    `${p.foe} (máy, mức ${p.level}) trả lời cùng câu hỏi; máy đúng thì kéo dây về phía máy.`,
    `Kéo dây qua vạch (${p.line} nấc) là thắng ngay. Hết câu thì dây nghiêng bên nào, bên đó thắng.`,
    'Đúng liền 3, 5, 8, 15 câu là các mốc chuỗi: nhân vật hô to và sáng lên (dây vẫn đi một nấc).',
    'Đọc kỹ câu hỏi rồi chọn, không cần vội.',
  ];
}

const MARKS = [3, 5, 8, 15];

/** Under the clock: the streak and the next mark. */
export function nextMarkText(streak: number): string {
  const next = MARKS.find((m) => m > streak);
  if (!next) return `Chuỗi ${streak}: em đã qua mọi mốc!`;
  const left = next - streak;
  return streak > 0 ? `Chuỗi ${streak} · đúng thêm ${left} câu tới mốc ${next}` : `Đúng liền ${next} câu để tới mốc chuỗi đầu`;
}

/** The big word at the end (like the fight's K.O.). */
export const TUG_END = { win: 'THẮNG!', lose: 'MÁY THẮNG', draw: 'HÒA', classWin: 'ĐỘI EM THẮNG', classLose: 'ĐỘI BẠN THẮNG' } as const;

/** The result card's words. */
export const TUG_RESULT = {
  win: 'Em thắng ván kéo co!',
  lose: 'Máy thắng ván này',
  draw: 'Hòa: dây dừng ở giữa',
  again: 'Kéo ván mới',
  details: 'Xem chi tiết',
} as const;

/** The cheers on a strong pull (a streak mark or the last pull). */
export const PULL_WORDS = ['HÒ DÔ!', 'DÔ TA!', 'KÉO!'] as const;
export const pullWord = (n: number) => PULL_WORDS[((n % PULL_WORDS.length) + PULL_WORDS.length) % PULL_WORDS.length];
