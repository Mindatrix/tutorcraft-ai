import { clientKey, rateLimit } from '../../../../src/server/rateLimit';
import { SESSION_HEADER, sessionErrorResponse, sessions } from '../../../../src/server/sessions';

/**
 * Cờ vua (PR 4b): the student's move, or a draw offer / resignation.
 * Body: { action: 'move', ply, uci } (ply = half-turns the device saw; uci like "e2e4", a promotion
 * without its piece is a Queen), { action: 'draw' } or { action: 'resign' }.
 * The server checks the move with chess.ts and writes the bot's turn with it. A repeat (an older
 * ply) answers the current state; a wrong ply or a move against the rules = 409.
 */
export async function POST(req: Request) {
  const token = req.headers.get(SESSION_HEADER) ?? '';
  const byToken = rateLimit(`move-token:${token.slice(-24)}`, 120, 60_000);
  const byIp = rateLimit(`move-ip:${clientKey(req)}`, 1500, 60_000);
  const burst = rateLimit(`move-burst:${token.slice(-24)}`, 5, 1000);
  if (!burst.ok || !byToken.ok || !byIp.ok) return Response.json({ error: 'Quá nhiều yêu cầu.' }, { status: 429 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Body không phải JSON hợp lệ.' }, { status: 400 });
  }
  const action = body.action ?? 'move';
  try {
    if (action === 'move') return Response.json(await sessions.chessMove(token, { ply: body.ply, uci: body.uci }), { headers: { 'Cache-Control': 'no-store' } });
    if (action === 'draw' || action === 'resign') return Response.json(await sessions.chessOffer(token, action), { headers: { 'Cache-Control': 'no-store' } });
    return Response.json({ error: 'Thao tác không hợp lệ.' }, { status: 400 });
  } catch (e) {
    return sessionErrorResponse(e);
  }
}
