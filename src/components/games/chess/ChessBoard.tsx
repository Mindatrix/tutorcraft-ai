'use client';

// Cờ vua: bàn 8×8 (PR 3a). Chọn quân bằng bấm, hoặc kéo thả bằng pointer events (chạy trên cảm ứng).
// Mỗi ô là một button có aria-label ("e4, tốt trắng"). Tô ô đi được, nước vừa đi, Vua bị chiếu.
// Cuộn trang (PR 3b): bàn KHÔNG chặn cuộn. Chỉ ô có quân của người chơi đang được đi (nơi bắt đầu
// kéo) và cả bàn trong lúc đang kéo mới đặt touch-action: none; chạm chỗ khác vẫn cuộn trang được.
// Phong cấp: bảng 4 quân, Hậu chọn sẵn. Tôn trọng prefers-reduced-motion (chỉ đổi màu, không trượt).
// Màu bàn cố định (CHESS_COLORS), không dùng màu theo giao diện sáng/tối.

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  isInCheck,
  pieceColor,
  type ChessColor,
  type ChessPiece,
  type ChessPromotion,
  type ChessState,
} from '../../../engine/chess';
import { KO_SLOW_MS } from '../../../engine/gameKit';
import { InkSplash } from './ChessEffects';
import { ChessPieceSvg } from './ChessPieces';
import {
  CHESS_COLORS,
  isLightSquare,
  needsPromotion,
  squareAt,
  squareFromPoint,
  squareLabel,
  targetsFrom,
  uciFor,
} from './chessBoardLogic';

const PROMOTIONS: Array<{ code: ChessPromotion; name: string }> = [
  { code: 'q', name: 'Hậu' },
  { code: 'r', name: 'Xe' },
  { code: 'b', name: 'Tượng' },
  { code: 'n', name: 'Mã' },
];

/** Kéo quá ngần này (px) mới tính là kéo; ít hơn là bấm. */
const DRAG_START_PX = 6;

export interface ChessBoardProps {
  state: ChessState;
  /** Màu ở phía dưới bàn. */
  bottom: ChessColor;
  /** Cạnh một ô (px, ≥ 44). */
  cell: number;
  /** Viền gỗ mỗi bên (px). */
  borderPx: number;
  /** Bên người chơi được đi quân. */
  player: ChessColor;
  /** Cho đi quân không (đến lượt người chơi và ván chưa xong). */
  interactive: boolean;
  /** Nước vừa đi (ô 0x88), để tô. */
  lastMove: { from: number; to: number } | null;
  onMove: (uci: string) => void;
  /** Vệt mực trên ô vừa bị bắt quân (key đổi theo mỗi lần bắt). Bỏ khi giảm chuyển động. */
  ink?: { sq: number; key: number } | null;
  /** Bàn mờ nhẹ (đang trả lời câu hỏi). */
  dimmed?: boolean;
  /** Ô Vua ngã khi chiếu hết / bị bắt (hiệu ứng KO). */
  fallenKing?: number;
  /** Khung chọn quân phong cấp đang mở: nước "từ-đến" chưa có chữ quân (null = đóng). PR 4c: hết giờ thì gửi nó, máy chủ lấy Hậu. */
  onPromotionPending?: (uci: string | null) => void;
}

interface Drag {
  from: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
}

export default function ChessBoard({ state, bottom, cell, borderPx, player, interactive, lastMove, onMove, ink = null, dimmed = false, fallenKing = -1, onPromotionPending }: ChessBoardProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [promotion, setPromotion] = useState<{ from: number; to: number } | null>(null);
  const suppressClick = useRef(false);
  const promotionPending = useRef(onPromotionPending);
  useEffect(() => {
    promotionPending.current = onPromotionPending;
  });
  useEffect(() => {
    promotionPending.current?.(promotion ? uciFor(promotion.from, promotion.to) : null);
  }, [promotion]);

  const boardPx = cell * 8;
  const canMove = interactive && state.turn === player;
  const targets = canMove && selected !== null ? targetsFrom(state, selected) : [];
  const checkedKing = (() => {
    if (!isInCheck(state, state.turn)) return -1;
    const king = state.turn === 'w' ? 'K' : 'k';
    return state.board.findIndex((p) => p === king);
  })();

  const ownPiece = (sq: number) => {
    const p = state.board[sq];
    return !!p && pieceColor(p) === player;
  };

  const tryMove = (from: number, to: number) => {
    if (!targetsFrom(state, from).includes(to)) return false;
    if (needsPromotion(state, from, to)) {
      setPromotion({ from, to });
      return true;
    }
    setSelected(null);
    onMove(uciFor(from, to));
    return true;
  };

  const onSquareClick = (sq: number) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (!canMove || promotion) return;
    if (selected !== null && selected !== sq && tryMove(selected, sq)) return;
    if (ownPiece(sq)) setSelected(selected === sq ? null : sq);
    else setSelected(null);
  };

  const pointFor = (e: ReactPointerEvent) => {
    const rect = boardRef.current?.getBoundingClientRect();
    return rect ? { x: e.clientX - rect.left, y: e.clientY - rect.top } : { x: -1, y: -1 };
  };

  const onPointerDown = (sq: number, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!canMove || promotion || !ownPiece(sq)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const { x, y } = pointFor(e);
    boardRef.current?.setPointerCapture(e.pointerId);
    setDrag({ from: sq, startX: x, startY: y, x, y, active: false });
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const { x, y } = pointFor(e);
    const active = drag.active || Math.hypot(x - drag.startX, y - drag.startY) > DRAG_START_PX;
    if (active && !drag.active) setSelected(drag.from);
    setDrag({ ...drag, x, y, active });
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!drag) return;
    if (boardRef.current?.hasPointerCapture(e.pointerId)) boardRef.current.releasePointerCapture(e.pointerId);
    if (drag.active) {
      // Kéo xong: không để cú bấm theo sau chọn lại quân.
      suppressClick.current = true;
      if (!cancelled) {
        const to = squareFromPoint(drag.x, drag.y, cell, bottom);
        if (to >= 0 && to !== drag.from && !tryMove(drag.from, to)) setSelected(null);
      }
    }
    setDrag(null);
  };

  const pickPromotion = (code: ChessPromotion) => {
    if (!promotion) return;
    const { from, to } = promotion;
    setPromotion(null);
    setSelected(null);
    onMove(uciFor(from, to, code));
  };

  const labelSize = Math.max(10, Math.round(cell * 0.24));
  const squares = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const sq = squareAt(row, col, bottom);
      const piece = state.board[sq];
      const light = isLightSquare(sq);
      const isTarget = targets.includes(sq);
      const isLast = lastMove !== null && (lastMove.from === sq || lastMove.to === sq);
      const dragging = drag?.active && drag.from === sq;
      const labelColor = light ? CHESS_COLORS.labelOnLight : CHESS_COLORS.labelOnDark;
      squares.push(
        <button
          key={sq}
          type="button"
          data-square={sq}
          aria-label={squareLabel(sq, piece)}
          aria-pressed={selected === sq}
          onClick={() => onSquareClick(sq)}
          onPointerDown={(e) => onPointerDown(sq, e)}
          className="relative flex items-center justify-center p-0 outline-none focus-visible:z-10 focus-visible:ring-4 focus-visible:ring-sky-300 focus-visible:ring-inset"
          style={{
            width: cell,
            height: cell,
            background: light ? CHESS_COLORS.light : CHESS_COLORS.dark,
            touchAction: drag || (canMove && ownPiece(sq)) ? 'none' : 'manipulation',
          }}
        >
          {isLast ? <span aria-hidden className="absolute inset-0" style={{ background: CHESS_COLORS.lastMove }} /> : null}
          {selected === sq ? <span aria-hidden className="absolute inset-0" style={{ background: CHESS_COLORS.selected }} /> : null}
          {checkedKing === sq ? (
            <span aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(circle, ${CHESS_COLORS.check} 0%, rgba(220,38,38,0.35) 55%, transparent 75%)` }} />
          ) : null}
          {col === 0 ? (
            <span aria-hidden className="pointer-events-none absolute left-0.5 top-0 font-black leading-none" style={{ color: labelColor, fontSize: labelSize }}>
              {(sq >> 4) + 1}
            </span>
          ) : null}
          {row === 7 ? (
            <span aria-hidden className="pointer-events-none absolute bottom-0 right-0.5 font-black leading-none" style={{ color: labelColor, fontSize: labelSize }}>
              {'abcdefgh'[sq & 7]}
            </span>
          ) : null}
          {piece ? (
            <span aria-hidden className={`pointer-events-none relative ${fallenKing === sq ? 'cv-fall' : ''}`} style={{ opacity: dragging ? 0.35 : 1, ['--ko-ms' as string]: `${KO_SLOW_MS}ms` }}>
              <ChessPieceSvg piece={piece} size={Math.round(cell * 0.92)} />
            </span>
          ) : null}
          {ink && ink.sq === sq ? <InkSplash key={ink.key} size={cell} /> : null}
          {isTarget ? (
            piece ? (
              <span aria-hidden className="pointer-events-none absolute inset-0.5 rounded-full border-4" style={{ borderColor: CHESS_COLORS.target }} />
            ) : (
              <span aria-hidden className="pointer-events-none absolute rounded-full" style={{ width: cell * 0.3, height: cell * 0.3, background: CHESS_COLORS.target }} />
            )
          ) : null}
        </button>,
      );
    }
  }

  const dragPiece = drag?.active ? state.board[drag.from] : null;

  return (
    <div
      className="relative mx-auto select-none"
      style={{ width: boardPx + 2 * borderPx, padding: borderPx, background: borderPx ? CHESS_COLORS.wood : 'transparent', borderRadius: borderPx ? 6 : 0 }}
    >
      <div
        ref={boardRef}
        role="group"
        aria-label="Bàn cờ vua"
        className="relative grid transition-opacity duration-200"
        style={{
          width: boardPx,
          height: boardPx,
          gridTemplateColumns: `repeat(8, ${cell}px)`,
          touchAction: drag ? 'none' : 'auto',
          opacity: dimmed ? 0.55 : 1,
        }}
        data-dragging={drag ? 'true' : undefined}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endDrag(e, false)}
        onPointerCancel={(e) => endDrag(e, true)}
      >
        {squares}
        {dragPiece && drag ? (
          <span
            aria-hidden
            className="pointer-events-none absolute z-20"
            style={{ left: drag.x - cell * 0.55, top: drag.y - cell * 0.75, filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.45))' }}
          >
            <ChessPieceSvg piece={dragPiece} size={Math.round(cell * 1.1)} />
          </span>
        ) : null}
        {promotion ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/70 p-2" role="dialog" aria-modal="true" aria-label="Chọn quân phong cấp">
            <div className="w-full max-w-xs rounded-2xl bg-slate-900 p-3 text-white ring-2 ring-amber-300">
              <p className="mb-2 text-center text-base font-black">Phong cấp thành quân nào?</p>
              <div className="grid grid-cols-4 gap-2">
                {PROMOTIONS.map((opt, i) => (
                  <button
                    key={opt.code}
                    type="button"
                    autoFocus={i === 0}
                    onClick={() => pickPromotion(opt.code)}
                    aria-label={opt.name}
                    data-promotion={opt.code}
                    className={`flex min-h-11 min-w-11 flex-col items-center justify-center rounded-xl bg-amber-50 p-1 text-xs font-bold text-slate-950 outline-none focus-visible:ring-4 focus-visible:ring-sky-300 ${i === 0 ? 'ring-4 ring-amber-400' : ''}`}
                  >
                    <ChessPieceSvg piece={(player === 'w' ? opt.code.toUpperCase() : opt.code) as ChessPiece} size={40} />
                    {opt.name}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setPromotion(null);
                  setSelected(null);
                }}
                className="mt-2 min-h-11 w-full rounded-xl bg-slate-700 px-3 text-base font-bold text-white outline-none focus-visible:ring-4 focus-visible:ring-sky-300"
              >
                Huỷ
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
