// Cờ vua: luật chơi của màn thử (PR 3b), hàm thuần có test. Ghép câu hỏi vào lượt theo kế hoạch đã
// duyệt (docs/co-vua-ke-hoach.md mục (a), Q14, Q16, Q18): đúng thì được đi, sai hoặc hết giờ thì mất
// lượt (applyPass); bị chiếu mà mất lượt thì đối phương trả lời đúng được bắt Vua. Hết giờ cả ván thì
// so điểm quân (thang TutorCraft), rồi số câu đúng, vẫn bằng thì hoà.

import {
  applyPass,
  gameStatus,
  materialScore,
  type ChessColor,
  type ChessState,
  type ChessStatus,
} from '../../../engine/chess';
import { CHESS_BOT_LEVELS, chessBotAnswersCorrectly, type ChessBotLevel } from '../../../engine/chessBot';

/** Giây mỗi câu (mặc định, Q11: gia sư chọn 5/8/10 ở PR 5). */
export const CHESS_QUESTION_SECONDS = 5;
/** Giới hạn nghĩ mỗi nước sau khi trả lời đúng (điểm 4). */
export const CHESS_MOVE_SECONDS = 60;
/** Tối đa mỗi ván (phút). */
export const CHESS_GAME_MINUTES = 30;
/** Máy "đang nghĩ…" trước khi lộ đúng/sai (Q16: 1–2 giây), rồi lời phán hiện bao lâu. */
export const BOT_THINK_MS = 1_400;
export const VERDICT_MS = 800;

/** Tỉ lệ máy trả lời đúng theo mức (50/60/70/80/90 %). */
export function chessBotCorrectRate(level: ChessBotLevel): number {
  return CHESS_BOT_LEVELS[level].correct;
}

/** Máy trả lời câu thứ `asked` của ván có đúng không (tất định theo seed). */
export function botAnswer(level: ChessBotLevel, seed: string, asked: number): boolean {
  return chessBotAnswersCorrectly(level, seed, asked);
}

/**
 * Sau câu trả lời của bên đi: đúng thì giữ thế (bên đó được đi một nước); sai hoặc hết giờ thì mất
 * lượt. Nếu bên mất lượt đang bị chiếu, thế mới có `kingCapturable` (đối phương được bắt Vua).
 */
export function afterAnswer(state: ChessState, correct: boolean): { state: ChessState; passed: boolean } {
  if (correct) return { state, passed: false };
  return { state: applyPass(state), passed: true };
}

export type ChessEnd =
  | { kind: 'checkmate' | 'king_captured' | 'time' | 'resign'; winner: ChessColor | null }
  | { kind: 'draw'; reason: 'stalemate' | 'threefold' | 'fifty_moves' | 'insufficient_material' | 'agreed' | 'time' };

/** Kết thúc theo luật cờ (null nếu ván còn chơi). */
export function endFromStatus(status: ChessStatus): ChessEnd | null {
  switch (status.kind) {
    case 'ongoing':
      return null;
    case 'checkmate':
      return { kind: 'checkmate', winner: status.winner };
    case 'king_captured':
      return { kind: 'king_captured', winner: status.winner };
    case 'draw':
      return { kind: 'draw', reason: status.reason };
  }
}

/** Đầu lượt: xét chiếu hết / hết nước đi trước khi hỏi câu (không hỏi câu thừa). */
export function endAtTurnStart(state: ChessState): ChessEnd | null {
  return endFromStatus(gameStatus(state));
}

/** Hết giờ cả ván: hơn điểm quân thì thắng; bằng thì so số câu đúng; vẫn bằng thì hoà. */
export function endOnTime(state: ChessState, correct: { w: number; b: number }): ChessEnd {
  const s = materialScore(state);
  if (s.w !== s.b) return { kind: 'time', winner: s.w > s.b ? 'w' : 'b' };
  if (correct.w !== correct.b) return { kind: 'time', winner: correct.w > correct.b ? 'w' : 'b' };
  return { kind: 'draw', reason: 'time' };
}

/** Q18: máy nhận hoà khi điểm quân hai bên chênh ≤ 1 và đã qua 20 nước. */
export function botAcceptsDraw(state: ChessState): boolean {
  const s = materialScore(state);
  return Math.abs(s.w - s.b) <= 1 && state.fullmove > 20;
}

const SIDE_VI: Record<ChessColor, string> = { w: 'Trắng', b: 'Đen' };

/** Tiêu đề lớn và dòng giải thích của màn kết thúc. */
export function endText(end: ChessEnd): { title: string; detail: string } {
  if (end.kind === 'draw') {
    const why: Record<typeof end.reason, string> = {
      stalemate: 'Hết nước đi mà không bị chiếu.',
      threefold: 'Thế cờ lặp lại 3 lần.',
      fifty_moves: '50 nước liền không bắt quân, không đi tốt.',
      insufficient_material: 'Không bên nào đủ quân để chiếu hết.',
      agreed: 'Hai bên đồng ý hoà.',
      time: 'Hết giờ: bằng điểm quân và bằng số câu đúng.',
    };
    return { title: 'HOÀ', detail: why[end.reason] };
  }
  const who = end.winner ? SIDE_VI[end.winner] : '';
  switch (end.kind) {
    case 'checkmate':
      return { title: 'CHIẾU HẾT!', detail: `${who} thắng.` };
    case 'king_captured':
      return { title: 'BẮT VUA!', detail: `${who} thắng: đối phương mất lượt khi đang bị chiếu.` };
    case 'time':
      return { title: 'HẾT GIỜ', detail: `${who} thắng nhờ hơn điểm quân hoặc số câu đúng.` };
    case 'resign':
      return { title: 'XIN THUA', detail: `${who} thắng.` };
  }
}

/** Ván kết thúc có màn "CHIẾU HẾT" chậm (KO_SLOW_MS) không. */
export function isKnockout(end: ChessEnd | null): boolean {
  return !!end && (end.kind === 'checkmate' || end.kind === 'king_captured');
}

/** 5 trạng thái của nhân vật trên thanh người chơi (thắng và thua là hai mặt của trạng thái cuối). */
export type ChessMood = 'wait' | 'think' | 'right' | 'wrong' | 'win' | 'lose';
export type HeroPoseName = 'idle' | 'attack' | 'hit' | 'win' | 'fall';

export const MOOD_POSE: Record<ChessMood, HeroPoseName> = {
  wait: 'idle',
  think: 'idle',
  right: 'attack',
  wrong: 'hit',
  win: 'win',
  lose: 'fall',
};

export const MOOD_VI: Record<ChessMood, string> = {
  wait: 'Chờ',
  think: 'Đang nghĩ…',
  right: 'Đúng!',
  wrong: 'Sai, mất lượt',
  win: 'Thắng!',
  lose: 'Thua',
};

/** Trạng thái nhân vật của bên `side` lúc này. */
export function moodOf(
  side: ChessColor,
  ctx: { end: ChessEnd | null; verdict: { side: ChessColor; correct: boolean } | null; thinking: ChessColor | null },
): ChessMood {
  if (ctx.end) {
    if (ctx.end.kind === 'draw' || !ctx.end.winner) return 'wait';
    return ctx.end.winner === side ? 'win' : 'lose';
  }
  if (ctx.verdict && ctx.verdict.side === side) return ctx.verdict.correct ? 'right' : 'wrong';
  if (ctx.thinking === side) return 'think';
  return 'wait';
}

/** "m:ss" cho đồng hồ (làm tròn lên giây, không âm). */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Câu hỏi thứ `asked` lấy từ bộ câu có sẵn, xoay vòng (tất định). */
export function questionAt<T>(bank: readonly T[], asked: number, offset = 0): T {
  return bank[(asked + offset) % bank.length];
}
