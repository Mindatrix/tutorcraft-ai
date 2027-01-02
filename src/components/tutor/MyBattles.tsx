'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { GAME_MODES, levelLabel, type GameMode } from '../../engine';
import { authFetch } from '../../client/supabaseBrowser';
import TutorGate from '../auth/TutorGate';
import TutorShell from './TutorShell';
import { tcButtonClasses } from '../ui/TcButton';
import { STATUS_TEXT } from './matchPlan';
import type { TutorBattleSummary } from '../../server/tutorBattles';

// "Đấu trường của tôi" (owner, 04/12/2026): the tutor's own battles (GET /api/battles/mine), each
// with a way into its class match. A battle with a match still open says so.

export default function MyBattlesPage() {
  return <TutorGate>{({ email, signOut }) => <MyBattles email={email} signOut={signOut} />}</TutorGate>;
}

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ok'; battles: TutorBattleSummary[] };

function MyBattles({ email, signOut }: { email: string; signOut: () => void }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let off = false;
    const done = (l: Load) => !off && setLoad(l);
    authFetch('/api/battles/mine')
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        done(res.ok ? { state: 'ok', battles: body.battles ?? [] } : { state: 'error', message: body.error ?? 'Không tải được danh sách.' });
      })
      .catch(() => done({ state: 'error', message: 'Mất kết nối. Kiểm tra mạng rồi thử lại.' }));
    return () => {
      off = true;
    };
  }, [attempt]);

  return (
    <TutorShell kicker="TutorCraft AI · Gia sư" title="Đấu trường của tôi" email={email} signOut={signOut} current="battles">
      {load.state === 'loading' && <p className="text-tc-ash" aria-busy>Đang tải…</p>}
      {load.state === 'error' && (
        <div role="alert" className="rounded-tc-card border border-tc-line bg-tc-paper p-4 space-y-2">
          <p className="text-tc-ink">{load.message}</p>
          <button type="button" onClick={() => { setLoad({ state: 'loading' }); setAttempt((a) => a + 1); }} className={tcButtonClasses({ variant: 'secondary' })}>Thử lại</button>
        </div>
      )}
      {load.state === 'ok' && load.battles.length === 0 && (
        <div className="rounded-tc-card border border-tc-line bg-tc-paper p-6 space-y-3">
          <p className="text-tc-ash">Bạn chưa có đấu trường nào. Tạo một đấu trường từ bài học, rồi mở trận cho cả lớp ở đây.</p>
          <Link href="/tutor/create" className={tcButtonClasses()}>Tạo đấu trường</Link>
        </div>
      )}
      {load.state === 'ok' && load.battles.length > 0 && (
        <ul className="space-y-3" aria-label="Danh sách đấu trường">
          {load.battles.map((b) => (
            <li key={b.id} data-battle={b.id} className="rounded-tc-card border border-tc-line bg-tc-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-lg font-extrabold text-tc-ink break-words">{b.title}</h2>
                <p className="text-sm text-tc-ash">
                  {gameName(b.game)} · {levelLabel(b.level)} · {b.questionCount} câu
                  {b.createdAt ? ` · ${new Date(b.createdAt).toLocaleDateString('vi-VN')}` : ''}
                </p>
                <p className="text-sm">
                  {b.code ? <span className="font-mono font-black tracking-[0.2em] text-tc-ink">{b.code}</span> : <span className="text-tc-ash">Chưa có mã</span>}
                  {b.match && (
                    <span className={`ml-2 inline-block rounded px-2 py-0.5 text-xs font-bold ${b.match.status === 'running' ? 'bg-tc-straw text-tc-on-straw' : b.match.status === 'paused' ? 'border border-tc-line-strong text-tc-ink' : 'bg-tc-sea-surface text-tc-sea-text'}`}>
                      Trận {b.match.minutes} phút · {STATUS_TEXT[b.match.status]}
                    </span>
                  )}
                </p>
              </div>
              <Link href={`/tutor/match?battle=${encodeURIComponent(b.id)}`} className={tcButtonClasses({ variant: 'secondary', className: 'shrink-0' })}>
                {b.match ? 'Vào trận lớp' : 'Mở trận lớp'}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </TutorShell>
  );
}

function gameName(game: string | null): string {
  return (game && GAME_MODES[game as GameMode]?.nameVi) || 'Đấu Boss';
}
