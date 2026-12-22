import { isDemoBattleId, normalizeBattleCode } from '../../../src/engine';
import { loadBattleByCode } from '../../../src/server/battles';
import { clientKey, rateLimit, rateLimitFor } from '../../../src/server/rateLimit';
import { matches } from '../../../src/server/matches';
import { SESSION_HEADER, sessionErrorResponse, sessions } from '../../../src/server/sessions';
import { linkedAccount } from '../../../src/server/studentLink';
import { studentAccounts } from '../../../src/server/studentRoutes';
// Chơi một mình từ Bài (PR S1): its own lines, added only.
import { loadBattleCached } from '../../../src/server/battles';
import { soloAccountFor } from '../../../src/server/soloLesson';
import { lessonStores } from '../../../src/server/lessonStoreDb';
import { COOKIE_NAME, readCookie } from '../../../src/server/studentAccounts';

/** Start a battle session. Returns an AES-256-GCM sealed token and the first question (no answer). */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Body không phải JSON hợp lệ.' }, { status: 400 });
  }
  // 150/min per IP: a whole class joins from one school Wi-Fi at once. A demo battle is counted in
  // memory (no Supabase call); everything else in Supabase as before.
  const demo = typeof body.battleId === 'string' && isDemoBattleId(body.battleId);
  const limit = await rateLimitFor(demo, `session-start${demo ? '-demo' : ''}:${clientKey(req)}`, 150, 60_000);
  if (!limit.ok) return Response.json({ error: `Quá nhiều yêu cầu. Thử lại sau ${limit.retryAfterSec}s.` }, { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } });
  try {
    let battleId = typeof body.battleId === 'string' ? body.battleId.slice(0, 64) : '';
    const code = normalizeBattleCode(body.code);
    if (!battleId && code) battleId = (await loadBattleByCode(code))?.id ?? '';
    if (!battleId) return Response.json({ error: 'Không tìm thấy đấu trường.' }, { status: 404 });
    // Chơi một mình: a lesson's hidden battle plays only as the signed-in student of its class.
    const solo = isDemoBattleId(battleId) ? null : ((await loadBattleCached(battleId).catch(() => null))?.soloLesson ?? null);
    if (solo) {
      const who = await soloAccountFor(readCookie(req.headers.get('cookie'), COOKIE_NAME), solo, { accounts: studentAccounts(), lessons: lessonStores()?.lessons ?? null });
      if (!who.ok) return Response.json({ error: who.error }, { status: who.status, headers: { 'Cache-Control': 'no-store' } });
      const res = await sessions.start({ battleId, variant: body.variant, nickname: body.nickname, avatar: body.avatar, studentKey: body.studentKey, castFlow: body.castFlow, account: who.account });
      return Response.json(res, { headers: { 'Cache-Control': 'no-store' } });
    }
    // Signed in (tc_student) and joining their own tutor's open class match: play as the account.
    const account = isDemoBattleId(battleId) ? null : await linkedAccount(req, battleId, { accounts: studentAccounts, openMatch: (id) => matches().openWithTutor(id) });
    const res = await sessions.start({ battleId, variant: body.variant, nickname: body.nickname, avatar: body.avatar, studentKey: body.studentKey, castFlow: body.castFlow, account, ...{ tryArena: body.tryArena }, ...{ tryBanhMi: body.tryBanhMi }, ...{ tryFieldClaim: body.tryFieldClaim }, ...{ tryChess: body.tryChess } });
    return Response.json(res, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return sessionErrorResponse(e);
  }
}

/** Resume: current state + current question for a session token. */
export async function GET(req: Request) {
  const token = req.headers.get(SESSION_HEADER);
  const limit = rateLimit(`session-get:${clientKey(req)}`, 300, 60_000);
  if (!limit.ok) return Response.json({ error: 'Too many requests' }, { status: 429 });
  try {
    return Response.json({ view: await sessions.current(token) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return sessionErrorResponse(e);
  }
}
