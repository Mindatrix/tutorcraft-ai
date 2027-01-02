import { matchErrorResponse, matches } from '../../../../src/server/matches';
import { clientKey, rateLimit } from '../../../../src/server/rateLimit';
import { linkedAccount } from '../../../../src/server/studentLink';
import { studentAccounts } from '../../../../src/server/studentRoutes';

/**
 * Student lobby (before any session): is a class match of this battle open? ?battleId=<uuid>.
 * Answers only { open, status, minutes, account }: nothing about who plays or how they do. `account`
 * is this device's own sign-in ({ nickname, className }) when it will be linked to the match.
 */
export async function GET(req: Request) {
  if (!rateLimit(`match-open:${clientKey(req)}`, 600, 60_000).ok) return Response.json({ error: 'Quá nhiều yêu cầu.' }, { status: 429 });
  try {
    const id = new URL(req.url).searchParams.get('battleId') ?? '';
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return Response.json({ open: false }, { headers: { 'Cache-Control': 'no-store' } });
    const { tutorId, ...res } = await matches().openWithTutor(id);
    // A signed-in student of this tutor's class sees whose name they will play under (never the tutor).
    const linked = res.open ? await linkedAccount(req, id, { accounts: studentAccounts, openMatch: async () => ({ open: true, tutorId }) }) : null;
    return Response.json({ ...res, account: linked ? { nickname: linked.nickname, className: linked.className } : null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return matchErrorResponse(e);
  }
}
