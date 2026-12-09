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
