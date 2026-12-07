'use client';

import { TEAM_NAMES } from '../../engine';
import { legText, type TeamLegs } from '../games/kayak/raceView';

// The tutor's view of the two teams: one lane each, the boat at the team's mean right answers per
// member out of the match's questions. Drawn for this screen (flat SVG); the boat glides on a
// change unless the device asks for less motion.

const LOOK = { A: { hull: '#0284c7', sail: '#7dd3fc', text: 'text-sky-200' }, B: { hull: '#ea580c', sail: '#fdba74', text: 'text-orange-200' } } as const;

export default function TeamRiver({ legs, finish, big = false }: { legs: TeamLegs; finish: number; big?: boolean }) {
  const total = Math.max(1, finish);
  return (
    <div className="space-y-2" data-river-tutor>
      {(['A', 'B'] as const).map((t) => {
        const share = Math.max(0, Math.min(1, legs[t].legs / total));
        const said = `${TEAM_NAMES[t]}: trung bình ${legText(legs[t].legs)} câu đúng mỗi người, đích ${total} câu, ${legs[t].members} người`;
        return (
          <div key={t} data-team={t} data-legs={legText(legs[t].legs)} role="img" aria-label={said}>
            <div className={`flex justify-between text-sm font-bold ${LOOK[t].text} ${big ? 'md:text-xl' : ''}`}>
              <span>{TEAM_NAMES[t]} · {legs[t].members} người</span>
              <span className="tabular-nums">{legText(legs[t].legs)} / {total}</span>
            </div>
            <div className={`relative overflow-hidden rounded-md bg-[#0e7490] ${big ? 'h-20' : 'h-12'}`}>
              <svg aria-hidden className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 10">
                <path d="M0 3 q5 -1 10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0" stroke="#a5f3fc" strokeOpacity=".35" strokeWidth=".4" fill="none" vectorEffect="non-scaling-stroke" />
                <path d="M0 7 q5 -1 10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0" stroke="#a5f3fc" strokeOpacity=".25" strokeWidth=".4" fill="none" vectorEffect="non-scaling-stroke" />
              </svg>
              {/* Finish: a checkered post at the right edge. */}
              <svg aria-hidden className="absolute right-1 top-0 h-full" viewBox="0 0 10 40" preserveAspectRatio="xMidYMid meet">
                <rect x="4" y="2" width="1.6" height="36" fill="#f8fafc" />
                {[0, 1, 2, 3].map((r) => [0, 1].map((c) => <rect key={`${r}${c}`} x={5.6 + c * 2} y={3 + r * 2} width="2" height="2" fill={(r + c) % 2 ? '#0f172a' : '#f8fafc'} />))}
              </svg>
              <div className="absolute inset-y-0 left-0 transition-[left] duration-700 ease-out motion-reduce:transition-none" style={{ left: `calc(${share * 100}% * 0.88)` }}>
                <svg aria-hidden viewBox="0 0 64 32" className="h-full w-auto">
                  <path d="M6 20 h50 l-6 7 h-38 z" fill={LOOK[t].hull} />
                  <rect x="30" y="4" width="2" height="16" fill="#f8fafc" />
                  <path d="M32 5 l14 6 l-14 6 z" fill={LOOK[t].sail} />
                  <circle cx="22" cy="15" r="4" fill="#fde68a" />
                  <path d="M16 23 l18 -9" stroke="#78350f" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
