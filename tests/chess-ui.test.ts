import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fromFen, initialState, legalMoves, moveFromUci, squareName } from '../src/engine/chess';
import { boardLayout, CHESS_CELL_MIN } from '../src/components/games/chess/chessLayout';
import { CHESS_PIECE_CODES, ChessPieceSvg } from '../src/components/games/chess/ChessPieces';
import {
  CHESS_COLORS,
  capturedSummary,
  contrastRatio,
  moveFor,
  moveRows,
  needsPromotion,
  squareAt,
  squareFromPoint,
  squareLabel,
  squareOf,
  statusText,
  targetsFrom,
  uciFor,
  type ChessLogEntry,
} from '../src/components/games/chess/chessBoardLogic';

const DIR = 'src/components/games/chess';
const FILES = readdirSync(DIR).filter((f) => /\.(ts|tsx)$/.test(f));
/** Phần mở của các thẻ `<name ...>` (bỏ qua `=>` trong thuộc tính). */
const tagsOf = (src: string, name: string) =>
  src.split(`<${name}`).slice(1).map((b) => b.slice(0, b.search(/[^=]>/) + 1));

describe('chess UI: boardLayout (G15)', () => {
  it('360/375/414/768: ô ≥ 44, không tràn màn; 360 → bàn 352, viền ≤ 4', () => {
    for (const w of [360, 375, 414, 768]) {
      const l = boardLayout(w);
      assert.ok(l.cell >= CHESS_CELL_MIN, `${w}: ô ${l.cell}`);
      assert.equal(l.boardPx, l.cell * 8);
      assert.ok(l.outerPx <= w, `${w}: dùng ${l.outerPx}px`);
      assert.ok(l.fits);
    }
    const s = boardLayout(360);
    assert.equal(s.boardPx, 352);
    assert.ok(s.borderPx <= 4);
    assert.equal(s.marginPx, 0);
    // Viền đầy đủ chỉ khi còn chỗ: 414 có, 375 thì co lại.
    assert.equal(boardLayout(414).borderPx, 12);
    assert.ok(boardLayout(375).borderPx < 12);
    assert.ok(boardLayout(768).cell <= 64);
  });
});

describe('chess UI: đọc mã nguồn (G15)', () => {
  it('có đủ file của PR 3a', () => {
    for (const f of ['ChessPieces.tsx', 'chessLayout.ts', 'ChessBoard.tsx', 'ChessSidePanel.tsx', 'ChessBoardDemo.tsx']) {
      assert.ok(FILES.includes(f), f);
    }
  });

  it('không bg-background / text-background / text-foreground, không import _canh-viet-nam', () => {
    for (const f of FILES) {
      const src = readFileSync(join(DIR, f), 'utf8');
      assert.ok(!/\b(bg-background|text-background|text-foreground)\b/.test(src), f);
      assert.ok(!/_canh-viet-nam/.test(src), f);
    }
  });

  it('mọi nút cao ≥ 44 px (min-h-11, hoặc ô bàn cạnh `cell` ≥ 44); ô nhập (nếu có) 16 px', () => {
    for (const f of FILES) {
      const src = readFileSync(join(DIR, f), 'utf8');
      const buttons = tagsOf(src, 'button');
      for (const tag of buttons) {
        assert.ok(/min-h-1[1-9]|data-square/.test(tag), `${f}: nút thiếu min-h-11: ${tag.slice(0, 80)}`);
        if (tag.includes('data-square')) assert.ok(/height: cell/.test(tag), `${f}: ô bàn phải cao bằng cell`);
      }
      for (const tag of tagsOf(src, 'input')) {
        assert.ok(/text-base|text-\[16px\]/.test(tag), `${f}: ô nhập phải 16 px`);
      }
    }
  });

  it('mỗi ô bàn là button có aria-label; phong cấp có đủ 4 lựa chọn, Hậu chọn sẵn', () => {
    const board = readFileSync(join(DIR, 'ChessBoard.tsx'), 'utf8');
    assert.ok(/data-square=\{sq\}\s+aria-label=\{squareLabel\(sq, piece\)\}/.test(board));
    assert.ok(/autoFocus=\{i === 0\}/.test(board));
    assert.ok(/code: 'q'[\s\S]*code: 'r'[\s\S]*code: 'b'[\s\S]*code: 'n'/.test(board));
    assert.ok(/onPointerDown/.test(board) && /onPointerUp/.test(board) && /touchAction: drag/.test(board));
  });

  it('màn thử: máy đi sau độ trễ cố định, không Math.random cho đồng hồ', () => {
    const demo = readFileSync(join(DIR, 'ChessBoardDemo.tsx'), 'utf8');
    assert.ok(/export const BOT_DELAY_MS = \d+;/.test(demo));
    const ms = Number(/BOT_DELAY_MS = (\d+)/.exec(demo)![1]);
    assert.ok(ms >= 300 && ms <= 600);
    for (const f of FILES) assert.ok(!/Math\.random/.test(readFileSync(join(DIR, f), 'utf8')), f);
  });

  it('KitDemo chỉ có nút thử data-try-chess cao ≥ 44 px và import động', () => {
    const kit = readFileSync('src/components/games/kit/fight/KitDemo.tsx', 'utf8');
    assert.ok(/dynamic\(\(\) => import\('\.\.\/\.\.\/chess\/ChessBoardDemo'\), \{ ssr: false \}\)/.test(kit));
    const tag = kit.slice(kit.lastIndexOf('<button', kit.indexOf('data-try-chess')), kit.indexOf('data-try-chess'));
    assert.ok(/min-h-11/.test(tag));
  });
});

describe('chess UI: quân cờ SVG', () => {
  it('đủ 12 quân, mỗi quân là một SVG 45×45 khác nhau', () => {
    assert.equal(CHESS_PIECE_CODES.length, 12);
    assert.equal(new Set(CHESS_PIECE_CODES).size, 12);
    const marks = CHESS_PIECE_CODES.map((p) => renderToStaticMarkup(createElement(ChessPieceSvg, { piece: p })));
    for (const m of marks) {
      assert.ok(m.startsWith('<svg'));
      assert.ok(m.includes('viewBox="0 0 45 45"'));
      assert.ok(m.includes('stroke-width="1.5"'), 'viền tối 1,5');
    }
    assert.equal(new Set(marks).size, 12);
    // 6 hình khác nhau (so đường vẽ, bỏ màu): trắng và đen cùng hình.
    const shape = (m: string) => [...m.matchAll(/ d="([^"]+)"/g)].map((x) => x[1]).join('|');
    const white = CHESS_PIECE_CODES.slice(0, 6).map((p, i) => shape(marks[i]) + p);
    assert.equal(new Set(CHESS_PIECE_CODES.slice(0, 6).map((_, i) => shape(marks[i]))).size, 6, white.join());
    for (let i = 0; i < 6; i++) assert.equal(shape(marks[i]), shape(marks[i + 6]));
  });

  it('có nhãn đọc khi cần, ẩn khi trang trí', () => {
    assert.ok(renderToStaticMarkup(createElement(ChessPieceSvg, { piece: 'N', title: 'mã trắng' })).includes('aria-label="mã trắng"'));
    assert.ok(renderToStaticMarkup(createElement(ChessPieceSvg, { piece: 'n' })).includes('aria-hidden="true"'));
  });
});

describe('chess UI: logic thuần của bàn', () => {
  it('ký hiệu ô a–h, 1–8 đọc được ≥ 4,5:1 trên ô sáng và ô tối', () => {
    assert.ok(contrastRatio(CHESS_COLORS.labelOnLight, CHESS_COLORS.light) >= 4.5);
    assert.ok(contrastRatio(CHESS_COLORS.labelOnDark, CHESS_COLORS.dark) >= 4.5);
  });

  it('chọn quân → các ô đích đúng với legalMoves', () => {
    const s = initialState();
    assert.deepEqual(targetsFrom(s, squareOf('e2')).map(squareName), ['e3', 'e4']);
    assert.deepEqual(targetsFrom(s, squareOf('g1')).map(squareName).sort(), ['f3', 'h3']);
    assert.deepEqual(targetsFrom(s, squareOf('e7')), [], 'không phải lượt Đen');
    for (const m of legalMoves(s)) assert.ok(targetsFrom(s, m.from).includes(m.to));
  });

  it('phong cấp tạo đúng UCI, Hậu mặc định', () => {
    const s = fromFen('8/P7/8/8/8/8/8/k6K w - - 0 1');
    const a7 = squareOf('a7');
    const a8 = squareOf('a8');
    assert.equal(needsPromotion(s, a7, a8), true);
    assert.equal(needsPromotion(initialState(), squareOf('e2'), squareOf('e4')), false);
    assert.equal(uciFor(a7, a8, 'n'), 'a7a8n');
    assert.equal(uciFor(squareOf('e2'), squareOf('e4')), 'e2e4');
    assert.equal(moveFor(s, a7, a8)?.promotion, 'q');
    assert.equal(moveFor(s, a7, a8, 'r')?.promotion, 'r');
    for (const p of ['q', 'r', 'b', 'n'] as const) assert.ok(moveFromUci(s, uciFor(a7, a8, p)));
  });

  it('hướng bàn, ô dưới ngón tay, nhãn đọc', () => {
    assert.equal(squareName(squareAt(7, 0, 'w')), 'a1');
    assert.equal(squareName(squareAt(0, 7, 'w')), 'h8');
    assert.equal(squareName(squareAt(7, 0, 'b')), 'h8');
    assert.equal(squareName(squareFromPoint(10, 44 * 8 - 1, 44, 'w')), 'a1');
    assert.equal(squareFromPoint(-1, 5, 44, 'w'), -1);
    assert.equal(squareLabel(squareOf('e1'), 'K'), 'e1, vua trắng');
    assert.equal(squareLabel(squareOf('e4'), null), 'e4, trống');
  });

  it('quân đã bắt và điểm, hàng nước đi, dòng trạng thái', () => {
    const log: ChessLogEntry[] = [
      { uci: 'e2e4', san: 'e4', piece: 'P', captured: null, color: 'w' },
      { uci: 'd7d5', san: 'd5', piece: 'p', captured: null, color: 'b' },
      { uci: 'e4d5', san: 'exd5', piece: 'P', captured: 'p', color: 'w' },
      { uci: 'd8d5', san: 'Qxd5', piece: 'q', captured: 'P', color: 'b' },
      { uci: 'b1c3', san: 'Nc3', piece: 'N', captured: null, color: 'w' },
    ];
    const cap = capturedSummary([...log, { uci: 'c3d5', san: 'Nxd5', piece: 'N', captured: 'q', color: 'w' }]);
    assert.deepEqual(cap.byWhite, ['q', 'p']);
    assert.equal(cap.whitePoints, 6);
    assert.equal(cap.blackPoints, 1);
    const rows = moveRows(log);
    assert.equal(rows.length, 3);
    assert.equal(rows[1].black?.san, 'Qxd5');
    assert.equal(rows[2].black, undefined);
    assert.equal(statusText({ kind: 'checkmate', winner: 'b' }, 'w'), 'Chiếu hết! Đen thắng.');
    assert.equal(statusText({ kind: 'draw', reason: 'stalemate' }, 'b'), 'Hoà: hết nước đi.');
    assert.equal(statusText({ kind: 'ongoing', inCheck: true }, 'w'), 'Chiếu! Trắng phải cứu Vua.');
  });
});
