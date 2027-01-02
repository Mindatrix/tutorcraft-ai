'use client';

// Cờ vua: bảng bên bàn (PR 3a). Quân đã bắt kèm điểm (Tốt 1, Tượng 2, Mã 3, Xe 4, Hậu 5), danh sách
// nước đi SAN có hình quân nhỏ trước ký hiệu (gập lại được, gập sẵn ở màn hẹp), các nút Xin hoà,
// Xin thua, Lật bàn (cao ≥ 44 px; ≥ 48 px khi chơi một mình từ Bài: data-solo trên gốc ván cờ, 01/01/2027). Màu chữ ghi rõ, không phụ thuộc giao diện sáng/tối của máy.

import { useState } from 'react';
import type { ChessPiece } from '../../../engine/chess';
import { ChessPieceSvg } from './ChessPieces';
import { capturedSummary, moveRows, type ChessLogEntry } from './chessBoardLogic';

export interface ChessSidePanelProps {
  log: readonly ChessLogEntry[];
  /** Màn hẹp: danh sách nước gập sẵn. */
  narrow: boolean;
  /** Ván đã xong thì tắt Xin hoà / Xin thua. */
  finished: boolean;
  onOfferDraw: () => void;
  onResign: () => void;
  onFlip: () => void;
}

function CapturedRow({ label, pieces, points, lead }: { label: string; pieces: ChessPiece[]; points: number; lead: number }) {
  return (
    <div className="flex min-h-8 items-center gap-2">
      <span className="w-16 shrink-0 text-sm font-bold text-slate-200">{label}</span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center" aria-label={`${label} đã bắt ${pieces.length} quân, ${points} điểm`}>
        {pieces.map((p, i) => (
          <ChessPieceSvg key={`${p}-${i}`} piece={p} size={20} />
        ))}
      </span>
      <span className="shrink-0 text-sm font-black text-amber-200">
        {points} điểm{lead > 0 ? ` (+${lead})` : ''}
      </span>
    </div>
  );
}

function SanCell({ entry }: { entry?: ChessLogEntry }) {
  if (!entry) return <span />;
  return (
    <span className="flex items-center gap-1 font-mono text-sm text-white">
      <ChessPieceSvg piece={entry.piece} size={18} />
      {entry.san}
    </span>
  );
}

export default function ChessSidePanel({ log, narrow, finished, onOfferDraw, onResign, onFlip }: ChessSidePanelProps) {
  const [open, setOpen] = useState(!narrow);
  const cap = capturedSummary(log);
  const rows = moveRows(log);

  return (
    <section className="w-full space-y-3 rounded-2xl bg-slate-900 p-3 text-white ring-1 ring-white/10" aria-label="Bảng ván cờ">
      <div className="space-y-1">
        <CapturedRow label="Trắng" pieces={cap.byWhite} points={cap.whitePoints} lead={cap.whitePoints - cap.blackPoints} />
        <CapturedRow label="Đen" pieces={cap.byBlack} points={cap.blackPoints} lead={cap.blackPoints - cap.whitePoints} />
      </div>

      <div>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex min-h-11 group-data-[solo]/cv:min-h-12 w-full items-center justify-between rounded-xl bg-slate-800 px-3 text-base font-bold text-white outline-none focus-visible:ring-4 focus-visible:ring-sky-300"
          data-chess-moves-toggle
        >
          <span>Nước đi ({log.length})</span>
          <span aria-hidden>{open ? '▲' : '▼'}</span>
        </button>
        {open ? (
          <ol className="mt-2 max-h-48 overflow-y-auto rounded-xl bg-slate-950/60 p-2" data-chess-moves>
            {rows.length === 0 ? <li className="text-sm text-slate-300">Chưa có nước nào.</li> : null}
            {rows.map((r) => (
              <li key={r.no} className="grid grid-cols-[2rem_1fr_1fr] items-center gap-1 py-0.5">
                <span className="text-sm text-slate-300">{r.no}.</span>
                <SanCell entry={r.white} />
                <SanCell entry={r.black} />
              </li>
            ))}
          </ol>
        ) : null}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onOfferDraw}
          disabled={finished}
          className="min-h-11 group-data-[solo]/cv:min-h-12 rounded-xl bg-sky-200 px-2 text-sm font-black text-slate-950 outline-none focus-visible:ring-4 focus-visible:ring-white disabled:opacity-50"
          data-chess-draw
        >
          Xin hoà
        </button>
        <button
          type="button"
          onClick={onResign}
          disabled={finished}
          className="min-h-11 group-data-[solo]/cv:min-h-12 rounded-xl bg-rose-200 px-2 text-sm font-black text-slate-950 outline-none focus-visible:ring-4 focus-visible:ring-white disabled:opacity-50"
          data-chess-resign
        >
          Xin thua
        </button>
        <button
          type="button"
          onClick={onFlip}
          className="min-h-11 group-data-[solo]/cv:min-h-12 rounded-xl bg-amber-200 px-2 text-sm font-black text-slate-950 outline-none focus-visible:ring-4 focus-visible:ring-white"
          data-chess-flip
        >
          Lật bàn
        </button>
      </div>
    </section>
  );
}
