import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Tutor } from '../src/server/auth';
import { createStudentAccounts, MemoryStudentAccountStore } from '../src/server/studentAccounts';
import { classRoutes } from '../src/server/studentRoutes';
import { MemoryHomePracticeSwitch, MemoryLessonStore } from '../src/server/lessonStoreMemory';
import { lessonResultsByStudent, practiceStreak, vnDay } from '../src/server/lessonProgress';

// streakDays and practiceDates of the class report (GET /api/classes/[id]/results): Vietnam days
// (UTC+7), several attempts on one day count once, home and 1-1 room attempts alike.

// 16/12/2026 10:00 in Vietnam (03:00 UTC).
const NOW = Date.parse('2026-12-16T03:00:00.000Z');
const vn = (day: string, hhmm = '09:00') => new Date(Date.parse(`${day}T${hhmm}:00.000+07:00`)).toISOString();

test('vnDay: the calendar day in Vietnam, midnight at 17:00 UTC', () => {
  assert.equal(vnDay(Date.parse('2026-12-15T16:59:59.999Z')), '2026-12-15');
  assert.equal(vnDay(Date.parse('2026-12-15T17:00:00.000Z')), '2026-12-16');
  assert.equal(vnDay(NOW), '2026-12-16');
});

test('practiceStreak: days in a row ending today; a gap ends it; one day counts once', () => {
  assert.deepEqual(practiceStreak([vn('2026-12-14'), vn('2026-12-15'), vn('2026-12-16')], NOW), {
    streakDays: 3,
    practiceDates: ['2026-12-16', '2026-12-15', '2026-12-14'],
  });
  // 16 and 15, then nothing on 14: the 13th does not count.
  assert.equal(practiceStreak([vn('2026-12-16'), vn('2026-12-15'), vn('2026-12-13')], NOW).streakDays, 2);
  const same = practiceStreak([vn('2026-12-16', '07:00'), vn('2026-12-16', '08:30'), vn('2026-12-16', '09:59')], NOW);
  assert.deepEqual(same, { streakDays: 1, practiceDates: ['2026-12-16'] });
  assert.deepEqual(practiceStreak([], NOW), { streakDays: 0, practiceDates: [] });
  assert.deepEqual(practiceStreak(['nope'], NOW), { streakDays: 0, practiceDates: [] });
});

test('practiceStreak: nothing yet today keeps yesterday\'s streak; two days ago is over', () => {
  assert.equal(practiceStreak([vn('2026-12-14'), vn('2026-12-15')], NOW).streakDays, 2);
  assert.equal(practiceStreak([vn('2026-12-14')], NOW).streakDays, 0);
  assert.deepEqual(practiceStreak([vn('2026-12-14')], NOW).practiceDates, ['2026-12-14']);
});

test('practiceStreak: the Vietnam midnight decides the day, not UTC', () => {
  // 23:59 on the 15th and 00:00 on the 16th (Vietnam): two days in a row, though one UTC day.
  const late = '2026-12-15T16:59:00.000Z';
  const early = '2026-12-15T17:00:00.000Z';
  assert.deepEqual(practiceStreak([late, early], NOW), { streakDays: 2, practiceDates: ['2026-12-16', '2026-12-15'] });
  // Just after midnight in Vietnam (17:00 UTC), yesterday's 23:00 still counts as yesterday.
  const justAfter = Date.parse('2026-12-16T17:00:30.000Z'); // 17/12 00:00:30 VN
  assert.deepEqual(practiceStreak(['2026-12-16T16:00:00.000Z'], justAfter), { streakDays: 1, practiceDates: ['2026-12-16'] });
});

test('practiceStreak: practiceDates covers the last 30 days only; a long streak is counted whole', () => {
  const days = Array.from({ length: 40 }, (_, i) => new Date(NOW - i * 86_400_000).toISOString());
  const r = practiceStreak(days, NOW);
  assert.equal(r.streakDays, 40);
  assert.equal(r.practiceDates.length, 30);
  assert.equal(r.practiceDates[0], '2026-12-16');
  assert.equal(r.practiceDates[29], '2026-11-17');
  assert.equal(practiceStreak([new Date(NOW + 60_000).toISOString()], NOW).streakDays, 0, 'a future time is ignored');
});

test('lessonResultsByStudent: streakDays and practiceDates per student, over every lesson', () => {
  const at = (studentId: string, lessonId: string, createdAt: string) => ({ lessonId, studentId, correct: 1, total: 2, wrongWordIds: [], completed: true, createdAt });
  const rows = lessonResultsByStudent(
    [{ id: 's1', nickname: 'A' }, { id: 's2', nickname: 'B' }],
    [{ id: 'L1', words: [{ id: 'w0', en: 'a', vi: 'b' }] }, { id: 'L2', words: [{ id: 'w0', en: 'a', vi: 'b' }] }],
    [at('s1', 'L1', vn('2026-12-16')), at('s1', 'L2', vn('2026-12-15')), at('s1', 'L9', vn('2026-12-14'))],
    NOW,
  );
  assert.deepEqual([rows[0].streakDays, rows[0].practiceDates], [3, ['2026-12-16', '2026-12-15', '2026-12-14']]);
  assert.deepEqual([rows[1].streakDays, rows[1].practiceDates], [0, []], 'never practised');
});

test('GET /api/classes/[id]/results: each student has streakDays and practiceDates (home and room); old fields stay', async () => {
  let t = NOW - 2 * 86_400_000;
  const now = () => t;
  const accounts = createStudentAccounts({ store: new MemoryStudentAccountStore(), now });
  const lessons = new MemoryLessonStore({ now });
  const homePractice = new MemoryHomePracticeSwitch();
  const tutorA: Tutor = { id: '00000000-0000-4000-8000-00000000000a', email: 'a@test.invalid', name: 'A' };
  const routes = classRoutes({
    accounts: () => accounts,
    tutor: async (req) => (req.headers.get('authorization') === 'Bearer a' ? tutorA : null),
    limit: async () => true,
    now,
    homePractice: () => homePractice,
    lessons: () => lessons,
  });
  const cls = await accounts.createClass(tutorA.id, 'Lớp 3A');
  homePractice.addClass(cls.id);
  const [minh, bong] = await accounts.addStudents(tutorA.id, cls.id, 'Minh Anh\nBống');
  const l = await lessons.create({ classId: cls.id, tutorId: tutorA.id, title: 'Bài', topicId: 'gia-dinh', topicName: 'Gia đình', game: 'tug_of_war', words: [{ id: 'w0', en: 'a', vi: 'b' }], settings: {} });
  const attempt = (studentId: string, source: 'home' | 'room') => lessons.recordAttempt({ lessonId: l.id, studentId, source, correct: 1, total: 1, wrongWordIds: [], completed: true });
  await attempt(minh.id, 'home'); // 14/12
  t += 86_400_000;
  await attempt(minh.id, 'room'); // 15/12
  t += 86_400_000;
  await attempt(minh.id, 'home'); // 16/12, twice
  await attempt(minh.id, 'room');

  const res = await routes.results(
    new Request(`https://tutorcraft.test/api/classes/${cls.id}/results`, { headers: { authorization: 'Bearer a' } }),
    { params: Promise.resolve({ id: cls.id }) },
  );
  assert.equal(res.status, 200);
  const data = (await res.json()) as {
    students: unknown[];
    lessons: unknown[];
    lessonResults: { studentId: string; nickname: string; streakDays: number; practiceDates: string[]; lessons: { attempts: number }[] }[];
  };
  assert.ok(Array.isArray(data.students) && Array.isArray(data.lessons), 'old fields stay');
  const m = data.lessonResults.find((r) => r.studentId === minh.id)!;
  assert.deepEqual([m.nickname, m.streakDays, m.practiceDates, m.lessons[0].attempts], ['Minh Anh', 3, ['2026-12-16', '2026-12-15', '2026-12-14'], 4]);
  const b = data.lessonResults.find((r) => r.studentId === bong.id)!;
  assert.deepEqual([b.streakDays, b.practiceDates], [0, []]);
});
