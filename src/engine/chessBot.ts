/**
 * Cờ vua: máy đối thủ (PR 2). Tự viết, không thư viện, không bảng PST sao chép.
 *
 * - Tất định: cùng thế cờ + cùng seed + cùng số nửa nước + cùng mức = cùng nước.
 *   Không Math.random, không Date; giới hạn theo SỐ NÚT, không theo thời gian.
 * - Ngẫu nhiên theo seed dùng `mulberry32(hashString(...))` của variants.ts
 *   (như hints/coins/runEvents), không sửa hàm đó.
 * - Tìm nước: alpha-beta (negamax) đào sâu dần + quiescence (chỉ nước bắt quân,
 *   phong cấp), sắp nước MVV-LVA. Chỉ tìm nước thật, không bao giờ pass.
 * - Có nước bắt Vua (điểm 2 của luật) thì luôn đi nước đó, ở mọi mức.
 */
import {
  legalMoves,
  isInCheck,
  moveToUci,
  toFen,
  pieceColor,
  type ChessMove,
  type ChessPiece,
  type ChessState,
} from './chess';
import { hashString, mulberry32 } from './variants';

export type ChessBotLevel = 1 | 2 | 3 | 4 | 5;

export interface ChessBotLevelSpec {
  /** Độ sâu tối đa (nửa nước) của đào sâu dần. */
  depth: number;
  /** Ngân sách nút (gồm cả nút quiescence). Độ sâu 1 luôn chạy hết. */
  nodes: number;
  quiescence: boolean;
  /** Mức 1: xác suất đi một nước hợp lệ ngẫu nhiên theo seed. */
  randomMove: number;
  /** Mức 2–4: xác suất cố ý đi nước kém hơn (lỗi có ý). */
  blunder: number;
  /** Lỗi có ý chỉ chọn nước kém hơn nước tốt nhất không quá ngần này (centipawn). */
  blunderMargin: number;
  /** Xác suất máy trả lời đúng câu hỏi. */
  correct: number;
}

/**
 * Bảng mức (docs/co-vua-ke-hoach.md mục (d)). Ngân sách nút đã chỉnh theo số đo
 * thật (cổng nghiệm thu PR 2: mức 5 dưới khoảng 300 ms): kế hoạch ghi mức 4 ~20
 * nghìn, mức 5 ~60 nghìn nút; đo cục bộ 60 nghìn nút mất ~400–490 ms nên hạ
 * mức 5 xuống 25 nghìn (~170–195 ms), mức 4 xuống 12 nghìn (~75–100 ms).
 */
export const CHESS_BOT_LEVELS: Readonly<Record<ChessBotLevel, ChessBotLevelSpec>> = {
  1: { depth: 1, nodes: 1_000, quiescence: false, randomMove: 0.4, blunder: 0, blunderMargin: 0, correct: 0.5 },
  2: { depth: 2, nodes: 3_000, quiescence: false, randomMove: 0, blunder: 0.2, blunderMargin: 400, correct: 0.6 },
  3: { depth: 3, nodes: 6_000, quiescence: true, randomMove: 0, blunder: 0.1, blunderMargin: 250, correct: 0.7 },
  4: { depth: 4, nodes: 12_000, quiescence: true, randomMove: 0, blunder: 0.03, blunderMargin: 120, correct: 0.8 },
  5: { depth: 5, nodes: 25_000, quiescence: true, randomMove: 0, blunder: 0, blunderMargin: 0, correct: 0.9 },
};

/** Cấp độ 0..5 của TutorCraft → mức máy: 0 và 1 → 1; 2..5 giữ nguyên. */
export function chessBotLevelFor(difficulty: number): ChessBotLevel {
  const d = Math.round(Number.isFinite(difficulty) ? difficulty : 1);
  if (d <= 1) return 1;
  if (d >= 5) return 5;
  return d as ChessBotLevel;
}

/** Máy trả lời đúng câu thứ `questionIndex` không (theo mức + seed, tất định). */
export function chessBotAnswersCorrectly(
  level: ChessBotLevel,
  seed: number | string,
  questionIndex: number,
): boolean {
  const r = mulberry32(hashString(`chess-answer|${seed}|${level}|${questionIndex}`))();
  return r < CHESS_BOT_LEVELS[level].correct;
}

// ---------------------------------------------------------------------------
// Đánh giá (tự soạn công thức, không bảng sao chép)

const VALUE: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
/** Vật chất không kể Tốt, Vua ở thế ban đầu (cả hai bên): 2 * (640 + 660 + 1000 + 900). */
const PHASE_FULL = 6400;

/** Khoảng cách tới tâm bàn: 0 (4 ô giữa) .. 3 (mép). */
function centerDistance(file: number, rank: number): number {
  return Math.max(Math.abs(file - 3.5), Math.abs(rank - 3.5)) - 0.5;
}

/** Điểm thế cờ theo góc nhìn bên đi (centipawn). */
export function evaluateChess(state: ChessState): number {
  const board = state.board;
  let mg = 0; // phần không phụ thuộc giai đoạn, theo góc nhìn Trắng
  let phase = 0;
  const pawnFiles = { w: new Array(8).fill(0), b: new Array(8).fill(0) };
  let wk = -1;
  let bk = -1;
  for (let sq = 0; sq < 128; sq++) {
    if (sq & 0x88) {
      sq += 7;
      continue;
    }
    const p = board[sq];
    if (!p) continue;
    const kind = p.toLowerCase();
    const color = pieceColor(p);
    if (kind === 'p') pawnFiles[color][sq & 7]++;
    else if (kind === 'k') {
      if (color === 'w') wk = sq;
      else bk = sq;
    } else phase += VALUE[kind];
  }
  const endgame = 1 - Math.min(phase, PHASE_FULL) / PHASE_FULL; // 0 khai cuộc .. 1 tàn cuộc

  for (let sq = 0; sq < 128; sq++) {
    if (sq & 0x88) {
      sq += 7;
      continue;
    }
    const p = board[sq];
    if (!p) continue;
    const kind = p.toLowerCase();
    const color = pieceColor(p);
    const sign = color === 'w' ? 1 : -1;
    const file = sq & 7;
    const rank = sq >> 4;
    const adv = color === 'w' ? rank : 7 - rank; // số hàng đã tiến (0 = hàng nhà)
    const cd = centerDistance(file, rank);
    let s = VALUE[kind];
    switch (kind) {
      case 'p': {
        // Tốt tiến lên: tăng dần, mạnh hơn ở tàn cuộc; tốt giữa (d, e) được thưởng.
        const step = adv - 1; // 0 ở hàng xuất phát
        s += step * 5 + (step >= 3 ? (step - 2) * (8 + 14 * endgame) : 0);
        if ((file === 3 || file === 4) && step >= 1) s += 10;
        const enemy = color === 'w' ? 'b' : 'w';
        const free =
          pawnFiles[enemy][file] === 0 &&
          (file === 0 || pawnFiles[enemy][file - 1] === 0) &&
          (file === 7 || pawnFiles[enemy][file + 1] === 0);
        if (free) s += 10 + step * 6; // gần như tốt thông
        if (pawnFiles[color][file] > 1) s -= 12; // tốt chồng
        break;
      }
      case 'n':
        s += Math.round(12 * (3 - cd)) - 12;
        if (adv === 0) s -= 10; // chưa ra quân
        break;
      case 'b':
        s += Math.round(6 * (3 - cd));
        if (adv === 0) s -= 10;
        break;
      case 'r':
        if (adv === 6) s += 15;
        if (pawnFiles[color][file] === 0) s += 10;
        break;
      case 'q':
        s += Math.round(3 * (3 - cd));
        break;
      case 'k': {
        // Khai/trung cuộc: Vua nấp ở hàng nhà, ở cánh, có tốt che.
        let safety = -12 * adv;
        if (adv === 0 && (file <= 2 || file >= 6)) safety += 15;
        const dir = color === 'w' ? 16 : -16;
        const pawn: ChessPiece = color === 'w' ? 'P' : 'p';
        for (const df of [-1, 0, 1]) {
          const f = file + df;
          if (f < 0 || f > 7) continue;
          const front = sq + dir + df;
          if (!(front & 0x88) && board[front] === pawn) safety += 8;
        }
        // Tàn cuộc: Vua lên giữa bàn.
        const active = Math.round(10 * (3 - cd));
        s += Math.round(safety * (1 - endgame) + active * endgame);
        break;
      }
    }
    mg += sign * s;
  }
  // Tàn cuộc: bên hơn quân dồn Vua đối phương ra mép.
  if (endgame > 0.5 && wk >= 0 && bk >= 0 && mg !== 0) {
    const loser = mg > 0 ? bk : wk;
    const push = Math.round(8 * centerDistance(loser & 7, loser >> 4) * endgame);
    mg += mg > 0 ? push : -push;
  }
  return state.turn === 'w' ? mg : -mg;
}

// ---------------------------------------------------------------------------
// Đi nước nội bộ (bản sao luật của chess.ts, không ghi lịch sử, cho tìm kiếm nhanh).
// chess.ts không xuất hàm này và PR 2 không được sửa chess.ts.

const CORNER_RIGHTS: Record<number, number> = { 0: 2, 7: 1, 112: 8, 119: 4, 4: 3, 116: 12 };

function makeFast(state: ChessState, m: ChessMove): ChessState {
  const board = state.board.slice();
  const turn = state.turn;
  board[m.from] = null;
  board[m.to] = m.promotion
    ? ((turn === 'w' ? m.promotion.toUpperCase() : m.promotion) as ChessPiece)
    : m.piece;
  if (m.flag === 'en_passant') board[m.to + (turn === 'w' ? -16 : 16)] = null;
  else if (m.flag === 'castle_king') {
    board[m.from + 1] = board[m.from + 3];
    board[m.from + 3] = null;
  } else if (m.flag === 'castle_queen') {
    board[m.from - 1] = board[m.from - 4];
    board[m.from - 4] = null;
  }
  const castling = state.castling & ~(CORNER_RIGHTS[m.from] ?? 0) & ~(CORNER_RIGHTS[m.to] ?? 0);
  const resets = m.piece === 'P' || m.piece === 'p' || m.captured !== null;
  return {
    board,
    turn: turn === 'w' ? 'b' : 'w',
    castling,
    ep: m.flag === 'double' ? (m.from + m.to) >> 1 : null,
    halfmove: resets ? 0 : state.halfmove + 1,
    fullmove: turn === 'b' ? state.fullmove + 1 : state.fullmove,
    kingCapturable: false,
    kingCapturedBy: null,
    passed: false,
    history: state.history,
  };
}

// ---------------------------------------------------------------------------
// Tìm kiếm

const MATE = 100_000;
const INF = 1_000_000;

interface SearchCtx {
  nodes: number;
  budget: number;
  aborted: boolean;
  quiescence: boolean;
  /** Độ sâu 1 không bị cắt ngân sách. */
  unlimited: boolean;
}

function mvvLva(m: ChessMove): number {
  let s = 0;
  if (m.captured) s += 10_000 + VALUE[m.captured.toLowerCase()] * 10 - VALUE[m.piece.toLowerCase()] / 10;
  if (m.promotion) s += 9_000 + VALUE[m.promotion];
  return s;
}

function orderMoves(moves: ChessMove[], first?: string): ChessMove[] {
  const scored = moves.map((m, i) => ({
    m,
    i,
    s: (first && moveToUci(m) === first ? 1_000_000 : 0) + mvvLva(m),
  }));
  // Sắp ổn định (giữ thứ tự sinh nước khi bằng điểm) để tất định.
  scored.sort((a, b) => b.s - a.s || a.i - b.i);
  return scored.map((x) => x.m);
}

function tick(ctx: SearchCtx): boolean {
  ctx.nodes++;
  if (!ctx.unlimited && ctx.nodes > ctx.budget) ctx.aborted = true;
  return ctx.aborted;
}

function quiesce(state: ChessState, alpha: number, beta: number, ctx: SearchCtx): number {
  if (tick(ctx)) return 0;
  const stand = evaluateChess(state);
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  const tactical = legalMoves(state).filter((m) => m.captured || m.promotion);
  for (const m of orderMoves(tactical)) {
    const score = -quiesce(makeFast(state, m), -beta, -alpha, ctx);
    if (ctx.aborted) return 0;
    if (score >= beta) return score;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(
  state: ChessState,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  ctx: SearchCtx,
): number {
  if (depth <= 0) {
    if (ctx.quiescence) return quiesce(state, alpha, beta, ctx);
    if (tick(ctx)) return 0;
    return evaluateChess(state);
  }
  if (tick(ctx)) return 0;
  const moves = legalMoves(state);
  if (moves.length === 0) return isInCheck(state, state.turn) ? -MATE + ply : 0;
  let best = -INF;
  for (const m of orderMoves(moves)) {
    const score = -negamax(makeFast(state, m), depth - 1, -beta, -alpha, ply + 1, ctx);
    if (ctx.aborted) return 0;
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

interface RootResult {
  best: ChessMove;
  score: number;
  depth: number;
  nodes: number;
}

/** Đào sâu dần trong ngân sách nút; vòng chưa xong thì bỏ, giữ kết quả vòng trước. */
function searchRoot(state: ChessState, moves: ChessMove[], spec: ChessBotLevelSpec): RootResult {
  const ctx: SearchCtx = { nodes: 0, budget: spec.nodes, aborted: false, quiescence: spec.quiescence, unlimited: false };
  let result: RootResult = { best: moves[0], score: -INF, depth: 0, nodes: 0 };
  let order = orderMoves(moves);
  for (let depth = 1; depth <= spec.depth; depth++) {
    ctx.unlimited = depth === 1;
    let alpha = -INF;
    let bestMove = order[0];
    for (const m of order) {
      const score = -negamax(makeFast(state, m), depth - 1, -INF, -alpha, 1, ctx);
      if (ctx.aborted) break;
      if (score > alpha) {
        alpha = score;
        bestMove = m;
      }
    }
    if (ctx.aborted) break;
    result = { best: bestMove, score: alpha, depth, nodes: ctx.nodes };
    // Nước tốt nhất lên đầu cho vòng sau, phần còn lại giữ thứ tự cũ.
    order = [bestMove, ...order.filter((m) => m !== bestMove)];
    if (alpha >= MATE - 100) break; // đã thấy chiếu hết
  }
  result.nodes = ctx.nodes;
  return result;
}

/** Điểm nông của từng nước gốc (1 nửa nước + quiescence, có nhận chiếu hết 1 nước). */
function shallowScore(state: ChessState, m: ChessMove): number {
  const child = makeFast(state, m);
  const replies = legalMoves(child);
  if (replies.length === 0) return isInCheck(child, child.turn) ? MATE : 0;
  const ctx: SearchCtx = { nodes: 0, budget: 0, aborted: false, quiescence: true, unlimited: true };
  return -quiesce(child, -INF, INF, ctx);
}

// ---------------------------------------------------------------------------
// API chính và lưu tạm

export interface ChessBotChoice {
  /** Nước UCI, hoặc null nếu không còn nước hợp lệ. */
  uci: string | null;
  /** Vì sao chọn: tìm kiếm, ngẫu nhiên (mức 1), lỗi có ý, bắt Vua. */
  reason: 'search' | 'random' | 'blunder' | 'king_capture' | 'none';
  depth: number;
  nodes: number;
  /** Lấy từ bộ nhớ tạm. */
  cached: boolean;
}

const CACHE_MAX = 4_000;
const cache = new Map<string, Omit<ChessBotChoice, 'cached'>>();

/** Khoá lưu tạm: seed + số nửa nước + FEN (+ mức, vì mức đổi thì nước đổi). */
function cacheKey(state: ChessState, level: ChessBotLevel, seed: number | string, ply: number): string {
  return `${seed}|${ply}|${toFen(state)}|${level}`;
}

export function clearChessBotCache(): void {
  cache.clear();
}

export function chessBotCacheSize(): number {
  return cache.size;
}

/** Như chooseChessBotMove nhưng trả thêm lý do, số nút, có lấy từ đệm không. */
export function chessBotDecide(
  state: ChessState,
  level: ChessBotLevel,
  seed: number | string,
  ply: number,
): ChessBotChoice {
  const key = cacheKey(state, level, seed, ply);
  const hit = cache.get(key);
  if (hit) return { ...hit, cached: true };
  const choice = decide(state, level, seed, ply);
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, choice);
  return { ...choice, cached: false };
}

/**
 * Tìm nước cho máy: (thế cờ, mức 1..5, seed phiên, số nửa nước) → UCI.
 * Không còn nước hợp lệ thì null. Không bao giờ trả pass.
 */
export function chooseChessBotMove(
  state: ChessState,
  level: ChessBotLevel,
  seed: number | string,
  ply: number,
): string | null {
  return chessBotDecide(state, level, seed, ply).uci;
}

function decide(
  state: ChessState,
  level: ChessBotLevel,
  seed: number | string,
  ply: number,
): Omit<ChessBotChoice, 'cached'> {
  const moves = legalMoves(state);
  if (moves.length === 0) return { uci: null, reason: 'none', depth: 0, nodes: 0 };
  const kingCapture = moves.find((m) => m.flag === 'king_capture');
  if (kingCapture) return { uci: moveToUci(kingCapture), reason: 'king_capture', depth: 0, nodes: 0 };

  const spec = CHESS_BOT_LEVELS[level];
  const rand = mulberry32(hashString(`chess-move|${seed}|${ply}|${toFen(state)}|${level}`));
  const roll = rand();
  const pick = rand();

  if (spec.randomMove > 0 && roll < spec.randomMove) {
    const m = moves[Math.min(moves.length - 1, Math.floor(pick * moves.length))];
    return { uci: moveToUci(m), reason: 'random', depth: 0, nodes: 0 };
  }

  const found = searchRoot(state, moves, spec);
  if (spec.blunder > 0 && roll < spec.blunder && moves.length > 1) {
    // Lỗi có ý: chọn theo seed một nước khác, kém không quá blunderMargin
    // (so theo điểm nông). Chiếu hết 1 nước hoặc Hậu bị bỏ không bao giờ lọt.
    const scored = moves.map((m) => ({ m, s: shallowScore(state, m) }));
    const top = Math.max(...scored.map((x) => x.s));
    const options = scored.filter((x) => x.m !== found.best && x.s >= top - spec.blunderMargin);
    if (options.length) {
      const m = options[Math.min(options.length - 1, Math.floor(pick * options.length))].m;
      return { uci: moveToUci(m), reason: 'blunder', depth: found.depth, nodes: found.nodes };
    }
  }
  return { uci: moveToUci(found.best), reason: 'search', depth: found.depth, nodes: found.nodes };
}
