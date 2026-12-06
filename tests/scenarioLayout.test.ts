import { describe, it } from 'node:test';
import * as assert from 'node:assert';
import { GET as layoutGet } from '../app/api/scenarios/layout/route';

// 03/11 live match: the scenario layout API (asset ids only). The 3D placement tests went with the
// 3D scenes (03/12/2026); the Dino Journey case went with the game (06/12/2026).

describe('GET /api/scenarios/layout', () => {
  it('gives the asset ids of a scenario, nothing else; 404 for an unknown one', async () => {
    const r = await layoutGet(new Request('http://x/api/scenarios/layout?id=kayak-01', { headers: { 'x-forwarded-for': '10.0.0.1' } }));
    assert.strictEqual(r.status, 200);
    const d = await r.json();
    assert.deepStrictEqual(Object.keys(d).sort(), ['asset_ids', 'game', 'id', 'stages', 'tags']);
    assert.strictEqual(d.game, 'kayak_rush');
    assert.ok(d.asset_ids.includes('kayak_boat'));
    assert.ok(d.stages.every((s: Record<string, unknown>) => Object.keys(s).sort().join() === 'assets,n'));
    const miss = await layoutGet(new Request('http://x/api/scenarios/layout?id=nope', { headers: { 'x-forwarded-for': '10.0.0.1' } }));
    assert.strictEqual(miss.status, 404);
  });
});
