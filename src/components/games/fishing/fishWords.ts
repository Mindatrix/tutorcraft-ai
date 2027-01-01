// Câu cá on the game kit (owner, 13/12/2026, step 3D): the lobby's rules, the streak, the end words,
// the result card's words. The step words (Cá cắn câu!, Cá thoát rồi!…) stay in config/gameTerms
// (river_fishing), which also renames "Boss" and "HP" in the engine's text.

export const FISH_WORDS = {
  title: 'Câu Cá Tràng An',
  me: 'Bạn',
  leaveTitle: 'Thoát trận câu cá?',
  leaveSolo: 'Lượt chơi dừng ở đây. Bạn có thể vào lại để chơi tiếp khi phiên còn hiệu lực.',
  leaveClass: 'Em rời hồ, đội vẫn câu tiếp. Bạn có thể vào lại để câu cùng đội khi trận còn chạy.',
} as const;

/** The lobby's rules (4–5 short lines), alone against Cá khủng or as a class in two teams. */
export function fishRules(p: { classMatch: boolean; questions: number; level: string; boss?: string }): string[] {
  const boss = p.boss ?? 'Cá khủng';
  if (p.classMatch)
    return [
      'Cả lớp câu chung một khúc sông, chia hai đội. Mỗi câu em đúng thêm một con cá vào giỏ đội.',
      `${boss} là của cả đội: trung bình mỗi bạn đúng thêm 5 câu thì đội câu được một con.`,
      'Độ bền dây là của riêng em: dây đứt thì em có dây mới ngay, chuỗi về 0, vẫn chơi tiếp.',
      'Câu hỏi đến theo giờ chung của lớp, em chỉ cần trả lời.',
      'Hết giờ, đội có số câu đúng trung bình mỗi bạn cao hơn thắng.',
    ];
  return [
    `Mỗi câu đúng kéo ${boss} lại gần bến và thêm một con cá vào giỏ; trả lời nhanh được cá to.`,
    `Câu sai hoặc hết giờ: ${boss} giật dây, dây mất độ bền. Dây đứt là hết ván.`,
    `Làm ${boss} hết sức để câu được nó (mức ${p.level}, ${p.questions} câu).`,
    'Đúng liền 3, 5, 8, 15 câu là các mốc chuỗi: giật cần mạnh hơn, cần câu sáng lên.',
    'Câu hỏi tự hiện; đồng hồ chỉ chạy khi câu hỏi đang mở.',
  ];
}

const MARKS = [3, 5, 8, 15];

/** Under the clock: the streak and the next mark. */
export function fishNextMark(streak: number): string {
  const next = MARKS.find((m) => m > streak);
  if (!next) return `Chuỗi ${streak}: em đã qua mọi mốc!`;
  const left = next - streak;
  return streak > 0 ? `Chuỗi ${streak} · đúng thêm ${left} câu tới mốc ${next}` : `Đúng liền ${next} câu để tới mốc chuỗi đầu`;
}

/** The big word at the end (in place of the fight's K.O.). */
export const FISH_END = { landed: 'CÂU ĐƯỢC!', snapped: 'ĐỨT DÂY!', escaped: 'CÁ THOÁT' } as const;

/** The result card's words (the server's grading: landed, the line snapped, or it got away). */
export const FISH_RESULT = {
  landed: 'Em câu được Cá khủng!',
  snapped: 'Dây đứt, Cá khủng thoát mất',
  escaped: 'Cá khủng lặn mất, lần sau nhé',
  pending: 'Hết ván câu!',
  again: 'Câu ván mới',
  details: 'Xem chi tiết',
} as const;

/** The cheers on a strong reel (a streak mark). */
export const REEL_WORDS = ['GIẬT!', 'KÉO MẠNH!', 'CĂNG DÂY!'] as const;
export const reelWord = (n: number) => REEL_WORDS[((n % REEL_WORDS.length) + REEL_WORDS.length) % REEL_WORDS.length];
