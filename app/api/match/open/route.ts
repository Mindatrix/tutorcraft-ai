import { matchErrorResponse, matches } from '../../../../src/server/matches';
import { clientKey, rateLimit } from '../../../../src/server/rateLimit';

/**
 * Student lobby (before any session): is a class match of this battle open? ?battleId=<uuid>.
 * Answers only { open, status, minutes }: nothing about who plays or how they do.
 */
export async function GET(req: Request) {
  if (!rateLimit(`match-open:${clientKey(req)}`, 600, 60_000).ok) return Response.json({ error: 'Quá nhiều yêu cầu.' }, { status: 429 });
  try {
    const id = new URL(req.url).searchParams.get('battleId') ?? '';
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return Response.json({ open: false }, { headers: { 'Cache-Control': 'no-store' } });
    const res = await matches().openFor(id);
    return Response.json(res, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return matchErrorResponse(e);
  }
}
