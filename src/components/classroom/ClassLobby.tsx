'use client';

import { useEffect, useRef } from 'react';
import type { MatchPlayerView } from '../../engine';
import { INSECURE_CLASS_MESSAGE } from '../../client/matchChannel';

// The class match waiting room (owner, 04/12/2026, step 2): the student has joined and waits for
// the tutor to press "Bắt đầu". Their own name and avatar, who else is in, the match length.
// The game opens by itself when the match starts (BattleArena listens to the class channel).

export default function ClassLobby({ title, name, avatar, roster, meId, minutes, offline, insecure = false, onSwitch, switching, onLeave }: {
  title: string;
  name: string;
  avatar: string;
  roster: MatchPlayerView[];
  meId: string | null;
  minutes: number | null;
  offline: boolean;
  /** No WebCrypto (http://<LAN address>): the class channel cannot run on this page. */
  insecure?: boolean;
  onSwitch: () => void;
  switching: boolean;
  /** Nút quay về (02/01/2027): only leaves the room; the student's turn is kept, so they can come back. */
  onLeave?: () => void;
}) {
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus(), []);
  const here = roster.filter((p) => !p.left);
  const others = here.filter((p) => p.id !== meId);
  return (
    <div data-class-lobby className="fixed inset-0 z-[70] overflow-y-auto bg-slate-950 text-white">
      <div aria-hidden className="tc-aurora" style={{ opacity: 0.35 }} />
      <main className="relative mx-auto flex min-h-full max-w-xl flex-col gap-5 px-4 py-6 sm:py-10">
        <header className="border-l-4 border-amber-300 bg-slate-900/80 p-5">
          <p className="text-amber-300 text-xs font-bold uppercase tracking-[0.18em]">Phòng chờ · trận lớp{minutes ? ` ${minutes} phút` : ''}</p>
          <h1 ref={head} tabIndex={-1} className="mt-2 text-2xl font-extrabold break-words outline-none">{title}</h1>
        </header>

        <section aria-label="Em" className="flex items-center gap-4 border-l-4 border-sky-400 bg-slate-900/80 p-5">
          <span aria-hidden className="grid h-16 w-16 shrink-0 place-items-center rounded-full border-[3px] border-amber-300 bg-slate-800 text-4xl">{avatar}</span>
          <div className="min-w-0">
            <p className="text-sm text-slate-400">Em đã vào phòng với tên</p>
            <p data-me className="text-2xl font-black break-words">{name}</p>
          </div>
        </section>

        {insecure && (
          <p role="alert" data-insecure className="border-l-4 border-rose-400 bg-rose-400/10 px-4 py-3 font-bold text-rose-100">
            {INSECURE_CLASS_MESSAGE}
          </p>
        )}
        <p role="status" aria-live="polite" className="flex items-center gap-3 text-lg font-bold">
          <span aria-hidden className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 animate-ping motion-reduce:animate-none" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-400" />
          </span>
          {offline ? 'Mất kết nối, đang nối lại…' : 'Chờ gia sư bắt đầu trận…'}
        </p>
        <p className="text-sm text-slate-400 -mt-3">Đội được chia khi trận bắt đầu. Trò chơi tự mở, em không cần bấm gì.</p>

        <section aria-labelledby="mates" className="border-l-4 border-slate-500 bg-slate-900/80 p-5 space-y-3">
          <h2 id="mates" className="font-bold">
            <span data-count={here.length}>{here.length}</span> bạn trong phòng
          </h2>
          {others.length === 0 ? (
            <p className="text-sm text-slate-400">Chưa có bạn nào khác. Chờ cả lớp vào nhé.</p>
          ) : (
            <ul className="flex flex-wrap gap-2" aria-label="Các bạn đã vào">
              {others.map((p) => (
                <li key={p.id} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm font-bold">
                  <span aria-hidden>{p.avatar} </span>
                  {p.nickname}
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2">
          <button type="button" onClick={onSwitch} disabled={switching} className="self-start min-h-11 text-sm text-slate-300 underline hover:text-white disabled:opacity-50">
            Không phải {name}? Đổi người
          </button>
          {onLeave && (
            <button type="button" onClick={onLeave} className="min-h-12 text-sm font-bold text-amber-300 underline hover:text-white" data-lobby-back>
              Về Góc học sinh
            </button>
          )}
        </div>
      </main>
    </div>
  );
}

/** Over the game while the tutor has paused the match, or the class channel is reconnecting. */
export function ClassStatusBar({ paused, offline }: { paused: boolean; offline: boolean }) {
  if (!paused && !offline) return null;
  return (
    <div data-class-status={paused ? 'paused' : 'offline'} role="status" aria-live="polite" className="fixed inset-x-0 top-0 z-[75] flex justify-center p-2 pointer-events-none">
      <p className={`max-w-md border-l-4 px-4 py-2.5 text-sm font-bold shadow-[4px_4px_0_rgb(0_0_0/.4)] ${paused ? 'border-amber-300 bg-slate-900 text-amber-200' : 'border-rose-400 bg-slate-900 text-rose-200'}`}>
        {paused ? 'Gia sư đang tạm dừng trận. Đồng hồ cũng dừng, em chờ chút nhé.' : 'Mất kết nối, đang nối lại…'}
      </p>
    </div>
  );
}
