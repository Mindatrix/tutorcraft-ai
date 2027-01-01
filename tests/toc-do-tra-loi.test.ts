import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../src/engine';
import type { LoadedBattle } from '../src/server/battles';
import type { SessionRecord, SessionStore } from '../src/server/sessionStore';

// Tốc độ trả lời (Đạt, 01/01/2027): the reply to an answer waits for at most one round of database
// calls (right or wrong); coins are added after the reply; a session played alone (no class match)
// is rate-limited in memory; the tap shows at once, right or wrong only from the server's verdict.
// Supabase is never called: a fake URL and a fetch mock stand in for it.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-key';

/** Rounds of database calls one after another: calls started together are one round. */
const rounds = { wave: 0, last: 0, rpc: 0, ops: [] as string[] };
function resetRounds() {
  rounds.wave = 0;
  rounds.last = 0;
  rounds.rpc = 0;
  rounds.ops = [];
}
async function dbCall<T>(name: string, run: () => T | Promise<T>): Promise<T> {
  const wave = rounds.last + 1;
  rounds.ops.push(name);
  await new Promise((r) => setTimeout(r, 15));
  rounds.wave = Math.max(rounds.wave, wave);
  rounds.last = Math.max(rounds.last, wave);
  return run();
}

const realFetch = globalThis.fetch;
const rpcOk = () => new Response(JSON.stringify([{ ok: true, retry_after_sec: 0 }]), { status: 200, headers: { 'content-type': 'application/json' } });

/** A database session store: each read and write one call; a copy kept like SupabaseSessionStore's. */
function slowStore(inner: SessionStore): SessionStore & { copies: Map<string, SessionRecord> } {
  const copies = new Map<string, SessionRecord>();
  return {
    copies,
    create: async (rec) => {
      await inner.create(rec);
      copies.set(rec.id, structuredClone(rec));
    },
    get: (id) =>
      dbCall('get', async () => {
        const r = await inner.get(id);
        if (r) copies.set(id, structuredClone(r));
        return r;
      }),
    countForBattle: (id) => inner.countForBattle(id),
    update: (rec, v) =>
      dbCall('update', async () => {
        const ok = await inner.update(rec, v);
        if (ok) copies.set(rec.id, structuredClone({ ...rec, version: v + 1 }));
        return ok;
      }),
    peek: (id) => (copies.has(id) ? structuredClone(copies.get(id)!) : null),
    listPending: (l, i) => inner.listPending(l, i),
  };
}

const BATTLE_ID = '7f1c0000-0000-4000-8000-00000000a0a0';
function battle(): LoadedBattle {
  const questions = E.fallbackPayload(8, 'toc-do').questions;
  return {
    id: BATTLE_ID,
    code: 'TOCDO1',
    topic: 'Tốc độ',
    config: { ...E.DEMO_CONFIG, mode: 'gamified', scenario: 'homework', gameMode: E.GameMode.BANH_MI_SHOP, level: 1, classCode: 'L5A' },
    boss: E.DEMO_BOSS,
    questions,
    tutorName: 'Cô Mai',
    tutorId: 't-toc-do',
  };
}

type Mods = {
  svc: typeof import('../src/server/sessionService');
  store: typeof import('../src/server/sessionStore');
  matches: typeof import('../src/server/matches');
  rewards: typeof import('../src/server/rewards');
  rate: typeof import('../src/server/rateLimit');
};
let m: Mods;

before(async () => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes('rate_limit_hit')) {
      rounds.rpc++;
      return dbCall('rpc', rpcOk);
    }
    throw new Error(`no network in tests: ${url}`);
  }) as typeof fetch;
  m = {
    svc: await import('../src/server/sessionService'),
    store: await import('../src/server/sessionStore'),
    matches: await import('../src/server/matches'),
    rewards: await import('../src/server/rewards'),
    rate: await import('../src/server/rateLimit'),
  };
});
after(() => {
  globalThis.fetch = realFetch;
});

async function setup() {
  const b = battle();
  const store = slowStore(new m.store.MemorySessionStore());
  const clock = { t: 9_000_000 };
  const svc = m.svc.createSessionService({ loadBattle: async () => b, storeFor: () => store, persistResult: async () => true, now: () => clock.t });
  const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true });
  /** The open question, its right option and a wrong one (reads not counted). */
  const next = async () => {
    const v0 = await svc.current(token);
    if (v0.cast?.awaitingCast) await svc.ready(token, v0.state.idx);
    const v = await svc.current(token);
    const q = v.question!;
    const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
    const right = q.options!.indexOf(src.options[src.correct_idx]);
    clock.t += 5000;
    resetRounds();
    return { q, right, wrong: (right + 1) % q.options!.length };
  };
  const golden: E.GameMode[] = [];
  const prefetch = () => dbCall('golden', () => (golden.push(E.GameMode.BANH_MI_SHOP), false));
  const answer = (qid: number, chosenIdx: number) => svc.act(token, { kind: 'answer', questionId: qid, chosenIdx }, (matchId) => m.matches.answerGuard(token, matchId), prefetch);
  return { svc, store, token, next, answer, clock };
}

describe('Tốc độ trả lời: database rounds before the reply', () => {
  it('played alone: a right answer and a wrong one each wait for one round; no rate_limit_hit', async () => {
    const s = await setup();
    const a = await s.next();
    const right = await s.answer(a.q.id, a.right);
    assert.equal(right.scored?.correct, true);
    assert.ok(rounds.wave <= 1, `right answer: ${rounds.wave} rounds (${rounds.ops.join(', ')})`);
    assert.equal(rounds.rpc, 0, 'no durable rate limit for a session played alone');
    assert.ok(rounds.ops.includes('golden'), 'the golden read runs in the same round as the write');

    const b = await s.next();
    const wrong = await s.answer(b.q.id, b.wrong);
    assert.equal(wrong.scored?.correct, false);
    assert.ok(rounds.wave <= 1, `wrong answer: ${rounds.wave} rounds (${rounds.ops.join(', ')})`);
    assert.equal(rounds.rpc, 0);
  });

  it('in a class match: rate_limit_hit still runs (in the same round as the read), as before', async () => {
    const s = await setup();
    const a = await s.next();
    const rec = (await s.store.get([...s.store.copies.keys()][0]))!;
    assert.ok(await s.store.update({ ...rec, matchId: 'm-lop-1' }, rec.version));
    resetRounds();
    await s.answer(a.q.id, a.right);
    assert.ok(rounds.rpc >= 1, 'a class session keeps the durable check');
    assert.ok(rounds.wave <= 2);
  });

  it('no copy of the session here (another server): not known, so the durable check as before', async () => {
    const s = await setup();
    const a = await s.next();
    s.store.copies.clear();
    resetRounds();
    await s.answer(a.q.id, a.right);
    assert.ok(rounds.rpc >= 1);
  });

  it('the copy said "alone" but the row has a class match since: the durable check after all', async () => {
    const s = await setup();
    const a = await s.next();
    const id = [...s.store.copies.keys()][0];
    const stale = s.store.copies.get(id)!;
    // Another server links the session to a class match (the row changes, not this copy).
    const row = (await s.store.get(id))!;
    assert.ok(await s.store.update({ ...row, matchId: 'm-lop-2' }, row.version));
    s.store.copies.set(id, stale);
    resetRounds();
    // The write on the stale copy is refused (version), the fresh read shows the match: durable check.
    await s.answer(a.q.id, a.right).catch(() => null);
    assert.ok(rounds.rpc >= 1);
  });
});

describe('Tốc độ trả lời: coins after the reply', () => {
  const graded = (battleId: string, studentKey: string, qid: number, correct = true) => ({
    battleId,
    sessionId: `s-${studentKey}`,
    studentKey,
    matchId: null,
    scored: { correct },
    streak: { qid, timeMs: 3000, rightInRow: 1 },
    golden: false,
  });

  it('the reply carries the coins by the rule, with no database call; wrong = 0', () => {
    const q = m.rewards.answerCoinsQuote(graded('demo-kayak_rush', 'k-quote', 1));
    assert.deepEqual(q, { total: 15, fast: 5, multiplier: 1, golden: false, later: true });
    assert.equal(m.rewards.answerCoinsQuote(graded('demo-kayak_rush', 'k-quote', 2, false))?.total, 0);
  });

  it('the route replies first and adds the coins in after(); never awaited before the reply', () => {
    const route = readFileSync('app/api/session/answer/route.ts', 'utf8');
    assert.match(route, /const coins = answerCoinsQuote\(res\);\n\s+if \(coins && coins\.total > 0\) after\(\(\) => answerCoinsLater\(res\)\);/);
    assert.doesNotMatch(route, /await answerCoins/);
    assert.match(route, /\(matchId\) => answerGuard\(token, matchId\)/);
  });

  it('added once: sent again, the same answer pays nothing more', async () => {
    const key = `k-twice-${Date.now()}`;
    await m.rewards.answerCoinsLater(graded('demo-kayak_rush', key, 1));
    const once = await m.rewards.demoRewards().balance(key);
    assert.ok(once > 0);
    await m.rewards.answerCoinsLater(graded('demo-kayak_rush', key, 1));
    assert.equal(await m.rewards.demoRewards().balance(key), once);
  });

  it('coin_apply failing: no throw, logged with the session and the question', async () => {
    const svc = m.rewards.demoRewards();
    const real = svc.answer;
    const errors: string[] = [];
    const realError = console.error;
    console.error = (...a: unknown[]) => void errors.push(a.map(String).join(' '));
    svc.answer = async () => {
      throw new Error('coin_apply down');
    };
    try {
      await assert.doesNotReject(m.rewards.answerCoinsLater(graded('demo-kayak_rush', 'k-fail', 7)));
    } finally {
      svc.answer = real;
      console.error = realError;
    }
    assert.equal(errors.length, 1);
    assert.match(errors[0], /session s-k-fail, question 7/);
  });
});

describe('Tốc độ trả lời: the limits stay', () => {
  it('5 answers a second per student, in the route, before anything else', () => {
    const route = readFileSync('app/api/session/answer/route.ts', 'utf8');
    assert.match(route, /rateLimit\(`answer-burst:\$\{token\.slice\(-24\)\}`, 5, 1000\)/);
    const key = `burst-${Date.now()}`;
    for (let i = 0; i < 5; i++) assert.equal(m.rate.rateLimit(key, 5, 1000).ok, true, `answer ${i + 1}`);
    assert.equal(m.rate.rateLimit(key, 5, 1000).ok, false, 'the 6th in a second is refused');
  });

  it('played alone, the memory limit still refuses past 60 a minute', async () => {
    const { seal } = await import('../src/server/crypto');
    const token = seal({ sid: `alone-${Date.now()}`, bid: BATTLE_ID, exp: Date.now() + 60_000 });
    resetRounds();
    for (let i = 0; i < 60; i++) assert.equal((await m.matches.answerGuard(token, null))?.ok, true);
    assert.equal((await m.matches.answerGuard(token, null))?.ok, false);
    assert.equal(rounds.rpc, 0);
    assert.equal((await m.matches.answerGuard(token, 'm-lop'))?.ok, true);
    assert.ok(rounds.rpc >= 1, 'in a class match: the RPC');
  });
});

describe('Tốc độ trả lời: the tap shows at once, right or wrong only from the server', () => {
  const src = (f: string) => readFileSync(f, 'utf8');
  const BATTLE = src('src/components/BattleArena.tsx');
  const BANH = src('src/components/games/banhmi/BanhMiBattle.tsx');
  const KIT = src('src/components/games/kit/QuestionScreen.tsx');

  it('BattleArena: a "tách" when the answer is sent, the verdict not before it ends', () => {
    assert.match(BATTLE, /const PRESS_TICK_MS = 80;/);
    assert.match(BATTLE, /const pressFx = gamified && !fieldGame && !chessGame;\n\s+if \(pressFx\) play\('tick'\);[\s\S]{0,120}const res = await sessionApi\.answer\(token, qid, payload\);\n\s+const wait = pressFx \? PRESS_TICK_MS - \(performance\.now\(\) - pressedAt\) : 0;\n\s+if \(wait > 0\) await new Promise\(\(r\) => setTimeout\(r, wait\)\);\n\s+setRetry\(null\);\n\s+afterLockIn\(res, q, token\);/);
  });

  it('Bánh Mì: the tapped tray lit and "Đang giao…" while graded; green/red only from the reveal', () => {
    assert.match(BANH, /export const BANH_MI_SENDING = 'Đang giao…';/);
    assert.match(BANH, /const graded = p\.reveal !== null;/);
    assert.match(BANH, /const tapped = !graded && p\.picked === i;/);
    assert.match(BANH, /const tone = isRight \? 'bg-emerald-700[^']*' : isWrongPick \? 'bg-rose-700[^']*' : tapped \? /);
    assert.match(BANH, /const isRight = graded && i === right;/);
    assert.match(BANH, /\{p\.pending && !graded && p\.picked != null && \(/);
    assert.match(BANH, /onPick=\{\(i\) => answer\(\{ chosenIdx: i \}\)\}\s+picked=\{pickedNow\}/);
    assert.match(BANH, /const pickedNow = picked && p\.question && picked\.q === p\.question\.index && !p\.feedback \? picked\.i : null;/);
  });

  it('Võ Đài, Đại chiến Boss (new) and Leo núi, Câu cá, Đua thuyền, Kéo co (since 11/12) pass the tap to the kit', () => {
    for (const f of ['arena/ArenaBattle', 'raid/BossFight', 'climb/ClimbFight', 'fishing/FishingFight', 'kayak/KayakRace', 'tug/TugFight']) {
      const s = src(`src/components/games/${f}.tsx`);
      assert.match(s, /picked=\{pickedNow\}/, f);
      assert.match(s, /!p\.feedback \? picked\.i : null/, f);
    }
    // The kit: the ring and "Đã chọn" only before the reveal; "Đáp án đúng" only with it.
    assert.match(KIT, /const tapped = !reveal && p\.picked === i;/);
    assert.match(KIT, /\{reveal && i === reveal\.correctIdx && <span/);
    assert.match(KIT, /Đang chấm…/);
  });
});
