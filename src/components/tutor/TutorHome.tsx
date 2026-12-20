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
import { TUTOR_CREATE, TUTOR_HOME, TUTOR_LESSONS, TUTOR_RESULTS } from './tutorNav';
import { loadTutorHome, tutorGreetingName, type HomeState } from './tutorHomeData';

// Bàn làm việc (/tutor, N2): the tutor's home. Same frame and colours as the other tutor pages
// (TutorShell); signed out → the sign-in page with next=/tutor, back here afterwards.

const big =
  'flex min-h-14 items-center justify-center rounded-xl px-4 text-center text-base font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950';
const card = 'border border-slate-700 bg-slate-900/70 p-4 space-y-3';
const linkCls = 'inline-flex min-h-11 items-center font-bold text-amber-300 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300';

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
      <main className="grid min-h-screen place-items-center bg-slate-950 px-4 text-slate-100">
        <p role="alert" className="max-w-md text-center text-amber-300">Chưa cấu hình Supabase nên chưa đăng nhập được.</p>
      </main>
    );
  }
  if (!session) return <div className="min-h-screen bg-slate-950" aria-busy />;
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

  const retry = () => {
    setState({ kind: 'loading' });
    setTries((n) => n + 1);
  };

  return (
    <TutorShell
      title={`Chào ${tutorGreetingName(session.user)}!`}
      kicker="Bàn làm việc"
      email={session.user.email ?? ''}
      signOut={() => void browserSupabase()?.auth.signOut()}
      current="home"
    >
      <nav aria-label="Việc chính" className="grid gap-3 sm:grid-cols-3">
        <Link href={TUTOR_CREATE} className={`${big} bg-amber-300 text-slate-950 hover:bg-amber-200`} data-home-action="create">
          Soạn bài mới
        </Link>
        <Link href={TUTOR_LESSONS} className={`${big} border-2 border-amber-300 text-amber-200 hover:bg-white/5`} data-home-action="assign">
          Giao bài
        </Link>
        <Link href={TUTOR_RESULTS} className={`${big} border-2 border-slate-500 text-slate-100 hover:bg-white/5`} data-home-action="results">
          Xem kết quả
        </Link>
      </nav>

      {state.kind === 'loading' && (
        <p className="text-slate-300" aria-busy role="status">
          Đang tải bài và lớp của bạn…
        </p>
      )}

      {state.kind === 'error' && (
        <div role="alert" className="space-y-3 border-l-4 border-rose-400 bg-rose-500/10 p-4 text-rose-100" data-home-error>
          <p>{state.message}</p>
          <button type="button" onClick={retry} className="min-h-11 rounded-lg border border-rose-300 px-4 text-base font-bold text-rose-50 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300" data-home-retry>
            Thử lại
          </button>
        </div>
      )}

      {state.kind === 'empty' && (
        <section className={card} data-home-empty>
          <h2 className="text-lg font-extrabold text-white">Chưa có bài nào</h2>
          <p className="text-slate-300">Soạn bài đầu tiên, rồi tạo lớp để giao bài cho học sinh luyện ở nhà.</p>
          <Link href={TUTOR_CREATE} className={`${big} bg-amber-300 text-slate-950 hover:bg-amber-200 sm:inline-flex`}>
            Soạn bài đầu tiên
          </Link>
        </section>
      )}

      {state.kind === 'ready' && (
        <div className="grid gap-5 md:grid-cols-2">
          <section className={card} aria-labelledby="home-lessons">
            <h2 id="home-lessons" className="text-lg font-extrabold text-white">
              Bài gần đây
            </h2>
            {state.lessons.length === 0 ? (
              <>
                <p className="text-slate-300">Chưa giao bài nào cho lớp.</p>
                <Link href={TUTOR_CREATE} className={linkCls}>
                  Soạn bài đầu tiên
                </Link>
              </>
            ) : (
              <ul className="space-y-2">
                {state.lessons.map((l) => (
                  <li key={l.id} className="min-w-0 border-l-2 border-amber-300/60 pl-3">
                    <p className="font-bold text-white break-words">{l.title}</p>
                    <p className="text-sm text-slate-300 break-words">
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
            <h2 id="home-classes" className="text-lg font-extrabold text-white">
              Lớp của bạn
            </h2>
            {state.classes.length === 0 ? (
              <p className="text-slate-300">Chưa có lớp nào.</p>
            ) : (
              <ul className="space-y-2">
                {state.classes.map((c) => (
                  <li key={c.id} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
                    <span className="font-bold text-white break-words">{c.name}</span>
                    <span className="text-sm text-slate-300">
                      {c.code ? (
                        <>
                          mã <span className="font-mono font-bold text-amber-300">{c.code}</span>
                        </>
                      ) : null}
                      {typeof c.studentCount === 'number' ? ` · ${c.studentCount} học sinh` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/tutor/classes" className={linkCls}>
              Quản lý lớp
            </Link>
          </section>
        </div>
      )}
    </TutorShell>
  );
}
