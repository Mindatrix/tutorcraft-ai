'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { GAME_MODES } from '../../../engine';
import type { ChessPiece } from '../../../engine/chess';
import { CHESS_TRY_PARAM, chessTryAsked } from '../../../config/gameFlags';
import { BEVEL_CLIP } from '../../modes/gfx';
import { ChessPieceSvg } from './ChessPieces';

// Cờ vua's card on the home page while its flag is off (PR 4c): shown only to someone who opened the
// page with ?thu-co-vua=1, the same switch as on a battle, and it opens a try game on the demo battle
// (10 minutes, bot level 2, kept by the server). Once the flag is on, the home page lists the game
// itself and this card shows nothing.

const noop = () => () => {};
const askedHere = () => chessTryAsked(new URLSearchParams(window.location.search).get(CHESS_TRY_PARAM));
const askedOnServer = () => false;

/** Where the card leads: the demo battle, played as Cờ vua for that session only. */
export const CHESS_TRY_HREF = `/student/demo?${CHESS_TRY_PARAM}=1`;

/** A corner of a board for the card's picture (original drawing, the pieces of ChessPieces.tsx). */
const ART: (ChessPiece | null)[][] = [
  ['r', null, 'b', 'q'],
  ['p', 'p', null, 'p'],
  [null, null, 'n', null],
  [null, 'P', null, null],
  ['P', null, 'P', 'Q'],
];

function CoVuaCardArt() {
  return (
    <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_30%_20%,#7c2d12,#1c1917_70%)]" aria-hidden>
      <div className="grid grid-cols-4 overflow-hidden rounded-lg ring-4 ring-amber-900/80">
        {ART.flatMap((row, r) =>
          row.map((p, c) => (
            <div key={`${r}-${c}`} className={`grid h-12 w-12 place-items-center ${(r + c) % 2 === 0 ? 'bg-amber-100' : 'bg-amber-700'}`}>
              {p ? <ChessPieceSvg piece={p} size={40} /> : null}
            </div>
          )),
        )}
      </div>
    </div>
  );
}

export default function CoVuaTryCard({ tone }: { tone: string }) {
  const asked = useSyncExternalStore(noop, askedHere, askedOnServer);
  if (!asked) return null;
  const m = GAME_MODES.chess;
  return (
    <article className="group lg:col-span-2" data-chess-try-card>
      <div style={{ filter: 'drop-shadow(6px 6px 0 #000)' }}>
        <div className="p-[3px]" style={{ clipPath: BEVEL_CLIP, background: tone }}>
          <div className="relative aspect-[4/3] overflow-hidden bg-slate-900" style={{ clipPath: BEVEL_CLIP }}>
            <CoVuaCardArt />
            <span className="absolute left-5 top-3 bg-black/65 px-2 py-0.5 text-sm font-extrabold uppercase tracking-widest">Đang thử</span>
          </div>
        </div>
      </div>
      <div className="mt-4 flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-[3px] text-xl" style={{ borderColor: tone }} aria-hidden>{m.icon}</span>
        <div className="min-w-0">
          <h3 className="text-xl font-extrabold leading-tight">{m.nameVi}</h3>
          <p className="text-sm font-bold uppercase tracking-wider" style={{ color: tone }}>{m.genre}</p>
          <p className="mt-1 text-base text-slate-300">{m.blurb}</p>
          <Link href={CHESS_TRY_HREF} className="mt-3 inline-flex min-h-11 items-center rounded-2xl bg-lime-200 px-4 text-base font-black text-slate-950 outline-none focus-visible:ring-4 focus-visible:ring-white" data-chess-try-link>
            Chơi thử một ván (10 phút)
          </Link>
        </div>
      </div>
    </article>
  );
}
