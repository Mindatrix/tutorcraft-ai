import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOGIN_FAILED, ARCHIVED_MESSAGE, lockedMessage } from '../src/server/studentAccounts';
import {
  BAD_CODE,
  CODE_SHORT,
  LOGIN_MESSAGES,
  loginErrorMessage,
  PIN_HINT,
  pinProblem,
  retryAfterSeconds,
  tooManyMessage,
  cleanCode,
  cleanPin,
  filterNicknames,
  needsSearch,
  pinReady,
  ROSTER_NOTES,
  rosterStep,
} from '../src/components/student/loginFlow';

test('name search folds accents, đ and case; empty query keeps every name in order', () => {
  const names = ['Bống', 'Đức Anh', 'Minh Anh', 'Ngọc Ánh', 'Tí'];
  assert.deepEqual(filterNicknames(names, ''), names);
  assert.deepEqual(filterNicknames(names, '   '), names);
  assert.deepEqual(filterNicknames(names, 'anh'), ['Đức Anh', 'Minh Anh', 'Ngọc Ánh']);
  assert.deepEqual(filterNicknames(names, 'duc'), ['Đức Anh']);
  assert.deepEqual(filterNicknames(names, 'NGOC  ANH'), ['Ngọc Ánh']);
  assert.deepEqual(filterNicknames(names, 'bống'), ['Bống']);
  assert.deepEqual(filterNicknames(names, 'zz'), []);
});

test('search box only above 12 names', () => {
  assert.equal(needsSearch(12), false);
  assert.equal(needsSearch(13), true);
  assert.equal(needsSearch(0), false);
});

test('PIN: 4 digits, or 6 for an old PIN; nothing else', () => {
  for (const p of ['0123', '7301', '482913']) assert.equal(pinReady(p), true, p);
  for (const p of ['', '123', '12345', '1234567', '12a4', '12 4', '١٢٣٤']) assert.equal(pinReady(p), false, p);
  assert.equal(cleanPin('12-34 56 78'), '123456', 'digits only, at most 6');
  assert.equal(cleanCode(' k7q-2xm9 '), 'K7Q2XM');
});

test('roster answer: a list only with enabled names; typed name otherwise', () => {
  assert.deepEqual(rosterStep(200, { enabled: true, className: 'Lớp 3A', nicknames: ['Bống', 'Minh Anh'] }), {
    kind: 'list',
    className: 'Lớp 3A',
    nicknames: ['Bống', 'Minh Anh'],
  });
  // Tutor hid the list: type the name, no extra note.
  assert.deepEqual(rosterStep(200, { enabled: false }), { kind: 'type', note: null });
  assert.deepEqual(rosterStep(200, { enabled: false, archived: true }), { kind: 'type', note: ROSTER_NOTES.archived });
  assert.deepEqual(rosterStep(429, { error: 'x' }), { kind: 'type', note: ROSTER_NOTES.busy });
  assert.deepEqual(rosterStep(null, null), { kind: 'type', note: ROSTER_NOTES.offline });
  assert.deepEqual(rosterStep(503, { error: 'x' }), { kind: 'type', note: ROSTER_NOTES.offline });
  assert.deepEqual(rosterStep(500, null), { kind: 'type', note: ROSTER_NOTES.offline });
  assert.deepEqual(rosterStep(200, 'oops'), { kind: 'type', note: ROSTER_NOTES.offline });
  // An empty class, or odd entries, never makes an empty button list.
  assert.deepEqual(rosterStep(200, { enabled: true, className: 'L', nicknames: [] }), { kind: 'type', note: null });
  assert.deepEqual(rosterStep(200, { enabled: true, nicknames: [1, '', '  ', 'An'] }), { kind: 'list', className: '', nicknames: ['An'] });
  assert.deepEqual(rosterStep(200, { nicknames: ['An'] }), { kind: 'type', note: null }, 'enabled must be true');
});

test('roster answer: a wrong code stays on the code step and shows no names', () => {
  const r = rosterStep(404, { error: 'Mã lớp chưa đúng', nicknames: ['Lộ'] });
  assert.deepEqual(r, { kind: 'bad-code', message: BAD_CODE });
});

test('notes are short Vietnamese', () => {
  assert.match(ROSTER_NOTES.archived, /^Lớp đã lưu trữ/);
  assert.match(ROSTER_NOTES.busy, /^Thử lại sau ít phút/);
});

// ---------- the PIN and the messages (UI pass, 17/12/2026) ----------

test('PIN box: digits only, spaces and letters dropped, pasted text cleaned, at most 6', () => {
  assert.equal(cleanPin(' 12 34 '), '1234');
  assert.equal(cleanPin('PIN: 0427'), '0427');
  assert.equal(cleanPin('12-34-56-78'), '123456');
  assert.equal(cleanPin('abc'), '');
  assert.equal(cleanCode(' k7q2-xm '), 'K7Q2XM');
});

test('PIN problems: empty, too short, 5 digits; 4 and 6 digits are fine', () => {
  assert.equal(pinProblem(''), 'Em nhập PIN nhé!');
  assert.match(pinProblem('12') ?? '', /4 chữ số/);
  assert.match(pinProblem('12345') ?? '', /PIN cũ có 6 chữ số/);
  assert.equal(pinProblem('0427'), null);
  assert.equal(pinProblem('042711'), null);
  assert.match(PIN_HINT, /^PIN có 4 chữ số\. PIN cũ có 6 chữ số vẫn dùng được\.$/);
  assert.match(CODE_SHORT, /6 chữ và số/);
});

test('login errors: one simple message per server answer, never which part was wrong', () => {
  assert.equal(loginErrorMessage(401, { error: LOGIN_FAILED }), LOGIN_MESSAGES.wrong);
  assert.equal(LOGIN_MESSAGES.wrong, LOGIN_FAILED, 'the same words as the server');
  const locked = lockedMessage(Date.now() + 14 * 60_000, Date.now());
  assert.equal(loginErrorMessage(423, { error: locked, locked: true }), locked, 'keeps the minutes left');
  assert.equal(loginErrorMessage(423, {}), LOGIN_MESSAGES.locked);
  assert.equal(loginErrorMessage(403, { error: ARCHIVED_MESSAGE, archived: true }), ARCHIVED_MESSAGE);
  assert.equal(loginErrorMessage(403, {}), LOGIN_MESSAGES.closed);
  assert.equal(loginErrorMessage(400, null), LOGIN_MESSAGES.bad);
  assert.equal(loginErrorMessage(503, { error: 'Chưa cấu hình máy chủ.' }), LOGIN_MESSAGES.busy);
  assert.equal(loginErrorMessage(500, null), LOGIN_MESSAGES.busy);
  assert.equal(loginErrorMessage(null, null), LOGIN_MESSAGES.offline);
  assert.equal(loginErrorMessage(418, null), LOGIN_MESSAGES.other);
  for (const m of Object.values(LOGIN_MESSAGES)) {
    assert.doesNotMatch(m, /không tồn tại|không có trong lớp|sai tên|tên này/i, m);
    assert.ok(m.length <= 100, m);
  }
});

test('too many tries: says how long, from Retry-After (seconds or a date), else about a minute', () => {
  assert.equal(loginErrorMessage(429, {}, null), 'Em thử nhanh quá. Đợi khoảng 1 phút rồi thử lại nhé!');
  assert.equal(tooManyMessage(20), 'Em thử nhanh quá. Đợi 20 giây rồi thử lại nhé!');
  assert.equal(tooManyMessage(130), 'Em thử nhanh quá. Đợi 3 phút rồi thử lại nhé!');
  const now = Date.parse('2026-12-17T10:00:00Z');
  assert.equal(retryAfterSeconds('45', now), 45);
  assert.equal(retryAfterSeconds(new Date(now + 90_000).toUTCString(), now), 90);
  assert.equal(retryAfterSeconds('0', now), null);
  assert.equal(retryAfterSeconds(null, now), null);
  assert.equal(retryAfterSeconds('soon', now), null);
});

test('G15 on the sign-in page: numeric PIN box, 16 px+ boxes, 44 px targets, labels, alerts, no theme tokens', () => {
  const src = readFileSync('src/components/student/StudentLogin.tsx', 'utf8');
  assert.doesNotMatch(src, /\b(bg-background|text-background|text-foreground)\b/);
  assert.doesNotMatch(src, /type="number"/);
  assert.match(src, /inputMode="numeric"/);
  assert.match(src, /pattern="\[0-9\]\*"/);
  assert.match(src, /role="alert"/);
  assert.match(src, /const field =\s*'[^']*\btext-lg\b/, 'boxes at 18 px: no zoom on iOS');
  for (const id of ['st-code', 'st-name', 'st-pin', 'st-find']) {
    assert.match(src, new RegExp(`htmlFor="${id}"`), `label for ${id}`);
    assert.match(src, new RegExp(`id="${id}"`), `box ${id}`);
  }
  for (const m of src.matchAll(/<(button|Link)\b[^>]*className=("[^"]*"|\{[^}]*\})/g)) {
    const cls = m[2];
    if (cls.startsWith('{')) continue;
    assert.match(cls, /min-h-1[12]\b/, `44 px: ${cls.slice(0, 60)}`);
  }
  assert.match(src, /const go =\s*'inline-flex min-h-12[^']*bg-tc-straw[^']*focus-visible:ring-4/);
  assert.match(src, /const back =\s*'inline-flex min-h-11[^']*focus-visible:ring-2/);
  assert.match(src, /aria-describedby=\{error \? `st-pin-hint \$\{ERROR_ID\}` : 'st-pin-hint'\}/);
});
