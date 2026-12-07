import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listTutorBattles, myBattlesHandler, type DbLike, type QueryLike } from '../src/server/tutorBattles';

// "Đấu trường của tôi": only the signed-in tutor's battles, never another tutor's, nothing without
// sign-in. A small in-memory stand-in for the Supabase query builder applies the filters for real.

type Row = Record<string, unknown>;

function fakeDb(tables: Record<string, Row[]>, log: string[] = []): DbLike {
  return {
    from(table: string) {
      let rows = [...(tables[table] ?? [])];
      const q: QueryLike = {
        select: () => q,
        eq(col, v) {
          log.push(`${table}.eq(${col},${String(v)})`);
          rows = rows.filter((r) => r[col] === v);
          return q;
        },
        in(col, vs) {
          rows = rows.filter((r) => vs.includes(r[col]));
          return q;
        },
        order(col, { ascending }) {
          rows.sort((a, b) => String(a[col]).localeCompare(String(b[col])) * (ascending ? 1 : -1));
          return q;
        },
        limit(n) {
          rows = rows.slice(0, n);
          return q;
        },
        then(ok, fail) {
          return Promise.resolve({ data: rows, error: null }).then(ok, fail);
        },
      };
      return q;
    },
  };
}

const questions = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, question: `Câu ${i + 1}?`, options: ['a', 'b', 'c', 'd'], correct_idx: 0, difficulty: 'easy', topic: 't', skill_tag: 'vocabulary' }));
const battle = (id: string, tutor: string, title: string, at: string, n = 12): Row => ({
  id,
  tutor_id: tutor,
  raw_input: title,
  created_at: at,
  code: id.toUpperCase().slice(0, 6),
  questions: questions(n),
  config: { scenario: 'boat_race', gameMode: 'kayak_rush', level: 2, classCode: 'LOP5A' },
});

const TABLES = {
  battles: [
    battle('a1', 'tutor-a', 'Bài A1', '2026-12-01T00:00:00Z'),
    battle('a2', 'tutor-a', 'Bài A2', '2026-12-03T00:00:00Z', 8),
    battle('b1', 'tutor-b', 'Bài của B', '2026-12-02T00:00:00Z'),
    battle('x1', null as unknown as string, 'Không chủ', '2026-12-02T00:00:00Z'),
  ],
  matches: [
    { id: 'm-a2', battle_id: 'a2', tutor_id: 'tutor-a', status: 'running', core_stages: 3, stage_ms: 200_000 },
    { id: 'm-a1-old', battle_id: 'a1', tutor_id: 'tutor-a', status: 'ended', core_stages: 6, stage_ms: 300_000 },
    { id: 'm-b1', battle_id: 'b1', tutor_id: 'tutor-b', status: 'lobby', core_stages: 6, stage_ms: 200_000 },
  ],
};

const handler = (tutor: { id: string } | null, tables = TABLES) =>
  myBattlesHandler({ tutor: async () => tutor, db: () => fakeDb(tables) });
const get = () => new Request('http://x/api/battles/mine');

test('not signed in: 401 and the database is never asked', async () => {
  let asked = false;
  const h = myBattlesHandler({ tutor: async () => null, db: () => { asked = true; return fakeDb(TABLES); } });
  const res = await h(get());
  assert.equal(res.status, 401);
  assert.match((await res.json()).error, /đăng nhập/);
  assert.equal(asked, false);
});

test('a tutor sees only their own battles, newest first, with the open match', async () => {
  const res = await handler({ id: 'tutor-a' })(get());
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const { battles } = await res.json();
  assert.deepEqual(battles.map((b: { id: string }) => b.id), ['a2', 'a1']);
  assert.deepEqual(battles[0].match, { id: 'm-a2', status: 'running', minutes: 10 });
  assert.equal(battles[1].match, null, 'an ended match is not "open"');
  assert.equal(battles[0].questionCount, 8);
  assert.equal(battles[0].title, 'Bài A2');
  assert.equal(battles[0].game, 'kayak_rush');
  // No questions or answers leave the server.
  assert.ok(!JSON.stringify(battles).includes('correct_idx'));
  assert.ok(!JSON.stringify(battles).includes('Câu 1?'));
});

test('another tutor never sees them (and sees only their own match)', async () => {
  const { battles } = await (await handler({ id: 'tutor-b' })(get())).json();
  assert.deepEqual(battles.map((b: { id: string }) => b.id), ['b1']);
  assert.deepEqual(battles[0].match, { id: 'm-b1', status: 'lobby', minutes: 20 });
  const none = await (await handler({ id: 'tutor-c' })(get())).json();
  assert.deepEqual(none.battles, []);
});

test('the query filters by the signed-in tutor, and rows of another tutor are dropped even if returned', async () => {
  const log: string[] = [];
  await listTutorBattles(fakeDb(TABLES, log), 'tutor-a');
  assert.ok(log.includes('battles.eq(tutor_id,tutor-a)'));
  assert.ok(log.includes('matches.eq(tutor_id,tutor-a)'));
  // A database that ignores the filter (wrong policy, bug): still nothing of tutor-b goes out.
  const leaky: DbLike = { from: (t) => { const q = fakeDb(TABLES).from(t); const pass: QueryLike = { ...q, eq: () => pass, in: () => pass, order: () => pass, limit: () => pass, select: () => pass, then: q.then }; return pass; } };
  const list = await listTutorBattles(leaky, 'tutor-a');
  assert.deepEqual(list.map((b) => b.id).sort(), ['a1', 'a2']);
  assert.ok(list.every((b) => b.match === null || b.match.id.startsWith('m-a')));
});

test('no database configured: 503; a rate-limited tutor: 429', async () => {
  const off = myBattlesHandler({ tutor: async () => ({ id: 'tutor-a' }), db: () => null });
  assert.equal((await off(get())).status, 503);
  const busy = myBattlesHandler({ tutor: async () => ({ id: 'tutor-a' }), db: () => fakeDb(TABLES), limit: () => false });
  assert.equal((await busy(get())).status, 429);
});
