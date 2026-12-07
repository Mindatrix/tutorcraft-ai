import { matchMinutesOf, normalizeLevel, resolveGameMode, type DifficultyLevel, type MatchStatus } from '../engine';
import { battleFromRow } from './battles';

// "Đấu trường của tôi" (owner, 04/12/2026): the battles of the SIGNED-IN tutor only, newest first,
// each with its open class match if there is one. The tutor id comes from the verified access
// token (requireTutor); nothing in the request can name another tutor.

export interface TutorBattleSummary {
  id: string;
  code: string | null;
  /** The lesson title the tutor typed (battles.raw_input). */
  title: string;
  game: string | null;
  level: DifficultyLevel;
  questionCount: number;
  createdAt: string | null;
  /** The match of this battle that is not over yet (one at most), else null. */
  match: { id: string; status: MatchStatus; minutes: number } | null;
}

/** The small part of the Supabase query builder used here (a fake one in the tests). */
export interface QueryLike extends PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> {
  select(cols: string): QueryLike;
  eq(col: string, value: unknown): QueryLike;
  in(col: string, values: unknown[]): QueryLike;
  order(col: string, opts: { ascending: boolean }): QueryLike;
  limit(n: number): QueryLike;
}
export interface DbLike {
  from(table: string): QueryLike;
}

export const MY_BATTLES_LIMIT = 50;
const OPEN: MatchStatus[] = ['lobby', 'running', 'paused'];

export async function listTutorBattles(db: DbLike, tutorId: string): Promise<TutorBattleSummary[]> {
  if (!tutorId) return [];
  const res = await db.from('battles').select('*').eq('tutor_id', tutorId).order('created_at', { ascending: false }).limit(MY_BATTLES_LIMIT);
  if (res.error) throw new Error(res.error.message);
  const rows = (res.data ?? []) as Record<string, unknown>[];
  // Belt and braces: whatever the query returned, only this tutor's rows go out.
  const own = rows.filter((r) => typeof r.id === 'string' && r.tutor_id === tutorId);
  if (!own.length) return [];

  const open = new Map<string, TutorBattleSummary['match']>();
  const m = await db
    .from('matches')
    .select('id, battle_id, tutor_id, status, core_stages, stage_ms')
    .eq('tutor_id', tutorId)
    .in('battle_id', own.map((r) => r.id))
    .in('status', OPEN);
  if (m.error) throw new Error(m.error.message);
  for (const r of (m.data ?? []) as Record<string, unknown>[]) {
    if (r.tutor_id !== tutorId || typeof r.battle_id !== 'string' || !OPEN.includes(r.status as MatchStatus)) continue;
    open.set(r.battle_id, { id: String(r.id), status: r.status as MatchStatus, minutes: matchMinutesOf({ coreStages: Number(r.core_stages), stageMs: Number(r.stage_ms) }) });
  }

  return own.map((row) => {
    const b = battleFromRow(row as Parameters<typeof battleFromRow>[0]);
    return {
      id: b.id,
      code: b.code,
      title: (b.topic || 'Bài học').slice(0, 120),
      game: resolveGameMode(b.config),
      level: normalizeLevel(b.config.level),
      questionCount: b.questions.length,
      createdAt: typeof row.created_at === 'string' ? row.created_at : null,
      match: open.get(b.id) ?? null,
    };
  });
}

/** GET /api/battles/mine, with its dependencies passed in (tested without a database). */
export function myBattlesHandler(deps: { tutor(req: Request): Promise<{ id: string } | null>; db(): DbLike | null; limit?(tutorId: string): boolean }) {
  return async function GET(req: Request): Promise<Response> {
    const tutor = await deps.tutor(req);
    if (!tutor) return Response.json({ error: 'Cần đăng nhập tài khoản gia sư.' }, { status: 401 });
    if (deps.limit && !deps.limit(tutor.id)) return Response.json({ error: 'Quá nhiều yêu cầu.' }, { status: 429 });
    const db = deps.db();
    if (!db) return Response.json({ error: 'Chưa cấu hình Supabase.' }, { status: 503 });
    try {
      return Response.json({ battles: await listTutorBattles(db, tutor.id) }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (e) {
      console.error('my battles failed:', e instanceof Error ? e.message : String(e));
      return Response.json({ error: 'Không tải được danh sách đấu trường.' }, { status: 500 });
    }
  };
}
