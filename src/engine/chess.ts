/**
 * Cờ vua (mã game `chess`): luật cờ thuần, tất định.
 *
 * - Không thư viện ngoài, không Math.random, không Date, không đồng hồ.
 * - Mọi hàm đi nước trả về THẾ MỚI, không sửa thế cũ.
 * - Bàn dùng mảng 0x88 (128 ô): ô = hàng * 16 + cột, hàng 0 là hàng "1".
 *
 * Luật riêng của TutorCraft (docs/co-vua-ke-hoach.md, Q14 đã duyệt, cách làm là
 * đề xuất, đã có test riêng ở tests/chess-rules.test.ts):
 * - Mất lượt là một nước trống (applyPass). Quyền bắt tốt qua đường hết hạn,
 *   bộ đếm 50 nước KHÔNG tăng.
 * - Lặp 3 lần (Đạt duyệt 20/12): chỉ đếm thế sau nước đi thật (kể cả thế ban
 *   đầu); thế sinh ra sau pass không được đếm và không làm tăng bộ đếm nào.
 * - Bắt Vua (điểm 2): chỉ khi bên đang bị chiếu mất lượt thì đối phương có thêm
 *   nước bắt Vua; đi nước đó là thắng. Ngoài ra không bao giờ có nước bắt Vua.
 * - Điểm quân khi hết giờ: Tốt 1, Tượng 2, Mã 3, Xe 4, Hậu 5, Vua 0.
 */

export type ChessColor = 'w' | 'b';
/** Chữ hoa là Trắng, chữ thường là Đen (như FEN). */
export type ChessPiece =
  | 'P' | 'N' | 'B' | 'R' | 'Q' | 'K'
  | 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type ChessPromotion = 'q' | 'r' | 'b' | 'n';
export type ChessMoveFlag =
  | 'normal'
  | 'double'
  | 'en_passant'
  | 'castle_king'
  | 'castle_queen'
  | 'king_capture';

export interface ChessMove {
  /** Ô đi (0x88). */
  from: number;
  /** Ô đến (0x88). */
  to: number;
  piece: ChessPiece;
  captured: ChessPiece | null;
  promotion: ChessPromotion | null;
  flag: ChessMoveFlag;
}

export interface ChessState {
  /** 128 ô 0x88; chỉ các ô (sq & 0x88) === 0 là ô thật. */
  readonly board: ReadonlyArray<ChessPiece | null>;
  readonly turn: ChessColor;
  /** Bit: 1 = K, 2 = Q, 4 = k, 8 = q. */
  readonly castling: number;
  /** Ô bắt tốt qua đường (như FEN), hoặc null. */
  readonly ep: number | null;
  /** Bộ đếm 50 nước (nửa nước thật không bắt, không đi tốt). Pass không cộng. */
  readonly halfmove: number;
  readonly fullmove: number;
  /** Điểm 2: bên vừa mất lượt đang bị chiếu, bên đi được bắt Vua. */
  readonly kingCapturable: boolean;
  /** Bên đã bắt Vua (điểm 2), hoặc null. */
  readonly kingCapturedBy: ChessColor | null;
  /** Thế này sinh ra sau một pass (không tính vào lặp 3 lần). */
  readonly passed: boolean;
  /**
   * Khoá các thế sau nước đi thật (và thế ban đầu) từ nước không thể quay lại
   * gần nhất. Pass không ghi vào đây.
   */
  readonly history: readonly string[];
}

export type ChessDrawReason =
  | 'stalemate'
  | 'threefold'
  | 'fifty_moves'
  | 'insufficient_material';

export type ChessStatus =
  | { kind: 'ongoing'; inCheck: boolean }
  | { kind: 'checkmate'; winner: ChessColor }
  | { kind: 'draw'; reason: ChessDrawReason }
  | { kind: 'king_captured'; winner: ChessColor };

export const CHESS_START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Thang điểm quân riêng của TutorCraft (đã duyệt): dùng khi hết giờ. */
export const CHESS_PIECE_POINTS: Readonly<Record<string, number>> = {
  p: 1,
  b: 2,
  n: 3,
  r: 4,
  q: 5,
  k: 0,
};

const CASTLE_K = 1;
const CASTLE_Q = 2;
const CASTLE_k = 4;
const CASTLE_q = 8;

const KNIGHT_STEPS = [33, 31, 18, 14, -33, -31, -18, -14];
const KING_STEPS = [1, -1, 16, -16, 17, 15, -17, -15];
const BISHOP_DIRS = [17, 15, -17, -15];
const ROOK_DIRS = [1, -1, 16, -16];
const PROMOTIONS: readonly ChessPromotion[] = ['q', 'r', 'b', 'n'];

const SQ = {
  a1: 0, e1: 4, h1: 7, c1: 2, d1: 3, f1: 5, g1: 6, b1: 1,
  a8: 112, e8: 116, h8: 119, c8: 114, d8: 115, f8: 117, g8: 118, b8: 113,
} as const;

// ---------------------------------------------------------------------------
// Ô và quân

export function squareName(sq: number): string {
  return 'abcdefgh'[sq & 7] + String((sq >> 4) + 1);
}

/** 'e4' → ô 0x88; sai thì trả -1. */
export function parseSquare(name: string): number {
  if (name.length !== 2) return -1;
  const file = name.charCodeAt(0) - 97;
  const rank = name.charCodeAt(1) - 49;
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return -1;
  return rank * 16 + file;
}

export function pieceColor(p: ChessPiece): ChessColor {
  return p === p.toUpperCase() ? 'w' : 'b';
}

function lower(p: ChessPiece): string {
  return p.toLowerCase();
}

function other(c: ChessColor): ChessColor {
  return c === 'w' ? 'b' : 'w';
}

function onBoard(sq: number): boolean {
  return (sq & 0x88) === 0;
}

// ---------------------------------------------------------------------------
// FEN

const FEN_PIECES = 'PNBRQKpnbrqk';

/** Đọc FEN 6 trường. Sai định dạng thì ném lỗi. */
export function fromFen(fen: string): ChessState {
  const parts = fen.trim().split(/\s+/);
  if (parts.length !== 6) throw new Error('FEN phải có 6 trường');
  const [placement, turn, castle, ep, half, full] = parts;
  const rows = placement.split('/');
  if (rows.length !== 8) throw new Error('FEN phải có 8 hàng');
  const board: (ChessPiece | null)[] = new Array(128).fill(null);
  let whiteKings = 0;
  let blackKings = 0;
  for (let r = 0; r < 8; r++) {
    const rank = 7 - r;
    let file = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        file += Number(ch);
      } else if (FEN_PIECES.includes(ch)) {
        if (file > 7) throw new Error('FEN: hàng quá 8 ô');
        board[rank * 16 + file] = ch as ChessPiece;
        if (ch === 'K') whiteKings++;
        if (ch === 'k') blackKings++;
        file++;
      } else {
        throw new Error('FEN: ký tự lạ');
      }
    }
    if (file !== 8) throw new Error('FEN: hàng phải đủ 8 ô');
  }
  if (whiteKings !== 1 || blackKings !== 1) throw new Error('FEN: mỗi bên đúng 1 Vua');
  if (turn !== 'w' && turn !== 'b') throw new Error('FEN: bên đi phải là w hoặc b');
  let castling = 0;
  if (castle !== '-') {
    if (!/^K?Q?k?q?$/.test(castle) || castle.length === 0) {
      throw new Error('FEN: quyền nhập thành sai');
    }
    if (castle.includes('K')) castling |= CASTLE_K;
    if (castle.includes('Q')) castling |= CASTLE_Q;
    if (castle.includes('k')) castling |= CASTLE_k;
    if (castle.includes('q')) castling |= CASTLE_q;
  }
  let epSq: number | null = null;
  if (ep !== '-') {
    epSq = parseSquare(ep);
    const rank = epSq >> 4;
    if (epSq < 0 || (rank !== 2 && rank !== 5)) throw new Error('FEN: ô bắt tốt qua đường sai');
  }
  const halfmove = Number(half);
  const fullmove = Number(full);
  if (!Number.isInteger(halfmove) || halfmove < 0) throw new Error('FEN: bộ đếm 50 nước sai');
  if (!Number.isInteger(fullmove) || fullmove < 1) throw new Error('FEN: số nước sai');
  const base: ChessState = {
    board,
    turn,
    castling,
    ep: epSq,
    halfmove,
    fullmove,
    kingCapturable: false,
    kingCapturedBy: null,
    passed: false,
    history: [],
  };
  return { ...base, history: [positionKey(base)] };
}

function placementOf(board: ReadonlyArray<ChessPiece | null>): string {
  const rows: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    let row = '';
    let empty = 0;
    for (let file = 0; file < 8; file++) {
      const p = board[rank * 16 + file];
      if (p) {
        if (empty) row += String(empty);
        empty = 0;
        row += p;
      } else {
        empty++;
      }
    }
    if (empty) row += String(empty);
    rows.push(row);
  }
  return rows.join('/');
}

function castlingText(c: number): string {
  const s =
    (c & CASTLE_K ? 'K' : '') +
    (c & CASTLE_Q ? 'Q' : '') +
    (c & CASTLE_k ? 'k' : '') +
    (c & CASTLE_q ? 'q' : '');
  return s || '-';
}

/** Ghi FEN 6 trường. */
export function toFen(state: ChessState): string {
  return [
    placementOf(state.board),
    state.turn,
    castlingText(state.castling),
    state.ep === null ? '-' : squareName(state.ep),
    String(state.halfmove),
    String(state.fullmove),
  ].join(' ');
}

export function initialState(): ChessState {
  return fromFen(CHESS_START_FEN);
}

/**
 * Khoá thế cờ để tính lặp 3 lần: vị trí quân + bên đi + quyền nhập thành +
 * ô bắt tốt qua đường (chỉ khi thật sự bắt được) + cờ bắt Vua (điểm 2).
 */
export function positionKey(state: ChessState): string {
  const ep = state.ep !== null && epCapturePossible(state) ? squareName(state.ep) : '-';
  return [
    placementOf(state.board),
    state.turn,
    castlingText(state.castling),
    ep,
    state.kingCapturable ? '!' : '',
  ].join(' ');
}

function epCapturePossible(state: ChessState): boolean {
  if (state.ep === null) return false;
  return legalMoves(state).some((m) => m.flag === 'en_passant');
}

// ---------------------------------------------------------------------------
// Tấn công

/** Ô `sq` có bị bên `by` tấn công không (theo hình học, không xét ghim). */
export function isSquareAttacked(
  board: ReadonlyArray<ChessPiece | null>,
  sq: number,
  by: ChessColor,
): boolean {
  // Tốt: Trắng tấn công lên trên, nên tốt Trắng nằm ở sq - 15 / sq - 17.
  if (by === 'w') {
    for (const d of [-15, -17]) {
      const s = sq + d;
      if (onBoard(s) && board[s] === 'P') return true;
    }
  } else {
    for (const d of [15, 17]) {
      const s = sq + d;
      if (onBoard(s) && board[s] === 'p') return true;
    }
  }
  const N = by === 'w' ? 'N' : 'n';
  for (const d of KNIGHT_STEPS) {
    const s = sq + d;
    if (onBoard(s) && board[s] === N) return true;
  }
  const K = by === 'w' ? 'K' : 'k';
  for (const d of KING_STEPS) {
    const s = sq + d;
    if (onBoard(s) && board[s] === K) return true;
  }
  const B = by === 'w' ? 'B' : 'b';
  const R = by === 'w' ? 'R' : 'r';
  const Q = by === 'w' ? 'Q' : 'q';
  for (const d of BISHOP_DIRS) {
    let s = sq + d;
    while (onBoard(s)) {
      const p = board[s];
      if (p) {
        if (p === B || p === Q) return true;
        break;
      }
      s += d;
    }
  }
  for (const d of ROOK_DIRS) {
    let s = sq + d;
    while (onBoard(s)) {
      const p = board[s];
      if (p) {
        if (p === R || p === Q) return true;
        break;
      }
      s += d;
    }
  }
  return false;
}

function kingSquare(board: ReadonlyArray<ChessPiece | null>, color: ChessColor): number {
  const K = color === 'w' ? 'K' : 'k';
  for (let sq = 0; sq < 128; sq++) {
    if (onBoard(sq) && board[sq] === K) return sq;
  }
  return -1;
}

/** Vua bên `color` có đang bị chiếu không. Vua đã bị bắt thì trả false. */
export function isInCheck(state: ChessState, color: ChessColor = state.turn): boolean {
  const k = kingSquare(state.board, color);
  if (k < 0) return false;
  return isSquareAttacked(state.board, k, other(color));
}

// ---------------------------------------------------------------------------
// Sinh nước

function pushPawnMove(
  out: ChessMove[],
  from: number,
  to: number,
  piece: ChessPiece,
  captured: ChessPiece | null,
  flag: ChessMoveFlag,
): void {
  const rank = to >> 4;
  if (rank === 7 || rank === 0) {
    for (const promotion of PROMOTIONS) {
      out.push({ from, to, piece, captured, promotion, flag });
    }
  } else {
    out.push({ from, to, piece, captured, promotion: null, flag });
  }
}

/**
 * Nước giả hợp lệ (chưa xét Vua mình bị chiếu). Nước ăn vào ô Vua đối phương
 * chỉ được sinh khi `state.kingCapturable` (điểm 2), cờ `king_capture`.
 */
function pseudoMoves(state: ChessState): ChessMove[] {
  const out: ChessMove[] = [];
  const { board, turn } = state;
  const enemyKing: ChessPiece = turn === 'w' ? 'k' : 'K';

  const add = (from: number, to: number, piece: ChessPiece, target: ChessPiece | null) => {
    if (target === enemyKing) {
      if (state.kingCapturable) {
        out.push({ from, to, piece, captured: target, promotion: null, flag: 'king_capture' });
      }
      return;
    }
    out.push({ from, to, piece, captured: target, promotion: null, flag: 'normal' });
  };

  for (let from = 0; from < 128; from++) {
    if (!onBoard(from)) {
      from += 7;
      continue;
    }
    const piece = board[from];
    if (!piece || pieceColor(piece) !== turn) continue;
    const kind = lower(piece);

    if (kind === 'p') {
      const dir = turn === 'w' ? 16 : -16;
      const startRank = turn === 'w' ? 1 : 6;
      const one = from + dir;
      if (onBoard(one) && !board[one]) {
        pushPawnMove(out, from, one, piece, null, 'normal');
        const two = one + dir;
        if (from >> 4 === startRank && !board[two]) {
          out.push({ from, to: two, piece, captured: null, promotion: null, flag: 'double' });
        }
      }
      for (const side of [dir + 1, dir - 1]) {
        const to = from + side;
        if (!onBoard(to)) continue;
        const target = board[to];
        if (target && pieceColor(target) !== turn) {
          if (target === enemyKing) {
            if (state.kingCapturable) {
              out.push({ from, to, piece, captured: target, promotion: null, flag: 'king_capture' });
            }
          } else {
            pushPawnMove(out, from, to, piece, target, 'normal');
          }
        } else if (!target && state.ep === to) {
          const victim = board[to - dir];
          if (victim && lower(victim) === 'p' && pieceColor(victim) !== turn) {
            out.push({ from, to, piece, captured: victim, promotion: null, flag: 'en_passant' });
          }
        }
      }
      continue;
    }

    if (kind === 'n' || kind === 'k') {
      for (const d of kind === 'n' ? KNIGHT_STEPS : KING_STEPS) {
        const to = from + d;
        if (!onBoard(to)) continue;
        const target = board[to];
        if (target && pieceColor(target) === turn) continue;
        add(from, to, piece, target);
      }
    } else {
      const dirs =
        kind === 'b' ? BISHOP_DIRS : kind === 'r' ? ROOK_DIRS : [...BISHOP_DIRS, ...ROOK_DIRS];
      for (const d of dirs) {
        let to = from + d;
        while (onBoard(to)) {
          const target = board[to];
          if (target) {
            if (pieceColor(target) !== turn) add(from, to, piece, target);
            break;
          }
          add(from, to, piece, null);
          to += d;
        }
      }
    }

    if (kind === 'k') addCastles(state, from, piece, out);
  }
  return out;
}

function addCastles(state: ChessState, from: number, piece: ChessPiece, out: ChessMove[]): void {
  const { board, turn, castling } = state;
  const home = turn === 'w' ? SQ.e1 : SQ.e8;
  if (from !== home) return;
  const enemy = other(turn);
  const rook: ChessPiece = turn === 'w' ? 'R' : 'r';
  const kRight = turn === 'w' ? CASTLE_K : CASTLE_k;
  const qRight = turn === 'w' ? CASTLE_Q : CASTLE_q;
  if (!(castling & (kRight | qRight))) return;
  // Đang bị chiếu thì không nhập thành.
  if (isSquareAttacked(board, home, enemy)) return;
  if (
    castling & kRight &&
    board[home + 3] === rook &&
    !board[home + 1] &&
    !board[home + 2] &&
    !isSquareAttacked(board, home + 1, enemy)
  ) {
    // Ô đến (home + 2) được kiểm khi lọc nước hợp lệ.
    out.push({ from, to: home + 2, piece, captured: null, promotion: null, flag: 'castle_king' });
  }
  if (
    castling & qRight &&
    board[home - 4] === rook &&
    !board[home - 1] &&
    !board[home - 2] &&
    !board[home - 3] &&
    !isSquareAttacked(board, home - 1, enemy)
  ) {
    out.push({ from, to: home - 2, piece, captured: null, promotion: null, flag: 'castle_queen' });
  }
}

function clearCastleAt(castling: number, sq: number): number {
  if (sq === SQ.a1) return castling & ~CASTLE_Q;
  if (sq === SQ.h1) return castling & ~CASTLE_K;
  if (sq === SQ.a8) return castling & ~CASTLE_q;
  if (sq === SQ.h8) return castling & ~CASTLE_k;
  if (sq === SQ.e1) return castling & ~(CASTLE_K | CASTLE_Q);
  if (sq === SQ.e8) return castling & ~(CASTLE_k | CASTLE_q);
  return castling;
}

/** Đi nước, không ghi lịch sử lặp (dùng cho kiểm hợp lệ và perft). */
function makeRaw(state: ChessState, m: ChessMove): ChessState {
  const board = state.board.slice();
  const turn = state.turn;
  board[m.from] = null;
  let placed: ChessPiece = m.piece;
  if (m.promotion) {
    placed = (turn === 'w' ? m.promotion.toUpperCase() : m.promotion) as ChessPiece;
  }
  board[m.to] = placed;
  if (m.flag === 'en_passant') {
    board[m.to + (turn === 'w' ? -16 : 16)] = null;
  } else if (m.flag === 'castle_king') {
    board[m.from + 1] = board[m.from + 3];
    board[m.from + 3] = null;
  } else if (m.flag === 'castle_queen') {
    board[m.from - 1] = board[m.from - 4];
    board[m.from - 4] = null;
  }
  const castling = clearCastleAt(clearCastleAt(state.castling, m.from), m.to);
  const ep = m.flag === 'double' ? (m.from + m.to) >> 1 : null;
  const resets = lower(m.piece) === 'p' || m.captured !== null;
  return {
    board,
    turn: other(turn),
    castling,
    ep,
    halfmove: resets ? 0 : state.halfmove + 1,
    fullmove: turn === 'b' ? state.fullmove + 1 : state.fullmove,
    kingCapturable: false,
    kingCapturedBy: m.flag === 'king_capture' ? turn : null,
    passed: false,
    history: state.history,
  };
}

/**
 * Nước hợp lệ của bên đi. Nước bắt Vua (điểm 2) có mặt khi `kingCapturable`.
 * Ván đã kết thúc vì bắt Vua thì không còn nước nào.
 */
export function legalMoves(state: ChessState): ChessMove[] {
  if (state.kingCapturedBy) return [];
  const out: ChessMove[] = [];
  const turn = state.turn;
  for (const m of pseudoMoves(state)) {
    if (m.flag === 'king_capture') {
      out.push(m);
      continue;
    }
    const next = makeRaw(state, m);
    const k = lower(m.piece) === 'k' ? m.to : kingSquare(next.board, turn);
    if (!isSquareAttacked(next.board, k, other(turn))) out.push(m);
  }
  return out;
}

/** Đi một nước hợp lệ, trả thế mới (không sửa thế cũ). Nước lạ thì ném lỗi. */
export function applyMove(state: ChessState, move: ChessMove): ChessState {
  const legal = legalMoves(state).find((m) => sameMove(m, move));
  if (!legal) throw new Error('Nước không hợp lệ');
  const next = makeRaw(state, legal);
  const irreversible = next.halfmove === 0;
  const base = irreversible ? { ...next, history: [] } : next;
  return { ...base, history: [...base.history, positionKey(base)] };
}

/**
 * Mất lượt (pass): nước trống. Lượt chuyển sang đối phương, quyền bắt tốt qua
 * đường hết hạn, bộ đếm 50 nước giữ nguyên. Nếu bên mất lượt đang bị chiếu thì
 * đối phương được bắt Vua (điểm 2). Ván đã kết thúc thì ném lỗi.
 */
export function applyPass(state: ChessState): ChessState {
  if (gameStatus(state).kind !== 'ongoing') throw new Error('Ván đã kết thúc');
  const inCheck = isInCheck(state, state.turn);
  // Thế sau pass không ghi vào lịch sử lặp (Đạt duyệt 20/12).
  return {
    ...state,
    turn: other(state.turn),
    ep: null,
    fullmove: state.turn === 'b' ? state.fullmove + 1 : state.fullmove,
    kingCapturable: inCheck,
    passed: true,
  };
}

function sameMove(a: ChessMove, b: ChessMove): boolean {
  return a.from === b.from && a.to === b.to && (a.promotion ?? null) === (b.promotion ?? null);
}

// ---------------------------------------------------------------------------
// Trạng thái ván

/** Không đủ quân chiếu hết: K-K, K+B-K, K+N-K, Tượng chỉ trên một màu ô. */
export function isInsufficientMaterial(state: ChessState): boolean {
  let knights = 0;
  const bishopColors = new Set<number>();
  let bishops = 0;
  for (let sq = 0; sq < 128; sq++) {
    if (!onBoard(sq)) continue;
    const p = state.board[sq];
    if (!p) continue;
    const kind = lower(p);
    if (kind === 'k') continue;
    if (kind === 'p' || kind === 'r' || kind === 'q') return false;
    if (kind === 'n') knights++;
    if (kind === 'b') {
      bishops++;
      bishopColors.add(((sq >> 4) + (sq & 7)) % 2);
    }
  }
  if (knights + bishops <= 1) return true;
  return knights === 0 && bishopColors.size === 1;
}

/**
 * Số lần thế hiện tại đã xuất hiện sau nước đi thật. Thế sinh ra sau pass
 * không được đếm: trả 0.
 */
export function repetitionCount(state: ChessState): number {
  if (state.passed) return 0;
  const key = state.history[state.history.length - 1] ?? positionKey(state);
  let n = 0;
  for (const k of state.history) if (k === key) n++;
  return n;
}

/**
 * Trạng thái ván. Thứ tự: bắt Vua → hết nước (chiếu hết / hết nước đi) →
 * thiếu quân → lặp 3 lần → 50 nước (chiếu hết ở nửa nước thứ 100 vẫn thắng).
 */
export function gameStatus(state: ChessState): ChessStatus {
  if (state.kingCapturedBy) return { kind: 'king_captured', winner: state.kingCapturedBy };
  const inCheck = isInCheck(state, state.turn);
  if (legalMoves(state).length === 0) {
    return inCheck
      ? { kind: 'checkmate', winner: other(state.turn) }
      : { kind: 'draw', reason: 'stalemate' };
  }
  if (isInsufficientMaterial(state)) return { kind: 'draw', reason: 'insufficient_material' };
  if (repetitionCount(state) >= 3) return { kind: 'draw', reason: 'threefold' };
  if (state.halfmove >= 100) return { kind: 'draw', reason: 'fifty_moves' };
  return { kind: 'ongoing', inCheck };
}

/** Điểm quân còn trên bàn (thang TutorCraft) để xử khi hết giờ. */
export function materialScore(state: ChessState): { w: number; b: number } {
  const score = { w: 0, b: 0 };
  for (let sq = 0; sq < 128; sq++) {
    if (!onBoard(sq)) continue;
    const p = state.board[sq];
    if (p) score[pieceColor(p)] += CHESS_PIECE_POINTS[lower(p)];
  }
  return score;
}

// ---------------------------------------------------------------------------
// UCI và SAN

export function moveToUci(m: ChessMove): string {
  return squareName(m.from) + squareName(m.to) + (m.promotion ?? '');
}

/** Đọc chuỗi UCI (e2e4, e7e8q) thành nước hợp lệ của thế này, sai thì null. */
export function moveFromUci(state: ChessState, uci: string): ChessMove | null {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  const from = parseSquare(uci.slice(0, 2));
  const to = parseSquare(uci.slice(2, 4));
  const promotion = (uci[4] as ChessPromotion | undefined) ?? null;
  return (
    legalMoves(state).find(
      (m) => m.from === from && m.to === to && m.promotion === promotion,
    ) ?? null
  );
}

/** Ký hiệu SAN tiếng Anh: Nf3, exd5, O-O, e8=Q+, Qxf7#, Nbd2, R1e2. */
export function moveToSan(state: ChessState, move: ChessMove): string {
  const legal = legalMoves(state);
  const m = legal.find((x) => sameMove(x, move));
  if (!m) throw new Error('Nước không hợp lệ');
  let san: string;
  if (m.flag === 'castle_king') {
    san = 'O-O';
  } else if (m.flag === 'castle_queen') {
    san = 'O-O-O';
  } else {
    const kind = lower(m.piece);
    const capture = m.captured !== null;
    if (kind === 'p') {
      san = capture ? 'abcdefgh'[m.from & 7] + 'x' : '';
      san += squareName(m.to);
      if (m.promotion) san += '=' + m.promotion.toUpperCase();
    } else {
      const rivals = legal.filter(
        (x) => x.to === m.to && x.from !== m.from && x.piece === m.piece,
      );
      let dis = '';
      if (rivals.length) {
        const sameFile = rivals.some((x) => (x.from & 7) === (m.from & 7));
        const sameRank = rivals.some((x) => x.from >> 4 === m.from >> 4);
        const name = squareName(m.from);
        if (!sameFile) dis = name[0];
        else if (!sameRank) dis = name[1];
        else dis = name;
      }
      san = kind.toUpperCase() + dis + (capture ? 'x' : '') + squareName(m.to);
    }
  }
  if (m.flag === 'king_capture') return san;
  const next = makeRaw(state, m);
  if (isInCheck(next, next.turn)) san += legalMoves(next).length === 0 ? '#' : '+';
  return san;
}

// ---------------------------------------------------------------------------
// Perft (kiểm sinh nước)

/** Đếm số nút lá ở độ sâu `depth` (không ghi lịch sử, nhanh). */
export function perft(state: ChessState, depth: number): number {
  if (depth <= 0) return 1;
  const moves = legalMoves(state);
  if (depth === 1) return moves.length;
  let total = 0;
  for (const m of moves) total += perft(makeRaw(state, m), depth - 1);
  return total;
}
