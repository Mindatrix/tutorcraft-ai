import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveHomePracticeSourceMode } from '../src/components/flashcard/home-practice/data-source';
import { buildHomePracticeReport } from '../src/components/flashcard/home-practice/home-report';
import {
  createApiTutorDataSource,
  createDemoTutorDataSource,
  createTutorHomePracticeDataSource,
} from '../src/components/flashcard/home-practice/tutor-data-source';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('S8b: chọn nguồn gia sư theo URL (?source=api => api, mặc định => demo)', () => {
  assert.equal(resolveHomePracticeSourceMode('api'), 'api');
  assert.equal(resolveHomePracticeSourceMode(null), 'demo');
  assert.equal(createTutorHomePracticeDataSource('demo').mode, 'demo');
  assert.equal(createTutorHomePracticeDataSource('api').mode, 'api');
});

test('S8b: loadClasses ánh xạ lớp thật, xử lý rỗng, 401 và lỗi mạng', async () => {
  let capturedCreds: RequestCredentials | undefined;
  const ds = createApiTutorDataSource({
    fetchImpl: async (input, init) => {
      assert.equal(String(input), '/api/classes');
      capturedCreds = init?.credentials;
      return makeJsonResponse({
        classes: [
          { id: 'c1', name: 'Lớp 5A', code: 'ABC123', studentCount: 12, archivedAt: null },
          { id: 'c2', name: 'Lớp cũ', code: 'OLD999', archivedAt: '2026-12-01T00:00:00.000Z' },
        ],
      });
    },
  });
  const res = await ds.loadClasses();
  assert.equal(capturedCreds, 'same-origin');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.classes.length, 2);
    assert.equal(res.classes[1].archivedAt, '2026-12-01T00:00:00.000Z');
  }

  // Rỗng
  const emptyRes = await createApiTutorDataSource({
    fetchImpl: async () => makeJsonResponse({ classes: [] }),
  }).loadClasses();
  assert.equal(emptyRes.ok, true);
  if (emptyRes.ok) assert.deepEqual(emptyRes.classes, []);

  // 401
  const unauthRes = await createApiTutorDataSource({
    fetchImpl: async () => makeJsonResponse({ error: 'Chưa đăng nhập.' }, 401),
  }).loadClasses();
  assert.equal(unauthRes.ok, false);
  if (!unauthRes.ok) assert.equal(unauthRes.error.code, 'unauthorized');

  // Lỗi mạng
  const netRes = await createApiTutorDataSource({
    fetchImpl: async () => {
      throw new Error('offline');
    },
  }).loadClasses();
  assert.equal(netRes.ok, false);
  if (!netRes.ok) assert.equal(netRes.error.code, 'network_error');
});

test('S8b: createLesson gửi đúng {title, topicId, game, words, settings}, archiveLesson gọi DELETE, xử lý đủ mã lỗi', async () => {
  let postedBody = '';
  let postedUrl = '';
  const okDs = createApiTutorDataSource({
    fetchImpl: async (input, init) => {
      postedUrl = String(input);
      if (init?.method === 'POST') {
        postedBody = String(init.body ?? '');
        return makeJsonResponse(
          {
            lesson: {
              id: 'les-new',
              classId: 'c1',
              title: 'Động vật biển',
              topicId: 'dong-vat',
              topicName: 'Động vật',
              game: 'kayak',
              words: [{ id: 'w1', en: 'dolphin', vi: 'cá heo' }],
              settings: { roundSize: 6 },
              taughtAt: '2026-12-16T08:00:00.000Z',
              archivedAt: null,
            },
          },
          201,
        );
      }
      if (init?.method === 'DELETE') {
        return makeJsonResponse({
          lesson: { id: 'les-new', archivedAt: '2026-12-16T09:00:00.000Z' },
        });
      }
      return makeJsonResponse({}, 404);
    },
  });

  const created = await okDs.createLesson('c1', {
    classId: 'c1',
    title: 'Động vật biển',
    topicId: 'dong-vat',
    gameId: 'kayak',
    words: [{ id: 'w1', en: 'dolphin', vi: 'cá heo' }],
    settings: { roundSize: 6 },
  });
  assert.equal(postedUrl, '/api/classes/c1/lessons');
  assert.equal(JSON.parse(postedBody).game, 'kayak');
  assert.equal(created.ok, true);
  if (created.ok) {
    assert.equal(created.lesson.id, 'les-new');
    assert.equal(created.lesson.gameId, 'kayak');
    assert.equal(created.lesson.topicName, 'Động vật');
  }

  const archived = await okDs.archiveLesson('c1', 'les-new');
  assert.equal(archived.ok, true);
  if (archived.ok) {
    assert.equal(archived.lessonId, 'les-new');
  }

  // Kiểm tra từng mã lỗi HTTP
  const errorCases: Array<[number, string]> = [
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [409, 'archived'],
    [429, 'rate_limited'],
    [503, 'server_unavailable'],
  ];
  for (const [status, code] of errorCases) {
    const errDs = createApiTutorDataSource({
      fetchImpl: async () =>
        makeJsonResponse({ error: `Lỗi ${status}` }, status),
    });
    const res = await errDs.createLesson('c1', {
      classId: 'c1',
      title: 'Test',
      topicId: 'dong-vat',
      gameId: 'practice',
      words: [{ id: 'w1', en: 'cat', vi: 'mèo' }],
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.error.code, code);
      assert.equal(res.error.status, status);
    }
  }
});

test('S8b: loadResults ánh xạ GET /api/classes/[id]/results + lessons sang buildHomePracticeReport và xử lý báo cáo rỗng', async () => {
  const ds = createApiTutorDataSource({
    fetchImpl: async (input) => {
      const url = String(input);
      if (url.includes('/results')) {
        return makeJsonResponse({
          students: [],
          lessons: [
            { id: 'L1', title: 'Động vật', topicName: 'Động vật', archivedAt: null },
          ],
          lessonResults: [
            {
              studentId: 's1',
              nickname: 'Em A',
              lessons: [
                {
                  lessonId: 'L1',
                  attempts: 2,
                  last: { at: '2026-12-16T08:00:00.000Z', correct: 4, total: 5 },
                  wrongWordIds: ['w2', 'w2'],
                  completed: true,
                },
              ],
            },
            {
              studentId: 's2',
              nickname: 'Em B',
              lessons: [
                {
                  lessonId: 'L1',
                  attempts: 0,
                  last: null,
                  wrongWordIds: [],
                  completed: false,
                },
              ],
            },
          ],
        });
      }
      return makeJsonResponse({
        homePracticeEnabled: true,
        lessons: [
          {
            id: 'L1',
            classId: 'c1',
            title: 'Động vật',
            topicId: 'dong-vat',
            topicName: 'Động vật',
            game: 'fishing',
            taughtAt: '2026-12-15T08:00:00.000Z',
            archivedAt: null,
            settings: {},
            words: [
              { id: 'w1', en: 'cat', vi: 'con mèo' },
              { id: 'w2', en: 'dolphin', vi: 'cá heo' },
            ],
          },
        ],
      });
    },
  });

  const res = await ds.loadResults('c1');
  assert.equal(res.ok, true);
  if (!res.ok) return;

  const report = buildHomePracticeReport(
    res.students,
    res.lessons,
    res.progressByStudent,
    new Date('2026-12-16T09:00:00.000Z'),
  );
  assert.equal(report.totalStudents, 2);
  assert.equal(report.practicedStudentCount, 1);
  assert.equal(report.unpracticedStudents.length, 1);
  assert.equal(report.unpracticedStudents[0].label, 'Em B');
  assert.equal(report.students[0].totalAttempts, 2);
  assert.equal(report.students[0].accuracyPercent, 80);
  assert.equal(report.classWeakWords[0].en, 'dolphin');
  assert.equal(report.classWeakWords[0].totalWrong, 2);

  // Báo cáo rỗng -> không lỗi, không NaN
  const emptyDs = createApiTutorDataSource({
    fetchImpl: async () =>
      makeJsonResponse({
        homePracticeEnabled: false,
        students: [],
        lessons: [],
        lessonResults: [],
      }),
  });
  const emptyRes = await emptyDs.loadResults('c-empty');
  assert.equal(emptyRes.ok, true);
  if (emptyRes.ok) {
    const emptyReport = buildHomePracticeReport(
      emptyRes.students,
      emptyRes.lessons,
      emptyRes.progressByStudent,
      new Date('2026-12-16T09:00:00.000Z'),
    );
    assert.equal(emptyReport.totalStudents, 0);
    assert.equal(emptyReport.averageAccuracyPercent, null);
    assert.equal(emptyReport.mostActiveStudent, null);
  }
});

test('S8b: bản demo gia sư giữ nguyên hành vi cũ', async () => {
  const demo = createDemoTutorDataSource({
    now: () => new Date('2026-12-16T09:00:00.000Z'),
  });
  const classes = await demo.loadClasses();
  assert.equal(classes.ok, true);
  if (classes.ok) assert.ok(classes.classes.length >= 3);

  const results = await demo.loadResults('LOP-5A-MAU');
  assert.equal(results.ok, true);
  if (results.ok) assert.equal(results.students.length, 4);
});
