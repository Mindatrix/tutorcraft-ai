import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BAD_CODE,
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
