'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { browserSupabase } from '../../client/supabaseBrowser';
import { tutorSignInHref } from '../auth/safeNext';
import { createTutorHomePracticeDataSource } from '../flashcard/home-practice/tutor-data-source';
import { getLessonGameLabel } from '../flashcard/home-practice/lesson-draft';
import TutorShell from './TutorShell';
import { tcButtonClasses } from '../ui/TcButton';
import { TcListState } from '../ui/TcListState';
import { TUTOR_CREATE, TUTOR_HOME, TUTOR_LESSONS, TUTOR_RESULTS } from './tutorNav';
import { loadTutorHome, loadTutorHomeResults, tutorGreetingName, type HomeResultsState, type HomeState, type HomeStats } from './tutorHomeData';

/** Lớp của tôi, and the class-match lobby (Chơi trên lớp starts from the battle list). */
const TUTOR_CLASSES = '/tutor/classes';
const TUTOR_PLAY = '/tutor/battles';

// Bàn làm việc (/tutor, N2): the tutor's home. Same frame and colours as the other tutor pages
// (TutorShell); signed out → the sign-in page with next=/tutor, back here afterwards.
// Hướng 1 (DESIGN.md, skill tutorcraft-role-layouts, 22/12/2026): one main button at the right of the
// title ("Soạn bài mới"); Giao bài and Kết quả are in the menu. Two columns on a computer (68/32): the
// week's numbers, recent lessons and the classes on the left; new results and class play on the right.
// No card in a card: each block sits on a hairline, only the numbers keep the air colour behind them.

/** A block of the desk: a hairline above it, no box. */
const card = 'min-w-0 space-y-3 border-t border-tc-line pt-4';
const linkCls = 'inline-flex min-h-11 items-center font-bold text-tc-ink underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus';

const day = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleDateString('vi-VN') : '';
};

export default function TutorHome() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const configured = !!browserSupabase();

  useEffect(() => {
    const sb = browserSupabase();
    if (!sb) return;
    let off = false;
    void sb.auth
      .getSession()
      .then(({ data }) => !off && setSession(data.session))
      .catch(() => !off && setSession(null));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => {
      off = true;
      data.subscription.unsubscribe();
    };
  }, []);

  // Not signed in: to the sign-in page, which brings the tutor back here (next=/tutor, safeNext).
  useEffect(() => {
    if (session === null) router.replace(tutorSignInHref(TUTOR_HOME));
  }, [session, router]);

  if (!configured) {
    return (
      <main data-tutor-shell data-tc-h1 data-tc-zone="tutor" className="grid min-h-screen place-items-center bg-tc-paper px-4 text-tc-ink">
        <p role="alert" className="max-w-md text-center text-tc-ink">Chưa cấu hình Supabase nên chưa đăng nhập được.</p>
      </main>
    );
  }
  if (!session) return <div data-tutor-shell data-tc-h1 data-tc-zone="tutor" className="min-h-screen bg-tc-paper" aria-busy />;
  return <Desk session={session} onSignedOut={() => router.replace(tutorSignInHref(TUTOR_HOME))} />;
}

function Desk({ session, onSignedOut }: { session: Session; onSignedOut: () => void }) {
  const [state, setState] = useState<HomeState>({ kind: 'loading' });
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let off = false;
    void loadTutorHome(createTutorHomePracticeDataSource('api')).then((s) => {
      if (off) return;
      if (s.kind === 'signed-out') onSignedOut();
      else setState(s);
    });
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tries]);

  // Số liệu + Kết quả mới: the results of the classes shown, loaded once the classes are in.
  const [results, setResults] = useState<HomeResultsState>({ kind: 'loading' });
  const [resultTries, setResultTries] = useState(0);
  const readyClasses = state.kind === 'ready' ? state.classes : null;

  useEffect(() => {
    if (!readyClasses || readyClasses.length === 0) return;
    let off = false;
    void loadTutorHomeResults(createTutorHomePracticeDataSource('api'), readyClasses).then((r) => {
      if (off) return;
      if (r.kind === 'signed-out') onSignedOut();
      else setResults(r);
    });
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyClasses, resultTries]);

  const retry = () => {
    setState({ kind: 'loading' });
    setResults({ kind: 'loading' });
    setTries((n) => n + 1);
  };
  const retryResults = () => {
    setResults({ kind: 'loading' });
    setResultTries((n) => n + 1);
  };

  return (
    <TutorShell
      title={`Chào ${tutorGreetingName(session.user)}!`}
      kicker="Bàn làm việc"
      email={session.user.email ?? ''}
      signOut={() => void browserSupabase()?.auth.signOut()}
      current="home"
      action={
        // The one main button of the page; on the empty desk the first-class block has its own.
        state.kind === 'empty' ? undefined : (
          <Link href={TUTOR_CREATE} className={tcButtonClasses()} data-home-action="create">
            Soạn bài mới
          </Link>
        )
      }
    >
      {state.kind === 'loading' && <TcListState kind="loading" message="Đang tải bài và lớp của bạn…" />}

      {state.kind === 'error' && (
        <div role="alert" className="flex min-w-0 flex-col items-start gap-3 rounded-tc-card border border-tc-line-strong bg-tc-card p-4 text-tc-ink" data-home-error>
          <p className="font-semibold text-tc-danger">Chưa tải được bàn làm việc.</p>
          <p className="text-tc-ash">{state.message}</p>
          <button type="button" onClick={retry} className={tcButtonClasses({ variant: 'secondary', className: 'h-12 min-h-12' })} data-home-retry>
            Thử lại
          </button>
        </div>
      )}

      {state.kind === 'empty' && (
        <section className={card} data-home-empty>
          <h2 className="text-lg font-extrabold text-tc-ink">Bắt đầu từ lớp đầu tiên</h2>
          <p className="text-tc-ash">Tạo lớp để có mã cho học sinh vào, rồi soạn bài đầu tiên và giao cho lớp luyện ở nhà.</p>
          <div className="flex flex-wrap gap-3">
            <Link href={TUTOR_CLASSES} className={tcButtonClasses()} data-home-first="class">
              Tạo lớp đầu tiên
            </Link>
            <Link href={TUTOR_CREATE} className={tcButtonClasses({ variant: 'secondary' })} data-home-first="lesson">
              Soạn bài đầu tiên
            </Link>
          </div>
        </section>
      )}

      {state.kind === 'ready' && (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,68fr)_minmax(0,32fr)]" data-home-columns>
          <div className="min-w-0 space-y-8">
            {state.classes.length > 0 && results.kind === 'ready' && <HomeStatsCard stats={results.stats} />}
            <section className={card} aria-labelledby="home-lessons">
              <h2 id="home-lessons" className="text-lg font-extrabold text-tc-ink">
                Bài gần đây
              </h2>
              {state.lessons.length === 0 ? (
                <>
                  <p className="text-tc-ash">Chưa giao bài nào cho lớp.</p>
                  <Link href={TUTOR_CREATE} className={linkCls}>
                    Soạn bài đầu tiên
                  </Link>
                </>
              ) : (
                <ul className="divide-y divide-tc-line">
                  {state.lessons.map((l) => (
                    <li key={l.id} className="min-w-0 py-2">
                      <p className="font-bold text-tc-ink break-words">{l.title}</p>
                      <p className="text-sm text-tc-ash break-words">
                        {l.className} · {getLessonGameLabel(l.gameId)}
                        {day(l.taughtAt) ? ` · ${day(l.taughtAt)}` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <Link href={TUTOR_LESSONS} className={linkCls}>
                Xem tất cả bài
              </Link>
            </section>

            <section className={card} aria-labelledby="home-classes">
              <h2 id="home-classes" className="text-lg font-extrabold text-tc-ink">
                Lớp của bạn
              </h2>
              {state.classes.length === 0 ? (
                <p className="text-tc-ash">Chưa có lớp nào.</p>
              ) : (
                <ul className="divide-y divide-tc-line">
                  {state.classes.map((c) => (
                    <li key={c.id} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 py-2">
                      <span className="font-bold text-tc-ink break-words">{c.name}</span>
                      <span className="text-sm text-tc-ash">
                        {c.code ? (
                          <>
                            mã <span className="font-tc-code font-bold text-tc-ink">{c.code}</span>
                          </>
                        ) : null}
                        {typeof c.studentCount === 'number' ? ` · ${c.studentCount} học sinh` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <Link href={TUTOR_CLASSES} className={linkCls}>
                Quản lý lớp
              </Link>
            </section>
          </div>

          <div className="min-w-0 space-y-8">
            {state.classes.length > 0 && <HomeResults state={results} onRetry={retryResults} />}
            <section className={card} aria-labelledby="home-play" data-home-play>
              <h2 id="home-play" className="text-lg font-extrabold text-tc-ink">
                Chơi trên lớp
              </h2>
              <p className="text-tc-ash">Mở trận chơi chung cho cả lớp. Học sinh vào bằng mã 6 ký tự trên màn hình của bạn.</p>
              <Link href={TUTOR_PLAY} className={tcButtonClasses({ variant: 'secondary' })} data-home-action="play">
                Mở sảnh chơi
              </Link>
            </section>
          </div>
        </div>
      )}
    </TutorShell>
  );
}

/** Kết quả mới (the right column) with its loading, error + "Thử lại" and empty state; the week's numbers are on the left. */
function HomeResults({ state, onRetry }: { state: HomeResultsState; onRetry: () => void }) {
  if (state.kind === 'loading') return <TcListState kind="loading" message="Đang tải kết quả của lớp…" />;
  if (state.kind === 'error' || state.kind === 'signed-out') {
    return <TcListState kind="error" title="Chưa tải được kết quả của lớp." message={state.kind === 'error' ? state.message : undefined} onRetry={onRetry} />;
  }
  const { stats } = state;
  return (
    <section className={card} aria-labelledby="home-recent" data-home-recent>
      <h2 id="home-recent" className="text-lg font-extrabold text-tc-ink">
        Kết quả mới
      </h2>
      {stats.recent.length === 0 ? (
        <TcListState
          kind="empty"
          title="Chưa có kết quả mới."
          message={stats.students === 0 ? 'Lớp chưa có học sinh. Gửi mã lớp để các em vào.' : 'Khi học sinh luyện bài được giao, kết quả hiện ở đây.'}
          action={
            <Link href={stats.students === 0 ? TUTOR_CLASSES : TUTOR_LESSONS} className={tcButtonClasses({ variant: 'secondary' })}>
              {stats.students === 0 ? 'Xem mã lớp' : 'Giao bài'}
            </Link>
          }
        />
      ) : (
        // A timeline on a hairline (Hướng 1), newest first.
        <ol className="space-y-3 border-l border-tc-line pl-4">
          {stats.recent.map((r) => (
            <li key={`${r.className}-${r.studentId}`} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3">
              <span className="min-w-0">
                <span className="block font-bold text-tc-ink break-words">{r.label}</span>
                <span className="block text-base text-tc-ash break-words">
                  {r.className}
                  {day(r.at) ? ` · luyện ngày ${day(r.at)}` : ''}
                </span>
              </span>
              <Link href={TUTOR_RESULTS} className={linkCls} aria-label={`Xem kết quả của ${r.label}`}>
                Xem
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The numbers that have data behind them; a number with none is left out (never made up). */
function HomeStatsCard({ stats }: { stats: HomeStats }) {
  if (stats.notThisWeek === null && !stats.weakWord) return null;
  return (
    <section aria-labelledby="home-stats" data-home-stats className="min-w-0 space-y-3 rounded-tc-card bg-tc-sea-surface p-4 text-tc-ink">
      <h2 id="home-stats" className="text-lg font-extrabold">
        Tuần này
      </h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        {stats.notThisWeek !== null && (
          <div data-home-stat="not-this-week">
            <dt className="text-base text-tc-ash">Em chưa làm bài tuần này</dt>
            <dd className="text-3xl font-extrabold">
              {stats.notThisWeek}
              <span className="text-base font-semibold text-tc-ash"> / {stats.students} em</span>
            </dd>
          </div>
        )}
        {stats.weakWord && (
          <div data-home-stat="weak-word" className="min-w-0">
            <dt className="text-base text-tc-ash">Từ cần ôn nhiều nhất</dt>
            <dd className="text-2xl font-extrabold break-words">{stats.weakWord.en}</dd>
            <dd className="text-base text-tc-ash break-words">
              {stats.weakWord.vi} · {stats.weakWord.studentCount} em sai
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
