// Đua thuyền, full screen (owner, 04/12/2026): the words of each step. Kept here, not in
// config/gameTerms: that table also renames "Boss" and "HP" in the engine's text, and the race has no
// boss to rename.

export const KAYAK_WORDS = {
  title: 'Đua thuyền Kayak',
  /** Step 1: the river. */
  paddleCta: 'Chạm để chèo',
  paddleHint: 'hoặc nhấn Space / Enter',
  paddling: 'Đang chèo ra…',
  /** The tap did not reach the server: the turn is kept. */
  paddleError: 'Mất kết nối, chưa chèo được. Lượt này vẫn giữ nguyên, bấm Thử lại.',
  /** Class match: the class's next question has not opened yet. */
  waitNext: 'Chờ cả lớp tới câu tiếp theo…',
  /** Step 3: right, wrong, time-out. */
  hit: 'Đúng rồi, chèo mạnh!',
  miss: 'Sai rồi, thuyền chao đảo!',
  timeout: 'Hết giờ, thuyền đứng yên!',
  continueCta: 'Chạm để tiếp tục',
  /** "Thoát": solo, and in a class match (the team races on). */
  leaveTitle: 'Rời cuộc đua?',
  leaveSolo: 'Cuộc đua dừng ở chặng này. Bạn có thể vào lại để đua tiếp khi phiên còn hiệu lực.',
  leaveClass: 'Thuyền của bạn dừng ở chặng này, đội vẫn đua tiếp. Bạn có thể vào lại để đua cùng đội khi trận còn chạy.',
  me: 'Bạn',
} as const;

// ---- Đua thuyền on the game kit (owner, 12/12/2026, step 3C): the lobby, the streak, the end, the result.

/** The lobby's rules (4–5 short lines), alone against the computer or as a class. */
export function kayakRules(p: { classMatch: boolean; legs: number; foe: string; level: string }): string[] {
  if (p.classMatch)
    return [
      'Cả lớp chia hai đội, mỗi đội một thuyền; em chèo thuyền của em ở làn trước.',
      'Mỗi câu đúng đưa thuyền đi một chặng. Sai hoặc hết giờ thì thuyền đứng yên, không bị lùi.',
      'Thuyền đội đi bằng số câu đúng trung bình mỗi bạn, nên đội đông không được lợi.',
      'Câu hỏi đến theo giờ chung của lớp, em chỉ cần trả lời.',
      'Hết câu, đội có thuyền đi xa hơn thắng.',
    ];
  return [
    'Mỗi câu đúng đưa thuyền em đi một chặng. Sai hoặc hết giờ thì thuyền đứng yên, không bị lùi.',
    `${p.foe} (máy, mức ${p.level}) chèo theo đồng hồ, chỉ khi câu hỏi đang mở.`,
    `Đường đua ${p.legs} chặng. Hết câu, thuyền đi xa hơn thắng; bằng nhau thì ai dùng ít thời gian hơn thắng.`,
    'Đúng liền 3, 5, 8, 15 câu là các mốc chuỗi: thuyền tăng tốc và sáng lên (vẫn đi một chặng).',
    'Câu hỏi tự hiện; đồng hồ chỉ chạy khi câu hỏi đang mở.',
  ];
}

const MARKS = [3, 5, 8, 15];

/** Under the clock: the streak and the next mark. */
export function kayakNextMark(streak: number): string {
  const next = MARKS.find((m) => m > streak);
  if (!next) return `Chuỗi ${streak}: em đã qua mọi mốc!`;
  const left = next - streak;
  return streak > 0 ? `Chuỗi ${streak} · đúng thêm ${left} câu tới mốc ${next}` : `Đúng liền ${next} câu để tới mốc chuỗi đầu`;
}

/** The big word at the end (in place of the fight's K.O.): from the distances only. */
export const KAYAK_END = { first: 'VỀ NHẤT!', second: 'VỀ NHÌ', level: 'VỀ ĐÍCH!' } as const;

/** The result card's words (the server's verdict: won, lost, draw). */
export const KAYAK_RESULT = {
  win: 'Em về nhất!',
  lose: 'Máy về trước ván này',
  draw: 'Hai thuyền về cùng lúc',
  done: 'Về đích!',
  again: 'Đua ván mới',
  details: 'Xem chi tiết',
} as const;

/** The cheers on a strong stroke (a streak mark). */
export const STROKE_WORDS = ['VÚT!', 'LƯỚT!', 'TĂNG TỐC!'] as const;
export const strokeWord = (n: number) => STROKE_WORDS[((n % STROKE_WORDS.length) + STROKE_WORDS.length) % STROKE_WORDS.length];
