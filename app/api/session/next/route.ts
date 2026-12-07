import { clientKey, rateLimit } from '../../../../src/server/rateLimit';
import { SESSION_HEADER, sessionErrorResponse, sessions } from '../../../../src/server/sessions';

/**
 * Đấu Boss (owner, 06/12/2026): the student tapped past the answer feedback, so question
 * `questionId` opens now instead of after the usual feedback time. The server records the moment
 * (its own clock, never sooner than a short minimum after the answer). Safe to repeat.
 * Reply: { open } — false means it is not the next question (the client waits the usual time).
 */
export async function POST(req: Request) {
  const token = req.headers.get(SESSION_HEADER) ?? '';
  const byToken = rateLimit(`next-token:${token.slice(-24)}`, 60, 60_000);
  const byIp = rateLimit(`next-ip:${clientKey(req)}`, 1000, 60_000);
  if (!byToken.ok || !byIp.ok) return Response.json({ error: 'Quá nhiều yêu cầu.' }, { status: 429 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Body không phải JSON hợp lệ.' }, { status: 400 });
  }
  try {
    const res = await sessions.next(token, body.questionId);
    return Response.json(res, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return sessionErrorResponse(e);
  }
}
