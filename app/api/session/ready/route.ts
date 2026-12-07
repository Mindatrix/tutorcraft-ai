import { clientKey, rateLimit } from '../../../../src/server/rateLimit';
import { SESSION_HEADER, sessionErrorResponse, sessions } from '../../../../src/server/sessions';

/**
 * Cast flow (Câu Cá Trại Hè, solo / demo): the student cast the line for question `index`, so the
 * server serves it and starts its clock now. Repeating the call returns the same question and keeps
 * the first cast time, so a lost reply or a double tap is safe to retry.
 */
export async function POST(req: Request) {
  const token = req.headers.get(SESSION_HEADER) ?? '';
  const byToken = rateLimit(`ready-token:${token.slice(-24)}`, 60, 60_000);
  const byIp = rateLimit(`ready-ip:${clientKey(req)}`, 1000, 60_000);
  if (!byToken.ok || !byIp.ok) return Response.json({ error: 'Quá nhiều yêu cầu.' }, { status: 429 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Body không phải JSON hợp lệ.' }, { status: 400 });
  }
  try {
    const view = await sessions.ready(token, body.index);
    return Response.json({ view }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return sessionErrorResponse(e);
  }
}
