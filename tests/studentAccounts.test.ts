import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seal, sessionKey } from '../src/server/crypto';
import { foldVi } from '../src/engine/nameKey';
import {
  AccountError,
  COOKIE_NAME,
  createStudentAccounts,
  FAIL_MEMORY_MS,
  hashPin,
  isWeakPin,
  validLoginPin,
  LOCK_STEPS,
  lockedMessage,
  LOCKED_FOREVER_MESSAGE,
  LOGIN_FAILED,
  MAX_CLASSES_PER_TUTOR,
  MAX_STUDENTS_PER_CLASS,
  MemoryStudentAccountStore,
  nameKey,
  newClassCode,
  newPin,
  nextFailure,
  normalizeClassCode,
  openStudentCookie,
  readCookie,
  sealStudentCookie,
  SESSION_MS,
  validPin,
  verifyPin,
  type LoginResult,
} from '../src/server/studentAccounts';
import { ms, SupabaseStudentAccountStore } from '../src/server/studentAccountsDb';
import { classRoutes, studentRoutes, type RouteDeps } from '../src/server/studentRoutes';
import type { Tutor } from '../src/server/auth';

// Student accounts (steps A and B): sign-in by class code + nickname + PIN, step-by-step lockout,
// tutor tools. Everything runs on the memory store: nothing is written to Supabase.

const TUTOR_A = 'aaaaaaaa-0000-4000-8000-000000000001';
const TUTOR_B = 'bbbbbbbb-0000-4000-8000-000000000002';
const START = Date.UTC(2026, 11, 8, 8);
const MIN = 60_000;

function setup() {
  let t = START;
  const store = new MemoryStudentAccountStore();
  const accounts = createStudentAccounts({ store, now: () => t });
  return { store, accounts, at: () => t, advance: (msec: number) => (t += msec) };
}
type Accounts = ReturnType<typeof setup>['accounts'];

async function classWithStudents(a: Accounts, names = ['Minh Anh', 'Bống']) {
  const cls = await a.createClass(TUTOR_A, 'ZZ_TEST_ Lớp 5A');
  const pins = await a.addStudents(TUTOR_A, cls.id, names.join('\n'));
  return { cls, pins };
}

const wrong = (pin: string) => (pin === '482913' ? '482914' : '482913');
const signedIn = (r: LoginResult) => {
  assert.ok(r.ok, `expected a sign-in, got ${JSON.stringify(r)}`);
  return r;
};
const isNotFound = (e: unknown) => e instanceof AccountError && e.status === 404;

// ------------------------------------------------------------------------------------- PIN hash
test('PIN hash: scrypt with its parameters and a salt, never the PIN itself', async () => {
  const h = await hashPin('482913');
  assert.match(h, /^scrypt\$16384\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/);
  assert.ok(!h.includes('482913'));
  assert.notEqual(await hashPin('482913'), h, 'a fresh salt each time');
  assert.equal(await verifyPin('482913', h), true);
  assert.equal(await verifyPin('482914', h), false);
  assert.equal(await verifyPin('', h), false);
});

test('PIN hash: anything malformed or with silly parameters is a no', async () => {
  const h = await hashPin('482913');
  const parts = h.split('$');
  for (const bad of ['', 'plain', h.replace('scrypt', 'bcrypt'), [...parts.slice(0, 1), String(2 ** 24), ...parts.slice(2)].join('$'), [...parts.slice(0, 5), 'AAAA'].join('$'), `${h}$x`]) {
    assert.equal(await verifyPin('482913', bad), false, bad.slice(0, 30));
  }
});

test('weak PINs: refused, and never handed out', () => {
  for (const p of ['000000', '111111', '999999', '123456', '654321', '234567', '987654', '012345', '121212', '123123', '112233', '123321', '12345', 'abcdef', '']) {
    assert.equal(isWeakPin(p), true, p);
  }
  for (const p of ['0000', '1111', '1234', '4321', '0123', '9876', '1212', '1122', '2580', '6969', '123', '12345']) assert.equal(isWeakPin(p), true, p);
  for (const p of ['482913', '7301', '205817', '019284', '7301', '4829', '0582']) assert.equal(isWeakPin(p), false, p);
  for (let i = 0; i < 2000; i += 1) {
    const p = newPin();
    assert.match(p, /^\d{4}$/);
    assert.equal(isWeakPin(p), false, p);
  }
});

test('class codes: alphabet without look-alikes, typed codes cleaned', () => {
  for (let i = 0; i < 200; i += 1) assert.match(newClassCode(), /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(normalizeClassCode(' k7q-2xm '), 'K7Q2XM');
  assert.equal(normalizeClassCode('K7Q2X'), null);
  assert.equal(normalizeClassCode('K7Q2X0'), null, '0 is not in the alphabet');
  assert.equal(normalizeClassCode(42), null);
  assert.equal(validPin('0123'), true);
  assert.equal(validPin('012345'), false, 'new PINs have 4 digits');
  assert.equal(validLoginPin('012345'), true, 'an old 6-digit PIN still signs in');
  assert.equal(validLoginPin('0123'), true);
  assert.equal(validLoginPin('01234'), false);
  assert.equal(validPin(123456), false);
});

// ------------------------------------------------------------------------------- name matching
test('name key: accents dropped, đ → d, any case, spaces squeezed (one rule for add and sign-in)', () => {
  assert.equal(nameKey('Bình'), 'binh');
  assert.equal(nameKey('  BÌNH  '), 'binh');
  assert.equal(nameKey('Đức  Anh'), 'duc anh');
  assert.equal(nameKey('Nguyễn Thị Ánh'), 'nguyen thi anh');
  assert.equal(nameKey('Ân'), nameKey('an'));
  assert.equal(foldVi('ĐẶNG'), 'dang');
  assert.equal(nameKey(42), '');
});

test('sign-in: the name matches without accents or case', async () => {
  const { accounts } = setup();
  const { cls, pins } = await classWithStudents(accounts, ['Bình Đức', 'Bống']);
  for (const typed of ['Bình Đức', 'binh duc', '  BINH   DUC ', 'bình đức']) {
    const r = signedIn(await accounts.login(cls.code.toLowerCase(), typed, pins[0].pin));
    assert.equal(r.me.nickname, 'Bình Đức', 'the name is kept as the tutor typed it');
  }
});

test('same name twice: refused, with a hint to add a letter', async () => {
  const { accounts } = setup();
  const { cls } = await classWithStudents(accounts, ['Ân']);
  await assert.rejects(accounts.addStudents(TUTOR_A, cls.id, 'Dũng\ndung'), (e: unknown) => e instanceof AccountError && e.status === 400 && /“dung B”/.test(e.message));
  await assert.rejects(accounts.addStudents(TUTOR_A, cls.id, ['AN']), (e: unknown) => e instanceof AccountError && e.status === 409 && /Lớp đã có em .*“AN B”/.test(e.message));
  assert.equal((await accounts.addStudents(TUTOR_A, cls.id, ['An B'])).length, 1);
  assert.equal((await accounts.listStudents(TUTOR_A, cls.id)).students.length, 2, 'all or none');
});

test('add students: nicknames only, PIN shown once and stored hashed, limits hold', async () => {
  const { accounts, store } = setup();
  const cls = await accounts.createClass(TUTOR_A, '  ZZ_TEST_   6B ');
  assert.equal(cls.name, 'ZZ_TEST_ 6B');
  await assert.rejects(accounts.createClass(TUTOR_A, '   '), (e: unknown) => e instanceof AccountError && e.status === 400);
  const pins = await accounts.addStudents(TUTOR_A, cls.id, 'An\n\n  Bình  \nChi');
  assert.deepEqual(pins.map((p) => p.nickname), ['An', 'Bình', 'Chi']);
  for (const p of pins) {
    const row = (await store.studentById(p.id))!;
    assert.ok(row.pinHash.startsWith('scrypt$') && !row.pinHash.includes(p.pin));
    assert.equal(isWeakPin(p.pin), false);
  }
  assert.ok(!/pin/i.test(JSON.stringify(await accounts.listStudents(TUTOR_A, cls.id))), 'the list never carries a PIN or its hash');
  await assert.rejects(accounts.addStudents(TUTOR_A, cls.id, '\n \n'), (e: unknown) => e instanceof AccountError && e.status === 400);
  await assert.rejects(accounts.addStudents(TUTOR_A, cls.id, Array.from({ length: MAX_STUDENTS_PER_CLASS }, (_, i) => `Em số ${i}`)), (e: unknown) => e instanceof AccountError && e.status === 409);
});

// ------------------------------------------------------------------------------------- lockout
test('lockout steps: 5 → 15 min, 10 → 60 min, 15 → until the tutor unlocks', async () => {
  const { accounts, store, advance, at } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const id = pins[0].id;
  const miss = () => accounts.login(cls.code, 'Minh Anh', wrong(pins[0].pin));

  for (let i = 1; i <= 4; i += 1) assert.deepEqual(await miss(), { ok: false, kind: 'failed' });
  assert.deepEqual(await miss(), { ok: false, kind: 'locked', until: at() + 15 * MIN });
  // Locked: the right PIN is refused and nothing more is counted.
  assert.deepEqual(await accounts.login(cls.code, 'Minh Anh', pins[0].pin), { ok: false, kind: 'locked', until: at() + 15 * MIN });
  assert.equal((await store.studentById(id))!.failedAttempts, 5);
  assert.equal((await accounts.listStudents(TUTOR_A, cls.id)).students[0].lockedUntil, at() + 15 * MIN);

  advance(15 * MIN);
  // The lock ran out, the count did not: the next miss is the 6th.
  assert.deepEqual(await miss(), { ok: false, kind: 'failed' });
  assert.equal((await store.studentById(id))!.failedAttempts, 6);
  for (let i = 7; i <= 9; i += 1) assert.deepEqual(await miss(), { ok: false, kind: 'failed' });
  assert.deepEqual(await miss(), { ok: false, kind: 'locked', until: at() + 60 * MIN });

  advance(60 * MIN);
  for (let i = 11; i <= 14; i += 1) assert.deepEqual(await miss(), { ok: false, kind: 'failed' });
  const forever = await miss();
  assert.ok(!forever.ok && forever.kind === 'locked' && forever.until === Infinity);
  advance(3 * 24 * 60 * MIN);
  assert.ok(!(await accounts.login(cls.code, 'Minh Anh', pins[0].pin)).ok, 'still locked days later');
  const listed = (await accounts.listStudents(TUTOR_A, cls.id)).students[0];
  assert.equal(listed.lockedForever, true);
  assert.equal(listed.lockedUntil, null);

  // The tutor unlocks: the count is back to 0 and the right PIN gets in.
  await accounts.unlockStudent(TUTOR_A, cls.id, id);
  assert.equal((await store.studentById(id))!.failedAttempts, 0);
  signedIn(await accounts.login(cls.code, 'Minh Anh', pins[0].pin));
  // Another student of the class was never affected.
  signedIn(await accounts.login(cls.code, 'Bống', pins[1].pin));
});

test('lockout count: back to 0 on a right PIN; starts again from 1 after 24 h without a miss', async () => {
  const { accounts, store, advance } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const id = pins[0].id;
  for (let i = 0; i < 3; i += 1) await accounts.login(cls.code, 'Minh Anh', wrong(pins[0].pin));
  signedIn(await accounts.login(cls.code, 'Minh Anh', pins[0].pin));
  assert.equal((await store.studentById(id))!.failedAttempts, 0);

  for (let i = 0; i < 4; i += 1) await accounts.login(cls.code, 'Minh Anh', wrong(pins[0].pin));
  advance(FAIL_MEMORY_MS + 1);
  await accounts.login(cls.code, 'Minh Anh', wrong(pins[0].pin));
  const s = (await store.studentById(id))!;
  assert.equal(s.failedAttempts, 1, 'the old misses are forgotten');
  assert.equal(s.lockedUntil, null);
});

test('nextFailure: the rule the SQL function mirrors', () => {
  const t = START;
  const at = (n: number, last: number | null = t - MIN, lockedUntil: number | null = null) => nextFailure({ failedAttempts: n, lastFailedAt: last, lockedUntil }, t);
  assert.deepEqual(at(0, null), { failedAttempts: 1, lastFailedAt: t, lockedUntil: null });
  assert.equal(at(4).lockedUntil, t + LOCK_STEPS[0].ms);
  assert.equal(at(9).lockedUntil, t + LOCK_STEPS[1].ms);
  assert.equal(at(14).lockedUntil, Infinity);
  assert.equal(at(20).lockedUntil, Infinity);
  assert.equal(at(5, t - MIN, t - 1).lockedUntil, t - 1, 'a run-out lock is left as it was (not locked)');
  assert.equal(at(9, t - FAIL_MEMORY_MS - 1).failedAttempts, 1);
  assert.equal(at(99).failedAttempts, 100);
  assert.equal(at(100).failedAttempts, 100);
});

test('lock messages: minutes left, or ask the tutor', () => {
  assert.match(lockedMessage(START + 15 * MIN, START), /15 phút/);
  assert.match(lockedMessage(START + 61_000, START), /2 phút/);
  assert.equal(lockedMessage(Infinity, START), LOCKED_FOREVER_MESSAGE);
  assert.match(LOCKED_FOREVER_MESSAGE, /thầy\/cô mở khoá/);
});

// ------------------------------------------------------------------------- not telling who exists
test('no leak: a wrong code, an unknown name and a wrong PIN look the same, locks included', async () => {
  const { accounts } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const real = () => accounts.login(cls.code, 'Minh Anh', wrong(pins[0].pin));
  const ghost = () => accounts.login(cls.code, 'Không Có Em Này', pins[0].pin);
  const noClass = () => accounts.login('ZZZZZZ', 'Minh Anh', pins[0].pin);
  for (let i = 1; i <= 4; i += 1) {
    const results = [await real(), await ghost(), await noClass()];
    for (const r of results) assert.deepEqual(r, { ok: false, kind: 'failed' }, `try ${i}`);
  }
  // The 5th try locks for 15 minutes whether the name exists or not.
  for (const r of [await real(), await ghost(), await noClass()]) assert.deepEqual(r, { ok: false, kind: 'locked', until: START + 15 * MIN });
  const odd: [unknown, unknown, unknown][] = [[null, null, null], [cls.code, { $ne: '' }, ['123456']], [cls.code, 'Bống', '']];
  for (const c of odd) {
    const r = await accounts.login(c[0], c[1], c[2]);
    assert.ok(!r.ok && r.kind !== 'archived');
  }
});

// ---------------------------------------------------------------------------- sessions and PINs
test('new PIN from the tutor: unlocks and signs out every old session', async () => {
  const { accounts } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const first = signedIn(await accounts.login(cls.code, 'Minh Anh', pins[0].pin));
  for (let i = 0; i < 15; i += 1) await accounts.login(cls.code, 'Minh Anh', wrong(pins[0].pin));
  const fresh = await accounts.resetPin(TUTOR_A, cls.id, pins[0].id);
  assert.equal(isWeakPin(fresh.pin), false);
  assert.deepEqual(await accounts.me(first.cookie), { ok: false, reason: 'signed_out' });
  if (fresh.pin !== pins[0].pin) assert.ok(!(await accounts.login(cls.code, 'Minh Anh', pins[0].pin)).ok);
  const again = signedIn(await accounts.login(cls.code, 'Minh Anh', fresh.pin));
  assert.ok((await accounts.me(again.cookie)).ok);
});

test('new PIN for the whole class: one per student, old ones dead', async () => {
  const { accounts } = setup();
  const { cls, pins } = await classWithStudents(accounts, ['An', 'Bình', 'Chi']);
  const before = signedIn(await accounts.login(cls.code, 'An', pins[0].pin));
  const all = await accounts.resetAllPins(TUTOR_A, cls.id);
  assert.deepEqual(all.map((p) => p.nickname).sort(), ['An', 'Bình', 'Chi']);
  assert.deepEqual(await accounts.me(before.cookie), { ok: false, reason: 'signed_out' });
  for (const p of all) signedIn(await accounts.login(cls.code, p.nickname, p.pin));
});

test('sign out everywhere: every session ends, the PIN still works', async () => {
  const { accounts } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const a = signedIn(await accounts.login(cls.code, 'Bống', pins[1].pin));
  const b = signedIn(await accounts.login(cls.code, 'bong', pins[1].pin));
  await accounts.signOutEverywhere(TUTOR_A, cls.id, pins[1].id);
  assert.deepEqual(await accounts.me(a.cookie), { ok: false, reason: 'signed_out' });
  assert.deepEqual(await accounts.me(b.cookie), { ok: false, reason: 'signed_out' });
  signedIn(await accounts.login(cls.code, 'Bống', pins[1].pin));
});

test('student changes PIN: weak ones refused, a wrong old PIN counts, other devices signed out', async () => {
  const { accounts, store } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const here = signedIn(await accounts.login(cls.code, 'Minh Anh', pins[0].pin));
  const there = signedIn(await accounts.login(cls.code, 'Minh Anh', pins[0].pin));
  const old = pins[0].pin;

  for (const weak of ['1111', '1234', '4321', '0000', '1212']) {
    const r = await accounts.changePin(here.cookie, old, weak, weak);
    assert.ok(!r.ok && r.kind === 'invalid', weak);
  }
  const mismatch = await accounts.changePin(here.cookie, old, '7301', '7302');
  assert.ok(!mismatch.ok && mismatch.kind === 'invalid');
  assert.deepEqual(await accounts.changePin(here.cookie, wrong(old), '7301', '7301'), { ok: false, kind: 'wrong_old' });
  assert.equal((await store.studentById(pins[0].id))!.failedAttempts, 1, 'a wrong old PIN counts toward the lock');

  const done = await accounts.changePin(here.cookie, old, '7301', '7301');
  assert.ok(done.ok);
  assert.ok((await accounts.me(done.cookie)).ok, 'this device stays signed in (new cookie)');
  assert.deepEqual(await accounts.me(there.cookie), { ok: false, reason: 'signed_out' });
  assert.ok(!(await accounts.login(cls.code, 'Minh Anh', old)).ok || old === '7301');
  signedIn(await accounts.login(cls.code, 'Minh Anh', '7301'));
  assert.equal((await store.studentById(pins[0].id))!.failedAttempts, 0);
});

test('student changes PIN: 5 wrong old PINs lock the account', async () => {
  const { accounts } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const here = signedIn(await accounts.login(cls.code, 'Bống', pins[1].pin));
  for (let i = 0; i < 4; i += 1) assert.deepEqual(await accounts.changePin(here.cookie, wrong(pins[1].pin), '7301', '7301'), { ok: false, kind: 'wrong_old' });
  const fifth = await accounts.changePin(here.cookie, wrong(pins[1].pin), '7301', '7301');
  assert.ok(!fifth.ok && fifth.kind === 'locked');
  const locked = await accounts.changePin(here.cookie, pins[1].pin, '7301', '7301');
  assert.ok(!locked.ok && locked.kind === 'locked', 'even the right old PIN waits');
});

test('rename and remove: the new name signs in; a removed student is told why', async () => {
  const { accounts } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const s = signedIn(await accounts.login(cls.code, 'Bống', pins[1].pin));
  await assert.rejects(accounts.renameStudent(TUTOR_A, cls.id, pins[1].id, 'MINH ANH'), (e: unknown) => e instanceof AccountError && e.status === 409);
  assert.equal((await accounts.renameStudent(TUTOR_A, cls.id, pins[1].id, 'Bống B')).nickname, 'Bống B');
  signedIn(await accounts.login(cls.code, 'bong b', pins[1].pin));
  await accounts.deleteStudent(TUTOR_A, cls.id, pins[1].id);
  assert.deepEqual(await accounts.me(s.cookie), { ok: false, reason: 'removed' });
  assert.ok(!(await accounts.login(cls.code, 'Bống B', pins[1].pin)).ok);
});

// ------------------------------------------------------------------------------------- classes
test('archived class: a right PIN is told the class is archived, a wrong one learns nothing', async () => {
  const { accounts } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const s = signedIn(await accounts.login(cls.code, 'Minh Anh', pins[0].pin));
  assert.ok((await accounts.setArchived(TUTOR_A, cls.id, true)).archivedAt);
  assert.deepEqual(await accounts.me(s.cookie), { ok: false, reason: 'archived' });
  assert.deepEqual(await accounts.login(cls.code, 'Minh Anh', pins[0].pin), { ok: false, kind: 'archived' });
  assert.deepEqual(await accounts.login(cls.code, 'Minh Anh', wrong(pins[0].pin)), { ok: false, kind: 'failed' });
  assert.equal((await accounts.setArchived(TUTOR_A, cls.id, false)).archivedAt, null);
  signedIn(await accounts.login(cls.code, 'Minh Anh', pins[0].pin));
});

test('50 classes: only classes in use count; restoring past the limit is refused', async () => {
  const { accounts } = setup();
  const made = [];
  for (let i = 0; i < MAX_CLASSES_PER_TUTOR; i += 1) made.push(await accounts.createClass(TUTOR_A, `ZZ_TEST_ ${i}`));
  await assert.rejects(accounts.createClass(TUTOR_A, 'ZZ_TEST_ one too many'), (e: unknown) => e instanceof AccountError && e.status === 409);
  await accounts.setArchived(TUTOR_A, made[0].id, true);
  const extra = await accounts.createClass(TUTOR_A, 'ZZ_TEST_ fits again');
  assert.ok(extra.id);
  await assert.rejects(accounts.setArchived(TUTOR_A, made[0].id, false), (e: unknown) => e instanceof AccountError && e.status === 409);
  assert.equal((await accounts.listClasses(TUTOR_A)).length, MAX_CLASSES_PER_TUTOR + 1);
});

test('new class code: right format, old code dead, signed-in students stay', async () => {
  const { accounts } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const s = signedIn(await accounts.login(cls.code, 'Minh Anh', pins[0].pin));
  const next = await accounts.changeClassCode(TUTOR_A, cls.id);
  assert.match(next.code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.notEqual(next.code, cls.code);
  assert.ok(!(await accounts.login(cls.code, 'Minh Anh', pins[0].pin)).ok);
  signedIn(await accounts.login(next.code, 'Minh Anh', pins[0].pin));
  assert.ok((await accounts.me(s.cookie)).ok);
});

test('tutors: another tutor can do nothing to a class that is not theirs (answer: not found)', async () => {
  const { accounts } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const theirs = await accounts.createClass(TUTOR_B, 'ZZ_TEST_ B');
  assert.deepEqual((await accounts.listClasses(TUTOR_B)).map((c) => c.id), [theirs.id]);
  const sid = pins[0].id;
  const tries: Promise<unknown>[] = [
    accounts.listStudents(TUTOR_B, cls.id),
    accounts.addStudents(TUTOR_B, cls.id, 'Kẻ lạ'),
    accounts.resetPin(TUTOR_B, cls.id, sid),
    accounts.resetAllPins(TUTOR_B, cls.id),
    accounts.unlockStudent(TUTOR_B, cls.id, sid),
    accounts.signOutEverywhere(TUTOR_B, cls.id, sid),
    accounts.renameStudent(TUTOR_B, cls.id, sid, 'Đổi'),
    accounts.deleteStudent(TUTOR_B, cls.id, sid),
    accounts.changeClassCode(TUTOR_B, cls.id),
    accounts.setArchived(TUTOR_B, cls.id, true),
    // B's own class in the path, A's student: still no.
    accounts.resetPin(TUTOR_B, theirs.id, sid),
    accounts.deleteStudent(TUTOR_B, theirs.id, sid),
  ];
  for (const t of tries) await assert.rejects(t, isNotFound);
  // A's own student under A's other class path: no either.
  const other = await accounts.createClass(TUTOR_A, 'ZZ_TEST_ A2');
  await assert.rejects(accounts.resetPin(TUTOR_A, other.id, sid), isNotFound);
  // Nothing changed for A.
  const after = await accounts.listStudents(TUTOR_A, cls.id);
  assert.equal(after.students.length, 2);
  assert.equal(after.class.code, cls.code);
  assert.equal(after.class.archivedAt, null);
  signedIn(await accounts.login(cls.code, 'Minh Anh', pins[0].pin));
});

// --------------------------------------------------------------------------------------- cookie
test('cookie: edited, expired, or a battle token never passes as a sign-in', async () => {
  const { accounts, advance } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const res = signedIn(await accounts.login(cls.code, 'Bống', pins[1].pin));
  // Change the second-to-last character to a different one (the cookie is random: looking at the
  // last character instead left it unchanged about once in 64 runs, and then it signed in).
  const flip = res.cookie.slice(0, -2) + (res.cookie.at(-2) === 'A' ? 'B' : 'A') + res.cookie.slice(-1);
  assert.notEqual(flip, res.cookie);
  assert.deepEqual(await accounts.me(flip), { ok: false, reason: 'expired' });
  assert.deepEqual(await accounts.me(42), { ok: false, reason: 'expired' });
  assert.deepEqual(await accounts.me(seal({ k: 'stu', s: pins[1].id, c: cls.id, v: 0, e: START + SESSION_MS }, sessionKey())), { ok: false, reason: 'expired' });
  assert.equal((await accounts.me(sealStudentCookie({ s: pins[1].id, c: 'other', v: 0, e: START + SESSION_MS }))).ok, false);
  assert.ok(openStudentCookie(res.cookie, START + SESSION_MS - 1));
  assert.equal(openStudentCookie(res.cookie, START + SESSION_MS), null);
  advance(SESSION_MS + 1);
  assert.deepEqual(await accounts.me(res.cookie), { ok: false, reason: 'expired' });
});

test('readCookie: finds the one cookie, survives junk', () => {
  assert.equal(readCookie(`a=1; ${COOKIE_NAME}=v1.abc; b=2`, COOKIE_NAME), 'v1.abc');
  assert.equal(readCookie('a=1', COOKIE_NAME), null);
  assert.equal(readCookie(`${COOKIE_NAME}=%E0%A4%A`, COOKIE_NAME), null);
  assert.equal(readCookie(null, COOKIE_NAME), null);
});

// --------------------------------------------------------------------------------------- routes
function routeDeps(accounts: Accounts, who: Record<string, Tutor> = {}, allow: boolean | ((key: string) => boolean) = true): RouteDeps {
  return {
    accounts: () => accounts,
    tutor: async (req) => who[req.headers.get('authorization') ?? ''] ?? null,
    limit: async (key) => (typeof allow === 'function' ? allow(key) : allow),
    now: () => START,
  };
}
const tutorA: Tutor = { id: TUTOR_A, email: 'a@test.invalid', name: 'A' };
const tutorB: Tutor = { id: TUTOR_B, email: 'b@test.invalid', name: 'B' };
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) });
const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const LOGIN = 'https://tutorcraft.test/api/student/login';

test('route login: HttpOnly cookie on success; 401 one message; 423 lock; 403 archived', async () => {
  const { accounts } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const r = studentRoutes(routeDeps(accounts));

  const ok = await r.login(post(LOGIN, { code: cls.code, name: 'minh anh', pin: pins[0].pin }));
  assert.equal(ok.status, 200);
  const cookie = ok.headers.get('set-cookie')!;
  for (const part of [`${COOKIE_NAME}=v1.`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${SESSION_MS / 1000}`, 'Secure']) assert.ok(cookie.includes(part), part);

  const bodies = new Set<string>();
  for (const b of [{ code: 'ZZZZZZ', name: 'Minh Anh', pin: pins[0].pin }, { code: cls.code, name: 'Ai đó', pin: pins[0].pin }, { code: cls.code, name: 'Minh Anh', pin: wrong(pins[0].pin) }]) {
    const res = await r.login(post(LOGIN, b));
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('set-cookie'), null);
    bodies.add(await res.text());
  }
  assert.deepEqual([...bodies], [JSON.stringify({ error: LOGIN_FAILED })]);
  assert.ok(!/Minh|Bống/.test(LOGIN_FAILED));

  for (let i = 0; i < 3; i += 1) await r.login(post(LOGIN, { code: cls.code, name: 'Minh Anh', pin: wrong(pins[0].pin) }));
  const locked = await r.login(post(LOGIN, { code: cls.code, name: 'Minh Anh', pin: wrong(pins[0].pin) }));
  assert.equal(locked.status, 423);
  assert.match((await locked.json()).error, /15 phút/);

  await accounts.setArchived(TUTOR_A, cls.id, true);
  const archived = await r.login(post(LOGIN, { code: cls.code, name: 'Bống', pin: pins[1].pin }));
  assert.equal(archived.status, 403);
  assert.match((await archived.json()).error, /lưu trữ/);

  assert.equal((await r.login(post(LOGIN, '{bad'))).status, 400);
  assert.equal((await studentRoutes(routeDeps(accounts, {}, false)).login(post(LOGIN, { code: cls.code, name: 'Bống', pin: pins[1].pin }))).status, 429);
});

test('route login: Secure only over https (Safari drops a Secure cookie on http://localhost)', async () => {
  const { accounts } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const r = studentRoutes(routeDeps(accounts));
  const cookieFor = async (url: string, headers: Record<string, string> = {}) => {
    const res = await r.login(post(url, { code: cls.code, name: 'Minh Anh', pin: pins[0].pin }, headers));
    assert.equal(res.status, 200, url);
    const cookie = res.headers.get('set-cookie')!;
    assert.ok(cookie.startsWith(`${COOKIE_NAME}=`), url);
    return cookie;
  };
  for (const url of ['http://localhost:3000/api/student/login', 'http://127.0.0.1:3000/api/student/login', 'http://192.168.1.5:3000/api/student/login']) {
    assert.ok(!/;\s*Secure/i.test(await cookieFor(url)), url);
  }
  assert.ok(/;\s*Secure/.test(await cookieFor(LOGIN)));
  // Behind Vercel the app sees http, but the forwarded protocol is https: still Secure.
  assert.ok(/;\s*Secure/.test(await cookieFor('http://localhost:3000/api/student/login', { 'x-forwarded-proto': 'https' })));
});

test('route me / pin / logout: reasons, a fresh cookie after a new PIN', async () => {
  const { accounts } = setup();
  const { cls, pins } = await classWithStudents(accounts);
  const r = studentRoutes(routeDeps(accounts));
  const login = await r.login(post(LOGIN, { code: cls.code, name: 'Bống', pin: pins[1].pin }));
  const value = login.headers.get('set-cookie')!.split(';')[0];
  const me = (cookie: string) => r.me(new Request('https://tutorcraft.test/api/student/me', { headers: { cookie } }));

  assert.equal((await (await me(value)).json()).me.nickname, 'Bống');
  assert.deepEqual(await (await r.me(new Request('https://tutorcraft.test/api/student/me'))).json(), { me: null });

  const changed = await r.changePin(post('https://tutorcraft.test/api/student/pin', { old: pins[1].pin, pin: '7301', again: '7301' }, { cookie: value }));
  assert.equal(changed.status, 200);
  const fresh = changed.headers.get('set-cookie')!.split(';')[0];
  assert.ok((await (await me(fresh)).json()).me);
  const stale = await me(value);
  const body = await stale.json();
  assert.equal(body.reason, 'signed_out');
  assert.match(stale.headers.get('set-cookie')!, /Max-Age=0/);

  const weak = await r.changePin(post('https://tutorcraft.test/api/student/pin', { old: '7301', pin: '1234', again: '1234' }, { cookie: fresh }));
  assert.equal(weak.status, 400);
  assert.equal((await r.changePin(post('https://tutorcraft.test/api/student/pin', {}, {}))).status, 401);

  const out = await r.logout(new Request('https://tutorcraft.test/api/student/logout', { method: 'POST' }));
  assert.match(out.headers.get('set-cookie')!, new RegExp(`^${COOKIE_NAME}=;.*Max-Age=0`));
});

test('route classes: tutor only, own classes only, rate limits on PIN and lock actions', async () => {
  const { accounts } = setup();
  const r = classRoutes(routeDeps(accounts, { 'Bearer a': tutorA, 'Bearer b': tutorB }));
  const base = 'https://tutorcraft.test/api/classes';
  const A = { authorization: 'Bearer a' };
  const B = { authorization: 'Bearer b' };

  assert.equal((await r.list(new Request(base))).status, 401);
  const cls = (await (await r.create(post(base, { name: 'ZZ_TEST_ 4C' }, A))).json()).class;
  const added = await r.addStudents(post(`${base}/${cls.id}/students`, { names: 'Na\nNi' }, A), ctx({ id: cls.id }));
  assert.equal(added.status, 201);
  const pins = (await added.json()).added as { id: string; pin: string }[];
  const listA = await r.students(new Request(`${base}/${cls.id}/students`, { headers: A }), ctx({ id: cls.id }));
  assert.ok(!/"pin/i.test(await listA.text()));

  const sid = pins[0].id;
  const act = (h: Record<string, string>, action: string, extra = {}) => r.studentAction(post(`${base}/${cls.id}/students/${sid}`, { action, ...extra }, h), ctx({ id: cls.id, sid }));
  for (const res of [
    await r.students(new Request(`${base}/${cls.id}/students`, { headers: B }), ctx({ id: cls.id })),
    await r.addStudents(post(`${base}/${cls.id}/students`, { names: 'Lạ' }, B), ctx({ id: cls.id })),
    await r.resetAll(post(`${base}/${cls.id}/pins`, {}, B), ctx({ id: cls.id })),
    await r.update(post(`${base}/${cls.id}`, { action: 'new-code' }, B), ctx({ id: cls.id })),
    await r.update(post(`${base}/${cls.id}`, { action: 'archive' }, B), ctx({ id: cls.id })),
    await act(B, 'reset-pin'),
    await act(B, 'unlock'),
    await act(B, 'sign-out'),
    await act(B, 'rename', { name: 'X' }),
    await r.removeStudent(new Request(`${base}/${cls.id}/students/${sid}`, { method: 'DELETE', headers: B }), ctx({ id: cls.id, sid })),
  ]) assert.equal(res.status, 404);

  assert.equal((await act(A, 'nope')).status, 400);
  const reset = await act(A, 'reset-pin');
  assert.equal(reset.status, 200);
  assert.match((await reset.json()).pin.pin, /^\d{4}$/);
  assert.equal((await act(A, 'unlock')).status, 200);
  assert.equal((await act(A, 'sign-out')).status, 200);
  assert.equal((await (await act(A, 'rename', { name: 'Na B' })).json()).student.nickname, 'Na B');
  const all = await r.resetAll(post(`${base}/${cls.id}/pins`, {}, A), ctx({ id: cls.id }));
  assert.equal((await all.json()).pins.length, 2);
  const code = await r.update(post(`${base}/${cls.id}`, { action: 'new-code' }, A), ctx({ id: cls.id }));
  assert.notEqual((await code.json()).class.code, cls.code);

  // Limits: the PIN / unlock / sign-out actions have their own, tighter count.
  const limited = classRoutes(routeDeps(accounts, { 'Bearer a': tutorA }, (key) => !key.startsWith('classes-reset-pin')));
  assert.equal((await limited.studentAction(post(`${base}/${cls.id}/students/${sid}`, { action: 'reset-pin' }, A), ctx({ id: cls.id, sid }))).status, 429);
  assert.equal((await limited.studentAction(post(`${base}/${cls.id}/students/${sid}`, { action: 'unlock' }, A), ctx({ id: cls.id, sid }))).status, 200);
});

// ------------------------------------------------------------------------------ Supabase mapping
test('Supabase store: infinity lock, the new SQL functions, a taken code or name is a soft no', async () => {
  const calls: { name: string; arg?: unknown }[] = [];
  let error: { code: string; message: string } | null = null;
  const classRow = { id: 'c1', tutor_id: TUTOR_A, name: 'L', code: 'ABCDEF', created_at: '2026-12-08T08:00:00.000Z', archived_at: null };
  const q: Record<string, unknown> = {};
  const chain = () => q;
  Object.assign(q, {
    insert: (arg: unknown) => (calls.push({ name: 'insert', arg }), q),
    update: (arg: unknown) => (calls.push({ name: 'update', arg }), q),
    delete: chain,
    select: chain,
    eq: chain,
    is: chain,
    order: chain,
    limit: chain,
    single: async () => (error ? { data: null, error } : { data: classRow, error: null }),
    maybeSingle: async () => (error ? { data: null, error } : { data: classRow, error: null }),
    then: (res: (v: unknown) => void) => res({ data: [], error }),
  });
  const db = {
    from: () => q,
    rpc: async (fn: string, arg: unknown) => {
      calls.push({ name: fn, arg });
      return { data: [{ failed_attempts: 15, locked_until: 'infinity', last_failed_at: '2026-12-08T08:00:00.000Z' }], error: null };
    },
  };
  const store = new SupabaseStudentAccountStore(db as never);
  assert.equal(ms('infinity'), Infinity);
  assert.equal(ms(null), null);
  assert.equal((await store.classById('aaaaaaaa-0000-4000-8000-000000000009'))!.archivedAt, null);
  assert.deepEqual(await store.recordFailure('s1'), { failedAttempts: 15, lockedUntil: Infinity, lastFailedAt: Date.parse('2026-12-08T08:00:00.000Z') });
  assert.deepEqual(calls.at(-1), { name: 'student_login_failed', arg: { p_student: 's1' } });
  await store.bumpSession('s1');
  assert.deepEqual(calls.at(-1), { name: 'student_bump_session', arg: { p_student: 's1' } });
  await store.unlock('s1');
  assert.deepEqual(calls.at(-1), { name: 'update', arg: { failed_attempts: 0, locked_until: null, last_failed_at: null } });
  error = { code: '23505', message: 'duplicate key' };
  assert.equal(await store.updateClass('aaaaaaaa-0000-4000-8000-000000000009', { code: 'ABCDEF' }), 'taken');
  assert.equal(await store.renameStudent('s1', 'A', 'a'), false);
  assert.equal(await store.createClass({ id: 'c2', tutorId: TUTOR_A, name: 'L', code: 'ABCDEF', createdAt: 0, archivedAt: null }), null);
  assert.equal(await store.classById('not-a-uuid'), null, 'no query for a bad id');
});
