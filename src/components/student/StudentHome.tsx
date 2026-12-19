'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowLeft, Play } from 'lucide-react';
import { GAME_MODES, GameMode, demoBattleId, demoCharacters } from '../../engine';
import { gamesOn, isGameOn } from '../../config/gameFlags';
import { GAME_GUIDES } from '../../config/gameGuides';
import { STUDY_TOOLS, studyHref } from '../../config/studyTools';
import { load, save } from '../../client/storage';
import { initAudio } from '../../client/audio';
import { initSfx } from '../../client/sfx';
import BattleLoader from '../BattleLoader';
import JoinForm from '../JoinForm';

// Student home (2D, 03/12/2026): join a class battle by code, or play a demo battle with no account.
// The demo runs the 20 built-in questions on the 2D stage; nothing is saved. This page is also the
// PWA start_url.

interface Saved {
  game: GameMode;
  name: string;
  character: string;
}

const noop = () => () => {};
/** True after hydration (the server renders a placeholder: saved choices live in this browser only). */
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

export default function StudentHome() {
  const mounted = useMounted();
  if (!mounted) return <main className="min-h-screen bg-[#0b0b2e]" aria-busy />;
  return <StudentHomeInner />;
}

function StudentHomeInner() {
  const characters = useMemo(() => demoCharacters(), []);
  const saved = useMemo(() => load<Partial<Saved> | null>('tc:demo', null), []);
  const games = useMemo(() => gamesOn(), []);
  const [game, setGame] = useState<GameMode>(() => (isGameOn(saved?.game) ? saved.game : (games[0] ?? GameMode.KAYAK_RUSH_3D)));
  const [name, setName] = useState(saved?.name ?? '');
  const [charId, setCharId] = useState(() => (characters.some((c) => c.id === saved?.character) ? saved!.character! : characters[0]?.id));
  const [started, setStarted] = useState<{ battleId: string; nickname: string; avatar: string; thumb: string; bust: boolean } | null>(null);
  const selected = characters.find((c) => c.id === charId) ?? characters[0];

  const startDemo = () => {
    if (!selected) return;
    const nickname = name.trim().slice(0, 24) || 'Bạn nhỏ';
    save('tc:demo', { game, name: nickname, character: selected.id } satisfies Saved);
    // Sound needs the click itself (browser rule), so it is switched on here, before the arena.
    initSfx(load<boolean>('tc:muted', false));
    initAudio();
    setStarted({ battleId: demoBattleId(game), nickname, avatar: selected.emoji, thumb: selected.thumb, bust: selected.bust });
  };

  if (started) {
    return <BattleLoader battleId={started.battleId} autostart={{ nickname: started.nickname, avatar: started.avatar, thumb: started.thumb, thumbBust: started.bust, onLeave: () => setStarted(null) }} />;
  }

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#0b0b2e] px-4 py-8 text-white">
      <div aria-hidden className="tc-aurora" />
      <div aria-hidden className="tc-grid" />
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="space-y-2">
          <Link href="/" className="inline-flex items-center gap-1 text-sm font-bold text-amber-200 hover:text-amber-100">
            <ArrowLeft size={16} aria-hidden /> Trang chủ
          </Link>
          <h1 className="font-display text-3xl font-extrabold">Góc học sinh</h1>
          <p className="text-slate-300">Có mã trận từ gia sư thì nhập ở đây. Chưa có mã thì chơi thử ngay bên dưới.</p>
        </header>

        <section aria-labelledby="join-title" className="tc-ticket px-6 py-5 text-left text-[#1b1448] shadow-[6px_6px_0_rgb(0_0_0/.35)]">
          <h2 id="join-title" className="font-display text-xl font-extrabold">Vào trận của lớp</h2>
          <p className="mb-3 text-sm text-slate-600">Mã gồm 6 ký tự, gia sư gửi cho em.</p>
          <JoinForm light />
          <p className="mt-3 text-sm text-slate-600">
            Thầy cô đã cho em mã lớp và PIN?{' '}
            <Link href="/student/login" className="font-bold text-[#1b1448] underline">
              Đăng nhập lớp
            </Link>
          </p>
        </section>

        <section aria-labelledby="study-title" data-study-tools className="space-y-3">
          <div>
            <h2 id="study-title" className="font-display text-xl font-extrabold">Tự học</h2>
            <p className="text-sm text-slate-400">Ôn từ vựng và phát âm, không cần mã trận.</p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-3">
            {STUDY_TOOLS.map((t) => (
              <li key={t.id}>
                <Link href={studyHref(t, 'student')} className="flex min-h-16 h-full items-center gap-3 rounded-xl border border-white/10 bg-slate-950/70 p-3 backdrop-blur transition hover:border-amber-300 focus-visible:outline-2 focus-visible:outline-amber-300">
                  <span aria-hidden className="text-3xl">{t.icon}</span>
                  <span className="min-w-0">
                    <span className="block font-bold">{t.title}</span>
                    <span className="block text-xs text-slate-400">{t.blurb}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="demo-title" className="space-y-5 rounded-2xl border border-white/10 bg-slate-950/70 p-5 backdrop-blur">
          <div>
            <h2 id="demo-title" className="font-display text-xl font-extrabold">Chơi thử</h2>
            <p className="text-sm text-slate-400">20 câu tiếng Anh dễ, không cần tài khoản, kết quả không được lưu.</p>
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-bold text-amber-200">1. Chọn game</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Game chơi thử">
              {games.map((g) => (
                <button
                  key={g}
                  type="button"
                  role="radio"
                  aria-checked={game === g}
                  onClick={() => setGame(g)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm font-bold transition ${game === g ? 'border-amber-300 bg-amber-300/15' : 'border-white/10 bg-white/5 hover:border-white/30'}`}
                >
                  <span aria-hidden className="text-2xl">{GAME_MODES[g].icon}</span>
                  <span>{GAME_MODES[g].nameVi}</span>
                </button>
              ))}
            </div>
            {GAME_GUIDES[game]?.goal && <p className="text-sm text-slate-300">{GAME_GUIDES[game].goal}</p>}
          </fieldset>

          <div className="space-y-2">
            <label htmlFor="demo-name" className="block text-sm font-bold text-amber-200">2. Tên của em</label>
            <input
              id="demo-name"
              value={name}
              maxLength={24}
              placeholder="Ví dụ: Minh An"
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-bold text-amber-200">3. Chọn nhân vật</legend>
            <div className="grid max-h-64 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6" role="radiogroup" aria-label="Nhân vật">
              {characters.map((c) => {
                const on = c.id === selected?.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={c.name}
                    title={c.name}
                    onClick={() => setCharId(c.id)}
                    className={`rounded-xl border p-1 transition ${on ? 'border-amber-300 bg-amber-300/15' : 'border-white/10 bg-white/5 hover:border-white/30'}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.thumb} alt="" loading="lazy" width={96} height={96} className="aspect-square w-full object-contain" />
                  </button>
                );
              })}
            </div>
          </fieldset>

          <button type="button" onClick={startDemo} disabled={!selected} className="tc-sticker w-full !py-4 !text-lg disabled:pointer-events-none disabled:opacity-60">
            <Play size={20} aria-hidden /> Bắt đầu chơi thử
          </button>
        </section>
      </div>
    </main>
  );
}
