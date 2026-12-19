import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { filterTopics, HELP_TOPICS } from '../src/components/tutor/helpData';

// The tutor help panel quotes real button labels (“Cấp lại PIN”…): each quoted label must still be
// in the pages, so a renamed button never leaves the help pointing at nothing.

const ROOT = join(__dirname, '..', '..');
const UI = [
  'src/components/tutor/MyClasses.tsx',
  'src/components/tutor/PrintCards.tsx',
  'src/components/tutor/TutorShell.tsx',
  'src/components/tutor/TutorMatch.tsx',
  'src/components/auth/TutorGate.tsx',
  'src/components/auth/ResetPassword.tsx',
  'src/components/student/StudentMe.tsx',
  'src/components/student/StudentLogin.tsx',
]
  .map((f) => readFileSync(join(ROOT, f), 'utf8'))
  .join('\n');

test('help: every quoted label is a real label in the pages', () => {
  const missing: string[] = [];
  for (const t of HELP_TOPICS) {
    for (const step of t.steps) {
      for (const m of step.matchAll(/“([^”]+)”/g)) {
        const label = m[1].replace(/\s*…$/, '');
        if (!UI.includes(label)) missing.push(`${t.id}: ${label}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

test('help: the topics the owner asked for are all there, each with a way to the page', () => {
  const ids = HELP_TOPICS.map((t) => t.id);
  for (const id of ['quen-pin', 'bi-khoa', 'quen-ma-lop', 'khac-dau', 'trung-ten', 'them-ca-lop', 'cap-lai-ca-lop', 'mat-may', 'tu-doi-pin', 'roi-lop', 'luu-tru', 'doi-ma-lop', 'quen-mat-khau', 'meo']) {
    assert.ok(ids.includes(id), id);
  }
  assert.equal(new Set(ids).size, ids.length);
  for (const t of HELP_TOPICS) {
    assert.ok(t.steps.length >= 2, t.id);
    assert.match(t.link.href, /^\/(tutor|student)\//, t.id);
  }
});

test('help search: no accents needed, every word must match', () => {
  const ids = (q: string) => filterTopics(HELP_TOPICS, q).map((t) => t.id);
  assert.deepEqual(ids(''), HELP_TOPICS.map((t) => t.id));
  assert.ok(ids('quen pin').includes('quen-pin'));
  assert.ok(ids('QUÊN PIN').includes('quen-pin'));
  assert.ok(ids('khoá').includes('bi-khoa'));
  assert.ok(ids('in thẻ').includes('them-ca-lop'));
  assert.ok(ids('mật khẩu').includes('quen-mat-khau'));
  assert.deepEqual(ids('xyzzy'), []);
});
