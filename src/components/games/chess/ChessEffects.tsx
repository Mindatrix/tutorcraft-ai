'use client';

// Cờ vua: hiệu ứng tiết chế (PR 3b). Vệt mực khi bắt quân, chữ CHIẾU HẾT to chậm KO_SLOW_MS, Vua ngã,
// màn kết thúc. Máy chọn giảm chuyển động (prefers-reduced-motion) thì mọi chuyển động tắt
// (CSS @media bên dưới và usePrefersReducedMotion), chữ báo và màn kết thúc vẫn hiện.

import { useSyncExternalStore } from 'react';
import { KO_SLOW_MS } from '../../../engine/gameKit';
import { endText, type ChessEnd } from './chessPlay';

export const CHESS_CSS = `
.cv-sway{animation:cv-sway 3.2s ease-in-out infinite alternate}
@keyframes cv-sway{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}
.cv-ink{animation:cv-ink .7s ease-out forwards}
@keyframes cv-ink{0%{transform:scale(.3);opacity:.95}60%{transform:scale(1.1);opacity:.8}100%{transform:scale(1.25);opacity:0}}
.cv-ko{animation:cv-ko var(--ko-ms) cubic-bezier(.2,.8,.2,1) both}
@keyframes cv-ko{from{transform:scale(2.4);opacity:0}to{transform:scale(1);opacity:1}}
.cv-fall{transform-origin:50% 90%;animation:cv-fall var(--ko-ms) ease-in both}
@keyframes cv-fall{to{transform:rotate(-80deg) translateY(4px)}}
.cv-think{animation:cv-think 1s ease-in-out infinite}
@keyframes cv-think{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){
  .cv-root *,.cv-root{animation:none!important;transition:none!important}
}
`;

function subscribeMotion(cb: () => void) {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

/** Máy chọn giảm chuyển động không (đổi ngay khi người dùng đổi cài đặt). */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  );
}

/** Vệt mực loang trên ô vừa bị bắt quân (vẽ trong ô, `size` là cạnh ô). */
export function InkSplash({ size }: { size: number }) {
  return (
    <svg aria-hidden viewBox="0 0 40 40" width={size} height={size} className="cv-ink pointer-events-none absolute inset-0 z-10">
      <path
        d="M20 6 C24 10 31 7 31 13 C31 17 36 19 33 23 C30 27 34 32 28 33 C24 34 22 38 18 34 C14 31 8 34 8 28 C8 24 3 21 7 17 C10 14 7 8 13 9 C16 9 17 4 20 6 Z"
        fill="#111827"
        opacity={0.72}
      />
      <circle cx={34} cy={8} r={2.2} fill="#111827" opacity={0.6} />
      <circle cx={6} cy={34} r={1.8} fill="#111827" opacity={0.6} />
    </svg>
  );
}

/** Chữ CHIẾU HẾT / BẮT VUA to, hiện chậm trong KO_SLOW_MS. */
export function KnockoutBanner({ end }: { end: ChessEnd }) {
  const { title } = endText(end);
  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center" role="status" aria-live="assertive" data-chess-ko>
      <p
        className="cv-ko rounded-2xl bg-slate-950/80 px-4 py-2 text-center text-4xl font-black tracking-wide text-amber-300 ring-2 ring-amber-300"
        style={{ ['--ko-ms' as string]: `${KO_SLOW_MS}ms` }}
      >
        {title}
      </p>
    </div>
  );
}

/** Màn kết thúc: tiêu đề, lý do, điểm và hai nút (cao ≥ 44 px). */
export function EndCard({
  end,
  playerWon,
  detailExtra,
  onAgain,
  onExit,
}: {
  end: ChessEnd;
  playerWon: boolean | null;
  detailExtra: string;
  onAgain: () => void;
  onExit: () => void;
}) {
  const { title, detail } = endText(end);
  const headline = playerWon === null ? 'Ván hoà' : playerWon ? 'Bạn thắng!' : 'Bạn thua';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3" role="dialog" aria-modal="true" aria-label="Kết thúc ván" data-chess-end>
      <div className="w-full max-w-sm rounded-3xl bg-slate-900 p-4 text-center text-white ring-2 ring-amber-300">
        <p className="text-sm font-bold text-amber-200">{title}</p>
        <p className="mt-1 text-3xl font-black">{headline}</p>
        <p className="mt-2 text-base text-slate-100">{detail}</p>
        <p className="mt-1 text-sm text-slate-300">{detailExtra}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            autoFocus
            onClick={onAgain}
            className="min-h-11 rounded-2xl bg-lime-200 px-3 text-base font-black text-slate-950 outline-none focus-visible:ring-4 focus-visible:ring-white"
            data-chess-again
          >
            Ván mới
          </button>
          <button
            type="button"
            onClick={onExit}
            className="min-h-11 rounded-2xl bg-slate-700 px-3 text-base font-bold text-white outline-none focus-visible:ring-4 focus-visible:ring-white"
          >
            Thoát
          </button>
        </div>
      </div>
    </div>
  );
}
