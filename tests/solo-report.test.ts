import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Tutor } from '../src/server/auth';
import { createStudentAccounts, MemoryStudentAccountStore } from '../src/server/studentAccounts';
import { classRoutes, type RouteDeps } from '../src/server/studentRoutes';
import { MemoryHomePracticeSwitch, MemoryLessonStore } from '../src/server/lessonStoreMemory';
import { lessonResultsByStudent } from '../src/server/lessonProgress';
import { withAttemptSources } from '../src/server/lessonSources';
import {
  ATTEMPT_SOURCES,
  attemptSourceOf,
  countAttemptSources,
  mapApiSoloGames,
  mapApiSourceCounts,
  soloReportLabel,
} from '../src/components/flashcard/home-practice/attempt-sources';
import { mapApiClassLessonResults } from '../src/components/flashcard/home-practice/tutor-data-source';
import { buildHomePracticeReport } from '../src/components/flashcard/home-practice/home-report';
import type { LessonAttemptSource } from '../src/server/lessonStore';

// Chơi một mình từ Bài, PR S3 (Q9): the tutor's home-practice report tells "Chơi một mình · <game>"
// apart from Luyện nhanh (home), trận lớp (class) and Đấu với bạn (room). Nothing existing changes:
// totals, the other sources, and the class leaderboard (battle_results) stay as they were.

const START = Date.parse('2026-12-19T08:00:00.000Z');
const TUTOR = '00000000-0000-4000-8000-00000000000a';
const tutorA: Tutor = { id: TUTOR, email: 'a@test.invalid', name: 'A' };
const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word ${i}`, vi: `từ ${i}` }));

async function setup() {
  let t = START;
  const now = () => t;
  const accounts = createStudentAccounts({ store: new MemoryStudentAccountStore(), now });
  const lessons = new MemoryLessonStore({ now });
  const homePractice = new MemoryHomePracticeSwitch();
  const deps: RouteDeps = { accounts: () => accounts, tutor: async (req) => (req.headers.get('authorization') === 'Bearer a' ? tutorA : null), limit: async () => true, now, homePractice: () => homePractice, lessons: () => lessons };
  const cls = await accounts.createClass(TUTOR, 'Lớp 3A');
  homePractice.addClass(cls.id);
  await accounts.addStudents(TUTOR, cls.id, 'Minh Anh\nBống');
  const { students } = await accounts.listStudents(TUTOR, cls.id);
  const make = (game: string) => lessons.create({ classId: cls.id, tutorId: TUTOR, title: game, topicId: 'gia-dinh', topicName: 'Gia đình', game, words: words(6), settings: {} });
  const attempt = (lessonId: string, studentId: string, source: LessonAttemptSource) => {
    t += 1000;
    return lessons.recordAttempt({ lessonId, studentId, source, correct: 2, total: 4, wrongWordIds: ['w1'], completed: true });
  };
  const results = async () => {
    const res = await classRoutes(deps).results(new Request(`https://t.test/api/classes/${cls.id}/results`, { headers: { authorization: 'Bearer a' } }), { params: Promise.resolve({ id: cls.id }) });
    assert.equal(res.status, 200);
    return (await res.json()) as { lessonResults: Record<string, unknown>[] };
  };
  return { cls, students, lessons, make, attempt, results, now };
}

describe('Chơi một mình S3 (1): counting by source', () => {
  it('each attempt in exactly one source; unknown reads as home (like the database store)', () => {
    assert.deepEqual([...ATTEMPT_SOURCES], ['home', 'class', 'room', 'solo']);
    const c = countAttemptSources([{ source: 'home' }, { source: 'room' }, { source: 'solo' }, { source: 'solo' }, { source: 'class' }, {}, { source: 'weird' }]);
    assert.deepEqual(c, { home: 3, class: 1, room: 1, solo: 2 });
    assert.equal(attemptSourceOf(undefined), 'home');
  });

  it('Q9 label: "Chơi một mình · <game> (n lượt)", nothing when there is no solo attempt', () => {
    assert.equal(soloReportLabel([{ game: 'word_arena', attempts: 2 }, { game: 'field_claim', attempts: 1 }]), 'Chơi một mình · Võ Đài Từ Vựng (2 lượt) · Cắm Cờ Đồng Làng (1 lượt)');
    assert.equal(soloReportLabel([{ game: 'banh_mi_shop', attempts: 1 }]), 'Chơi một mình · Quán Bánh Mì Từ Vựng (1 lượt)');
    assert.equal(soloReportLabel([]), '');
    assert.equal(soloReportLabel([{ game: 'word_arena', attempts: 0 }]), '');
  });

  it('API parsing: an older server (no field) or a broken one gives nothing, never a wrong count', () => {
    assert.equal(mapApiSourceCounts(undefined), undefined);
    assert.equal(mapApiSourceCounts({ solo: -1 }), undefined);
    assert.deepEqual(mapApiSourceCounts({ home: 2, solo: 1 }), { home: 2, class: 0, room: 0, solo: 1 });
    assert.equal(mapApiSoloGames('x'), undefined);
    assert.deepEqual(mapApiSoloGames([{ game: 'a', attempts: 1 }, { game: 'b', attempts: 3 }, { game: '', attempts: 2 }, { game: 'c', attempts: 0 }]), [
      { game: 'b', attempts: 3 },
      { game: 'a', attempts: 1 },
    ]);
  });
});

describe('Chơi một mình S3 (2): the results route (GET /api/classes/[id]/results)', () => {
  it('per student: sources counted apart and the solo games; per-lesson entries unchanged', async () => {
    const s = await setup();
    const minh = s.students.find((x) => x.nickname === 'Minh Anh')!;
    const bong = s.students.find((x) => x.nickname === 'Bống')!;
    const arena = await s.make('word_arena');
    const field = await s.make('field_claim');
    const tug = await s.make('tug_of_war');
    await s.attempt(arena.id, minh.id, 'solo');
    await s.attempt(arena.id, minh.id, 'solo');
    await s.attempt(field.id, minh.id, 'solo');
    await s.attempt(arena.id, minh.id, 'home');
    await s.attempt(tug.id, minh.id, 'room');
    await s.attempt(tug.id, bong.id, 'home');
    const data = await s.results();
    const m = data.lessonResults.find((r) => r.studentId === minh.id) as { sources: unknown; soloGames: unknown; lessons: Record<string, unknown>[] };
    assert.deepEqual(m.sources, { home: 1, class: 0, room: 1, solo: 3 });
    assert.deepEqual(m.soloGames, [
      { game: 'word_arena', attempts: 2 },
      { game: 'field_claim', attempts: 1 },
    ]);
    const a = m.lessons.find((l) => l.lessonId === arena.id)!;
    assert.equal(a.attempts, 3, 'the total still counts every attempt, as before');
    assert.deepEqual(Object.keys(a).sort(), ['attempts', 'completed', 'last', 'lessonId', 'wrongWordIds']);
    const b = data.lessonResults.find((r) => r.studentId === bong.id) as { sources: unknown; soloGames: unknown };
    assert.deepEqual(b.sources, { home: 1, class: 0, room: 0, solo: 0 });
    assert.deepEqual(b.soloGames, []);
  });

  it('adds fields only: every field lessonResultsByStudent gave before is the same', async () => {
    const s = await setup();
    const minh = s.students[0];
    const l = await s.make('word_arena');
    await s.attempt(l.id, minh.id, 'solo');
    await s.attempt(l.id, minh.id, 'home');
    const all = await s.lessons.listByClass(s.cls.id, { includeArchived: true });
    const attempts = await s.lessons.listAttempts({ classId: s.cls.id });
    const before = lessonResultsByStudent(s.students, all, attempts, s.now());
    const after = withAttemptSources(before, all, attempts);
    after.forEach((r, i) => {
      const rest: Record<string, unknown> = { ...r };
      delete rest.sources;
      delete rest.soloGames;
      assert.deepEqual(rest, before[i]);
      assert.deepEqual(r.lessons, before[i].lessons, 'per-lesson entries are the same objects as before');
    });
  });
});

describe('Chơi một mình S3 (3): the tutor report page data', () => {
  const api = [
    { studentId: 's1', nickname: 'Minh Anh', streakDays: 1, practiceDates: ['2026-12-19'], sources: { home: 1, class: 0, room: 1, solo: 3 }, soloGames: [{ game: 'word_arena', attempts: 3 }], lessons: [{ lessonId: 'l1', attempts: 5, last: { at: '2026-12-19T08:00:00.000Z', correct: 2, total: 4 }, wrongWordIds: [], completed: true }] },
    { studentId: 's2', nickname: 'Bống', lessons: [{ lessonId: 'l1', attempts: 1, last: { at: '2026-12-19T08:00:00.000Z', correct: 1, total: 2 }, wrongWordIds: [], completed: true }] },
  ];

  it('mapped from the API and passed into the report; totals unchanged; an older server shows no label', () => {
    const { students, progressByStudent } = mapApiClassLessonResults(api);
    assert.deepEqual(students[0].soloGames, [{ game: 'word_arena', attempts: 3 }]);
    assert.equal(students[1].sources, undefined);
    assert.equal(students[1].soloGames, undefined);
    const report = buildHomePracticeReport(students, [], progressByStudent, new Date('2026-12-19T12:00:00.000Z'));
    const m = report.students.find((x) => x.studentId === 's1')!;
    assert.equal(m.totalAttempts, 5);
    assert.equal(soloReportLabel(m.soloGames ?? []), 'Chơi một mình · Võ Đài Từ Vựng (3 lượt)');
    const b = report.students.find((x) => x.studentId === 's2')!;
    assert.equal('soloGames' in b, false);
    assert.equal('sources' in b, false);
  });

  it('the label sits under the attempts count, small, own colour (contrast ≥ 4.5:1 on white)', () => {
    const view = readFileSync('src/components/flashcard/home-practice/HomePracticeReportView.tsx', 'utf8');
    assert.match(view, /\(\{st\.totalAttempts\} lượt\)\s*<\/span>\s*\{st\.soloGames && soloReportLabel\(st\.soloGames\) && \(\s*<div className="mt-1 text-xs font-semibold text-\[#004A94\]">/);
    assert.doesNotMatch(view, /bg-background|text-background|text-foreground/);
    const lum = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((acc, c, i) => acc + c * [0.2126, 0.7152, 0.0722][i], 0);
    assert.ok((1.05 / (lum('#004A94') + 0.05)) >= 4.5);
  });
});

describe('Chơi một mình S3 (4): isolation', () => {
  it('home, class and room attempts are counted exactly as before (no solo attempt → solo 0)', async () => {
    const s = await setup();
    const minh = s.students[0];
    const l = await s.make('tug_of_war');
    for (const src of ['home', 'class', 'room', 'home'] as const) await s.attempt(l.id, minh.id, src);
    const data = await s.results();
    const m = data.lessonResults.find((r) => r.studentId === minh.id) as { sources: unknown; soloGames: unknown; lessons: { attempts: number }[] };
    assert.deepEqual(m.sources, { home: 2, class: 1, room: 1, solo: 0 });
    assert.deepEqual(m.soloGames, []);
    assert.equal(m.lessons[0].attempts, 4);
  });

  it('the class leaderboard reads battle_results only; the report change touches no leaderboard', () => {
    const board = readFileSync('app/api/battle-result/route.ts', 'utf8');
    assert.match(board, /battle_results/);
    assert.doesNotMatch(board, /lesson_attempts|attempt-sources|lessonSources/);
    const route = readFileSync('src/server/studentRoutes.ts', 'utf8');
    assert.match(route, /lessonResults = lessonResultsByStudent\(students, all, attempts, \(deps\.now \?\? Date\.now\)\(\)\);\s*\/\/[^\n]*\n\s*lessonResults = withAttemptSources\(lessonResults, all, attempts\);/);
    assert.match(route, /return json\(\{ students: resultsByStudent\(students, rows\), lessons, lessonResults \}\);/, 'class-match results (students) are unchanged');
  });
});
