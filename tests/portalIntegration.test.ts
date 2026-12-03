import { describe, it } from 'node:test';
import * as assert from 'node:assert';
import { GAME_MODES, GameMode, createQuestNodeMachineState, traverseStabilizedPortal, type MultiverseQuestRoute } from '../src/engine';
import { connectMatch } from '../src/client/matchChannel';
import { MemoryBroadcaster, signMatchMessage } from '../src/server/matchBroadcast';
import { MemoryMatchStore } from '../src/server/matchStore';
import { createMatchService, MatchError } from '../src/server/matchService';
import { portalResonanceTask } from '../src/server/matches';
import type { LoadedBattle } from '../src/server/battles';
import { readFileSync } from 'node:fs';

// PR #6 integration (03/11): the quest machine's portal step (PORTAL_STABILIZED → WARP_TRANSITION)
// and squad resonance from server-graded attempts reaching every device. The positional audio and
// Rapier walk-through tests went with the 3D scenes (03/12/2026).

describe('portal step of the quest machine', () => {
  it('the quest machine goes PORTAL_STABILIZED → WARP_TRANSITION → next room, same WebGL context', () => {
    const quests = JSON.parse(readFileSync('content/multiverse_quests.json', 'utf8')) as { routes: MultiverseQuestRoute[] };
    const [mv1, mv2] = quests.routes;
    const st = { ...createQuestNodeMachineState({ routeId: 'mv-01', nextRouteId: 'mv-02' }), stage: 'PORTAL_STABILIZED' as const };
    const next = traverseStabilizedPortal(st, mv2);
    assert.ok(next.history.includes('WARP_TRANSITION'));
    assert.strictEqual(next.stage, 'EXPLORATION');
    assert.strictEqual(next.routeId, 'mv-02');
    assert.strictEqual(next.webglContextId, st.webglContextId);
    assert.strictEqual(next.webglContextResetCount, 0);
    assert.strictEqual(mv1.next, 'mv-02');
    // Not stabilised: nothing happens.
    const locked = createQuestNodeMachineState({ routeId: 'mv-01', nextRouteId: 'mv-02' });
    assert.strictEqual(traverseStabilizedPortal(locked, mv2), locked);
  });
});

describe('PORTAL_RESONANCE_UPDATE reaches every device', () => {
  it('only server-graded, accepted attempts of a Multiverse class match feed the quorum', () => {
    const ctx = { matchId: 'm1', sessionId: 's1', game: 'multiverse_portal' };
    const reply = { accepted: true, targetId: 'mv01_stone_although', score: 91, passed: true };
    assert.strictEqual(typeof portalResonanceTask(ctx, reply, 'shadow'), 'function');
    assert.strictEqual(portalResonanceTask({ ...ctx, game: 'kayak_rush' }, reply, 'shadow'), null);
    assert.strictEqual(portalResonanceTask({ ...ctx, matchId: null }, reply, 'shadow'), null);
    assert.strictEqual(portalResonanceTask(ctx, { ...reply, accepted: false }, 'shadow'), null);
  });

  it('a device applies the signed resonance update (quorum progress), drops forged ones', async () => {
    const radio = new MemoryBroadcaster();
    const battle = { id: 'b-mv', code: 'MV1', tutorId: 't1', config: { scenario: GAME_MODES[GameMode.MULTIVERSE_PORTAL_RPG].scenarios[0], gameMode: GameMode.MULTIVERSE_PORTAL_RPG, scenarioKey: 'mv-01', level: 3, classCode: 'L5' } } as unknown as LoadedBattle;
    const svc = createMatchService({
      store: new MemoryMatchStore(),
      broadcaster: radio,
      loadBattle: async () => battle,
      session: async (t) => {
        const i = String(t).replace('tok', '');
        if (!/^\d+$/.test(i)) throw new MatchError(401, 'bad');
        return { id: `s${i}`, battleId: 'b-mv', studentKey: `k${i}`, nickname: `Em ${i}`, avatar: '🚀' };
      },
    });
    const fake: typeof fetch = async (input, init) => {
      const token = new Headers(init?.headers).get('x-battle-session');
      try {
        const body = String(input).endsWith('/join') ? await svc.join(token) : await svc.state(token);
        return new Response(JSON.stringify(body), { status: 200 });
      } catch (e) {
        return new Response(JSON.stringify({ error: (e as Error).message }), { status: (e as MatchError).status ?? 500 });
      }
    };
    const { view } = await svc.create('t1', 'b-mv');
    const conn = await connectMatch({ token: 'tok1', fetch: fake, supabase: null, events: null, pollMs: 60_000 });
    try {
      for (const i of [2, 3, 4, 5]) await svc.join(`tok${i}`);
      await svc.control('t1', view.id, 'start');
      for (const m of radio.sent) await conn.receive(m);
      // 5 students → 3 needed. Two speak (server-graded).
      for (const sid of ['s1', 's2']) {
        await svc.recordPortalResonance({ matchId: view.id, studentId: sid, targetId: 'mv01_stone_although', mode: 'shadow', score: 90, passed: true });
      }
      const updates = radio.sent.filter((x) => JSON.parse(x.b).t === 'portal_resonance');
      assert.strictEqual(updates.length, 2);
      for (const u of updates) assert.strictEqual(await conn.receive(u), true);
      const pr = conn.snapshot().portalResonance!;
      assert.strictEqual(pr.type, 'PORTAL_RESONANCE_UPDATE');
      assert.strictEqual(pr.quorum.squadSize, 5);
      assert.strictEqual(pr.quorum.requiredVocalizations, 3);
      assert.strictEqual(pr.quorum.completedCount, 2);
      assert.strictEqual(pr.quorum.stabilized, false);
      // A forged "stabilised" message (edited text, old signature) is dropped.
      const last = updates.at(-1)!;
      const forged = { ...last, b: last.b.replace('"stabilized":false', '"stabilized":true') };
      assert.strictEqual(await conn.receive(forged), false);
      // Third student → stabilised on every device.
      await svc.recordPortalResonance({ matchId: view.id, studentId: 's3', targetId: 'mv01_stone_although', mode: 'dictate', score: 100, passed: true });
      assert.strictEqual(await conn.receive(radio.sent.at(-1)!), true);
      assert.strictEqual(conn.snapshot().portalResonance!.quorum.stabilized, true);
      // Unsigned / foreign-match messages never count.
      assert.strictEqual(await conn.receive(signMatchMessage({ m: 'other', s: 1e9, t: 'portal_resonance', at: 0, d: {} })), false);
    } finally {
      conn.close();
    }
  });
});
