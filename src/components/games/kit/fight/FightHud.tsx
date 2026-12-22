'use client';

import { Music, Music2, Volume2, VolumeX, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { streakTier } from '../../../../engine/gameKit';

// Game kit, the fight's HUD (10/12/2026), kept small so the scene shows: the two bars on the two
// sides (the student's on the left, filling from the left; the opponent's on the right, mirrored)
// with the names over them, the question's clock in the middle, and the small buttons in the top
// right corner (music, sound, leave: 44 px each). The streak badge sits on the left, mid-height.

export function HpBar({ name, hp, max, side, tone }: { name: string; hp: number; max: number; side: 'me' | 'foe'; tone: string }) {
  const share = Math.max(0, Math.min(1, hp / Math.max(1, max)));
  const low = share <= 0.25;
  return (
    <div className={`min-w-0 flex-1 ${side === 'foe' ? 'text-right' : ''}`} data-hp={side} data-hp-value={hp}>
      <div className={`flex ${side === 'foe' ? 'justify-end' : ''}`}>
        <span className="max-w-full truncate rounded-md bg-slate-950/80 px-1.5 py-px text-xs font-black tracking-wide text-white sm:text-sm">{name}</span>
      </div>
      <div
        className="mt-1 h-3.5 overflow-hidden rounded-full bg-slate-950/70 ring-1 ring-white/25 sm:h-4"
        role="meter"
        aria-label={`Thanh của ${name}`}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={hp}
      >
        <div
          className={`h-full rounded-full transition-transform duration-300 ease-out motion-reduce:transition-none ${low ? 'bg-rose-500' : tone}`}
          style={{ transform: `scaleX(${share})`, transformOrigin: side === 'me' ? '0 50%' : '100% 50%' }}
        />
      </div>
    </div>
  );
}

/** The question's seconds, in the middle (red for the last two). */
export function FightClock({ seconds, done }: { seconds: number; done?: boolean }) {
  const hot = !done && seconds <= 2;
  return (
    <div
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-950/80 text-2xl font-black tabular-nums ring-2 sm:h-14 sm:w-14 sm:text-3xl ${hot ? 'text-rose-300 ring-rose-400' : 'text-amber-200 ring-amber-300/70'}`}
      role="timer"
      aria-label={done ? 'Đã trả lời' : `Còn ${seconds} giây`}
      style={{ fontFamily: 'var(--font-display)' }}
      data-clock={seconds}
    >
      {done ? '–' : seconds}
    </div>
  );
}

function CornerButton({ label, onClick, children, pressed }: { label: string; onClick: () => void; children: ReactNode; pressed?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950/55 text-white ring-1 ring-white/20 outline-none hover:bg-slate-950/80 focus-visible:ring-2 focus-visible:ring-white"
    >
      {children}
    </button>
  );
}

/** The small buttons in the top right corner. */
export function CornerButtons({ music, sfx, onMusic, onSfx, onLeave }: { music: boolean; sfx: boolean; onMusic: () => void; onSfx: () => void; onLeave?: () => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <CornerButton label={music ? 'Tắt nhạc' : 'Bật nhạc'} onClick={onMusic} pressed={music}>
        {music ? <Music className="h-4 w-4" /> : <Music2 className="h-4 w-4 opacity-50" />}
      </CornerButton>
      <CornerButton label={sfx ? 'Tắt tiếng' : 'Bật tiếng'} onClick={onSfx} pressed={sfx}>
        {sfx ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 opacity-60" />}
      </CornerButton>
      {onLeave && (
        <CornerButton label="Thoát trận" onClick={onLeave}>
          <X className="h-4 w-4" />
        </CornerButton>
      )}
    </div>
  );
}

export interface FightHudProps {
  me: { name: string; hp: number };
  foe: { name: string; hp: number };
  maxHp: number;
  seconds: number;
  clockDone?: boolean;
  corner: ReactNode;
}

export default function FightHud(p: FightHudProps) {
  return (
    <div className="relative z-10 px-3 pt-2 sm:px-6 sm:pt-4" data-fight-hud>
      <div className="flex justify-end">{p.corner}</div>
      <div className="mx-auto mt-1.5 flex max-w-3xl items-center gap-2.5 sm:gap-4">
        <HpBar name={p.me.name} hp={p.me.hp} max={p.maxHp} side="me" tone="bg-emerald-400" />
        <FightClock seconds={p.seconds} done={p.clockDone} />
        <HpBar name={p.foe.name} hp={p.foe.hp} max={p.maxHp} side="foe" tone="bg-sky-400" />
      </div>
    </div>
  );
}

// Light colours only: the dark figure stays ≥ 4.5:1 on every stop of the gradient.
const TIER_TONE = ['', 'from-amber-300 to-orange-400', 'from-fuchsia-300 to-violet-300', 'from-cyan-200 to-sky-400', 'from-yellow-200 to-amber-300'];

/** "Chuỗi n" on the left, from the first mark (3); pops when a mark is reached. */
export function StreakBadge({ streak, markKey }: { streak: number; markKey?: number }) {
  const tier = streakTier(streak);
  if (!tier) return null;
  return (
    <div className="pointer-events-none absolute left-2 top-[38%] z-10 sm:left-5" aria-live="polite" data-streak={streak}>
      <div key={markKey} className={`kf-pop flex flex-col items-center rounded-2xl bg-gradient-to-b ${TIER_TONE[tier]} px-2.5 py-1.5 text-slate-950 shadow-lg ring-2 ring-white/70`}>
        <span className="text-[10px] font-black uppercase leading-none tracking-wider">Chuỗi</span>
        <span className="text-2xl font-black leading-none tabular-nums" style={{ fontFamily: 'var(--font-display)' }}>
          {streak}
        </span>
      </div>
    </div>
  );
}
