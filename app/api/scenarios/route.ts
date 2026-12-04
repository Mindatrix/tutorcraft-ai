import { isGameMode } from '../../../src/engine';
import { clientKey, rateLimit } from '../../../src/server/rateLimit';
import { listScenarios } from '../../../src/server/scenarios';
import { isGameOn, playableMatchGame } from '../../../src/config/gameFlags';

/** Story scenarios for the Studio's world picker: GET /api/scenarios?game=dino_journey */
export async function GET(req: Request) {
  const limit = rateLimit(`scenarios:${clientKey(req)}`, 120, 60_000);
  if (!limit.ok) return Response.json({ error: 'Too many requests' }, { status: 429 });
  const game = new URL(req.url).searchParams.get('game');
  if (game && !isGameMode(game)) return Response.json({ error: 'Game không hợp lệ.' }, { status: 400 });
  // Only games that are switched on (config/gameFlags): a switched-off game has no scenarios to pick.
  if (game && !playableMatchGame(game)) return Response.json({ scenarios: [] }, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
  const scenarios = (await listScenarios(game && isGameMode(game) ? game : undefined)).filter((s) => isGameOn(s.game));
  return Response.json({ scenarios }, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
}
