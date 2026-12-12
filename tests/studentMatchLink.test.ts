import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine';
import { MemoryBroadcaster } from '../src/server/matchBroadcast';
import { MemoryMatchStore } from '../src/server/matchStore';
import { createMatchService, MatchError, type StudentSession } from '../src/server/matchService';
import { createSessionService, SessionError } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import { COOKIE_NAME, createStudentAccounts, MemoryStudentAccountStore } from '../src/server/studentAccounts';
import { classRoutes, type RouteDeps } from '../src/server/studentRoutes';
import {
  accountIdOf,
  accountKey,
  isAccountKey,
  linkedAccount,
  linkFor,
  RECENT_PER_STUDENT,
  resultsByStudent,
  type AccountResultRow,
  type SignedInStudent,
} from '../src/server/studentLink';
import type { LoadedBattle } from '../src/server/battles';
import type { Tutor } from '../src/server/auth';

// feat/student-match-link (08/12/2026): a signed-in student (tc_student) who joins a class match of
// their own tutor plays as "acct:<student id>"; the tutor reads results by student. Memory stores
// only: nothing is written to Supabase.

const TUTOR_A = 'aaaaaaaa-0000-4000-8000-0000000000a1';
const TUTOR_B = 'bbbbbbbb-0000-4000-8000-0000000000b2';
const START = Date.UTC(2026, 11, 8, 9);

async function signedInDevice() {
  const accounts = createStudentAccounts({ store: new MemoryStudentAccountStore(), now: () => START });
  const cls = await accounts.createClass(TUTOR_A, 'ZZ_TEST_ Lớp 5A');
  const pins = await accounts.addStudents(TUTOR_A, cls.id, 'Minh Anh\nBống');
  const res = await accounts.login(cls.code, 'minh anh', pins[0].pin);
  assert.ok(res.ok);
  const cookie = `${COOKIE_NAME}=${encodeURIComponent(res.cookie)}`;
  const req = (c: string | null = cookie) => new Request('https://tutorcraft.test/api/session', { method: 'POST', headers: c ? { cookie: c } : {} });
  return { accounts, cls, pins, req, studentId: pins[0].id };
}

test('account keys: only the server makes them; any case or spacing of the prefix counts as one', () => {
  const id = '11111111-2222-4333-8444-555555555555';
  assert.equal(accountKey(id), `acct:${id}`);
  assert.ok(accountKey(id).length <= 64, 'fits student_key checks (1..64)');
  assert.equal(accountIdOf(accountKey(id)), id);
  assert.equal(accountIdOf('acct:'), null);
  assert.equal(accountIdOf('9f0c-device'), null);
  for (const k of ['acct:x', 'ACCT:x', '  Acct:x', 'acct:']) assert.ok(isAccountKey(k), k);
  for (const k of ['9f0c-device', 'anon', 'xacct:1', '', null, 42]) assert.ok(!isAccountKey(k), String(k));
});

test('linkFor: only an open match of the tutor who owns the student class', () => {
  const s: SignedInStudent = { studentId: 's1', nickname: 'Minh Anh', className: '5A', tutorId: TUTOR_A };
  assert.equal(linkFor(s, { open: true, tutorId: TUTOR_A }), s);
  assert.equal(linkFor(s, { open: true, tutorId: TUTOR_B }), null, 'another tutor: the account stays private');
  assert.equal(linkFor(s, { open: false, tutorId: TUTOR_A }), null, 'no open match: solo practice stays on the device key');
  assert.equal(linkFor(s, { open: true, tutorId: null }), null, 'a match without an owner');
  assert.equal(linkFor(null, { open: true, tutorId: TUTOR_A }), null);
  assert.equal(linkFor(s, null), null);
});

test('linkedAccount reads the tc_student cookie; a bad or missing one plays unlinked', async () => {
  const { accounts, req, studentId } = await signedInDevice();
  let asked = 0;
  const open = (tutorId: string | null) => ({ accounts: () => accounts, openMatch: async () => (asked++, { open: true, tutorId }) });

  const linked = await linkedAccount(req(), 'b1', open(TUTOR_A));
  assert.deepEqual(linked, { studentId, nickname: 'Minh Anh', className: 'ZZ_TEST_ Lớp 5A', tutorId: TUTOR_A });
  assert.equal(await linkedAccount(req(), 'b1', open(TUTOR_B)), null);

  asked = 0;
  assert.equal(await linkedAccount(req(null), 'b1', open(TUTOR_A)), null);
  assert.equal(asked, 0, 'no cookie: the match is not even looked up');
  assert.equal(await linkedAccount(req(`${COOKIE_NAME}=forged.value`), 'b1', open(TUTOR_A)), null, 'a forged cookie');
  assert.equal(await linkedAccount(req(), 'b1', { accounts: () => null, openMatch: async () => ({ open: true, tutorId: TUTOR_A }) }), null, 'no account service');

  // The tutor signs the student out everywhere: the old cookie no longer links.
  await accounts.signOutEverywhere(TUTOR_A, (await accounts.listClasses(TUTOR_A))[0].id, studentId);
  assert.equal(await linkedAccount(req(), 'b1', open(TUTOR_A)), null);

  // A failing lookup does not stop the class: unlinked, as before accounts.
  const quiet = console.error;
  console.error = () => {};
  try {
    const again = await signedInDevice();
    assert.equal(await linkedAccount(again.req(), 'b1', { accounts: () => again.accounts, openMatch: async () => Promise.reject(new Error('db down')) }), null);
  } finally {
    console.error = quiet;
  }
});

function battle(): LoadedBattle {
  const questions = E.fallbackPayload(4, 'link').questions;
  return { id: 'link-1', code: 'LNK111', topic: 'Link', config: { ...E.DEMO_CONFIG, level: 3, classCode: 'L5A' }, boss: E.DEMO_BOSS, questions, tutorName: 'Cô Lan', tutorId: TUTOR_A };
}

test('session start: an account plays as acct:<id> under its name; a browser cannot send acct:', async () => {
  const b = battle();
  const store = new MemorySessionStore();
  const svc = createSessionService({ loadBattle: async (id) => (id === b.id ? b : null), storeFor: () => store, persistResult: async () => 'skipped', now: () => START });
  const base = { battleId: b.id, variant: null, nickname: 'Tên tự gõ', avatar: '🦊', studentKey: 'device-key-1' };

  const linked = await svc.start({ ...base, account: { studentId: 'stu-1', nickname: 'Minh Anh' } });
  const rec = (await store.get((await svc.student(linked.token)).id))!;
  assert.equal(rec.studentKey, 'acct:stu-1');
  assert.equal(rec.nickname, 'Minh Anh', 'the name the tutor gave, not the one typed');

  const plain = await svc.start(base);
  const rec2 = (await store.get((await svc.student(plain.token)).id))!;
  assert.equal(rec2.studentKey, 'device-key-1', 'no account: the device key, as before');
  assert.equal(rec2.nickname, 'Tên tự gõ');
  assert.equal(rec2.studentKey, (await store.get((await svc.student((await svc.start({ ...base, account: null })).token)).id))!.studentKey);

  for (const forged of ['acct:stu-1', ' ACCT:stu-1', 'Acct:someone']) {
    await assert.rejects(svc.start({ ...base, studentKey: forged }), (e: SessionError) => e.status === 400, forged);
    await assert.rejects(svc.start({ ...base, studentKey: forged, account: { studentId: 'stu-1', nickname: 'Minh Anh' } }), (e: SessionError) => e.status === 400);
  }
});

function matchSetup() {
  const clock = 10_000_000;
  const store = new MemoryMatchStore();
  const sessions = new Map<string, StudentSession>();
  const b = { id: 'b1', code: 'ABC123', tutorId: TUTOR_A, config: { scenario: E.GAME_MODES[E.GameMode.RIVER_FISHING].scenarios[0], gameMode: E.GameMode.RIVER_FISHING, scenarioKey: 'fish-01', level: 3, classCode: 'LOP5A' } } as unknown as LoadedBattle;
  const svc = createMatchService({
    store,
    broadcaster: new MemoryBroadcaster(),
    now: () => clock,
    loadBattle: async (id) => (id === 'b1' ? b : null),
    session: async (token) => {
      const s = sessions.get(String(token));
      if (!s) throw new MatchError(401, 'bad token');
      return s;
    },
    scenario: async () => ({ tags: [], species: [] }),
  });
  let n = 0;
  const session = (studentKey: string, nickname: string) => {
    const token = `tok-${++n}`;
    sessions.set(token, { id: `sess-${n}`, battleId: 'b1', studentKey, nickname, avatar: '🐣' });
    return token;
  };
  return { svc, store, session };
}

test('class match: the open match tells its tutor to the server only; the account keeps its name', async () => {
  const { svc, session } = matchSetup();
  assert.deepEqual(await svc.openWithTutor('b1'), { open: false, tutorId: null });
  const { view } = await svc.create(TUTOR_A, 'b1');
  assert.deepEqual(await svc.openWithTutor('b1'), { open: true, status: 'lobby', minutes: 10, tutorId: TUTOR_A });
  assert.deepEqual(await svc.openFor('b1'), { open: true, status: 'lobby', minutes: 10 }, 'the browser answer has no tutor id');

  // The account ignores another name (the tutor's projector shows the class name of the student).
  const acct = session('acct:stu-1', 'Minh Anh');
  const j = await svc.join(acct, { name: 'Siêu nhân' });
  const meRow = (await svc.tutorMatch(TUTOR_A, { matchId: view.id }))!.players.find((p) => p.id === j.me.id)!;
  assert.equal(meRow.nickname, 'Minh Anh');
  assert.equal(meRow.account, true);

  // A device student keeps choosing a name, and may even pick the same one: the tutor sees who has an account.
  const dev = session('device-9', 'Em 9');
  const j2 = await svc.join(dev, { name: 'Minh Anh' });
  const devRow = (await svc.tutorMatch(TUTOR_A, { matchId: view.id }))!.players.find((p) => p.id === j2.me.id)!;
  assert.equal(devRow.nickname, 'Minh Anh');
  assert.equal(devRow.account, false);
  assert.ok(!('account' in j2.view.roster[0]), 'students never see who has an account');

  // Same account from a second device: the same player (score kept), not a new seat.
  const second = session('acct:stu-1', 'Minh Anh');
  const j3 = await svc.join(second);
  assert.equal(j3.me.id, j.me.id);

  // Asked to leave: the account cannot come back from any device.
  await svc.kick(TUTOR_A, view.id, j.me.id);
  await assert.rejects(svc.join(session('acct:stu-1', 'Minh Anh')), (e: MatchError) => e.status === 403);
});

test('results by student: newest first, totals, at most 5 recent, other keys ignored', () => {
  const students = [{ id: 's1', nickname: 'Minh Anh' }, { id: 's2', nickname: 'Bống' }];
  const row = (key: string, at: number, correct: number, answered: number): AccountResultRow => ({ studentKey: key, battleId: `b-${at}`, topic: `Chủ đề ${at}`, createdAt: at, correct, answered, accuracy: answered ? correct / answered : 0 });
  const rows = [row('acct:s1', 1, 3, 4), row('acct:s1', 3, 5, 5), row('device-x', 9, 9, 9), ...Array.from({ length: 6 }, (_, i) => row('acct:s1', 10 + i, 1, 2))];
  const [a, b] = resultsByStudent(students, rows);
  assert.equal(a.played, 8);
  assert.equal(a.correct, 3 + 5 + 6);
  assert.equal(a.answered, 4 + 5 + 12);
  assert.equal(a.lastAt, 15);
  assert.equal(a.recent.length, RECENT_PER_STUDENT);
  assert.deepEqual(a.recent.map((r) => r.at), [15, 14, 13, 12, 11]);
  assert.deepEqual(b, { studentId: 's2', nickname: 'Bống', played: 0, correct: 0, answered: 0, accuracy: null, lastAt: null, recent: [] });
});

test('route results: tutor only, own class only, asks for the class account keys of this tutor', async () => {
  const accounts = createStudentAccounts({ store: new MemoryStudentAccountStore(), now: () => START });
  const tutorA: Tutor = { id: TUTOR_A, email: 'a@test.invalid', name: 'A' };
  const tutorB: Tutor = { id: TUTOR_B, email: 'b@test.invalid', name: 'B' };
  const asked: { keys: string[]; tutorId: string }[] = [];
  const deps: RouteDeps = {
    accounts: () => accounts,
    tutor: async (req) => ({ 'Bearer a': tutorA, 'Bearer b': tutorB })[req.headers.get('authorization') ?? ''] ?? null,
    limit: async () => true,
    now: () => START,
    accountResults: async (keys, tutorId) => {
      asked.push({ keys, tutorId });
      return keys.slice(0, 1).map((k) => ({ studentKey: k, battleId: 'b1', topic: 'Animals', createdAt: START, correct: 4, answered: 5, accuracy: 0.8 }));
    },
  };
  const r = classRoutes(deps);
  const cls = await accounts.createClass(TUTOR_A, 'ZZ_TEST_ 4C');
  const pins = await accounts.addStudents(TUTOR_A, cls.id, 'Na\nNi');
  const url = `https://tutorcraft.test/api/classes/${cls.id}/results`;
  const ctx = () => ({ params: Promise.resolve({ id: cls.id }) });

  assert.equal((await r.results(new Request(url), ctx())).status, 401);
  assert.equal((await r.results(new Request(url, { headers: { authorization: 'Bearer b' } }), ctx())).status, 404, "another tutor's class");
  assert.equal(asked.length, 0);

  const ok = await r.results(new Request(url, { headers: { authorization: 'Bearer a' } }), ctx());
  assert.equal(ok.status, 200);
  assert.deepEqual(asked, [{ keys: pins.map((p) => `acct:${p.id}`), tutorId: TUTOR_A }]);
  const body = (await ok.json()) as { students: { nickname: string; played: number; correct: number; answered: number }[] };
  assert.deepEqual(body.students.map((s) => [s.nickname, s.played, s.correct, s.answered]), [['Na', 1, 4, 5], ['Ni', 0, 0, 0]]);
});
