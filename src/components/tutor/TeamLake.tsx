'use client';

import { BIG_FISH_EVERY, TEAM_NAMES, bigFishText, meanText, type LakeTeams, type TeamId } from '../../engine';
import { FISH_SPECIES } from '../games/fishCatalog';
import { FishArt } from '../games/fishing/FishArt';
import { useSvgId } from '../games/stageKit';

// Câu cá cả lớp (owner, 07/12/2026, class round 2), for the tutor's screen and the projector: one lake
// for the two teams. Đội Xanh fishes from the left dock, Đội Cam from the right; each team's Cá khủng
// rises from the deep as the team gets closer to landing it (engine classFishing.ts). Under the lake:
// each team's basket (fish = right answers), its mean per member and its Cá khủng. Team totals only,
// never a student's name. Flat SVG; the fish only bob when the device allows motion.

const LOOK: Record<TeamId, { flag: string; text: string; border: string; bar: string }> = {
  A: { flag: '#38bdf8', text: 'text-sky-200', border: 'border-sky-400', bar: 'bg-sky-400' },
  B: { flag: '#fb923c', text: 'text-orange-200', border: 'border-orange-400', bar: 'bg-orange-400' },
};

const CSS = `
.tl-bob{animation:tl-bob 3.2s ease-in-out infinite}
@keyframes tl-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@media (prefers-reduced-motion:reduce){.tl-bob{animation:none}}
`;

const BIG = FISH_SPECIES[4];

export default function TeamLake({ lake, big = false }: { lake: LakeTeams; big?: boolean }) {
  const id = useSvgId('tl');
  const said = (['A', 'B'] as const)
    .map((t) => `${TEAM_NAMES[t]}: ${lake[t].fish} cá trong giỏ, Cá khủng ${bigFishText(lake[t].bigFish.caught)}, con tiếp theo được ${Math.round(lake[t].bigFish.progress * 100)}%`)
    .join('; ');
  return (
    <div data-team-lake className={big ? 'space-y-4' : 'space-y-2'}>
      <style>{CSS}</style>
      {/* The whole lake always shows (both docks): its width follows its height cap on the projector. */}
      <div className={`relative overflow-hidden rounded-lg ${big ? 'mx-auto max-w-[87vh]' : ''}`}>
        <svg role="img" aria-label={`Hồ chung hai đội. ${said}`} viewBox="0 0 320 110" preserveAspectRatio="xMidYMid meet" className="block aspect-[320/110] w-full">
          <defs>
            <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#7dd3fc" />
              <stop offset="1" stopColor="#e0f2fe" />
            </linearGradient>
            <linearGradient id={`${id}-water`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0891b2" />
              <stop offset="1" stopColor="#083344" />
            </linearGradient>
          </defs>
          <rect width="320" height="36" fill={`url(#${id}-sky)`} />
          {/* Far shore: hills and pines */}
          <path d="M0 36 Q40 22 80 32 T160 30 T240 31 T320 34 V40 H0 Z" fill="#166534" />
          {[30, 58, 96, 140, 188, 226, 270, 300].map((x, i) => (
            <path key={x} d={`M${x} ${33 - (i % 3)} l5 -12 l5 12 z`} fill="#14532d" />
          ))}
          <rect y="36" width="320" height="74" fill={`url(#${id}-water)`} />
          {[48, 62, 78, 94].map((y, i) => (
            <path key={y} d={`M${i % 2 ? 6 : 0} ${y} q10 -2 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0`} stroke="#a5f3fc" strokeOpacity=".22" strokeWidth=".6" fill="none" />
          ))}
          {/* The buoy line between the two teams' halves */}
          <line x1="160" y1="40" x2="160" y2="110" stroke="#fde68a" strokeOpacity=".5" strokeWidth=".8" strokeDasharray="2 3" />
          {[46, 60, 74, 88, 102].map((y) => (
            <circle key={y} cx="160" cy={y} r="1.4" fill="#f43f5e" />
          ))}
          {(['A', 'B'] as const).map((t) => {
            const right = t === 'B';
            const f = lake[t].bigFish;
            // Cá khủng rises from the deep (y 100) towards the surface (y 62) as the team gets closer.
            const fy = 100 - 38 * f.progress;
            const fx = right ? 222 : 98;
            const dockX = right ? 252 : 0;
            const tipX = right ? 246 : 74;
            return (
              <g key={t}>
                {/* The dock, its posts and the team's flag */}
                <rect x={dockX} y="44" width="68" height="5" fill="#a16207" />
                {[8, 30, 52].map((dx) => (
                  <rect key={dx} x={dockX + dx} y="49" width="3" height="12" fill="#713f12" />
                ))}
                <rect x={right ? 306 : 12} y="20" width="1.6" height="24" fill="#f8fafc" />
                <path d={right ? 'M306 21 l-12 4 l12 4 z' : 'M13.6 21 l12 4 l-12 4 z'} fill={LOOK[t].flag} />
                {/* The rod and the line down to the team's Cá khủng */}
                <path d={right ? `M262 44 L${tipX} 32` : `M58 44 L${tipX} 32`} stroke="#78350f" strokeWidth="1.4" strokeLinecap="round" />
                <path d={`M${tipX} 32 Q${(tipX + fx) / 2} ${fy - 30} ${fx + (right ? -8 : 8)} ${fy}`} stroke="#f8fafc" strokeOpacity=".8" strokeWidth=".5" fill="none" />
                {/* The basket on the dock */}
                <path d={right ? 'M270 44 l2 -8 h14 l2 8 z' : 'M30 44 l2 -8 h14 l2 8 z'} fill="#b45309" stroke="#78350f" strokeWidth=".6" />
                <g transform={`translate(${fx} ${fy}) scale(${right ? -1 : 1} 1)`} opacity={0.45 + 0.55 * f.progress}>
                  <g className="tl-bob">
                    <FishArt species={BIG} len={big ? 20 : 18} />
                  </g>
                </g>
              </g>
            );
          })}
        </svg>
        {/* Each team's name and basket over its dock */}
        {(['A', 'B'] as const).map((t) => (
          <div key={t} aria-hidden className={`absolute top-1.5 ${t === 'A' ? 'left-2' : 'right-2 text-right'} rounded-md bg-slate-950/75 px-2 py-1 leading-tight ${big ? 'md:px-3 md:py-2' : ''}`}>
            <p className={`font-black ${LOOK[t].text} ${big ? 'text-base md:text-2xl' : 'text-xs'}`}>{TEAM_NAMES[t]}</p>
            <p className={`font-black tabular-nums text-white ${big ? 'text-xl md:text-4xl' : 'text-sm'}`}>🧺 {lake[t].fish} cá</p>
          </div>
        ))}
      </div>
      <div className={`grid grid-cols-2 ${big ? 'gap-4' : 'gap-2'}`}>
        {(['A', 'B'] as const).map((t) => {
          const team = lake[t];
          const pct = Math.round(team.bigFish.progress * 100);
          return (
            <div key={t} data-lake-team={t} data-fish={team.fish} data-big-fish={team.bigFish.caught} className={`min-w-0 border-t-4 bg-white/5 ${LOOK[t].border} ${big ? 'p-4 space-y-2' : 'p-2 space-y-1'}`}>
              <p className={`font-bold ${LOOK[t].text} ${big ? 'text-xl md:text-2xl' : 'text-sm'}`}>
                {team.name} · {team.members} bạn
              </p>
              <p className={`text-slate-200 ${big ? 'text-lg md:text-xl' : 'text-xs'}`}>
                Trung bình <b className="text-white">{meanText(team.mean)}</b> cá mỗi bạn
              </p>
              <p className={`font-bold text-amber-300 ${big ? 'text-lg md:text-2xl' : 'text-xs'}`}>Cá khủng: {bigFishText(team.bigFish.caught)}</p>
              <div>
                <div className={`flex justify-between gap-2 text-slate-300 ${big ? 'text-base md:text-lg' : 'text-[11px]'}`}>
                  <span className="truncate">Con tiếp theo</span>
                  <span className="shrink-0 tabular-nums">{pct}%</span>
                </div>
                <div className={`mt-1 overflow-hidden rounded-full bg-slate-800 ${big ? 'h-4' : 'h-2'}`}>
                  <div className={`h-full rounded-full transition-[width] duration-700 motion-reduce:transition-none ${LOOK[t].bar}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <p className={`text-center text-slate-400 ${big ? 'text-base' : 'text-[11px]'}`}>
        Mỗi câu đúng là một con cá vào giỏ đội. Trung bình mỗi bạn đúng thêm {BIG_FISH_EVERY} câu thì đội câu được một Cá khủng.
      </p>
    </div>
  );
}
