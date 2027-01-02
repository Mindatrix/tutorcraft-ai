'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { TcSiteBar } from '../ui/TcSiteBar';
import { tcButtonClasses } from '../ui/TcButton';
import { tcCardClasses } from '../ui/TcCard';
import { ArrowLeft, Play } from 'lucide-react';
import { GameMode, demoBattleId, demoCharacters } from '../../engine';
import { isGameOn } from '../../config/gameFlags';
import { GAME_GUIDES } from '../../config/gameGuides';
import { STUDENT_SOON_NOTE, studentGames, studentGamesLine, studentStudyHref, studentStudyTools } from './studentHomeData';
import { load, save } from '../../client/storage';
import { initAudio } from '../../client/audio';
import { initSfx } from '../../client/sfx';
import BattleLoader from '../BattleLoader';
import { STUDENT_HOME_LABEL } from '../games/kit/fight/FlowOverlays';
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
  if (!mounted) return <main data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-screen bg-tc-paper" aria-busy />;
  return <StudentHomeInner />;
}

function StudentHomeInner() {
  const characters = useMemo(() => demoCharacters(), []);
  const saved = useMemo(() => load<Partial<Saved> | null>('tc:demo', null), []);
  // Every game of the catalog (Đạt, 22/12/2026); only those whose flag is on can be picked.
  const allGames = useMemo(() => studentGames(), []);
  const games = useMemo(() => allGames.filter((g) => g.on), [allGames]);
  const soon = useMemo(() => allGames.filter((g) => !g.on), [allGames]);
  const tools = useMemo(() => studentStudyTools(), []);
  const [game, setGame] = useState<GameMode>(() => (isGameOn(saved?.game) ? saved.game : (games[0]?.game ?? GameMode.KAYAK_RUSH_3D)));
  const [name, setName] = useState(saved?.name ?? '');
  const [charId, setCharId] = useState(() => (characters.some((c) => c.id === saved?.character) ? saved!.character! : characters[0]?.id));
  const [started, setStarted] = useState<{ battleId: string; nickname: string; avatar: string; thumb: string; bust: boolean; chess: boolean } | null>(null);
  // Nút quay về (02/01/2027): signed in on this device (as StudentLogin checks) → "Của em" in place of the login line.
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let off = false;
    fetch('/api/student/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((b) => !off && setSignedIn(!!b?.me))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, []);
  const selected = characters.find((c) => c.id === charId) ?? characters[0];

  const startDemo = () => {
    if (!selected) return;
    const nickname = name.trim().slice(0, 24) || 'Bạn nhỏ';
    save('tc:demo', { game, name: nickname, character: selected.id } satisfies Saved);
    // Sound needs the click itself (browser rule), so it is switched on here, before the arena.
    initSfx(load<boolean>('tc:muted', false));
    initAudio();
    setStarted({ battleId: demoBattleId(game), nickname, avatar: selected.emoji, thumb: selected.thumb, bust: selected.bust, chess: game === GameMode.CHESS });
  };

  if (started) {
    return <BattleLoader battleId={started.battleId} autostart={{ nickname: started.nickname, avatar: started.avatar, thumb: started.thumb, thumbBust: started.bust, onLeave: () => setStarted(null), ...(started.chess ? { leaveLabel: STUDENT_HOME_LABEL } : {}) }} />;
  }

  // Hướng 1 (bước 5, DESIGN.md + skill tutorcraft-role-layouts): student zone (yellow), a centre frame
  // of 960px, big text, ONE main button on the screen ("Vào trận"); the demo start is an outline one.
  // Computer: 60/40 (join and demo left, Tự học right). Static blocks have a hairline, not a box.
  return (
    <main data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-screen overflow-x-clip bg-tc-paper text-tc-ink">
      <TcSiteBar current="student" />
      <div className="mx-auto max-w-[960px] space-y-8 px-4 py-8">
        <header className="space-y-2">
          <Link href="/" className="inline-flex min-h-12 items-center gap-1 rounded-tc-button text-base font-semibold text-tc-ink underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus">
            <ArrowLeft size={18} aria-hidden /> Trang chủ
          </Link>
          <h1 className="font-display text-3xl font-extrabold md:text-4xl">Góc học sinh</h1>
          <p className="text-lg text-tc-ash">Có mã trận thì nhập ở đây. Chưa có mã thì chơi thử bên dưới.</p>
        </header>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" data-student-columns>
          <div className="min-w-0 space-y-8">
            <section aria-labelledby="join-title" className={tcCardClasses('default', 'text-left')}>
              <h2 id="join-title" className="font-display text-2xl font-extrabold">Vào trận của lớp</h2>
              <p className="mb-3 text-base text-tc-ash">Mã có 6 chữ và số, thầy cô gửi cho em.</p>
              <JoinForm themed />
              {signedIn ? (
                <p className="mt-3 text-base text-tc-ash">
                  <Link href="/student/me" className="inline-flex min-h-12 items-center font-semibold text-tc-ink underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus" data-student-me-link>
                    Của em
                  </Link>
                </p>
              ) : (
                <p className="mt-3 text-base text-tc-ash">
                  Có mã lớp và PIN?{' '}
                  <Link href="/student/login" className="inline-flex min-h-12 items-center font-semibold text-tc-ink underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus">
                    Đăng nhập lớp
                  </Link>
                </p>
              )}
            </section>

            <section aria-labelledby="demo-title" className="min-w-0 space-y-5 border-t border-tc-line pt-6" data-student-demo>
              <div>
                <h2 id="demo-title" className="font-display text-2xl font-extrabold">Chơi thử</h2>
                <p className="text-base text-tc-ink" data-demo-count>{studentGamesLine(allGames)}.</p>
                <p className="text-base text-tc-ash">20 câu tiếng Anh dễ. Không cần tài khoản, không lưu điểm.</p>
              </div>

            <fieldset className="space-y-2">
              <legend className="mb-2 text-base font-semibold text-tc-ink">1. Chọn game</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Game chơi thử">
                {games.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    role="radio"
                    aria-checked={game === g.game}
                    onClick={() => setGame(g.game)}
                    data-demo-game={g.id}
                    className={`flex min-h-12 items-center gap-2 rounded-tc-card border px-3 py-2 text-left text-base font-semibold transition focus-visible:outline-2 focus-visible:outline-tc-focus ${game === g.game ? 'border-tc-accent bg-tc-accent text-tc-on-accent' : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-air'}`}
                  >
                    <span aria-hidden className="text-2xl">{g.icon}</span>
                    <span>{g.name}</span>
                  </button>
                ))}
              </div>
              {soon.length > 0 && (
                // Switched off in config/gameFlags: shown so the student knows they are coming, never pickable.
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Trò chơi sắp có">
                  {soon.map((g) => (
                    <li key={g.id} data-demo-game={g.id} data-soon="true" className="flex min-h-12 flex-col gap-1 rounded-tc-card border border-dashed border-tc-line-strong bg-tc-paper px-3 py-2 text-left">
                      <span className="flex flex-wrap items-center gap-2 text-base font-semibold text-tc-ink">
                        <span aria-hidden className="text-2xl opacity-60">{g.icon}</span>
                        <span>{g.name}</span>
                        <span className="rounded-tc-chip border border-tc-line-strong px-2 text-base font-semibold text-tc-ink">Sắp có</span>
                      </span>
                      <span className="text-base text-tc-ash">{STUDENT_SOON_NOTE}</span>
                    </li>
                  ))}
                </ul>
              )}
              {GAME_GUIDES[game]?.goal && <p className="text-base text-tc-ash">{GAME_GUIDES[game].goal}</p>}
            </fieldset>

            <div className="space-y-2">
              <label htmlFor="demo-name" className="block text-base font-semibold text-tc-ink">2. Tên của em</label>
              <input
                id="demo-name"
                value={name}
                maxLength={24}
                placeholder="Ví dụ: Minh An"
                autoComplete="off"
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-12 rounded-tc-input border border-tc-line-strong bg-tc-card px-4 py-3 text-base text-tc-ink placeholder:text-tc-ash focus-visible:outline-2 focus-visible:outline-tc-focus"
              />
            </div>

            <fieldset>
              <legend className="mb-2 text-base font-semibold text-tc-ink">3. Chọn nhân vật</legend>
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
                      className={`min-h-12 rounded-tc-card border-2 p-1 transition focus-visible:outline-2 focus-visible:outline-tc-focus ${on ? 'border-tc-accent bg-tc-accent' : 'border-tc-line bg-tc-paper hover:border-tc-line-strong'}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={c.thumb} alt="" loading="lazy" width={96} height={96} className="aspect-square w-full object-contain" />
                    </button>
                  );
                })}
              </div>
            </fieldset>

              <button type="button" onClick={startDemo} disabled={!selected} className={tcButtonClasses({ variant: 'secondary', size: 'student', disabled: !selected, className: 'w-full' })} data-demo-start>
                <Play size={20} aria-hidden /> Bắt đầu chơi thử
              </button>
            </section>
          </div>

          <section aria-labelledby="study-title" data-study-tools className="min-w-0 space-y-3 border-t border-tc-line pt-6 lg:border-t-0 lg:pt-0">
            <div>
              <h2 id="study-title" className="font-display text-2xl font-extrabold">Tự học</h2>
              <p className="text-base text-tc-ash">Từ vựng, phát âm, ngữ pháp, nghe và viết. Không cần mã trận.</p>
            </div>
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-1">
              {tools.map((t) => (
                <li key={t.id} data-study-tool={t.id}>
                  <Link href={studentStudyHref(t.href)} className="flex min-h-16 h-full items-center gap-3 rounded-tc-card border border-tc-line bg-tc-card p-3 text-tc-ink transition hover:border-tc-line-strong focus-visible:outline-2 focus-visible:outline-tc-focus">
                    <span aria-hidden className="text-3xl">{t.icon}</span>
                    <span className="min-w-0">
                      <span className="block font-bold">{t.title}</span>
                      <span className="block text-base text-tc-ash">{t.blurb}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
