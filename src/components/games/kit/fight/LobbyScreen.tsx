'use client';

import type { ReactNode } from 'react';
import { Check, Eye, Loader2, Play, Trophy } from 'lucide-react';

// Game kit, the lobby (10/12/2026): before a match. Pick a level, pick a character, read the rules
// (4–5 short lines), see a small board of the best results, then "Vào trận". Over the game's scene,
// dimmed; the card scrolls on a short screen. Every button is at least 44 px.

export interface KitLevel {
  id: number;
  label: string;
  /** One short line under it ("5 giây, từ quen"). */
  note?: string;
}

export interface KitHeroChoice {
  id: string;
  name: string;
  /** What the character fights with ("Kiếm", "Tay không"). */
  weapon?: string;
  /** The portrait (about 80 px). */
  art: ReactNode;
}

export interface KitBoardRow {
  name: string;
  stars: 1 | 2 | 3;
  /** m:ss */
  time: string;
  me?: boolean;
}

export interface LobbyScreenProps {
  title: string;
  subtitle?: string;
  levels: KitLevel[];
  level: number;
  onLevel: (id: number) => void;
  heroes: KitHeroChoice[];
  hero: string;
  onHero: (id: string) => void;
  rules: string[];
  /** Left out: no board (a game whose board shows after the match). */
  board?: KitBoardRow[];
  onStart: () => void;
  /** The game's own part, under the rules (the opponent, the student's name, notes). */
  extra?: ReactNode;
  /** The start button's words ("Vào trận" by default). */
  startLabel?: string;
  /** Starting: the button waits (a spinner). */
  busy?: boolean;
  /** "Hiệu ứng nhẹ" (a weak phone): null hides the switch (reduced motion is already on). */
  lite: boolean | null;
  onLite: (v: boolean) => void;
  /** "Xem các trạng thái": a page that shows the characters' five states. */
  onGallery?: () => void;
}

export function StarRow({ n, size = 16, of = 3 }: { n: number; size?: number; of?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${n} trên ${of} sao`} role="img">
      {Array.from({ length: of }, (_, i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
          <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill={i < n ? '#facc15' : 'none'} stroke={i < n ? '#a16207' : '#94a3b8'} strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}

/** One character to pick: the portrait, the name and the weapon (the whole card is the button). */
function HeroCard({ c, picked, onPick }: { c: KitHeroChoice; picked: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={picked}
      aria-label={`${c.name}${c.weapon ? `, vũ khí: ${c.weapon}` : ''}`}
      onClick={onPick}
      data-hero={c.id}
      className={`relative flex min-h-11 flex-col items-center rounded-2xl px-1.5 pb-2 pt-2 outline-none ring-2 transition-colors focus-visible:ring-white ${picked ? 'bg-amber-300/20 ring-amber-300' : 'bg-slate-800 ring-white/10 hover:ring-white/40'}`}
    >
      {picked && (
        <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-amber-300 text-amber-950" aria-hidden>
          <Check className="h-4 w-4" strokeWidth={3} />
        </span>
      )}
      <span aria-hidden>{c.art}</span>
      <span className="mt-1 w-full truncate text-center text-sm font-black text-white">{c.name}</span>
      {c.weapon && <span className="w-full truncate text-center text-xs font-semibold text-slate-300">{c.weapon}</span>}
    </button>
  );
}

export default function LobbyScreen(p: LobbyScreenProps) {
  return (
    <div className="absolute inset-0 z-20 overflow-y-auto bg-slate-950/55" data-screen="lobby">
      <div className="mx-auto flex min-h-full max-w-lg flex-col justify-center px-3 pb-4 pt-16 sm:pb-8 sm:pt-20">
        <div className="space-y-4 rounded-3xl bg-slate-900/90 p-4 text-white shadow-2xl ring-1 ring-white/15 sm:p-6">
          <header>
            <h1 className="text-3xl font-black leading-none" style={{ fontFamily: 'var(--font-display)' }}>
              {p.title}
            </h1>
            {p.subtitle && <p className="mt-1 text-sm text-slate-300">{p.subtitle}</p>}
          </header>

          <section aria-labelledby="kf-lv">
            <h2 id="kf-lv" className="mb-1.5 text-xs font-black uppercase tracking-wider text-slate-400">
              Cấp độ
            </h2>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="kf-lv">
              {p.levels.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={p.level === l.id}
                  onClick={() => p.onLevel(l.id)}
                  data-level={l.id}
                  className={`min-h-11 rounded-2xl px-2 py-1.5 text-center outline-none ring-2 focus-visible:ring-white ${p.level === l.id ? 'bg-emerald-400 text-emerald-950 ring-emerald-200' : 'bg-slate-800 ring-white/10 hover:ring-white/40'}`}
                >
                  <span className="block text-base font-black">{l.label}</span>
                  {l.note && <span className={`block text-[11px] leading-tight ${p.level === l.id ? 'text-emerald-900' : 'text-slate-400'}`}>{l.note}</span>}
                </button>
              ))}
            </div>
          </section>

          <section aria-labelledby="kf-hero">
            <h2 id="kf-hero" className="mb-1.5 text-xs font-black uppercase tracking-wider text-slate-400">
              Nhân vật
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-labelledby="kf-hero">
              {p.heroes.map((c) => (
                <HeroCard key={c.id} c={c} picked={p.hero === c.id} onPick={() => p.onHero(c.id)} />
              ))}
            </div>
          </section>

          <section aria-labelledby="kf-rules">
            <h2 id="kf-rules" className="mb-1.5 text-xs font-black uppercase tracking-wider text-slate-400">
              Luật chơi
            </h2>
            <ol className="space-y-1 text-sm leading-snug text-slate-200">
              {p.rules.map((r, i) => (
                <li key={r} className="flex gap-2">
                  <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-black">{i + 1}</span>
                  <span>{r}</span>
                </li>
              ))}
            </ol>
          </section>

          {p.extra}

          {p.board && (
          <section aria-labelledby="kf-board">
            <h2 id="kf-board" className="mb-1.5 flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-400">
              <Trophy className="h-3.5 w-3.5" aria-hidden /> Bảng xếp hạng
            </h2>
            {p.board.length ? (
              <ol className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-slate-950/50 ring-1 ring-white/10" data-board>
                {p.board.slice(0, 5).map((r, i) => (
                  <li key={`${r.name}-${i}`} className={`flex items-center gap-2 px-3 py-1.5 text-sm ${r.me ? 'bg-amber-300/10 font-bold text-amber-100' : ''}`}>
                    <span className="w-4 text-right font-black tabular-nums text-slate-400">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate">{r.name}</span>
                    <StarRow n={r.stars} size={14} />
                    <span className="w-10 text-right tabular-nums text-slate-300">{r.time}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-slate-400">Chưa có kết quả nào.</p>
            )}
          </section>
          )}

          {p.onGallery && (
            <button type="button" onClick={p.onGallery} data-gallery-open className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-slate-800 px-3 text-sm font-bold text-white ring-1 ring-white/15 outline-none hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-white">
              <Eye className="h-4 w-4" aria-hidden /> Xem các trạng thái của nhân vật
            </button>
          )}

          {p.lite !== null && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl bg-slate-800/70 px-3 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-amber-400" checked={p.lite} onChange={(e) => p.onLite(e.target.checked)} />
              <span>
                <span className="font-bold">Hiệu ứng nhẹ</span>
                <span className="block text-xs text-slate-400">Cho máy chạy chậm. Máy tự bật khi thấy hình bị giật.</span>
              </span>
            </label>
          )}

          <div className="sticky bottom-0 -mx-4 -mb-4 rounded-b-3xl bg-gradient-to-t from-slate-900 via-slate-900/95 to-transparent px-4 pb-4 pt-3 sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6">
          <button
            type="button"
            onClick={p.onStart}
            disabled={p.busy}
            aria-busy={p.busy || undefined}
            data-start
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 text-lg font-black text-amber-950 shadow-[0_5px_0_#b45309] outline-none transition active:translate-y-1 active:shadow-[0_2px_0_#b45309] focus-visible:ring-4 focus-visible:ring-white disabled:opacity-70 motion-reduce:transition-none"
          >
            {p.busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Play className="h-5 w-5" fill="currentColor" aria-hidden />} {p.startLabel ?? 'Vào trận'}
          </button>
          </div>
        </div>
      </div>
    </div>
  );
}
