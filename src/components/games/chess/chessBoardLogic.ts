// Cờ vua: logic thuần của bàn và bảng bên (có test). Không React, chỉ gọi hàm đã xuất của chess.ts.

import {
  CHESS_PIECE_POINTS,
  legalMoves,
  parseSquare,
  pieceColor,
  squareName,
  type ChessColor,
  type ChessMove,
  type ChessPiece,
  type ChessPromotion,
  type ChessState,
  type ChessStatus,
} from '../../../engine/chess';

/** Màu bàn (cố định, không theo giao diện sáng/tối của máy). */
export const CHESS_COLORS = {
  light: '#EED9B0',
  dark: '#8E5F3A',
  /** Ký hiệu ô trên ô sáng / ô tối (≥ 4,5:1, có test). */
  labelOnLight: '#5B3416',
  labelOnDark: '#FFF8EC',
  wood: '#5E3B1E',
  lastMove: 'rgba(250, 204, 21, 0.45)',
  selected: 'rgba(56, 189, 248, 0.55)',
  check: 'rgba(220, 38, 38, 0.75)',
  target: 'rgba(15, 23, 42, 0.38)',
} as const;

/** Độ tương phản WCAG giữa hai màu #RRGGBB. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const [r, g, bl] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const KIND_VI: Record<string, string> = {
  p: 'tốt',
  n: 'mã',
  b: 'tượng',
  r: 'xe',
  q: 'hậu',
  k: 'vua',
};

export function pieceNameVi(p: ChessPiece): string {
  return `${KIND_VI[p.toLowerCase()]} ${pieceColor(p) === 'w' ? 'trắng' : 'đen'}`;
}

/** Nhãn đọc cho ô: "e4, tốt trắng" hoặc "e4, trống". */
export function squareLabel(sq: number, piece: ChessPiece | null): string {
  return `${squareName(sq)}, ${piece ? pieceNameVi(piece) : 'trống'}`;
}

/** Ô thật (0x88) ở hàng/cột hiển thị, theo hướng bàn (Trắng ở dưới hay Đen ở dưới). */
export function squareAt(row: number, col: number, bottom: ChessColor): number {
  const file = bottom === 'w' ? col : 7 - col;
  const rank = bottom === 'w' ? 7 - row : row;
  return rank * 16 + file;
}

/** Ô dưới điểm (x, y) tính từ góc trên trái bàn; ngoài bàn thì -1. */
export function squareFromPoint(x: number, y: number, cell: number, bottom: ChessColor): number {
  if (x < 0 || y < 0 || x >= cell * 8 || y >= cell * 8) return -1;
  return squareAt(Math.floor(y / cell), Math.floor(x / cell), bottom);
}

export function isLightSquare(sq: number): boolean {
  return ((sq >> 4) + (sq & 7)) % 2 === 1;
}

/** Các ô đích hợp lệ của quân ở `from` (không trùng, theo thứ tự sinh nước). */
export function targetsFrom(state: ChessState, from: number): number[] {
  const out: number[] = [];
  for (const m of legalMoves(state)) if (m.from === from && !out.includes(m.to)) out.push(m.to);
  return out;
}

/** Đi từ `from` tới `to` có phải chọn quân phong cấp không. */
export function needsPromotion(state: ChessState, from: number, to: number): boolean {
  return legalMoves(state).some((m) => m.from === from && m.to === to && m.promotion !== null);
}

/** Chuỗi UCI cho một nước bấm trên bàn (phong cấp thì thêm quân, mặc định Hậu). */
export function uciFor(from: number, to: number, promotion: ChessPromotion | null = null): string {
  return squareName(from) + squareName(to) + (promotion ?? '');
}

/** Nước hợp lệ ứng với bấm `from` → `to` (phong cấp mặc định Hậu), hoặc null. */
export function moveFor(
  state: ChessState,
  from: number,
  to: number,
  promotion: ChessPromotion = 'q',
): ChessMove | null {
  const promo = needsPromotion(state, from, to) ? promotion : null;
  return legalMoves(state).find((m) => m.from === from && m.to === to && m.promotion === promo) ?? null;
}

/** Ô (0x88) từ tên ô, sai thì -1. */
export function squareOf(name: string): number {
  return parseSquare(name);
}

/** Một dòng trong nhật ký nước đi của màn thử. */
export interface ChessLogEntry {
  uci: string;
  san: string;
  piece: ChessPiece;
  captured: ChessPiece | null;
  color: ChessColor;
}

export interface CapturedSummary {
  /** Quân Trắng đã bắt được (quân Đen), sắp từ lớn tới nhỏ. */
  byWhite: ChessPiece[];
  byBlack: ChessPiece[];
  /** Điểm quân đã bắt theo thang TutorCraft (Tốt 1, Tượng 2, Mã 3, Xe 4, Hậu 5). */
  whitePoints: number;
  blackPoints: number;
}

const ORDER = 'qrnbp';

export function capturedSummary(log: readonly ChessLogEntry[]): CapturedSummary {
  const byWhite: ChessPiece[] = [];
  const byBlack: ChessPiece[] = [];
  for (const e of log) {
    if (!e.captured) continue;
    (e.color === 'w' ? byWhite : byBlack).push(e.captured);
  }
  const sort = (a: ChessPiece, b: ChessPiece) =>
    ORDER.indexOf(a.toLowerCase()) - ORDER.indexOf(b.toLowerCase());
  byWhite.sort(sort);
  byBlack.sort(sort);
  const points = (list: ChessPiece[]) =>
    list.reduce((s, p) => s + CHESS_PIECE_POINTS[p.toLowerCase()], 0);
  return { byWhite, byBlack, whitePoints: points(byWhite), blackPoints: points(byBlack) };
}

/** Ghép nhật ký thành từng hàng "1. e4 e5". */
export function moveRows(log: readonly ChessLogEntry[]): Array<{ no: number; white?: ChessLogEntry; black?: ChessLogEntry }> {
  const rows: Array<{ no: number; white?: ChessLogEntry; black?: ChessLogEntry }> = [];
  for (const e of log) {
    if (e.color === 'w' || rows.length === 0) rows.push({ no: rows.length + 1 });
    const row = rows[rows.length - 1];
    if (e.color === 'w') row.white = e;
    else row.black = e;
  }
  return rows;
}

const SIDE_VI: Record<ChessColor, string> = { w: 'Trắng', b: 'Đen' };

const DRAW_VI: Record<string, string> = {
  stalemate: 'Hoà: hết nước đi.',
  threefold: 'Hoà: lặp lại thế cờ 3 lần.',
  fifty_moves: 'Hoà: luật 50 nước.',
  insufficient_material: 'Hoà: không đủ quân chiếu hết.',
};

/** Dòng trạng thái tiếng Việt cho một thế cờ. */
export function statusText(status: ChessStatus, turn: ChessColor): string {
  switch (status.kind) {
    case 'checkmate':
      return `Chiếu hết! ${SIDE_VI[status.winner]} thắng.`;
    case 'king_captured':
      return `Bắt Vua! ${SIDE_VI[status.winner]} thắng.`;
    case 'draw':
      return DRAW_VI[status.reason];
    case 'ongoing':
      return status.inCheck ? `Chiếu! ${SIDE_VI[turn]} phải cứu Vua.` : `Lượt ${SIDE_VI[turn]}.`;
  }
}
