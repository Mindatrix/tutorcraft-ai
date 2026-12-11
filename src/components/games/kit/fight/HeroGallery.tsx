'use client';

import { useState } from 'react';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import { streakLook, type FxLevel } from '../../../../engine/gameKit';
import Fighter from './Fighter';
import { HEROES, HERO_POSES, type HeroId, type HeroPose } from './heroes/heroData';

// Game kit, the characters' five states side by side (the test page, 11/12/2026): pick a character,
// see it standing guard, striking, hit, cheering and down; "Ra đòn lại" replays the motions. A
// streak switch shows the gems and the ring (5 and 8 in a row).

const POSE_NAME: Record<HeroPose, string> = { idle: 'Chờ', attack: 'Ra đòn', hit: 'Trúng đòn', win: 'Thắng', fall: 'Ngã' };

export default function HeroGallery({ hero, onHero, onClose, fx }: { hero: HeroId; onHero: (id: HeroId) => void; onClose: () => void; fx: FxLevel }) {
  const [replay, setReplay] = useState(0);
  const [streak, setStreak] = useState(0);
  const info = HEROES.find((h) => h.id === hero) ?? HEROES[0];
  return (
    <div className="absolute inset-0 z-30 overflow-y-auto bg-slate-950/80" data-screen="gallery" role="dialog" aria-modal="true" aria-labelledby="kf-gallery-title">
      <div className="mx-auto max-w-3xl px-3 pb-6 pt-16 sm:pt-20">
        <div className="rounded-3xl bg-slate-900 p-4 text-white ring-1 ring-white/15 sm:p-6">
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} autoFocus className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-800 ring-1 ring-white/15 outline-none focus-visible:ring-2 focus-visible:ring-white" aria-label="Về sảnh" data-gallery-close>
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h2 id="kf-gallery-title" className="text-2xl font-black" style={{ fontFamily: 'var(--font-display)' }}>
              Các trạng thái
            </h2>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Nhân vật">
            {HEROES.map((h) => (
              <button
                key={h.id}
                type="button"
                role="radio"
                aria-checked={h.id === hero}
                onClick={() => onHero(h.id)}
                data-gallery-hero={h.id}
                className={`min-h-11 rounded-xl px-2 text-sm font-black outline-none ring-2 focus-visible:ring-white ${h.id === hero ? 'bg-amber-300 text-amber-950 ring-amber-200' : 'bg-slate-800 text-white ring-white/10'}`}
              >
                {h.name}
              </button>
            ))}
          </div>

          <p className="mt-3 text-sm text-slate-200">
            <span className="font-black text-white">{info.name}</span> · {info.weapon} · {info.move}. {info.blurb}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5" data-gallery-grid={hero}>
            {HERO_POSES.map((pose) => (
              <figure key={pose} className="rounded-2xl bg-[#9fd6f5] ring-1 ring-white/20" data-gallery-pose={pose}>
                <svg viewBox="-100 -172 200 200" className="h-40 w-full" aria-hidden>
                  <rect x={-100} y={-4} width={200} height={32} fill="#7cc653" />
                  <Fighter side="me" look={hero} x={pose === 'fall' ? -10 : pose === 'attack' ? -30 : -8} y={0} height={100} facing={1} pose={pose} poseKey={replay} streak={streakLook(streak)} lite={fx !== 'full'} />
                </svg>
                <figcaption className="rounded-b-2xl bg-slate-950 px-2 py-1 text-center text-sm font-bold text-white">{POSE_NAME[pose]}</figcaption>
              </figure>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setReplay((r) => r + 1)} className="flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-4 font-black text-amber-950 outline-none focus-visible:ring-4 focus-visible:ring-white" data-gallery-replay>
              <RotateCcw className="h-4 w-4" aria-hidden /> Ra đòn lại
            </button>
            {[0, 5, 8, 15].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={streak === n}
                onClick={() => setStreak(n)}
                data-gallery-streak={n}
                className={`min-h-11 rounded-xl px-3 text-sm font-bold outline-none ring-1 focus-visible:ring-2 focus-visible:ring-white ${streak === n ? 'bg-sky-300 text-sky-950 ring-sky-200' : 'bg-slate-800 text-white ring-white/15'}`}
              >
                {n ? `Chuỗi ${n}` : 'Không chuỗi'}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
