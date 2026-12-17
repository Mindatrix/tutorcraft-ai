import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { botPlayer, type Room, type RoomPlayer, type RoomWord } from '../src/server/rooms';
import type { QueueEntry, RoomStore, RoomWithPlayers } from '../src/server/roomStore';
import { MemoryRoomStore } from '../src/server/roomStoreMemory';
import {
  msOf,
  playerOf,
  playerRowOf,
  queueOf,
  queueRowOf,
  roomOf,
  roomRowOf,
  roomWithPlayersOf,
  SupabaseRoomStore,
} from '../src/server/roomStoreDb';
import { createRoomService, type RoomLesson, type RoomMe } from '../src/server/roomService';

// No real Supabase here. FakePg keeps the three tables in memory, answers the query-builder calls
// roomStoreDb.ts makes, and does room_pair / room_match_bot the way the SQL functions in
// 20261218_rooms.sql do. The same contract suite then runs on MemoryRoomStore and SupabaseRoomStore.

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };
type Filter = { col: string; op: 'eq' | 'neq' | 'is' | 'in' | 'gte'; val: unknown };
type TableName = 'rooms' | 'room_players' | 'match_queue';

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
/** Supabase sends times as "+00:00"; the fake does too. */
const out = (r: Row): Row =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'string' && ISO.test(v) ? v.replace('Z', '+00:00') : structuredClone(v)]));
const same = (a: unknown, b: unknown) => (a === null || a === undefined ? b === null || b === undefined : String(a) === String(b));

class FakePg {
  tables: Record<TableName, Row[]> = { rooms: [], room_players: [], match_queue: [] };
  calls: string[] = [];
  failOn: string | null = null;
  /** Runs before each rpc (to play a classmate that is quicker); may return a forced answer. */
  beforeRpc: ((name: string) => unknown) | null = null;

  from(table: string) {
    this.calls.push(`from:${table}`);
    return new FakeQuery(this, table as TableName);
  }

  rpc(name: string, args: Row): Promise<Result> {
    this.calls.push(`rpc:${name}`);
    if (this.failOn === `rpc:${name}`) return Promise.resolve({ data: null, error: { message: 'boom' } });
    const forced = this.beforeRpc?.(name);
    if (forced !== undefined) return Promise.resolve({ data: forced, error: null });
    try {
      if (name === 'room_pair') return Promise.resolve({ data: this.roomPair(args), error: null });
      if (name === 'room_match_bot') return Promise.resolve({ data: this.roomMatchBot(args), error: null });
      throw new Error(`no function ${name}`);
    } catch (e) {
      return Promise.resolve({ data: null, error: { message: (e as Error).message } });
    }
  }

  private insertRoom(room: Row, players: Row[]) {
    for (const col of ROOM_COLUMNS) if (!(col in room)) throw new Error(`room column ${col} missing`);
    for (const p of players) for (const col of PLAYER_COLUMNS) if (!(col in p)) throw new Error(`player column ${col} missing`);
    if (this.tables.rooms.some((r) => r.id === room.id)) throw new Error('duplicate room');
    this.tables.rooms.push(structuredClone(room));
    for (const p of players) this.tables.room_players.push(structuredClone(p));
  }

  private upsertQueue(row: Row) {
    const i = this.tables.match_queue.findIndex((q) => q.student_id === row.student_id);
    if (i >= 0) this.tables.match_queue[i] = structuredClone(row);
    else this.tables.match_queue.push(structuredClone(row));
  }

  /** room_pair in JS: same answers as the SQL function. */
  private roomPair(a: Row): string {
    const e = a.p_entry as Row;
    const found = this.tables.match_queue
      .filter((q) => q.class_id === e.class_id && q.lesson_id === e.lesson_id && q.game === e.game && q.room_id === null && q.student_id !== e.student_id)
      .sort((x, y) => String(x.enqueued_at).localeCompare(String(y.enqueued_at)) || String(x.student_id).localeCompare(String(y.student_id)))[0];
    if (!found) {
      this.upsertQueue({ ...e, room_id: null });
      return 'waiting';
    }
    if (a.p_other === null || a.p_room === null || a.p_players === null || found.student_id !== a.p_other) return 'retry';
    const room = a.p_room as Row;
    const players = a.p_players as Row[];
    const seated = players.filter((p) => p.student_id === e.student_id || p.student_id === found.student_id).length;
    if (room.class_id !== e.class_id || room.lesson_id !== e.lesson_id || room.game !== e.game || seated !== 2) throw new Error('room_pair: room does not fit the pair');
    this.insertRoom(room, players);
    this.upsertQueue({ ...e, room_id: room.id });
    found.room_id = room.id;
    return 'matched';
  }

  private roomMatchBot(a: Row): boolean {
    const e = this.tables.match_queue.find((q) => q.student_id === a.p_student);
    if (!e || e.room_id !== null) return false;
    const room = a.p_room as Row;
    const players = a.p_players as Row[];
    if (room.class_id !== e.class_id || room.lesson_id !== e.lesson_id || room.game !== e.game || room.has_bot !== true || players.filter((p) => p.student_id === a.p_student).length !== 1) {
      throw new Error('room_match_bot: room does not fit the entry');
    }
    this.insertRoom(room, players);
    e.room_id = room.id;
    return true;
  }

  get db(): SupabaseClient {
    return this as unknown as SupabaseClient;
  }
}

class FakeQuery {
  private op: 'select' | 'update' | 'delete' = 'select';
  private cols = '*';
  private patch: Row = {};
  private filters: Filter[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private max = Infinity;

  constructor(
    private readonly pg: FakePg,
    private readonly table: TableName,
  ) {}

  select(cols = '*') {
    if (this.op === 'select') this.cols = cols;
    return this;
  }
  update(patch: Row) {
    this.op = 'update';
    this.patch = patch;
    return this;
  }
  delete() {
    this.op = 'delete';
    return this;
  }
  eq(col: string, val: unknown) {
    this.filters.push({ col, op: 'eq', val });
    return this;
  }
  neq(col: string, val: unknown) {
    this.filters.push({ col, op: 'neq', val });
    return this;
  }
  is(col: string, val: unknown) {
    this.filters.push({ col, op: 'is', val });
    return this;
  }
  gte(col: string, val: unknown) {
    this.filters.push({ col, op: 'gte', val });
    return this;
  }
  in(col: string, val: unknown[]) {
    this.filters.push({ col, op: 'in', val });
    return this;
  }
  order(col: string, opts: { ascending?: boolean } = {}) {
    this.orders.push({ col, asc: opts.ascending !== false });
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  maybeSingle() {
    return this.run().then((r) => (r.error ? r : { data: (r.data as Row[])[0] ?? null, error: null }));
  }
  then(ok: (v: Result) => unknown, bad?: (e: unknown) => unknown) {
    return this.run().then(ok, bad);
  }

  private test(row: Row, f: Filter): boolean {
    const v = row[f.col];
    if (f.op === 'eq') return same(v, f.val);
    if (f.op === 'neq') return !same(v, f.val);
    if (f.op === 'is') return v === f.val || (f.val === null && v === undefined);
    if (f.op === 'gte') return String(v) >= String(f.val);
    return (f.val as unknown[]).some((x) => same(v, x));
  }

  private async run(): Promise<Result> {
    if (this.pg.failOn === `from:${this.table}`) return { data: null, error: { message: 'boom' } };
    const own = this.filters.filter((f) => !f.col.includes('.'));
    const nested = this.filters.filter((f) => f.col.startsWith('room_players.')).map((f) => ({ ...f, col: f.col.slice('room_players.'.length) }));
    const embed = this.cols.includes('room_players');
    const inner = this.cols.includes('room_players!inner');
    const rows = this.pg.tables[this.table];
    const playersOf = (r: Row) => this.pg.tables.room_players.filter((p) => p.room_id === r.id && nested.every((f) => this.test(p, f)));
    let hits = rows.filter((r) => own.every((f) => this.test(r, f)) && (!inner || playersOf(r).length > 0));

    if (this.op === 'delete') {
      this.pg.tables[this.table] = rows.filter((r) => !hits.includes(r));
      return { data: hits.map(out), error: null };
    }
    if (this.op === 'update') {
      for (const r of hits) Object.assign(r, structuredClone(this.patch));
      return { data: hits.map(out), error: null };
    }
    for (const o of [...this.orders].reverse()) {
      hits = [...hits].sort((a, b) => (o.asc ? 1 : -1) * String(a[o.col]).localeCompare(String(b[o.col])));
    }
    hits = hits.slice(0, this.max);
    return { data: hits.map((r) => out(embed ? { ...r, room_players: playersOf(r) } : r)), error: null };
  }
}

// ---------- the migration's columns (the mapping must send every one) ----------

const SQL = readFileSync(join(process.cwd(), 'supabase/migrations/20261218_rooms.sql'), 'utf8');
function columnsOf(table: string): string[] {
  const m = SQL.match(new RegExp(`create table if not exists public\\.${table} \\(([\\s\\S]*?)\\n\\);`));
  assert.ok(m, `table ${table} in the migration`);
  return m[1]
    .split('\n')
    .map((l) => l.trim().match(/^([a-z_]+)\s+(uuid|text|jsonb|boolean|smallint|integer|timestamptz)\b/)?.[1])
    .filter((c): c is string => !!c);
}
const ROOM_COLUMNS = columnsOf('rooms');
const PLAYER_COLUMNS = columnsOf('room_players');
const QUEUE_COLUMNS = columnsOf('match_queue');

// ---------- fixtures ----------

const T0 = Date.parse('2026-12-18T09:00:00.000Z');
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CLASS = uid(900);
const CLASS2 = uid(901);
const LESSON = uid(800);
const LESSON2 = uid(801);
const words = (n: number): RoomWord[] => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word${i}`, vi: `từ ${i}` }));

const entry = (student: number, over: Partial<QueueEntry> = {}): QueueEntry => ({
  studentId: uid(student),
  nickname: `Em ${student}`,
  classId: CLASS,
  lessonId: LESSON,
  game: 'tug_of_war',
  enqueuedAt: T0 + student,
  roomId: null,
  ...over,
});
const makeRoom = (id: string, over: Partial<Room> = {}): Room => ({
  id,
  classId: CLASS,
  lessonId: LESSON,
  game: 'tug_of_war',
  words: words(10),
  seed: `seed-${id.slice(-4)}`,
  status: 'waiting',
  hasBot: false,
  botDifficulty: null,
  questionCount: 10,
  createdAt: T0,
  readyAt: null,
  startedAt: null,
  endsAt: null,
  finishedAt: null,
  expiresAt: T0 + 600_000,
  cancelReason: null,
  winnerSeat: null,
  endReason: null,
  ...over,
});
const seat = (roomId: string, s: 1 | 2, e: QueueEntry, at = T0): RoomPlayer => ({
  roomId,
  seat: s,
  studentId: e.studentId,
  nickname: e.nickname,
  isBot: false,
  readyAt: null,
  lastSeenAt: at,
  leftAt: null,
  answered: 0,
  correct: 0,
  wrongWordIds: [],
  finishedAt: null,
});
let roomN = 0;
const pairBuild = (me: QueueEntry, over: Partial<Room> = {}) => (other: QueueEntry): RoomWithPlayers => {
  const id = uid(500 + ++roomN);
  return { room: makeRoom(id, { classId: me.classId, lessonId: me.lessonId, game: me.game, ...over }), players: [seat(id, 1, other), seat(id, 2, me)] };
};
const botBuild = (e: QueueEntry): RoomWithPlayers => {
  const id = uid(500 + ++roomN);
  return {
    room: makeRoom(id, { classId: e.classId, lessonId: e.lessonId, game: e.game, hasBot: true, botDifficulty: 'medium' }),
    players: [seat(id, 1, e), botPlayer(id, 2, T0)],
  };
};

// ---------- mapping ----------

test('mapping: every column of the migration, both ways, "+00:00" times read back', () => {
  const room = makeRoom(uid(1), { status: 'playing', hasBot: true, botDifficulty: 'hard', readyAt: T0 + 1, startedAt: T0 + 3001, endsAt: T0 + 153_001, winnerSeat: 2, endReason: 'score' });
  assert.deepEqual(Object.keys(roomRowOf(room)).sort(), [...ROOM_COLUMNS].sort());
  assert.deepEqual(roomOf(out(roomRowOf(room))), room);

  const p: RoomPlayer = { ...seat(uid(1), 2, entry(7), T0 + 5), readyAt: T0 + 6, leftAt: T0 + 7, answered: 4, correct: 3, wrongWordIds: ['w1'], finishedAt: T0 + 8 };
  assert.deepEqual(Object.keys(playerRowOf(p)).sort(), [...PLAYER_COLUMNS].sort());
  assert.deepEqual(playerOf(out(playerRowOf(p))), p);
  const bot = botPlayer(uid(1), 2, T0);
  assert.deepEqual(playerOf(out(playerRowOf(bot))), bot);

  const q = entry(3, { roomId: uid(2) });
  assert.deepEqual(Object.keys(queueRowOf(q)).sort(), [...QUEUE_COLUMNS].sort());
  assert.deepEqual(queueOf(out(queueRowOf(q))), q);

  assert.equal(msOf('2026-12-18T09:00:00.25+00:00'), T0 + 250);
  assert.equal(msOf('nope'), 0);
  assert.equal(msOf(null), 0);
});

test('mapping: odd rows read safely; players come back by seat', () => {
  const odd = roomOf({ ...roomRowOf(makeRoom(uid(1))), status: 'weird', bot_difficulty: 'x', cancel_reason: 'y', end_reason: 'z', winner_seat: null, words: 'no', question_count: null });
  assert.equal(odd.status, 'expired', 'an unknown status is closed');
  assert.equal(odd.botDifficulty, null);
  assert.equal(odd.cancelReason, null);
  assert.equal(odd.endReason, null);
  assert.deepEqual(odd.words, []);
  assert.equal(odd.questionCount, 0);
  const pl = playerOf({ room_id: uid(1), seat: '2', student_id: null, nickname: null, is_bot: 'yes', last_seen_at: null, wrong_word_ids: null, answered: '3', correct: 'x' });
  assert.deepEqual([pl.seat, pl.studentId, pl.nickname, pl.isBot, pl.lastSeenAt, pl.wrongWordIds, pl.answered, pl.correct], [2, null, '', false, 0, [], 3, 0]);
  const id = uid(1);
  const rw = roomWithPlayersOf({ ...roomRowOf(makeRoom(id)), room_players: [playerRowOf(seat(id, 2, entry(2))), playerRowOf(seat(id, 1, entry(1)))] });
  assert.deepEqual(rw.players.map((x) => x.seat), [1, 2]);
  assert.deepEqual(roomWithPlayersOf(roomRowOf(makeRoom(id))).players, []);
});

// ---------- the contract, on both stores ----------

const stores: [string, () => { store: RoomStore; pg?: FakePg }][] = [
  ['memory', () => ({ store: new MemoryRoomStore() })],
  [
    'supabase (fake)',
    () => {
      const pg = new FakePg();
      return { store: new SupabaseRoomStore(pg.db), pg };
    },
  ],
];

for (const [name, make] of stores) {
  test(`${name}: alone waits; the next one of the same class, lesson and game pairs with the longest waiting`, async () => {
    const { store } = make();
    const w = await store.pairOrEnqueue(entry(1), pairBuild(entry(1)));
    assert.deepEqual(w, { waiting: entry(1) });
    assert.deepEqual(await store.getQueue(uid(1)), entry(1));
    assert.ok('waiting' in (await store.pairOrEnqueue(entry(2, { lessonId: LESSON2 }), pairBuild(entry(2)))));
    assert.ok('waiting' in (await store.pairOrEnqueue(entry(3, { game: 'kayak_rush' }), pairBuild(entry(3)))));
    assert.ok('waiting' in (await store.pairOrEnqueue(entry(4, { classId: CLASS2 }), pairBuild(entry(4)))));
    await store.pairOrEnqueue(entry(5), pairBuild(entry(5))); // pairs with 1
    const me = entry(6);
    assert.ok('waiting' in (await store.pairOrEnqueue(me, pairBuild(me))), '1 and 5 are taken');
    const late = entry(7);
    const res = await store.pairOrEnqueue(late, pairBuild(late));
    assert.ok('matched' in res);
    const rw = res.matched;
    assert.deepEqual(rw.players.map((p) => p.studentId), [uid(6), uid(7)], 'the one who waited longer sits first');
    assert.equal((await store.getQueue(uid(6)))?.roomId, rw.room.id);
    assert.equal((await store.getQueue(uid(7)))?.roomId, rw.room.id);
    assert.deepEqual(await store.getRoom(rw.room.id), rw);
    assert.equal((await store.openRoomOf(uid(6)))?.room.id, rw.room.id);
    assert.equal((await store.openRoomOf(uid(2))), null);
    assert.notEqual((await store.getQueue(uid(1)))?.roomId, null);
    assert.equal((await store.getQueue(uid(5)))?.roomId, (await store.getQueue(uid(1)))?.roomId);
  });

  test(`${name}: waiting again replaces the student's own entry`, async () => {
    const { store } = make();
    await store.pairOrEnqueue(entry(1), pairBuild(entry(1)));
    await store.pairOrEnqueue(entry(1, { lessonId: LESSON2, enqueuedAt: T0 + 99 }), pairBuild(entry(1)));
    assert.deepEqual(await store.getQueue(uid(1)), entry(1, { lessonId: LESSON2, enqueuedAt: T0 + 99 }));
    assert.ok('waiting' in (await store.pairOrEnqueue(entry(2), pairBuild(entry(2)))), 'no one waits for LESSON any more');
  });

  test(`${name}: matchAlone only for an entry still waiting`, async () => {
    const { store } = make();
    assert.equal(await store.matchAlone(uid(1), botBuild), null, 'no entry');
    await store.pairOrEnqueue(entry(1), pairBuild(entry(1)));
    const made = await store.matchAlone(uid(1), botBuild);
    assert.ok(made);
    assert.equal(made.room.hasBot, true);
    assert.deepEqual(made.players.map((p) => p.isBot), [false, true]);
    assert.equal((await store.getQueue(uid(1)))?.roomId, made.room.id);
    assert.deepEqual(await store.getRoom(made.room.id), made);
    assert.equal(await store.matchAlone(uid(1), botBuild), null, 'already matched');
    assert.ok('waiting' in (await store.pairOrEnqueue(entry(2), pairBuild(entry(2)))), 'a matched entry is not paired again');
  });

  test(`${name}: removeQueue, save, copies`, async () => {
    const { store } = make();
    await store.pairOrEnqueue(entry(1), pairBuild(entry(1)));
    assert.deepEqual(await store.removeQueue(uid(1)), entry(1));
    assert.equal(await store.removeQueue(uid(1)), null);
    assert.equal(await store.getQueue(uid(1)), null);

    await store.pairOrEnqueue(entry(1), pairBuild(entry(1)));
    const { matched } = (await store.pairOrEnqueue(entry(2), pairBuild(entry(2)))) as { matched: RoomWithPlayers };
    const id = matched.room.id;
    matched.room.status = 'cancelled';
    assert.equal((await store.getRoom(id))?.room.status, 'waiting', 'what comes back is a copy');

    await store.saveRoom({ ...matched.room, status: 'playing', readyAt: T0 + 10, startedAt: T0 + 3010, endsAt: T0 + 153_010 });
    await store.savePlayer({ ...matched.players[1], answered: 3, correct: 2, wrongWordIds: ['w4'], lastSeenAt: T0 + 9000 });
    const back = (await store.getRoom(id))!;
    assert.equal(back.room.status, 'playing');
    assert.equal(back.room.endsAt, T0 + 153_010);
    assert.deepEqual([back.players[1].answered, back.players[1].correct, back.players[1].wrongWordIds, back.players[1].lastSeenAt], [3, 2, ['w4'], T0 + 9000]);
    assert.equal(back.players[0].answered, 0, 'the other seat is untouched');

    await assert.rejects(store.saveRoom(makeRoom(uid(77))), /room not found/);
    await assert.rejects(store.savePlayer({ ...matched.players[0], roomId: uid(77) }), /player not found/);
    assert.equal(await store.getRoom(uid(77)), null);

    await store.saveRoom({ ...back.room, status: 'finished', finishedAt: T0 + 20_000 });
    assert.equal(await store.openRoomOf(uid(1)), null, 'a closed room is not open');
  });

  test(`${name}: staleRooms: open rooms of the class that time caught up with, oldest first, limited`, async () => {
    const { store } = make();
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) {
      const a = entry(10 + 2 * i);
      const b = entry(11 + 2 * i);
      await store.pairOrEnqueue(a, pairBuild(a, { createdAt: T0 + i }));
      const { matched } = (await store.pairOrEnqueue(b, pairBuild(b, { createdAt: T0 + i }))) as { matched: RoomWithPlayers };
      ids.push(matched.room.id);
    }
    const c = entry(40, { classId: CLASS2 });
    const d = entry(41, { classId: CLASS2 });
    await store.pairOrEnqueue(c, pairBuild(c));
    await store.pairOrEnqueue(d, pairBuild(d));
    const done = (await store.getRoom(ids[0]))!.room;
    await store.saveRoom({ ...done, status: 'cancelled', finishedAt: T0 });

    assert.deepEqual(await store.staleRooms(CLASS, T0 + 1000, 20), [], 'nothing stale yet');
    const stale = await store.staleRooms(CLASS, T0 + 31_000, 3);
    assert.deepEqual(stale.map((s) => s.room.id), ids.slice(1, 4), 'closed rooms skipped, oldest first, at most 3');
    assert.equal(stale[0].players.length, 2);
    assert.equal((await store.staleRooms(CLASS, T0 + 31_000, 20)).length, 5);
    assert.equal((await store.staleRooms(CLASS2, T0 + 31_000, 20)).length, 1);
  });
}

for (const [name, make] of stores) {
  test(`${name}: guarded writes: room only from its status, a seat by field, one result per seat`, async () => {
    const { store } = make();
    await store.pairOrEnqueue(entry(1), pairBuild(entry(1)));
    const { matched } = (await store.pairOrEnqueue(entry(2), pairBuild(entry(2)))) as { matched: RoomWithPlayers };
    const id = matched.room.id;
    assert.equal(await store.saveRoom({ ...matched.room, status: 'ready' }, { from: 'waiting' }), true);
    assert.equal(await store.saveRoom({ ...matched.room, status: 'cancelled' }, { from: 'waiting' }), false, 'moved on: nothing written');
    assert.equal((await store.getRoom(id))!.room.status, 'ready');
    await assert.rejects(store.saveRoom(makeRoom(uid(77)), { from: 'waiting' }), /room not found/);

    const seat2 = matched.players[1];
    await store.savePlayer({ ...seat2, readyAt: T0 + 5 }, { fields: ['readyAt'] });
    // A stale copy (no readyAt) writing its progress does not undo "ready".
    await store.savePlayer({ ...seat2, answered: 2, correct: 1, lastSeenAt: T0 + 9 }, { fields: ['answered', 'correct', 'lastSeenAt'] });
    const p = (await store.getRoom(id))!.players[1];
    assert.deepEqual([p.readyAt, p.answered, p.correct, p.lastSeenAt], [T0 + 5, 2, 1, T0 + 9]);

    const done = { ...p, finishedAt: T0 + 20, answered: 10, correct: 7 };
    assert.equal(await store.savePlayer(done, { fields: ['finishedAt', 'answered', 'correct'], unfinished: true }), true);
    assert.equal(await store.savePlayer({ ...done, correct: 9 }, { fields: ['correct'], unfinished: true }), false, 'a second result is refused');
    assert.equal((await store.getRoom(id))!.players[1].correct, 7);
    await assert.rejects(store.savePlayer({ ...done, roomId: uid(77) }, { unfinished: true }), /player not found/);
  });

  test(`${name}: listRooms: open rooms and recent ones of the class, newest first`, async () => {
    const { store } = make();
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const a = entry(10 + 2 * i);
      const b = entry(11 + 2 * i);
      await store.pairOrEnqueue(a, pairBuild(a, { createdAt: T0 + i * 1000 }));
      ids.push(((await store.pairOrEnqueue(b, pairBuild(b, { createdAt: T0 + i * 1000 }))) as { matched: RoomWithPlayers }).matched.room.id);
    }
    const old = (await store.getRoom(ids[0]))!.room;
    await store.saveRoom({ ...old, status: 'finished', finishedAt: T0 + 100 });
    const c = entry(40, { classId: CLASS2 });
    const d = entry(41, { classId: CLASS2 });
    await store.pairOrEnqueue(c, pairBuild(c));
    await store.pairOrEnqueue(d, pairBuild(d));
    assert.deepEqual((await store.listRooms(CLASS, T0, 10)).map((r) => r.room.id), [ids[2], ids[1], ids[0]]);
    assert.deepEqual((await store.listRooms(CLASS, T0 + 500, 10)).map((r) => r.room.id), [ids[2], ids[1]], 'an old closed room drops out');
    assert.equal((await store.listRooms(CLASS, T0, 1)).length, 1);
    assert.equal((await store.listRooms(CLASS, T0, 10))[0].players.length, 2);
  });
}

// ---------- Supabase store only ----------

test('supabase: a classmate taken first means read again ("retry"), then wait', async () => {
  const pg = new FakePg();
  const store = new SupabaseRoomStore(pg.db);
  await store.pairOrEnqueue(entry(1), pairBuild(entry(1)));
  let builds = 0;
  let first = true;
  pg.beforeRpc = (name) => {
    if (name === 'room_pair' && first) {
      first = false;
      // Another student pairs with 1 between our read and our call.
      pg.tables.match_queue.find((q) => q.student_id === uid(1))!.room_id = uid(999);
    }
    return undefined;
  };
  const me = entry(2);
  const res = await store.pairOrEnqueue(me, (o) => (builds++, pairBuild(me)(o)));
  assert.deepEqual(res, { waiting: me });
  assert.equal(builds, 1, 'built once for 1, then no one left');
  assert.equal(pg.tables.rooms.length, 0, 'no room written for the lost pair');
  assert.equal(pg.calls.filter((c) => c === 'rpc:room_pair').length, 2);

  // Someone arrives between an empty read and the call: room_pair says retry, the next read pairs.
  const pg2 = new FakePg();
  const s2 = new SupabaseRoomStore(pg2.db);
  let arrived = false;
  pg2.beforeRpc = (name) => {
    if (name === 'room_pair' && !arrived) {
      arrived = true;
      pg2.tables.match_queue.push(queueRowOf(entry(3)));
    }
    return undefined;
  };
  const r2 = (await s2.pairOrEnqueue(entry(4), pairBuild(entry(4)))) as { matched: RoomWithPlayers };
  assert.ok(r2.matched);
  assert.deepEqual(r2.matched.players.map((p) => p.studentId), [uid(3), uid(4)]);

  // Always taken: give up after a few tries with a clear error.
  const pg3 = new FakePg();
  const s3 = new SupabaseRoomStore(pg3.db);
  pg3.beforeRpc = () => 'retry';
  await assert.rejects(s3.pairOrEnqueue(entry(5), pairBuild(entry(5))), /busy/);
});

test('supabase: errors surface with the step name; ids that are not uuids read as missing', async () => {
  const pg = new FakePg();
  const store = new SupabaseRoomStore(pg.db);
  pg.failOn = 'from:match_queue';
  await assert.rejects(store.getQueue(uid(1)), /match queue get: boom/);
  pg.failOn = 'rpc:room_pair';
  await assert.rejects(store.pairOrEnqueue(entry(1), pairBuild(entry(1))), /room_pair: boom/);
  pg.failOn = 'from:rooms';
  await assert.rejects(store.getRoom(uid(1)), /rooms get: boom/);
  await assert.rejects(store.staleRooms(CLASS, T0, 20), /rooms stale: boom/);
  pg.failOn = null;
  // A room that does not fit the pair is refused by room_pair.
  await store.pairOrEnqueue(entry(1), pairBuild(entry(1)));
  await assert.rejects(store.pairOrEnqueue(entry(2), pairBuild(entry(2), { classId: CLASS2 })), /does not fit/);

  const calls = pg.calls.length;
  assert.equal(await store.getQueue('s1'), null);
  assert.equal(await store.getRoom('nope'), null);
  assert.equal(await store.openRoomOf('x'), null);
  assert.equal(await store.removeQueue('x'), null);
  assert.deepEqual(await store.staleRooms('x', T0, 20), []);
  assert.equal(pg.calls.length, calls, 'no query for a bad id');
});

test('supabase: roomService runs end to end on the Supabase store (pair, bot after 20 s, sweep)', async () => {
  const pg = new FakePg();
  let t = T0;
  let n = 0;
  const svc = createRoomService({
    store: new SupabaseRoomStore(pg.db),
    classMatchOpen: async () => false,
    now: () => t,
    newId: () => uid(700 + ++n),
    newSeed: () => `seed${n}`,
  });
  const me = (i: number): RoomMe => ({ studentId: uid(i), nickname: `Em ${i}`, classId: CLASS });
  const lesson: RoomLesson = { id: LESSON, classId: CLASS, words: words(10) };

  await svc.enqueue(me(1), lesson, 'tug');
  const m = (await svc.enqueue(me(2), lesson, 'tug_of_war')) as { state: string; roomId: string };
  assert.equal(m.state, 'matched');
  const v = await svc.view(me(2), m.roomId);
  assert.deepEqual(v.players.map((p) => p.nickname), ['Em 1', 'Em 2']);

  await svc.enqueue(me(3), lesson, 'kayak_rush');
  t += 20_000;
  const b = (await svc.queueState(me(3), lesson)) as { state: string; roomId: string };
  assert.equal(b.state, 'matched');
  const bv = await svc.view(me(3), b.roomId);
  assert.equal(bv.hasBot, true);
  assert.equal(bv.players[1].nickname, 'Bạn Máy');

  t += 31_000;
  assert.equal(await svc.sweep(CLASS), 2, 'both rooms waited too long for "ready"');
  assert.deepEqual(
    pg.tables.rooms.map((r) => [r.status, r.cancel_reason]),
    [
      ['cancelled', 'not-ready'],
      ['cancelled', 'not-ready'],
    ],
  );
  assert.deepEqual(await svc.queueState(me(1)), { state: 'none' }, 'the queue lets go of a closed room');
});

test('Q3 (S2-D PR 4a): the bot crosses the line when the student hands in, the same on both stores', async () => {
  const run = async (store: RoomStore) => {
    let t = T0;
    let n = 0;
    const svc = createRoomService({ store, classMatchOpen: async () => false, now: () => t, newId: () => uid(750 + ++n), newSeed: () => 'seed-q3' });
    const me: RoomMe = { studentId: uid(31), nickname: 'Em 31', classId: CLASS };
    const lesson: RoomLesson = { id: LESSON, classId: CLASS, words: words(10) };
    await svc.enqueue(me, lesson, 'tug_of_war');
    t += 20_000;
    const q = (await svc.queueState(me, lesson)) as { state: string; roomId: string };
    assert.equal(q.state, 'matched');
    await svc.ready(me, q.roomId);
    t += 3000 + 15_000;
    const early = await svc.view(me, q.roomId);
    assert.equal(early.status, 'playing');
    assert.equal(early.players[1].finished, false, 'the bot is still on its plan');
    const done = await svc.finish(me, q.roomId, { correct: 10, total: 10, wrongWordIds: [], completed: true });
    return { done, rw: await store.getRoom(q.roomId) };
  };
  const pg = new FakePg();
  const mem = await run(new MemoryRoomStore());
  const db = await run(new SupabaseRoomStore(pg.db));
  for (const { done, rw } of [mem, db]) {
    assert.equal(done.view.status, 'finished');
    assert.deepEqual([done.view.winnerSeat, done.view.endReason], [1, 'score']);
    const bot = rw?.players.find((p) => p.isBot);
    assert.ok(bot && bot.finishedAt === T0 + 38_000, 'the bot finished now');
    assert.equal(bot.answered, 10, 'its whole plan');
    assert.equal(rw?.room.status, 'finished');
  }
  const strip = (x: typeof mem) => ({ status: x.done.view.status, winner: x.done.view.winnerSeat, reason: x.done.view.endReason, players: x.done.view.players.map((p) => [p.seat, p.isBot, p.answered, p.correct, p.finished]) });
  assert.deepEqual(strip(db), strip(mem), 'memory and Supabase agree');
  assert.deepEqual(
    pg.tables.rooms.map((r) => [r.status, r.winner_seat, r.end_reason]),
    [['finished', 1, 'score']],
  );
  const botRow = pg.tables.room_players.find((r) => r.is_bot === true);
  assert.ok(botRow && botRow.finished_at !== null, 'the bot row is written finished');
});

// ---------- the migration's names (the first real run failed on a duplicate, 42710) ----------

/** The items of each `create table` (columns and table constraints), split at top-level commas. */
function tableItems(sql: string): { table: string; items: string[] }[] {
  const clean = sql.replace(/--[^\n]*/g, '');
  const out: { table: string; items: string[] }[] = [];
  for (const m of clean.matchAll(/create table if not exists public\.([a-z_]+) \(/g)) {
    let depth = 1;
    let i = m.index! + m[0].length;
    let cur = '';
    const items: string[] = [];
    for (; i < clean.length && depth > 0; i++) {
      const ch = clean[i];
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if ((ch === ',' && depth === 1) || depth === 0) {
        items.push(cur.replace(/\s+/g, ' ').trim());
        cur = '';
      } else cur += ch;
    }
    out.push({ table: m[1], items: items.filter(Boolean) });
  }
  return out;
}

/**
 * The constraint names Postgres gives each table: named ones as written; unnamed ones the way
 * Postgres picks them (<table>_pkey, <table>_<col>_fkey, <table>_<cols>_key, and for a check
 * <table>_<col>_check when it uses one column, else <table>_check).
 */
function constraintNames(table: string, items: string[]): { name: string; index: boolean }[] {
  const cols = items.filter((s) => !/^(constraint|primary key|unique|check|foreign key)\b/.test(s)).map((s) => s.split(' ')[0]);
  const checkName = (expr: string) => {
    const used = cols.filter((c) => new RegExp(`\\b${c}\\b`).test(expr));
    return used.length === 1 ? `${table}_${used[0]}_check` : `${table}_check`;
  };
  const checks = (s: string) => [...s.matchAll(/\bcheck \(/g)].map((m) => {
    let depth = 0;
    let j = m.index! + m[0].length - 1;
    const start = j;
    for (; j < s.length; j++) {
      if (s[j] === '(') depth++;
      if (s[j] === ')' && --depth === 0) break;
    }
    return s.slice(start, j + 1);
  });
  const names: { name: string; index: boolean }[] = [];
  for (const s of items) {
    const named = s.match(/^constraint ([a-z_0-9]+) (primary key|unique|check|foreign key)/);
    if (named) {
      names.push({ name: named[1], index: named[2] === 'primary key' || named[2] === 'unique' });
      continue;
    }
    const cs = (list: string) => list.split(',').map((c) => c.trim()).join('_');
    let m: RegExpMatchArray | null;
    if ((m = s.match(/^primary key \(([^)]*)\)/))) names.push({ name: `${table}_pkey`, index: true });
    else if ((m = s.match(/^unique \(([^)]*)\)/))) names.push({ name: `${table}_${cs(m[1])}_key`, index: true });
    else if ((m = s.match(/^foreign key \(([^)]*)\)/))) names.push({ name: `${table}_${cs(m[1])}_fkey`, index: false });
    else if (s.startsWith('check ')) names.push({ name: checkName(s), index: false });
    else {
      const col = s.split(' ')[0];
      if (/\bprimary key\b/.test(s)) names.push({ name: `${table}_pkey`, index: true });
      if (/\bunique\b/.test(s)) names.push({ name: `${table}_${col}_key`, index: true });
      if (/\breferences\b/.test(s)) names.push({ name: `${table}_${col}_fkey`, index: false });
      for (const expr of checks(s)) names.push({ name: checkName(expr), index: false });
    }
  }
  return names;
}

const dupes = (list: string[]) => [...new Set(list.filter((x, i) => list.indexOf(x) !== i))];

function migrationNameClashes(sql: string): string[] {
  const problems: string[] = [];
  const indexNames: string[] = [...sql.replace(/--[^\n]*/g, '').matchAll(/create (?:unique )?index if not exists ([a-z_0-9]+)/g)].map((m) => m[1]);
  for (const { table, items } of tableItems(sql)) {
    const names = constraintNames(table, items);
    for (const d of dupes(names.map((n) => n.name))) problems.push(`constraint ${d} twice in ${table}`);
    indexNames.push(...names.filter((n) => n.index).map((n) => n.name));
  }
  for (const d of dupes(indexNames)) problems.push(`index ${d} twice`);
  return problems;
}

test('migration 20261218_rooms.sql: no constraint name twice in a table, no index name twice', () => {
  assert.deepEqual(tableItems(SQL).map((t) => t.table), ['rooms', 'room_players', 'match_queue']);
  const rooms = constraintNames('rooms', tableItems(SQL)[0].items).map((n) => n.name);
  for (const n of ['rooms_pkey', 'rooms_class_id_fkey', 'rooms_status_check', 'rooms_bot_difficulty_check', 'rooms_bot_flag_check', 'rooms_lesson_class_fkey']) {
    assert.ok(rooms.includes(n), n);
  }
  assert.deepEqual(migrationNameClashes(SQL), []);
  // The first version (as it failed with 42710 on the real database) is caught.
  const first = SQL.replace('constraint rooms_bot_flag_check check', 'constraint rooms_bot_difficulty_check check');
  assert.deepEqual(migrationNameClashes(first), ['constraint rooms_bot_difficulty_check twice in rooms']);
  assert.deepEqual(migrationNameClashes(SQL + '\ncreate index if not exists rooms_pkey on public.rooms (id);'), ['index rooms_pkey twice']);
});
