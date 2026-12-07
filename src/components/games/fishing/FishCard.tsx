'use client';

import type { GameTerms } from '../../../config/gameTerms';
import { formatKg, type FishCatch, type FishRank } from '../fishCatalog';
import { FishArt } from './FishArt';

// Câu Cá Trại Hè, step 4 (03/12/2026): the card of the fish just landed. Name, rank (by size, that
// is by the answer's speed) and weight: display only, never sent anywhere, never scored.

const RANK_STYLE: Record<FishRank, { ring: string; chip: string; glow: string }> = {
  Thường: { ring: 'ring-slate-400', chip: 'bg-slate-600 text-slate-50', glow: '#94a3b8' },
  Hiếm: { ring: 'ring-sky-400', chip: 'bg-sky-600 text-white', glow: '#38bdf8' },
  Quý: { ring: 'ring-amber-300', chip: 'bg-amber-400 text-amber-950', glow: '#fbbf24' },
};

export default function FishCard({ fish, terms }: { fish: FishCatch; terms: NonNullable<GameTerms['steps']> }) {
  const st = RANK_STYLE[fish.rank];
  return (
    <div className={`fc-in mx-auto w-full max-w-sm overflow-hidden rounded-3xl bg-slate-900 ring-4 ${st.ring} shadow-2xl`}>
      <style>{`.fc-in{animation:fc-in .45s cubic-bezier(.2,.8,.3,1.2) both}@keyframes fc-in{from{opacity:0;transform:scale(.85) translateY(12px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.fc-in{animation:none}}`}</style>
      <div className="relative flex h-44 items-center justify-center bg-gradient-to-b from-sky-800 to-cyan-950 sm:h-52">
        <svg viewBox="-110 -70 220 140" className="h-full w-full" aria-hidden>
          <circle r="62" fill={st.glow} opacity=".18" />
          <circle r="44" fill={st.glow} opacity=".14" />
          <g transform="rotate(-8)">
            <FishArt species={fish.species} len={fish.rank === 'Quý' ? 70 : fish.rank === 'Hiếm' ? 58 : 46} />
          </g>
        </svg>
        <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-black ${st.chip}`}>{fish.rank}</span>
      </div>
      <div className="space-y-1 p-5 text-center">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400">{terms.cardTitle}</div>
        <h2 className="text-2xl font-black">{fish.species.name}</h2>
        <div className="text-3xl font-black tabular-nums text-amber-300">{formatKg(fish.weightKg)}</div>
        <p className="pt-1 text-xs text-slate-400">{terms.cardNote}</p>
      </div>
    </div>
  );
}
