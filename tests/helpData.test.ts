import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { filterTopics, HELP_TOPICS, NO_BUTTON } from '../src/components/tutor/helpData';
import { HELP_FLASH_MS, HELP_SCOPE, HELP_TARGETS, helpFallback, pickHelpStudent, readHelpFocus } from '../src/components/tutor/helpFocus';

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
    // Each topic: a real button under a step, or the way out in plain words (or both).
    assert.ok(t.actions.length > 0 || t.noButton, t.id);
    for (const a of t.actions) {
      assert.match(a.href, /^\/(tutor|student)\//, t.id);
      assert.ok(a.step >= 0 && a.step < t.steps.length, `${t.id}: step ${a.step}`);
    }
  }
});

// Đạt, 22/12/2026: no more one "Đi tới Lớp của tôi" for all 15 topics. Each button goes to the real
// control (a deep link that opens the class and rings the control); where the app has none, the
// topic says so in words.
const MY_CLASSES = readFileSync(join(ROOT, 'src/components/tutor/MyClasses.tsx'), 'utf8');

test('help deep links: every target is marked on the real control of the class page', () => {
  const missing: string[] = [];
  for (const t of HELP_TOPICS) {
    for (const a of t.actions) {
      if (!a.target) continue;
      assert.equal(a.href, `/tutor/classes?focus=${a.target}`, t.id);
      if (!new RegExp(`(?:data-help-target|helpTarget)="${a.target}"`).test(MY_CLASSES)) missing.push(`${t.id}: ${a.target}`);
    }
  }
  assert.deepEqual(missing, []);
  for (const target of HELP_TARGETS) assert.match(MY_CLASSES, new RegExp(`(?:data-help-target|helpTarget)="${target}"`), target);
});

test('help deep links: the URL is read, the right thing opens, a fallback when the control is missing', () => {
  assert.equal(readHelpFocus('?focus=reset-pin'), 'reset-pin');
  assert.equal(readHelpFocus('?focus=xoa-het'), null);
  assert.equal(readHelpFocus(''), null);
  for (const target of HELP_TARGETS) assert.ok(HELP_SCOPE[target], target);
  const kids = [{ id: 'a' }, { id: 'b', lockedUntil: 5 }, { id: 'c', lockedForever: true }];
  assert.equal(pickHelpStudent('unlock', kids), 'b');
  assert.equal(pickHelpStudent('unlock', [{ id: 'a' }]), null);
  assert.equal(pickHelpStudent('reset-pin', kids), 'a');
  assert.equal(pickHelpStudent('rename', []), null);
  assert.equal(helpFallback('unlock'), 'student-list');
  assert.equal(helpFallback('student-list'), 'add-students');
  assert.equal(helpFallback('restore'), 'archive');
  assert.equal(helpFallback('new-code'), null);
});

test('help: no fake button; a topic without one says "Hiện chưa có nút cho việc này" and its quoted labels are real', () => {
  const panel = readFileSync(join(ROOT, 'src/components/tutor/HelpPanel.tsx'), 'utf8');
  assert.doesNotMatch(panel, /Đi tới Lớp của tôi/);
  assert.doesNotMatch(readFileSync(join(ROOT, 'src/components/tutor/helpData.ts'), 'utf8'), /Đi tới Lớp của tôi/);
  for (const t of HELP_TOPICS) {
    if (!t.noButton) continue;
    assert.ok(t.noButton.startsWith(NO_BUTTON), t.id);
    for (const m of t.noButton.matchAll(/“([^”]+)”/g)) assert.ok(UI.includes(m[1].replace(/\s*…$/, '')) || m[1] === 'Quên mật khẩu?', `${t.id}: ${m[1]}`);
  }
  // The flash respects reduced motion and lasts about 3 s.
  const css = readFileSync(join(ROOT, 'app/globals.css'), 'utf8');
  assert.match(css, /\[data-help-flash\] \{\s*outline: 3px solid var\(--tc-focus\)/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*\[data-help-flash\]/);
  assert.equal(HELP_FLASH_MS, 3000);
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
