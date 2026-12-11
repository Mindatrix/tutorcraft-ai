'use client';

import { Snowflake } from 'lucide-react';

// Game kit: the clock and the bars on top of the question step. Each game picks its bars (Câu cá: the
// line's strength and Cá khủng's; a race: the student's and the bot's legs). Display only.

export function TimerRing({ left, total, frozen, done }: { left: number; total: number; frozen: boolean; done?: boolean }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  const share = Math.max(0, Math.min(1, left / Math.max(1, total)));
  const color = done ? '#64748b' : frozen ? '#22d3ee' : left <= 5 ? '#f43f5e' : '#fbbf24';
  return (
    <div className="relative h-12 w-12 shrink-0" role="timer" aria-label={done ? 'Đã khoá câu trả lời' : `Còn ${left} giây`}>
      <svg viewBox="0 0 48 48" className="h-12 w-12 -rotate-90">
        <circle cx="24" cy="24" r={r} fill="#0f172a" stroke="#1e293b" strokeWidth="5" />
        <circle cx="24" cy="24" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - share)} style={{ transition: 'stroke-dashoffset .25s linear' }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-black tabular-nums" style={{ color: done ? '#94a3b8' : color }}>
        {done ? '–' : frozen ? <Snowflake className="h-4 w-4" /> : left}
      </span>
    </div>
  );
}

/** A bar shown as a percentage (e.g. the line's strength); red under 30 %. */
export function ShareMeter({ share, label, className = '' }: { share: number; label: string; className?: string }) {
  const v = Math.max(0, Math.min(1, share));
  return (
    <div className={`min-w-0 ${className}`}>
      <div className="flex justify-between text-[11px] font-bold text-slate-200">
        <span className="truncate">{label}</span>
        <span className="tabular-nums">{Math.round(v * 100)}%</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${v < 0.3 ? 'bg-rose-500' : 'bg-emerald-400'}`} style={{ width: `${v * 100}%` }} />
      </div>
    </div>
  );
}

/** A bar shown as value / full (e.g. Cá khủng 1900/2000, or a race's leg 7/20). */
export interface CountBar {
  label: string;
  value: number;
  max: number;
  /** The fill's colour class, written out in full (e.g. 'bg-amber-400'). */
  fill: string;
  /** What a screen reader says for the number, in the game's words (e.g. "còn 1900 trên 2000"). */
  spoken: string;
  /** The number as shown, when not a whole value / full (e.g. a team's mean "5,3/20"). */
  text?: string;
}

/** `marker`: a data attribute holding "value/max" (e.g. 'boss-meter' → data-boss-meter="1900/2000"). */
export function CountMeter({ bar, className = '', marker }: { bar: CountBar; className?: string; marker?: string }) {
  const left = Math.max(0, Math.round(bar.value));
  const max = Math.max(1, Math.round(bar.max));
  const data = marker ? { [`data-${marker}`]: `${left}/${max}` } : {};
  return (
    <div className={`min-w-0 ${className}`} {...data}>
      <div className="flex justify-between gap-2 text-[11px] font-bold text-slate-200">
        <span className="truncate">{bar.label}</span>
        <span className="shrink-0 tabular-nums" aria-label={bar.spoken}>
          {bar.text ?? (
            <>
              {left}/{max}
            </>
          )}
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${bar.fill}`} style={{ width: `${Math.min(1, Math.max(0, bar.value) / max) * 100}%` }} />
      </div>
    </div>
  );
}
