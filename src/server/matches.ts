import { after } from 'next/server';
import { isDemoBattleId } from '../engine';
import { loadBattle } from './battles';
import { realtimeBroadcaster } from './matchBroadcast';
import { createMatchService, MatchError, type MatchService } from './matchService';
import { rewards } from './rewards';
import { SupabaseMatchStore } from './matchStore';
import { rateLimit, rateLimitShared } from './rateLimit';
import { scenarioMeta } from './scenarios';
import { SessionError, peekSession, type ActGuard } from './sessionService';
import { sessions } from './sessions';
import { serverSupabase } from './supabase-server';

// Wiring for class matches (phase B): Supabase tables, Realtime broadcasts, student sessions.

let service: MatchService | null = null;

export function matches(): MatchService {
  if (service) return service;
  const db = serverSupabase();
  if (!db) throw new MatchError(503, 'Chưa cấu hình Supabase.');
  service = createMatchService({
    store: new SupabaseMatchStore(db),
    broadcaster: realtimeBroadcaster(),
    loadBattle, // not cached: ownership is checked against the current row
    session: (token) => sessions.student(token),
    scenario: scenarioMeta,
    rewards: rewards() ?? undefined,
    // Owner, 03/11: at the end of a class match the server stores every student's result itself.
    onEnded: (info) => {
      const task = () =>
        sessions.finalizeMatch(info).then(
          (r) => {
            if (r.failed) console.error(`match ${info.matchId} ended: ${r.failed} result(s) not stored, retry queue will pick them up`);
          },
          (e: unknown) => console.error('finalize at match end failed:', e instanceof Error ? e.message : String(e)),
        );
      try {
        after(task); // keeps the work alive after the response on Vercel
      } catch {
        void task(); // outside a request (tests, scripts)
      }
    },
  });
  return service;
}

/**
 * B2.8 / B2.9 durable limits for answers, shared by every server instance (rate_limits table):
 * per student session and per class. The in-memory limits in the route stay as a first, free line.
 * Started before the session is loaded and awaited before anything is written.
 */
export function answerGuard(token: string, matchId?: string | null): ActGuard | undefined {
  const p = peekSession(token);
  if (!p) return undefined;
  // Demo: in-process memory, no Supabase call (06/12/2026).
  if (isDemoBattleId(p.bid)) return Promise.resolve(rateLimit(`answer:${p.sid}`, 60, 60_000));
  // Tốc độ trả lời (01/01/2027): a session known to have no class match (played alone) is limited in
  // this process's memory, the same limits; the route's 5 a second and the session's MAX_LOG stay.
  // In a class match, or not known (undefined): the durable check below, as before.
  if (matchId === null) {
    const own = rateLimit(`answer:${p.sid}`, 60, 60_000);
    const battle = rateLimit(`answer-class:${p.bid}`, 3000, 60_000);
    return Promise.resolve(!own.ok ? own : !battle.ok ? battle : own);
  }
  const checks = [rateLimitShared(`answer:${p.sid}`, 60, 60_000)];
  if (!isDemoBattleId(p.bid)) checks.push(rateLimitShared(`answer-class:${p.bid}`, 3000, 60_000));
  return Promise.all(checks).then((r) => r.find((x) => !x.ok) ?? r[0]);
}

/** After a graded answer: feed the class match (scores, stage, class rescue) without delaying the reply. */
export function matchAnswerTask(res: {
  matchId?: string | null;
  sessionId?: string;
  scored?: { correct: boolean; stars: number; cheat?: boolean } | null;
  streak?: { wrongAt: number[] } | null;
  afterAnswer?: { event?: { beats?: { kind: string }[] } | null } | null;
}) {
  if (!res.matchId || !res.sessionId || !res.scored) return null;
  const { sessionId, scored } = res;
  const wrongAt = res.streak?.wrongAt ?? [];
  // Class Boss (06/12/2026): a new boss / a student healed, for the projector.
  const boss = (res.afterAnswer?.event?.beats ?? []).map((b) => b.kind).filter((k): k is 'respawn' | 'revive' => k === 'respawn' || k === 'revive');
  return () =>
    matches()
      .onAnswer(sessionId, { ...scored, wrongAt, ...(boss.length ? { boss } : {}) })
      .then(
        () => undefined,
        (e: unknown) => console.error('match onAnswer failed:', (e as Error).message),
      );
}

export function matchErrorResponse(e: unknown): Response {
  if (e instanceof MatchError) return Response.json({ error: e.message, ...(e.extra ?? {}) }, { status: e.status });
  if (e instanceof SessionError) return Response.json({ error: e.message }, { status: e.status });
  console.error('match error:', e instanceof Error ? e.message : String(e));
  return Response.json({ error: 'Lỗi máy chủ.' }, { status: 500 });
}
