/**
 * Cờ vua: máy đối thủ (PR 2, chỉnh tốc độ ở PR chess-bot-tune). Tự viết, không
 * thư viện, không bảng PST sao chép.
 *
 * - Tất định: cùng thế cờ + cùng seed + cùng số nửa nước + cùng mức = cùng nước.
 *   Không Math.random, không Date; giới hạn theo SỐ NÚT, không theo thời gian.
 * - Ngẫu nhiên theo seed dùng `mulberry32(hashString(...))` của variants.ts
 *   (như hints/coins/runEvents), không sửa hàm đó.
 * - Tìm nước: alpha-beta (negamax) đào sâu dần + quiescence (chỉ nước bắt quân,
 *   phong cấp), sắp nước MVV-LVA. Chỉ tìm nước thật, không bao giờ pass.
 * - Có nước bắt Vua (điểm 2 của luật) thì luôn đi nước đó, ở mọi mức.
 *
 * Tốc độ: tìm kiếm chạy trên một bàn số dùng chung (Int8Array 0x88), đi/huỷ
 * nước tại chỗ, nước mã hoá thành số trong mảng đặt sẵn theo tầng; không tạo
 * object, chuỗi hay bản sao bàn trong mỗi nút. Thứ tự sinh nước, đánh giá và
 * đếm nút giống hệt bản PR 2 (dùng legalMoves của chess.ts), nên cùng ngân sách
 * nút thì ra cùng nước; test perft so với chess.ts giữ cho bộ sinh nước đúng luật.
 *
 * NGÂN SÁCH NÚT (xem CHESS_BOT_LEVELS; đo cục bộ, Vercel Preview chậm hơn ~3,4 lần):
 *   PR 2: mức 3 6 000, mức 4 12 000, mức 5 25 000 → Preview mức 5 chậm nhất 658 ms.
 *   Nay (sau tối ưu đường nóng, KHÔNG đổi ngân sách): mức 1 1 000, mức 2 3 000,
 *   mức 3 6 000, mức 4 12 000, mức 5 25 000 nút. Đo cục bộ, chậm nhất:
 *   mức 5 khai cuộc 29 ms, trung cuộc 18 ms, tàn cuộc 6 ms (trước: 187/198/36);
 *   mức 4 ≤ 20 ms; mức 3 ≤ 12 ms. Cùng ngân sách nên cùng nước với bản PR 2.
 */
import { legalMoves, moveToUci, toFen, type ChessState } from './chess';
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
 * Bảng mức (docs/co-vua-ke-hoach.md mục (d)). Cổng nghiệm thu: mức 5 chậm nhất
 * dưới ~300 ms trên Vercel Preview, tức ≤ 75 ms cục bộ; mức 4 ≤ 40 ms, mức 3 ≤ 25 ms.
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
// Bàn số dùng chung. Mã quân: kind 1..6 = Tốt, Mã, Tượng, Xe, Hậu, Vua; Đen thêm bit 8.

const PAWN = 1;
const KNIGHT = 2;
const BISHOP = 3;
const ROOK = 4;
const QUEEN = 5;
const KING = 6;
const BLACK = 8;
const VALUE = [0, 100, 320, 330, 500, 900, 0];
const CODE_OF: Record<string, number> = {
  P: 1, N: 2, B: 3, R: 4, Q: 5, K: 6, p: 9, n: 10, b: 11, r: 12, q: 13, k: 14,
};
const PROMO_CHAR = ['', '', 'n', 'b', 'r', 'q'];

const KNIGHT_STEPS = [33, 31, 18, 14, -33, -31, -18, -14];
const KING_STEPS = [1, -1, 16, -16, 17, 15, -17, -15];
const BISHOP_DIRS = [17, 15, -17, -15];
const ROOK_DIRS = [1, -1, 16, -16];
const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];
const PROMO_ORDER = [QUEEN, ROOK, BISHOP, KNIGHT];
/** Bit quyền nhập thành mất khi một nước rời/đến ô này (giống chess.ts). */
const CASTLE_MASK = new Int8Array(128);
CASTLE_MASK[0] = 2;
CASTLE_MASK[7] = 1;
CASTLE_MASK[112] = 8;
CASTLE_MASK[119] = 4;
CASTLE_MASK[4] = 3;
CASTLE_MASK[116] = 12;

// Cờ nước.
const F_NORMAL = 0;
const F_DOUBLE = 1;
const F_EP = 2;
const F_CASTLE_K = 3;
const F_CASTLE_Q = 4;

const MAX_PLY = 96;
const MAX_MOVES = 256;

const board = new Int8Array(128);
let side = 0; // 0 Trắng, 1 Đen
let castling = 0;
let ep = -1;
const kingSq = new Int16Array(2);

/** Nước theo tầng: from | to << 7 | promo << 14 | flag << 17. */
const moveBuf = new Int32Array(MAX_PLY * MAX_MOVES);
const scoreBuf = new Int32Array(MAX_PLY * MAX_MOVES);
// Dữ liệu huỷ nước theo tầng.
const undoCaptured = new Int8Array(MAX_PLY + 1);
const undoCastling = new Int8Array(MAX_PLY + 1);
const undoEp = new Int16Array(MAX_PLY + 1);
const pawnFiles = new Int8Array(16); // [0..7] Trắng, [8..15] Đen

const mFrom = (m: number) => m & 127;
const mTo = (m: number) => (m >> 7) & 127;
const mPromo = (m: number) => (m >> 14) & 7;
const mFlag = (m: number) => (m >> 17) & 7;
const encode = (from: number, to: number, promo: number, flag: number) =>
  from | (to << 7) | (promo << 14) | (flag << 17);

function load(state: ChessState): void {
  board.fill(0);
  for (let sq = 0; sq < 128; sq++) {
    if (sq & 0x88) continue;
    const p = state.board[sq];
    if (!p) continue;
    const code = CODE_OF[p];
    board[sq] = code;
    if ((code & 7) === KING) kingSq[code >> 3] = sq;
  }
  side = state.turn === 'w' ? 0 : 1;
  castling = state.castling;
  ep = state.ep ?? -1;
}

function attacked(sq: number, by: number): boolean {
  const byBit = by ? BLACK : 0;
  if (by === 0) {
    let s = sq - 15;
    if (!(s & 0x88) && board[s] === PAWN) return true;
    s = sq - 17;
    if (!(s & 0x88) && board[s] === PAWN) return true;
  } else {
    let s = sq + 15;
    if (!(s & 0x88) && board[s] === (PAWN | BLACK)) return true;
    s = sq + 17;
    if (!(s & 0x88) && board[s] === (PAWN | BLACK)) return true;
  }
  const n = KNIGHT | byBit;
  for (let i = 0; i < 8; i++) {
    const s = sq + KNIGHT_STEPS[i];
    if (!(s & 0x88) && board[s] === n) return true;
  }
  const k = KING | byBit;
  for (let i = 0; i < 8; i++) {
    const s = sq + KING_STEPS[i];
    if (!(s & 0x88) && board[s] === k) return true;
  }
  const b = BISHOP | byBit;
  const r = ROOK | byBit;
  const q = QUEEN | byBit;
  for (let i = 0; i < 4; i++) {
    const d = BISHOP_DIRS[i];
    let s = sq + d;
    while (!(s & 0x88)) {
      const p = board[s];
      if (p) {
        if (p === b || p === q) return true;
        break;
      }
      s += d;
    }
  }
  for (let i = 0; i < 4; i++) {
    const d = ROOK_DIRS[i];
    let s = sq + d;
    while (!(s & 0x88)) {
      const p = board[s];
      if (p) {
        if (p === r || p === q) return true;
        break;
      }
      s += d;
    }
  }
  return false;
}

function inCheckNow(): boolean {
  return attacked(kingSq[side], side ^ 1);
}

/**
 * Sinh nước giả hợp lệ vào tầng `ply`, cùng thứ tự với chess.ts. `tactical`:
 * chỉ nước bắt quân và phong cấp (giữ nguyên thứ tự tương đối). Không bao giờ
 * sinh nước ăn Vua (trong tìm kiếm không có điểm 2).
 */
function generate(ply: number, tactical: boolean): number {
  const base = ply * MAX_MOVES;
  let n = 0;
  const me = side;
  const myBit = me ? BLACK : 0;
  for (let from = 0; from < 128; from++) {
    if (from & 0x88) {
      from += 7;
      continue;
    }
    const piece = board[from];
    if (!piece || piece >> 3 !== me) continue;
    const kind = piece & 7;
    if (kind === PAWN) {
      const dir = me ? -16 : 16;
      const startRank = me ? 6 : 1;
      const one = from + dir;
      if (!(one & 0x88) && !board[one]) {
        const rank = one >> 4;
        if (rank === 7 || rank === 0) {
          for (let i = 0; i < 4; i++) moveBuf[base + n++] = encode(from, one, PROMO_ORDER[i], F_NORMAL);
        } else if (!tactical) {
          moveBuf[base + n++] = encode(from, one, 0, F_NORMAL);
        }
        if (!tactical) {
          const two = one + dir;
          if (from >> 4 === startRank && !board[two]) moveBuf[base + n++] = encode(from, two, 0, F_DOUBLE);
        }
      }
      for (let k = 0; k < 2; k++) {
        const to = from + dir + (k === 0 ? 1 : -1);
        if (to & 0x88) continue;
        const target = board[to];
        if (target && target >> 3 !== me) {
          if ((target & 7) === KING) continue;
          const rank = to >> 4;
          if (rank === 7 || rank === 0) {
            for (let i = 0; i < 4; i++) moveBuf[base + n++] = encode(from, to, PROMO_ORDER[i], F_NORMAL);
          } else {
            moveBuf[base + n++] = encode(from, to, 0, F_NORMAL);
          }
        } else if (!target && ep === to) {
          const victim = board[to - dir];
          if (victim && (victim & 7) === PAWN && victim >> 3 !== me) {
            moveBuf[base + n++] = encode(from, to, 0, F_EP);
          }
        }
      }
      continue;
    }
    if (kind === KNIGHT || kind === KING) {
      const steps = kind === KNIGHT ? KNIGHT_STEPS : KING_STEPS;
      for (let i = 0; i < 8; i++) {
        const to = from + steps[i];
        if (to & 0x88) continue;
        const target = board[to];
        if (target) {
          if (target >> 3 === me || (target & 7) === KING) continue;
        } else if (tactical) continue;
        moveBuf[base + n++] = encode(from, to, 0, F_NORMAL);
      }
    } else {
      const dirs = kind === BISHOP ? BISHOP_DIRS : kind === ROOK ? ROOK_DIRS : QUEEN_DIRS;
      for (let i = 0; i < dirs.length; i++) {
        const d = dirs[i];
        let to = from + d;
        while (!(to & 0x88)) {
          const target = board[to];
          if (target) {
            if (target >> 3 !== me && (target & 7) !== KING) moveBuf[base + n++] = encode(from, to, 0, F_NORMAL);
            break;
          }
          if (!tactical) moveBuf[base + n++] = encode(from, to, 0, F_NORMAL);
          to += d;
        }
      }
    }
    if (kind === KING && !tactical) {
      const home = me ? 116 : 4;
      if (from !== home) continue;
      const kRight = me ? 4 : 1;
      const qRight = me ? 8 : 2;
      if (!(castling & (kRight | qRight))) continue;
      const enemy = me ^ 1;
      if (attacked(home, enemy)) continue;
      const rook = ROOK | myBit;
      if (
        castling & kRight &&
        board[home + 3] === rook &&
        !board[home + 1] &&
        !board[home + 2] &&
        !attacked(home + 1, enemy)
      ) {
        moveBuf[base + n++] = encode(from, home + 2, 0, F_CASTLE_K);
      }
      if (
        castling & qRight &&
        board[home - 4] === rook &&
        !board[home - 1] &&
        !board[home - 2] &&
        !board[home - 3] &&
        !attacked(home - 1, enemy)
      ) {
        moveBuf[base + n++] = encode(from, home - 2, 0, F_CASTLE_Q);
      }
    }
  }
  return n;
}

/** Đi nước tại chỗ; trả false (và đã huỷ) nếu Vua mình bị chiếu sau nước đó. */
function make(m: number, ply: number): boolean {
  const from = mFrom(m);
  const to = mTo(m);
  const flag = mFlag(m);
  const promo = mPromo(m);
  const piece = board[from];
  const me = side;
  undoCastling[ply] = castling;
  undoEp[ply] = ep;
  undoCaptured[ply] = board[to];
  board[from] = 0;
  board[to] = promo ? promo | (me ? BLACK : 0) : piece;
  if (flag === F_EP) {
    const victimSq = to + (me ? 16 : -16);
    undoCaptured[ply] = board[victimSq];
    board[victimSq] = 0;
  } else if (flag === F_CASTLE_K) {
    board[from + 1] = board[from + 3];
    board[from + 3] = 0;
  } else if (flag === F_CASTLE_Q) {
    board[from - 1] = board[from - 4];
    board[from - 4] = 0;
  }
  if ((piece & 7) === KING) kingSq[me] = to;
  castling &= ~CASTLE_MASK[from] & ~CASTLE_MASK[to];
  ep = flag === F_DOUBLE ? (from + to) >> 1 : -1;
  side = me ^ 1;
  if (attacked(kingSq[me], me ^ 1)) {
    unmake(m, ply);
    return false;
  }
  return true;
}

function unmake(m: number, ply: number): void {
  const from = mFrom(m);
  const to = mTo(m);
  const flag = mFlag(m);
  side ^= 1;
  const me = side;
  const moved = mPromo(m) ? PAWN | (me ? BLACK : 0) : board[to];
  board[from] = moved;
  if (flag === F_EP) {
    board[to] = 0;
    board[to + (me ? 16 : -16)] = undoCaptured[ply];
  } else {
    board[to] = undoCaptured[ply];
    if (flag === F_CASTLE_K) {
      board[from + 3] = board[from + 1];
      board[from + 1] = 0;
    } else if (flag === F_CASTLE_Q) {
      board[from - 4] = board[from - 1];
      board[from - 1] = 0;
    }
  }
  if ((moved & 7) === KING) kingSq[me] = from;
  castling = undoCastling[ply];
  ep = undoEp[ply];
}

/** MVV-LVA rẻ, cùng công thức bản PR 2. */
function moveScore(m: number): number {
  const promo = mPromo(m);
  let s = 0;
  const captured = mFlag(m) === F_EP ? PAWN : board[mTo(m)] & 7;
  if (captured) s += 10_000 + VALUE[captured] * 10 - VALUE[board[mFrom(m)] & 7] / 10;
  if (promo) s += 9_000 + VALUE[promo];
  return s;
}

/** Sắp nước trong tầng theo điểm giảm dần, ổn định (sắp chèn). */
function sortPly(ply: number, n: number): void {
  const base = ply * MAX_MOVES;
  for (let i = 0; i < n; i++) scoreBuf[base + i] = moveScore(moveBuf[base + i]);
  for (let i = 1; i < n; i++) {
    const m = moveBuf[base + i];
    const s = scoreBuf[base + i];
    let j = i - 1;
    while (j >= 0 && scoreBuf[base + j] < s) {
      moveBuf[base + j + 1] = moveBuf[base + j];
      scoreBuf[base + j + 1] = scoreBuf[base + j];
      j--;
    }
    moveBuf[base + j + 1] = m;
    scoreBuf[base + j + 1] = s;
  }
}

// ---------------------------------------------------------------------------
// Đánh giá (tự soạn công thức, không bảng sao chép)

/** Vật chất không kể Tốt, Vua ở thế ban đầu (cả hai bên): 2 * (640 + 660 + 1000 + 900). */
const PHASE_FULL = 6400;

function centerDistance(file: number, rank: number): number {
  return Math.max(Math.abs(file - 3.5), Math.abs(rank - 3.5)) - 0.5;
}

/** Điểm bàn số hiện tại theo góc nhìn bên đi (centipawn). */
function evaluateBoard(): number {
  let mg = 0;
  let phase = 0;
  pawnFiles.fill(0);
  for (let sq = 0; sq < 128; sq++) {
    if (sq & 0x88) {
      sq += 7;
      continue;
    }
    const p = board[sq];
    if (!p) continue;
    const kind = p & 7;
    if (kind === PAWN) pawnFiles[(p >> 3) * 8 + (sq & 7)]++;
    else if (kind !== KING) phase += VALUE[kind];
  }
  const endgame = 1 - Math.min(phase, PHASE_FULL) / PHASE_FULL;

  for (let sq = 0; sq < 128; sq++) {
    if (sq & 0x88) {
      sq += 7;
      continue;
    }
    const p = board[sq];
    if (!p) continue;
    const kind = p & 7;
    const color = p >> 3;
    const sign = color === 0 ? 1 : -1;
    const file = sq & 7;
    const rank = sq >> 4;
    const adv = color === 0 ? rank : 7 - rank;
    const cd = centerDistance(file, rank);
    const own = color * 8;
    let s = VALUE[kind];
    switch (kind) {
      case PAWN: {
        const step = adv - 1;
        s += step * 5 + (step >= 3 ? (step - 2) * (8 + 14 * endgame) : 0);
        if ((file === 3 || file === 4) && step >= 1) s += 10;
        const enemy = (color ^ 1) * 8;
        const free =
          pawnFiles[enemy + file] === 0 &&
          (file === 0 || pawnFiles[enemy + file - 1] === 0) &&
          (file === 7 || pawnFiles[enemy + file + 1] === 0);
        if (free) s += 10 + step * 6;
        if (pawnFiles[own + file] > 1) s -= 12;
        break;
      }
      case KNIGHT:
        s += Math.round(12 * (3 - cd)) - 12;
        if (adv === 0) s -= 10;
        break;
      case BISHOP:
        s += Math.round(6 * (3 - cd));
        if (adv === 0) s -= 10;
        break;
      case ROOK:
        if (adv === 6) s += 15;
        if (pawnFiles[own + file] === 0) s += 10;
        break;
      case QUEEN:
        s += Math.round(3 * (3 - cd));
        break;
      case KING: {
        let safety = -12 * adv;
        if (adv === 0 && (file <= 2 || file >= 6)) safety += 15;
        const dir = color === 0 ? 16 : -16;
        const pawn = PAWN | (color ? BLACK : 0);
        for (let df = -1; df <= 1; df++) {
          const f = file + df;
          if (f < 0 || f > 7) continue;
          const front = sq + dir + df;
          if (!(front & 0x88) && board[front] === pawn) safety += 8;
        }
        const active = Math.round(10 * (3 - cd));
        s += Math.round(safety * (1 - endgame) + active * endgame);
        break;
      }
    }
    mg += sign * s;
  }
  if (endgame > 0.5 && mg !== 0) {
    const loser = mg > 0 ? kingSq[1] : kingSq[0];
    const push = Math.round(8 * centerDistance(loser & 7, loser >> 4) * endgame);
    mg += mg > 0 ? push : -push;
  }
  return side === 0 ? mg : -mg;
}

/** Điểm thế cờ theo góc nhìn bên đi (centipawn). */
export function evaluateChess(state: ChessState): number {
  load(state);
  return evaluateBoard();
}

// ---------------------------------------------------------------------------
// Tìm kiếm

const MATE = 100_000;
const INF = 1_000_000;

let nodes = 0;
let budget = 0;
let aborted = false;
let useQuiescence = true;
/** Độ sâu 1 không bị cắt ngân sách. */
let unlimited = false;

function tick(): boolean {
  nodes++;
  if (!unlimited && nodes > budget) aborted = true;
  return aborted;
}

function quiesce(alpha: number, beta: number, ply: number): number {
  if (tick()) return 0;
  const stand = evaluateBoard();
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  if (ply >= MAX_PLY - 1) return alpha;
  const n = generate(ply, true);
  sortPly(ply, n);
  const base = ply * MAX_MOVES;
  for (let i = 0; i < n; i++) {
    const m = moveBuf[base + i];
    if (!make(m, ply)) continue;
    const score = -quiesce(-beta, -alpha, ply + 1);
    unmake(m, ply);
    if (aborted) return 0;
    if (score >= beta) return score;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(depth: number, alpha: number, beta: number, ply: number): number {
  if (depth <= 0) {
    if (useQuiescence) return quiesce(alpha, beta, ply);
    if (tick()) return 0;
    return evaluateBoard();
  }
  if (tick()) return 0;
  const n = generate(ply, false);
  sortPly(ply, n);
  const base = ply * MAX_MOVES;
  let best = -INF;
  let legal = 0;
  for (let i = 0; i < n; i++) {
    const m = moveBuf[base + i];
    if (!make(m, ply)) continue;
    legal++;
    const score = -negamax(depth - 1, -beta, -alpha, ply + 1);
    unmake(m, ply);
    if (aborted) return 0;
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  if (legal === 0) return inCheckNow() ? -MATE + ply : 0;
  return best;
}

/**
 * Nước hợp lệ ở gốc. `sorted`: đã sắp MVV-LVA (thứ tự tìm kiếm); không sắp thì
 * giữ thứ tự sinh nước như legalMoves (dùng cho chọn ngẫu nhiên theo seed).
 */
function rootMoves(sorted: boolean): number[] {
  const n = generate(0, false);
  if (sorted) sortPly(0, n);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const m = moveBuf[i];
    if (!make(m, 0)) continue;
    unmake(m, 0);
    out.push(m);
  }
  return out;
}

function toUci(m: number): string {
  const sq = (s: number) => 'abcdefgh'[s & 7] + String((s >> 4) + 1);
  return sq(mFrom(m)) + sq(mTo(m)) + PROMO_CHAR[mPromo(m)];
}

interface RootResult {
  best: number;
  depth: number;
  nodes: number;
}

/** Đào sâu dần trong ngân sách nút; vòng chưa xong thì bỏ, giữ kết quả vòng trước. */
function searchRoot(order: number[], spec: ChessBotLevelSpec): RootResult {
  nodes = 0;
  budget = spec.nodes;
  aborted = false;
  useQuiescence = spec.quiescence;
  let result: RootResult = { best: order[0], depth: 0, nodes: 0 };
  for (let depth = 1; depth <= spec.depth; depth++) {
    unlimited = depth === 1;
    let alpha = -INF;
    let bestMove = order[0];
    for (const m of order) {
      make(m, 0);
      const score = -negamax(depth - 1, -INF, -alpha, 1);
      unmake(m, 0);
      if (aborted) break;
      if (score > alpha) {
        alpha = score;
        bestMove = m;
      }
    }
    if (aborted) break;
    result = { best: bestMove, depth, nodes };
    order = [bestMove, ...order.filter((m) => m !== bestMove)];
    if (alpha >= MATE - 100) break; // đã thấy chiếu hết
  }
  result.nodes = nodes;
  unlimited = false;
  return result;
}

/** Điểm nông của nước gốc (1 nửa nước + quiescence, có nhận chiếu hết 1 nước). */
function shallowScore(m: number): number {
  make(m, 0);
  let legal = false;
  const n = generate(1, false);
  for (let i = 0; i < n && !legal; i++) {
    const r = moveBuf[MAX_MOVES + i];
    if (make(r, 1)) {
      unmake(r, 1);
      legal = true;
    }
  }
  let score: number;
  if (!legal) {
    score = inCheckNow() ? MATE : 0;
  } else {
    aborted = false;
    unlimited = true;
    score = -quiesce(-INF, INF, 1);
    unlimited = false;
  }
  unmake(m, 0);
  return score;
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
  const fen = toFen(state);
  // Khoá lưu tạm: seed + số nửa nước + FEN (+ mức, vì mức đổi thì nước đổi).
  const key = `${seed}|${ply}|${fen}|${level}`;
  const hit = cache.get(key);
  if (hit) return { ...hit, cached: true };
  const choice = decide(state, fen, level, seed, ply);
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
  fen: string,
  level: ChessBotLevel,
  seed: number | string,
  ply: number,
): Omit<ChessBotChoice, 'cached'> {
  if (state.kingCapturedBy) return { uci: null, reason: 'none', depth: 0, nodes: 0 };
  // Điểm 2: nước bắt Vua lấy từ legalMoves của chess.ts (luật chuẩn).
  if (state.kingCapturable) {
    const kingCapture = legalMoves(state).find((m) => m.flag === 'king_capture');
    if (kingCapture) return { uci: moveToUci(kingCapture), reason: 'king_capture', depth: 0, nodes: 0 };
  }
  load(state);
  const plain = rootMoves(false);
  if (plain.length === 0) return { uci: null, reason: 'none', depth: 0, nodes: 0 };

  const spec = CHESS_BOT_LEVELS[level];
  const rand = mulberry32(hashString(`chess-move|${seed}|${ply}|${fen}|${level}`));
  const roll = rand();
  const pick = rand();

  if (spec.randomMove > 0 && roll < spec.randomMove) {
    const m = plain[Math.min(plain.length - 1, Math.floor(pick * plain.length))];
    return { uci: toUci(m), reason: 'random', depth: 0, nodes: 0 };
  }

  const found = searchRoot(rootMoves(true), spec);
  if (spec.blunder > 0 && roll < spec.blunder && plain.length > 1) {
    // Lỗi có ý: chọn theo seed một nước khác, kém không quá blunderMargin
    // (so theo điểm nông). Chiếu hết 1 nước hoặc Hậu bị bỏ không bao giờ lọt.
    const scored = plain.map((m) => ({ m, s: shallowScore(m) }));
    const top = Math.max(...scored.map((x) => x.s));
    const options = scored.filter((x) => x.m !== found.best && x.s >= top - spec.blunderMargin);
    if (options.length) {
      const m = options[Math.min(options.length - 1, Math.floor(pick * options.length))].m;
      return { uci: toUci(m), reason: 'blunder', depth: found.depth, nodes: found.nodes };
    }
  }
  return { uci: toUci(found.best), reason: 'search', depth: found.depth, nodes: found.nodes };
}

/** Cho test: perft của bộ sinh nước nhanh, để so với perft của chess.ts. */
export function chessBotPerft(state: ChessState, depth: number): number {
  load(state);
  return perftFast(depth, 0);
}

function perftFast(depth: number, ply: number): number {
  const n = generate(ply, false);
  const base = ply * MAX_MOVES;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const m = moveBuf[base + i];
    if (!make(m, ply)) continue;
    total += depth <= 1 ? 1 : perftFast(depth - 1, ply + 1);
    unmake(m, ply);
  }
  return total;
}
