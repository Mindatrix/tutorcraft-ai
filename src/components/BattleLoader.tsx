'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { defaultBoss, normalizeConfig, sanitizeBoss, sanitizeSubtitleMap } from '../engine';
import BattleArena, { type ArenaAutostart, type ArenaBattle, type Prefs } from './BattleArena';
import { load, save } from '../client/storage';
import { TcSiteBar } from './ui/TcSiteBar';
import { TcListState } from './ui/TcListState';
import { tcButtonClasses } from './ui/TcButton';

/** Re-validate the public battle info from the network or cache. Contains no questions or answers. */
function parse(raw: Record<string, unknown>): ArenaBattle {
  const rawConfig = (raw.config ?? {}) as Record<string, unknown>;
  const config = normalizeConfig(rawConfig);
  const topic = typeof raw.topic === 'string' ? raw.topic : '';
  return {
    id: String(raw.id),
    topic,
    config,
    boss: sanitizeBoss(raw.boss, defaultBoss(topic, config.themes)),
    tutorName: typeof raw.tutorName === 'string' ? raw.tutorName : '',
    classCode: typeof rawConfig.classCode === 'string' ? rawConfig.classCode : '',
    totalQuestions: Math.max(1, Number(raw.totalQuestions) || 1),
    bossMaxHp: Number(raw.bossMaxHp) > 0 ? Number(raw.bossMaxHp) : undefined,
    subtitles: sanitizeSubtitleMap(raw.subtitles),
  };
}

async function fetchBattle(query: string): Promise<ArenaBattle> {
  const res = await fetch(`/api/battles?${query}`, { cache: 'no-store' });
  if (!res.ok) throw Object.assign(new Error('not found'), { status: res.status });
  return parse(await res.json());
}

export default function BattleLoader({ battleId, code, autostart, leaveHref }: { battleId?: string; code?: string; autostart?: ArenaAutostart; leaveHref?: string }) {
  const [state, setState] = useState<{ data: ArenaBattle; variant: number | null; prefs: Prefs } | null>(null);
  const [error, setError] = useState<'not_found' | 'closed' | 'offline' | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const v = Number(new URLSearchParams(window.location.search).get('v'));
      const variant = Number.isInteger(v) && v > 0 ? v : null;
      const prefs: Prefs = {
        muted: load<boolean>('tc:muted', false),
        profile: load<Prefs['profile']>('tc:profile', null),
        online: navigator.onLine,
      };
      const cacheKey = `tc:battle-data:${battleId ?? code}`;
      try {
        const data = await fetchBattle(battleId ? `id=${encodeURIComponent(battleId)}` : `code=${encodeURIComponent(code ?? '')}`);
        save(cacheKey, data); // lobby info only — playing still needs the server
        if (!cancelled) setState({ data, variant, prefs });
      } catch (e) {
        const cached = load<Record<string, unknown> | null>(cacheKey, null);
        if (cached && !cancelled) {
          try {
            setState({ data: parse(cached), variant, prefs });
            return;
          } catch {
            /* fall through */
          }
        }
        const status = (e as { status?: number }).status;
        if (!cancelled) setError(status === 404 || status === 400 ? 'not_found' : status === 409 || status === 410 ? 'closed' : 'offline');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [battleId, code]);

  // The frame around the game (Đạt, 23/12/2026): loading and errors on the theme, with the site bar.
  // Hướng 1 (bước 5): the waiting screen is in the student zone; three clear states: đang vào, sai mã,
  // trận đã đóng (409/410), plus no network with "Thử lại". The game itself (BattleArena) is unchanged.
  if (error) {
    return (
      <div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-screen bg-tc-paper text-tc-ink" data-join-state={error}>
        <TcSiteBar current="student" />
        <main className="mx-auto flex w-full max-w-md flex-col px-4 py-10">
          {error === 'offline' ? (
            <TcListState
              kind="error"
              className="w-full"
              title="Chưa vào được trận"
              message="Em kiểm tra mạng rồi bấm Thử lại nhé."
              onRetry={() => window.location.reload()}
            />
          ) : (
            <TcListState
              kind="empty"
              className="w-full"
              title={<span role="alert" className="text-tc-danger">{error === 'closed' ? 'Trận đã đóng' : 'Sai mã trận'}</span>}
              message={error === 'closed' ? 'Thầy cô đã đóng trận này. Em xin mã trận mới nhé.' : 'Không có trận nào với mã này. Em xem lại mã thầy cô gửi nhé.'}
              action={
                <Link href="/student/play" className={tcButtonClasses({ size: 'student' })}>
                  Nhập mã khác
                </Link>
              }
            />
          )}
          {leaveHref && (
            // Chơi một mình từ Bài (01/01/2027): the way back to "Bài của em" on an error too.
            <Link href={leaveHref} className="mt-3 inline-flex min-h-12 items-center justify-center self-center font-semibold text-tc-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-focus" data-loader-back>
              {autostart?.leaveLabel ?? 'Quay lại'}
            </Link>
          )}
        </main>
      </div>
    );
  }

  if (!state) {
    return (
      <div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-screen bg-tc-paper text-tc-ink" data-join-state="loading">
        <TcSiteBar current="student" />
        <main className="mx-auto flex w-full max-w-md px-4 py-10">
          <TcListState kind="loading" className="w-full" message="Đang vào trận…" />
        </main>
      </div>
    );
  }

  const { data, variant, prefs } = state;
  return <BattleArena battle={data} variant={variant} prefs={prefs} autostart={autostart} />;
}
