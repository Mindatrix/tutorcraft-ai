import { NextResponse, after } from 'next/server';
import { classTeamRace, isDemoBattleId, teamRace, weakTopics, type TeamRace, type TopicStat } from '../../../src/engine';
import { clientKey, rateLimitFor } from '../../../src/server/rateLimit';
import { requireTutor } from '../../../src/server/auth';
import { serverSupabase } from '../../../src/server/supabase-server';
import { loadBattleCached } from '../../../src/server/battles';
import { SESSION_HEADER, sessionErrorResponse, sessions } from '../../../src/server/sessions';
import { peekSession } from '../../../src/server/sessionService';

// Final scoring. The request carries ONLY the sealed session token: Gems, EXP,
// HP, correct count and timings are all rebuilt from the server's own action log.
// Anything else in the body (e.g. "gems": 99999 typed into DevTools) is ignored.

export async function POST(req: Request) {
  const token = req.headers.get(SESSION_HEADER) ?? '';
  // Both counters in one round trip (class on one IP → 150/min; one student → 5/min).
  // A demo session is counted in memory: no Supabase call (06/12/2026).
  const demo = isDemoBattleId(peekSession(token)?.bid);
  const [byIp, byToken] = await Promise.all([
    rateLimitFor(demo, `result-ip${demo ? '-demo' : ''}:${clientKey(req)}`, 150, 60_000),
    rateLimitFor(demo, `result-token:${token.slice(-24)}`, 5, 60_000),
  ]);
  if (!byIp.ok || !byToken.ok) return NextResponse.json({ error: 'Too many submissions' }, { status: 429 });

  try {
    const res = await sessions.finalize(token);
    // The database is reachable again: drain a few results that are still waiting (retry queue).
    if (res.saved) after(() => sessions.retryPending(3).then(() => undefined, () => undefined));
    if (res.flagged) {
      return NextResponse.json({ ...res, error: 'Kết quả bị từ chối: phát hiện tốc độ trả lời bất thường.' }, { status: 422 });
    }
    return NextResponse.json(res);
  } catch (e) {
    return sessionErrorResponse(e);
  }
}

/** Leaderboard (nicknames + pet avatars only) and class diagnostics for one battle. */
export async function GET(req: Request) {
  const battleId = new URL(req.url).searchParams.get('battleId') ?? '';
  const db = serverSupabase();
  if (!db || !battleId) return NextResponse.json({ leaderboard: [], diagnostics: [] });

  const { data, error } = await db
    .from('battle_results')
    .select('nickname, avatar, gems, accuracy, damage, topics, created_at, correct, team')
    .eq('battle_id', battleId)
    .order('gems', { ascending: false })
    .limit(200);
  if (error || !data) return NextResponse.json({ leaderboard: [], diagnostics: [], error: error?.message });

  const merged = new Map<string, TopicStat>();
  for (const row of data) {
    for (const t of (row.topics ?? []) as TopicStat[]) {
      const key = t.topic.toLowerCase();
      const m = merged.get(key) ?? { topic: t.topic, skill_tag: t.skill_tag, attempts: 0, wrong: 0 };
      m.attempts += t.attempts;
      m.wrong += t.wrong;
      merged.set(key, m);
    }
  }

  // Team vs team (Boat Race): split by join order, oldest first.
  const joined = [...data].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const isRace = (await loadBattleCached(battleId).catch(() => null))?.config.scenario === 'boat_race';
  // A battle played as a class match: the board is that match's two teams (the latest one that
  // ended), decided like the server's own result — mean right answers, then mean stars, else a draw.
  let teams: TeamRace | null = null;
  if (isRace) {
    const { data: m } = await db.from('matches').select('id').eq('battle_id', battleId).eq('status', 'ended').order('ended_at', { ascending: false }).limit(1);
    const matchId = m?.[0]?.id as string | undefined;
    if (matchId) {
      const { data: players } = await db.from('match_players').select('nickname, avatar, team, correct, stars').eq('match_id', matchId);
      const rows = (players ?? []).map((p) => ({ nickname: String(p.nickname), avatar: String(p.avatar), team: (p.team as string | null) ?? null, correct: Number(p.correct) || 0, stars: Number(p.stars) || 0 }));
      if (rows.some((r) => r.team === 'A') && rows.some((r) => r.team === 'B')) teams = classTeamRace(rows);
    }
    if (!teams && data.length >= 2) teams = { ...teamRace(joined.map((r) => ({ nickname: r.nickname, avatar: r.avatar, correct: r.correct ?? 0, gems: r.gems ?? 0, team: r.team }))), source: 'results' };
  }

  // Weak-topic diagnostics are for the tutor who owns this battle; students only get the board.
  let isOwner = false;
  const tutor = await requireTutor(req);
  if (tutor) {
    const { data: owner } = await db.from('battles').select('tutor_id').eq('id', battleId).maybeSingle();
    isOwner = owner?.tutor_id === tutor.id;
  }

  return NextResponse.json({
    teams,
    leaderboard: data.slice(0, 10).map(({ nickname, avatar, gems, accuracy, damage }) => ({ nickname, avatar, gems, accuracy, damage })),
    participants: data.length,
    totalDamage: data.reduce((s, r) => s + (r.damage ?? 0), 0),
    diagnostics: isOwner ? weakTopics(Array.from(merged.values())).slice(0, 10) : [],
  });
}
