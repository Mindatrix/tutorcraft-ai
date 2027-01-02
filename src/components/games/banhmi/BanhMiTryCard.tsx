'use client';

import { useSyncExternalStore } from 'react';
import { GAME_MODES } from '../../../engine';
import { BANH_MI_TRY_PARAM, banhMiTryAsked } from '../../../config/gameFlags';
import { BEVEL_CLIP } from '../../modes/gfx';
import BanhMiCardArt from './BanhMiCardArt';

// Quán Bánh Mì Từ Vựng's card on the home page while its flag is off (PR 3b, 18/12/2026): shown
// only to someone who opened the page with ?thu-banh-mi=1, the same switch as on a battle. Once the
// flag is on, the home page lists the game itself (Landing WORLDS_ON) and this card shows nothing.

const noop = () => () => {};
const askedHere = () => banhMiTryAsked(new URLSearchParams(window.location.search).get(BANH_MI_TRY_PARAM));
const askedOnServer = () => false;

export default function BanhMiTryCard({ tone }: { tone: string }) {
  const asked = useSyncExternalStore(noop, askedHere, askedOnServer);
  if (!asked) return null;
  const m = GAME_MODES.banh_mi_shop;
  return (
    <article className="group lg:col-span-2" data-banh-mi-try-card>
      <div style={{ filter: 'drop-shadow(6px 6px 0 #000)' }}>
        <div className="p-[3px]" style={{ clipPath: BEVEL_CLIP, background: tone }}>
          <div className="relative aspect-[4/3] overflow-hidden bg-slate-900" style={{ clipPath: BEVEL_CLIP }}>
            <BanhMiCardArt />
            <span className="absolute left-5 top-3 bg-black/65 px-2 py-0.5 text-sm font-extrabold uppercase tracking-widest">Đang thử</span>
          </div>
        </div>
      </div>
      <div className="mt-4 flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-[3px] text-xl" style={{ borderColor: tone }} aria-hidden>{m.icon}</span>
        <div>
          <h3 className="text-xl font-extrabold leading-tight">{m.name}</h3>
          <p className="text-sm font-bold uppercase tracking-wider" style={{ color: tone }}>{m.genre}</p>
          <p className="mt-1 text-base text-slate-300">{m.blurb}</p>
        </div>
      </div>
    </article>
  );
}
