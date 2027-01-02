// Cắm Cờ Đồng Làng: how big the field is on a screen (pure, tested). The whole match fits one phone
// screen without scrolling, down to an iPhone SE in a browser (about 360 × 560 px left):
//   HUD (one row, 44 px) · the 6×6 field · the question panel (4 trays in a 2×2 grid) .
// The cells shrink with the screen but never under 44 px (G15). On a short screen the panel keeps its
// size and the field takes what is left; when even 44 px cells do not fit, `fits` says so.

import { FIELD_SIZE } from '../../../engine/fieldclaim';

/** Smallest and largest cell (px): a finger needs 44 (G15); bigger than 76 only wastes room. */
export const CELL_MIN = 44;
export const CELL_MAX = 76;
/** The ditch between two paddies (px). */
export const CELL_GAP = 3;
/** Side margin of the screen (px). */
export const SIDE = 8;
/** The HUD row and the space under it (px). */
export const HUD_H = 44;
export const HUD_GAP = 6;
/**
 * The question panel (px): its padding (10 + 10), the line with the kind and the clock (22), the
 * clock bar (4), the word (32), the line under it (24), a gap (6), then 2 rows of 48 px trays with
 * their 8 px gap. CamCoDongLang's FieldTrays is drawn to exactly this height.
 */
export const PANEL_H = 10 + 22 + 4 + 32 + 24 + 6 + 2 * 48 + 8 + 10;
/** Space between the field and the panel, and under the panel (px). */
export const PANEL_GAP = 6;

export interface FieldLayout {
  /** One cell's side (px). */
  cell: number;
  gap: number;
  /** The field's side (px): 6 cells and 5 ditches. */
  board: number;
  /** Total height used (px): HUD, field, panel and their gaps. */
  height: number;
  /** Widest thing on screen, margins included (px). */
  width: number;
  /** Everything fits, with cells of 44 px or more. */
  fits: boolean;
}

export const boardSide = (cell: number, gap = CELL_GAP) => FIELD_SIZE * cell + (FIELD_SIZE - 1) * gap;

/** The field's size for a viewport of `w` × `h` px. */
export function fieldClaimLayout(w: number, h: number): FieldLayout {
  const vw = Math.max(0, Math.floor(w));
  const vh = Math.max(0, Math.floor(h));
  const byWidth = (vw - 2 * SIDE - (FIELD_SIZE - 1) * CELL_GAP) / FIELD_SIZE;
  const room = vh - HUD_H - HUD_GAP - PANEL_GAP - PANEL_H - PANEL_GAP;
  const byHeight = (room - (FIELD_SIZE - 1) * CELL_GAP) / FIELD_SIZE;
  const raw = Math.floor(Math.min(byWidth, byHeight, CELL_MAX));
  const cell = Math.max(CELL_MIN, raw);
  const board = boardSide(cell);
  const height = HUD_H + HUD_GAP + board + PANEL_GAP + PANEL_H + PANEL_GAP;
  const width = board + 2 * SIDE;
  return { cell, gap: CELL_GAP, board, height, width, fits: raw >= CELL_MIN && height <= vh && width <= vw };
}
