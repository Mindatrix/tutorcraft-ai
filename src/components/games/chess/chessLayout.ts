// Cờ vua: bàn to bao nhiêu trên một màn (hàm thuần, có test). G15: ô cờ không bao giờ dưới 44 px
// ở màn rộng từ 360 px. Ở 360 px: bàn 8 × 44 = 352 px, viền gỗ 4 px mỗi bên, không lề màn.
// Viền gỗ đầy đủ (12 px) chỉ từ 375 px khi còn chỗ; thiếu chỗ thì viền co lại, ô vẫn ≥ 44 px.

/** Ô nhỏ nhất (ngón tay, G15) và lớn nhất (to hơn chỉ phí chỗ). */
export const CHESS_CELL_MIN = 44;
export const CHESS_CELL_MAX = 64;
/** Viền gỗ đầy đủ và viền mỏng ở màn hẹp (px mỗi bên). */
export const CHESS_BORDER_FULL = 12;
export const CHESS_BORDER_THIN = 4;

export interface ChessBoardLayout {
  /** Cạnh một ô (px). */
  cell: number;
  /** Viền gỗ mỗi bên (px), 0 là bỏ viền. */
  borderPx: number;
  /** Cạnh bàn 8 ô, không kể viền (px). */
  boardPx: number;
  /** Lề màn mỗi bên (px). */
  marginPx: number;
  /** Tổng chiều ngang đã dùng: bàn + viền + lề (px). */
  outerPx: number;
  /** Vừa màn với ô ≥ 44 px. */
  fits: boolean;
}

export function boardLayout(viewportWidth: number): ChessBoardLayout {
  const vw = Math.max(0, Math.floor(Number.isFinite(viewportWidth) ? viewportWidth : 360));
  const marginPx = vw >= 400 ? 8 : vw >= 375 ? 4 : 0;
  const avail = vw - 2 * marginPx;
  const wanted = vw >= 375 ? CHESS_BORDER_FULL : CHESS_BORDER_THIN;
  const cell = Math.min(
    CHESS_CELL_MAX,
    Math.max(CHESS_CELL_MIN, Math.floor((avail - 2 * wanted) / 8)),
  );
  const boardPx = cell * 8;
  const borderPx = Math.min(wanted, Math.max(0, Math.floor((avail - boardPx) / 2)));
  const outerPx = boardPx + 2 * borderPx + 2 * marginPx;
  return { cell, borderPx, boardPx, marginPx, outerPx, fits: outerPx <= vw };
}
