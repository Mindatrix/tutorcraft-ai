import { describe, it } from 'node:test';
import * as assert from 'node:assert';
import * as E from '../src/engine';
import { createSessionService, SessionError } from '../src/server/sessionService';
import { MemorySessionStore, SupabaseSessionStore, type SessionRecord } from '../src/server/sessionStore';
import { createRewardService } from '../src/server/rewardService';
import { MemoryCoinStore } from '../src/server/coinStore';
import type { LoadedBattle } from '../src/server/battles';
import type { SupabaseClient } from '@supabase/supabase-js';

// Answer speed (owner, 06/12/2026):
//  - Đấu Boss: the student may tap past the 1.4 s feedback; the server records the tap and starts the
//    next question's clock then (never sooner than TAP_MIN_MS after the answer); no tap = as before;
//  - the server keeps its own copy of a session row so an answer needs no read first; a copy that is
//    behind never writes twice and never loses an answer;
//  - demo rate limits stay in memory (no Supabase call).

const T0 = 70_000_000;

function battle(over: Partial<LoadedBattle['config']> = {}, n = 6): LoadedBattle {
  const questions = E.fallbackPayload(n, 'speed').questions.map((q, i) => ({ ...q, id: i + 1, type: 'mcq' as const }));
  return { id: 'speed-1', code: 'SPEED1', topic: 'Speed', config: { ...E.DEMO_CONFIG, level: 3, classCode: 'L5S', ...over }, boss: E.DEMO_BOSS, questions, tutorName: 'Cô Lan' };
}

/** A store like the Supabase one: a process copy for peek(), counted reads. */
class CopyStore extends MemorySessionStore {
  copies = new Map<string, SessionRecord>();
  reads = 0;
  async create(rec: SessionRecord) {
    await super.create(rec);
    this.copies.set(rec.id, structuredClone(rec));
  }
  async get(id: string) {
    this.reads++;
    const r = await super.get(id);
    if (r) this.copies.set(id, structuredClone(r));
    return r;
  }
  async update(rec: SessionRecord, expectedVersion: number) {
    const ok = await super.update(rec, expectedVersion);
    if (ok) this.copies.set(rec.id, structuredClone({ ...rec, version: expectedVersion + 1 }));
    else this.copies.delete(rec.id);
    return ok;
  }
  peek(id: string) {
    const c = this.copies.get(id);
    return c ? structuredClone(c) : null;
  }
}

function service(b: LoadedBattle, store: MemorySessionStore = new CopyStore()) {
  let clock = T0;
  const svc = createSessionService({
    loadBattle: async (id) => (id === b.id ? b : null),
    storeFor: () => store,
    persistResult: async () => true,
    classSchedule: async () => null,
    now: () => clock,
  });
  const start = (castFlow?: boolean) => svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow });
  const recOf = async (token: string) => (await (store as MemorySessionStore).get((await svc.student(token)).id))!;
  return { svc, store, start, recOf, at: (ms: number) => void (clock = T0 + ms) };
}

const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
  const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
  return q.options!.indexOf(src.options[src.correct_idx]);
};

describe('Đấu Boss: tap past the feedback', () => {
  it('the next question opens at the tap; no tap keeps FEEDBACK_MS', async () => {
    const b = battle();
    // No tap: answered at 10 s, next answered at 12 s → 2000 − 1400 = 600 ms.
    const a = service(b);
    const s1 = await a.start();
    a.at(10_000);
    const r1 = await a.svc.act(s1.token, { kind: 'answer', questionId: s1.view.question!.id, chosenIdx: rightOf(b, s1.view.question!) });
    a.at(12_000);
    const r2 = await a.svc.act(s1.token, { kind: 'answer', questionId: r1.view.question!.id, chosenIdx: rightOf(b, r1.view.question!) });
    assert.strictEqual(Math.round(r2.afterAnswer!.answers[1].timeMs), 600);

    // Tap at 10.5 s: counted from the tap → 1500 ms.
    const t = service(b);
    const s2 = await t.start();
    t.at(10_000);
    const q1 = await t.svc.act(s2.token, { kind: 'answer', questionId: s2.view.question!.id, chosenIdx: rightOf(b, s2.view.question!) });
    t.at(10_500);
    assert.deepStrictEqual(await t.svc.next(s2.token, q1.view.question!.id), { open: true });
    t.at(10_600);
    assert.deepStrictEqual(await t.svc.next(s2.token, q1.view.question!.id), { open: true }, 'safe to repeat');
    t.at(12_000);
    const q2 = await t.svc.act(s2.token, { kind: 'answer', questionId: q1.view.question!.id, chosenIdx: rightOf(b, q1.view.question!) });
    assert.strictEqual(Math.round(q2.afterAnswer!.answers[1].timeMs), 1_500);
    const log = (await t.recOf(s2.token)).log;
    assert.deepStrictEqual(log.map((e) => e.t), ['answer', 'next', 'answer'], 'one tap entry, the repeat writes nothing');
  });

  it('never sooner than TAP_MIN_MS after the answer, never later than FEEDBACK_MS', () => {
    const b = battle();
    const ctx = { questions: b.questions, config: b.config, scaling: E.computeScaling(b.config, b.questions.length), boss: b.boss };
    const q1 = b.questions[0];
    const ans = { t: 'answer' as const, qid: q1.id, chosen: q1.correct_idx, at: T0 + 10_000 };
    const rb = (log: E.SessionLogEntry[]) => E.rebuildSession(ctx, T0, log);
    const q2 = rb([ans]).state;
    const qid2 = b.questions[q2.idx].id;
    assert.strictEqual(rb([ans]).issuedAt, T0 + 10_000 + E.FEEDBACK_MS, 'old logs: unchanged');
    assert.strictEqual(rb([ans, { t: 'next', qid: qid2, at: T0 + 10_050 }]).issuedAt, T0 + 10_000 + E.TAP_MIN_MS);
    assert.strictEqual(rb([ans, { t: 'next', qid: qid2, at: T0 + 10_700 }]).issuedAt, T0 + 10_700);
    assert.strictEqual(rb([ans, { t: 'next', qid: qid2, at: T0 + 30_000 }]).issuedAt, T0 + 10_000 + E.FEEDBACK_MS);
    // Only the first tap counts; a tap for another question changes nothing.
    assert.strictEqual(rb([ans, { t: 'next', qid: qid2, at: T0 + 10_700 }, { t: 'next', qid: qid2, at: T0 + 10_400 }]).issuedAt, T0 + 10_700);
    assert.strictEqual(rb([ans, { t: 'next', qid: 999, at: T0 + 10_500 }]).issuedAt, T0 + 10_000 + E.FEEDBACK_MS);
    // Before the first answer there is nothing to tap past.
    const first = E.appendEntry(ctx, T0, [], { t: 'next', qid: q1.id, at: T0 + 100 });
    assert.strictEqual(first.ok, false);
  });

  it('a tap then a quick answer is not flagged by anti-cheat (timings start at the tap)', async () => {
    const b = battle();
    const t = service(b);
    const { token, view } = await t.start();
    let q = view.question!;
    let at = 0;
    for (let i = 0; i < b.questions.length; i++) {
      at += 4_000;
      t.at(at);
      const r = await t.svc.act(token, { kind: 'answer', questionId: q.id, chosenIdx: rightOf(b, q) });
      if (r.view.state.phase === 'result') break;
      at += E.TAP_MIN_MS + 50;
      t.at(at);
      await t.svc.next(token, r.view.question!.id);
      q = r.view.question!;
    }
    const rec = await t.recOf(token);
    const ctx = { questions: b.questions, config: b.config, scaling: E.computeScaling(b.config, b.questions.length), boss: b.boss };
    const timings = E.rebuildSession(ctx, rec.startedAt, rec.log).timings;
    assert.ok(timings.every((x) => x.elapsedMs >= 0));
    assert.strictEqual(E.assessTimings(timings).flagged, false);
  });

  it('only solo / demo Boss: not in a game world, the standard test, or the cast flow', async () => {
    for (const [over, castFlow] of [[{ gameMode: E.GameMode.RIVER_FISHING }, true], [{ gameMode: E.GameMode.RIVER_FISHING }, false], [{ mode: 'standard' as const }, false]] as const) {
      const b = battle(over);
      const t = service(b);
      const { token, view } = await t.start(castFlow);
      const v = castFlow ? await t.svc.ready(token, 0) : view;
      t.at(5_000);
      const r = await t.svc.act(token, { kind: 'answer', questionId: v.question!.id, chosenIdx: rightOf(b, v.question!) });
      t.at(5_500);
      await assert.rejects(t.svc.next(token, r.view.question?.id ?? 2), (e: SessionError) => e.status === 400, JSON.stringify(over));
    }
  });

  it('a stale question id is refused, not recorded (the client then waits the usual time)', async () => {
    const b = battle();
    const t = service(b);
    const { token, view } = await t.start();
    t.at(5_000);
    await t.svc.act(token, { kind: 'answer', questionId: view.question!.id, chosenIdx: 0 });
    t.at(5_500);
    assert.deepStrictEqual(await t.svc.next(token, view.question!.id), { open: false });
    assert.deepStrictEqual((await t.recOf(token)).log.map((e) => e.t), ['answer']);
  });

  it('class sessions never take a tap (they follow the shared schedule)', async () => {
    const b = { ...battle({}, 20), id: 'class-boss' };
    const time: E.MatchTime = { status: 'running', startedAt: T0, pausedAt: null, pausedMs: 0, endedAt: null, stageMs: 300_000, coreStages: 6, extraStages: 2, extended: false };
    let clock = T0;
    const store = new MemorySessionStore();
    const svc = createSessionService({
      loadBattle: async (id) => (id === b.id ? b : null),
      storeFor: () => store,
      persistResult: async () => 'skipped',
      classSchedule: async (id) => (id === 'm1' ? { time, seedKey: 'seed-x' } : null),
      now: () => clock,
    });
    const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an' });
    const r0 = (await store.get((await svc.student(token)).id))!;
    await store.update({ ...r0, matchId: 'm1' }, r0.version);
    clock = T0 + E.STAGE_INTRO_MS + 2_000;
    const v = await svc.current(token);
    await svc.act(token, { kind: 'answer', questionId: v.question!.id, chosenIdx: 0 });
    clock += 500;
    await assert.rejects(svc.next(token, v.question!.id + 1), (e: SessionError) => e.status === 400);
    const ctx = { questions: b.questions, config: b.config, scaling: E.computeScaling(b.config, b.questions.length), boss: b.boss };
    const sched: E.ClassSchedule = { time, plan: E.schedulePlanFor(time, 'seed-x', 20), studentId: 'x', level: 3 };
    const res = E.appendClassEntry(ctx, sched, T0, [], { t: 'next', qid: 1, at: clock }, clock);
    assert.deepStrictEqual([res.ok, !res.ok && res.status], [false, 400]);
  });
});

describe('session copy: no read before the write, never a double answer', () => {
  it('an answer uses the copy (no read) when it is current', async () => {
    const b = battle();
    const store = new CopyStore();
    const t = service(b, store);
    const { token, view } = await t.start();
    store.reads = 0;
    t.at(3_000);
    await t.svc.act(token, { kind: 'answer', questionId: view.question!.id, chosenIdx: rightOf(b, view.question!) });
    assert.strictEqual(store.reads, 0);
  });

  it('a copy that is behind: the answer is redone on a fresh read, written once', async () => {
    const b = battle();
    const store = new CopyStore();
    const t = service(b, store);
    const { token, view } = await t.start();
    const sid = (await t.svc.student(token)).id;
    const before = store.peek(sid)!;
    t.at(3_000);
    const r1 = await t.svc.act(token, { kind: 'answer', questionId: view.question!.id, chosenIdx: rightOf(b, view.question!) });
    // Another server instance wrote r1: this one still holds the copy from before.
    store.copies.set(sid, before);
    t.at(6_000);
    const r2 = await t.svc.act(token, { kind: 'answer', questionId: r1.view.question!.id, chosenIdx: rightOf(b, r1.view.question!) });
    assert.strictEqual(r2.afterAnswer!.answers.length, 2);
    // The same answer sent again with a copy that is behind: refused, never stored twice.
    store.copies.set(sid, before);
    await assert.rejects(t.svc.act(token, { kind: 'answer', questionId: view.question!.id, chosenIdx: 0 }), (e: SessionError) => e.status === 409);
    store.copies.set(sid, before);
    await assert.rejects(t.svc.act(token, { kind: 'answer', questionId: r1.view.question!.id, chosenIdx: 0 }), (e: SessionError) => e.status === 409);
    assert.deepStrictEqual((await t.recOf(token)).log.map((e) => e.t), ['answer', 'answer']);
  });

  it('cast flow ready on a copy that is behind returns the real question', async () => {
    const b = battle({ gameMode: E.GameMode.RIVER_FISHING });
    const store = new CopyStore();
    const t = service(b, store);
    const { token } = await t.start(true);
    const sid = (await t.svc.student(token)).id;
    const before = store.peek(sid)!;
    t.at(1_000);
    const v1 = await t.svc.ready(token, 0);
    store.copies.set(sid, before); // behind: the question is not served in the copy
    t.at(2_000);
    const again = await t.svc.ready(token, 0);
    assert.strictEqual(again.question?.id, v1.question?.id);
    assert.strictEqual(again.cast?.elapsedMs, 1_000, 'the first cast time is kept');
    assert.deepStrictEqual((await t.recOf(token)).log.map((e) => e.t), ['flow', 'ready']);
  });

  it('the golden marker is read in parallel with the write and used by the coin step', async () => {
    const b = battle();
    const t = service(b);
    const { token, view } = await t.start();
    const asked: number[] = [];
    t.at(3_000);
    const res = await t.svc.act(token, { kind: 'answer', questionId: view.question!.id, chosenIdx: rightOf(b, view.question!) }, undefined, async (a) => {
      asked.push(a.qid);
      return true;
    });
    assert.deepStrictEqual(asked, [view.question!.id]);
    assert.strictEqual(res.golden, true);
    const coins = new MemoryCoinStore();
    let has = 0;
    const orig = coins.has.bind(coins);
    coins.has = async (...args: Parameters<MemoryCoinStore['has']>) => (has++, orig(...args));
    const svc = createRewardService({ coins });
    const r = await svc.answer({ studentKey: 'k', sessionId: 's', matchId: null, qid: 1, correct: true, timeMs: 3000, rightInRow: 1, golden: true });
    assert.strictEqual(has, 0, 'no second read');
    assert.strictEqual(r.golden, true);
    assert.ok(r.awarded > 0);
    // A wrong answer never asks.
    t.at(6_000);
    await t.svc.act(token, { kind: 'answer', questionId: res.view.question!.id, chosenIdx: (rightOf(b, res.view.question!) + 1) % 4 }, undefined, async (a) => (asked.push(a.qid), true));
    assert.strictEqual(asked.length, 1);
  });
});

describe('Supabase session store: the write checks what the copy could miss', () => {
  function fakeDb(rows: number, failMatchOnce = false) {
    const calls: string[][] = [];
    const n = { rows };
    let failed = false;
    const db = {
      from() {
        const call: string[] = [];
        calls.push(call);
        const q = {
          update: () => (call.push('update'), q),
          eq: (c: string, v: unknown) => (call.push(`eq:${c}=${v}`), q),
          is: (c: string, v: unknown) => (call.push(`is:${c}=${v}`), q),
          select: async () => {
            if (failMatchOnce && !failed && call.some((c) => c.includes('match_id'))) {
              failed = true;
              return { data: null, error: { message: 'column battle_sessions.match_id does not exist' } };
            }
            return { data: Array.from({ length: n.rows }, () => ({ id: 's1' })), error: null };
          },
        };
        return q;
      },
    };
    return { db: db as unknown as SupabaseClient, calls, n };
  }
  const rec = (over: Partial<SessionRecord> = {}): SessionRecord => ({ id: 's1', battleId: 'b1', variant: null, studentKey: 'k', nickname: 'An', avatar: '🦊', startedAt: T0, log: [], status: 'active', flags: [], result: null, version: 3, team: null, matchId: null, ...over });

  it('version, match and team must still match; the copy follows the write', async () => {
    const { db, calls } = fakeDb(1);
    const store = new SupabaseSessionStore(db);
    assert.strictEqual(await store.update(rec(), 3), true);
    assert.deepStrictEqual(calls[0], ['update', 'eq:id=s1', 'eq:version=3', 'is:match_id=null', 'is:team=null']);
    assert.strictEqual(store.peek('s1')?.version, 4);
    await store.update(rec({ matchId: 'm1', team: 'A', version: 4 }), 4);
    assert.deepStrictEqual(calls[1], ['update', 'eq:id=s1', 'eq:version=4', 'eq:match_id=m1', 'eq:team=A']);
  });

  it('a refused write drops the copy (the next answer reads the row)', async () => {
    const { db, n } = fakeDb(1);
    const store = new SupabaseSessionStore(db);
    assert.strictEqual(await store.update(rec(), 3), true);
    assert.ok(store.peek('s1'));
    n.rows = 0;
    assert.strictEqual(await store.update(rec({ version: 4 }), 4), false);
    assert.strictEqual(store.peek('s1'), null);
  });

  it('a database without class matches (no match_id column) keeps working', async () => {
    const { db, calls } = fakeDb(1, true);
    const store = new SupabaseSessionStore(db);
    assert.strictEqual(await store.update(rec(), 3), true);
    assert.ok(!calls[1].some((c) => c.includes('match_id')));
  });
});

describe('demo rate limits stay in memory', () => {
  it('a demo answer guard makes no network call; a real one goes to Supabase', async () => {
    process.env.TUTORCRAFT_SESSION_SECRET ??= 'answer-speed-test-secret-0123456789abcdef';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-key';
    const realFetch = globalThis.fetch;
    let fetches = 0;
    globalThis.fetch = (async () => {
      fetches++;
      throw new Error('offline');
    }) as typeof fetch;
    try {
      const { answerGuard } = await import('../src/server/matches');
      const { seal } = await import('../src/server/crypto');
      const demo = seal({ sid: 'demo-sid', bid: E.DEMO_BATTLE_ID, exp: Date.now() + 60_000 });
      for (let i = 0; i < 3; i++) assert.strictEqual((await answerGuard(demo))?.ok, true);
      assert.strictEqual(fetches, 0);
      const real = seal({ sid: 'real-sid', bid: '7f1c0000-0000-4000-8000-000000000001', exp: Date.now() + 60_000 });
      assert.strictEqual((await answerGuard(real))?.ok, true, 'falls back to memory when Supabase is unreachable');
      assert.ok(fetches > 0);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
